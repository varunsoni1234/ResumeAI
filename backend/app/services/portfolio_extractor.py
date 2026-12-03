from __future__ import annotations

import base64
from datetime import datetime, timezone
import ipaddress
import json
import logging
import os
import re
import socket
import time
from urllib.parse import urlparse
from bs4 import BeautifulSoup
import httpx
from pydantic import BaseModel, Field

from app.core.config import Settings, get_settings
from app.schemas.portfolio import (
    ExtractedEducationItem,
    ExtractedExperienceItem,
    ExtractedProjectItem,
    ExtractedResumeDraft,
    ExtractedSourceStatus,
    GitHubContributionSummary,
    PortfolioExtractRequest,
    PortfolioExtractResponse,
)
from app.services import ats_engine, gemini_service

logger = logging.getLogger(__name__)

_HTTP_TIMEOUT = httpx.Timeout(12.0, connect=5.0)
_USER_AGENT = "ResumeAI-PortfolioExtractor/2.0 (+public-profile-reader)"
_EMAIL_IN_TEXT_RE = re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b")
_BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal", "169.254.169.254"}


class _UnsafeUrlError(ValueError):
    """Raised when a supplied URL fails format or SSRF network safety validation."""


class _GeminiExtractedStructuredPayload(BaseModel):
    summary: str | None = None
    skills: list[str] = Field(default_factory=list)
    experience: list[ExtractedExperienceItem] = Field(default_factory=list)
    projects: list[ExtractedProjectItem] = Field(default_factory=list)
    education: list[ExtractedEducationItem] = Field(default_factory=list)


def validate_public_http_url(raw_url: str) -> str:
    """
    Validate and normalize an HTTP(S) URL while blocking localhost/private SSRF targets.
    """
    candidate = (raw_url or "").strip()
    if not candidate:
        raise _UnsafeUrlError("URL cannot be empty.")

    if "://" not in candidate and "." in candidate and not candidate.startswith("/"):
        candidate = f"https://{candidate}"

    parsed = urlparse(candidate)
    if parsed.scheme not in {"http", "https"}:
        raise _UnsafeUrlError("Only http and https URLs are supported.")
    if not parsed.netloc or not parsed.hostname:
        raise _UnsafeUrlError("Invalid URL hostname.")
    if parsed.username or parsed.password:
        raise _UnsafeUrlError("URLs containing embedded credentials are not allowed.")

    host = parsed.hostname.lower().strip(".")
    if host in _BLOCKED_HOSTNAMES or host.endswith((".local", ".internal", ".localhost")):
        raise _UnsafeUrlError(f"Blocked internal/reserved hostname: {host}")

    _NAT64_NET = ipaddress.IPv6Network("64:ff9b::/96")

    def _check_ip(ip_str: str) -> None:
        addr = ipaddress.ip_address(ip_str)
        if isinstance(addr, ipaddress.IPv6Address) and addr in _NAT64_NET:
            # Extract embedded IPv4 address from RFC 6052 NAT64 prefix and validate it directly
            embedded_v4 = ipaddress.IPv4Address(int(addr) & 0xFFFFFFFF)
            addr = embedded_v4
        if (
            addr.is_private
            or addr.is_loopback
            or addr.is_link_local
            or addr.is_multicast
            or addr.is_unspecified
            or (addr.is_reserved and not addr.is_global)
        ):
            raise _UnsafeUrlError("Private or internal IP addresses are not permitted.")

    # Direct IP literal check
    try:
        _check_ip(host)
    except ValueError as exc:
        if isinstance(exc, _UnsafeUrlError):
            raise

    # DNS resolution check (ensures host does not resolve to internal address)
    port = 443 if parsed.scheme == "https" else 80
    infos = None
    last_gai_exc: socket.gaierror | None = None
    for dns_attempt in range(2):
        try:
            infos = socket.getaddrinfo(host, port)
            break
        except socket.gaierror as exc:
            last_gai_exc = exc
            if dns_attempt == 0 and not os.getenv("PYTEST_CURRENT_TEST"):
                time.sleep(0.15)
                continue
            raise _UnsafeUrlError(f"Could not resolve hostname: {host}") from last_gai_exc
    if not infos:
        raise _UnsafeUrlError(f"Could not resolve hostname: {host}")

    for info in infos:
        resolved_ip = info[4][0]
        # Strip IPv6 scope id if present
        resolved_ip = resolved_ip.split("%")[0]
        _check_ip(resolved_ip)

    return candidate


def _normalize_url_after_redirect(final_url: str) -> None:
    """Validate redirect destination host/IP to block open-redirect SSRF."""
    validate_public_http_url(final_url)


def _merge_skills(existing: list[str], additions: list[str]) -> list[str]:
    merged: list[str] = []
    seen: set[str] = set()
    for skill in list(existing) + list(additions):
        clean = skill.strip()
        if not clean:
            continue
        canonical_hits = ats_engine._extract_canonical_skills(clean)
        display = canonical_hits[0] if len(canonical_hits) == 1 and len(clean.split()) <= 3 else clean
        key = display.lower()
        if key not in seen:
            seen.add(key)
            merged.append(display)
    return merged


def _merge_projects(
    existing: list[ExtractedProjectItem],
    additions: list[ExtractedProjectItem],
) -> list[ExtractedProjectItem]:
    merged = list(existing)
    seen = {p.name.strip().lower() for p in existing if p.name.strip()}
    for item in additions:
        key = item.name.strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        merged.append(item)
    return merged


def _http_get_with_retry(
    client: httpx.Client,
    url: str,
    headers: dict[str, str],
    follow_redirects: bool = True,
    max_retries: int = 2,
) -> httpx.Response:
    """Perform HTTP GET with transient backoff retries on network errors or 502/503/504."""
    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            resp = client.get(url, headers=headers, follow_redirects=follow_redirects)
            if resp.status_code in {502, 503, 504} and attempt < max_retries:
                if not os.getenv("PYTEST_CURRENT_TEST"):
                    time.sleep(0.25 * (attempt + 1))
                continue
            return resp
        except httpx.HTTPError as exc:
            last_exc = exc
            if attempt < max_retries:
                if not os.getenv("PYTEST_CURRENT_TEST"):
                    time.sleep(0.25 * (attempt + 1))
                continue
            raise
    assert last_exc is not None
    raise last_exc


_EMOJI_SYMBOL_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]+")


def _clean_markdown_inline(raw_text: str) -> str:
    """Strip inline Markdown tokens (**bold**, ## headings, links, badges) and decorative emojis."""
    txt = raw_text or ""
    txt = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", txt)
    txt = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", txt)
    txt = ats_engine.clean_html_text(txt)
    txt = _EMOJI_SYMBOL_RE.sub(" ", txt)
    txt = re.sub(r"(^|\s)#{1,6}\s*", r"\1", txt)
    txt = re.sub(r"[*_`~]{1,3}", " ", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def _clean_readme_excerpt(raw_markdown: str, max_chars: int = 240) -> str:
    """Strip Markdown images, badges, HTML, and headers from README text into a readable summary."""
    txt = raw_markdown or ""
    txt = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", txt)
    txt = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", txt)
    txt = ats_engine.clean_html_text(txt)
    lines = []
    for raw_line in txt.splitlines():
        line = _clean_markdown_inline(re.sub(r"^[#>*`\-\s]+", "", raw_line))
        if len(line) < 25:
            continue
        if line.lower().startswith(("license", "copyright", "table of contents", "installation", "usage")):
            continue
        lines.append(line)
        if len(" ".join(lines)) >= max_chars:
            break
    combined = re.sub(r"\s+", " ", " ".join(lines)).strip()
    return combined[:max_chars].rstrip()


def _parse_rate_limit_remaining(headers: httpx.Headers) -> int | None:
    raw = headers.get("x-ratelimit-remaining")
    if raw is not None and raw.isdigit():
        return int(raw)
    return None


def _extract_github(
    raw_url: str,
    client: httpx.Client,
    settings: Settings | None = None,
) -> tuple[ExtractedSourceStatus, dict, int]:
    dupes_removed = 0
    try:
        safe_url = validate_public_http_url(raw_url)
    except _UnsafeUrlError as exc:
        return (
            ExtractedSourceStatus(
                url=raw_url,
                platform="github",
                status="inaccessible",
                message=str(exc),
                items_found=0,
            ),
            {},
            0,
        )

    parsed = urlparse(safe_url)
    if "github.com" not in (parsed.hostname or "").lower():
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="github",
                status="inaccessible",
                message="Provided GitHub link does not point to github.com.",
                items_found=0,
            ),
            {},
            0,
        )

    segments = [seg for seg in parsed.path.split("/") if seg]
    if not segments:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="github",
                status="inaccessible",
                message="GitHub URL is missing a username.",
                items_found=0,
            ),
            {},
            0,
        )

    username = segments[0]
    cfg = settings or get_settings()
    gh_headers = {
        "User-Agent": _USER_AGENT,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if (cfg.GITHUB_TOKEN or "").strip():
        gh_headers["Authorization"] = f"Bearer {cfg.GITHUB_TOKEN.strip()}"

    try:
        user_resp = _http_get_with_retry(
            client,
            f"https://api.github.com/users/{username}",
            headers=gh_headers,
            follow_redirects=False,
        )
    except httpx.HTTPError as exc:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="github",
                status="inaccessible",
                message=f"Unable to reach GitHub API ({exc.__class__.__name__}).",
                items_found=0,
            ),
            {},
            0,
        )

    rate_remaining = _parse_rate_limit_remaining(user_resp.headers)
    if user_resp.status_code == 404:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="github",
                status="inaccessible",
                message=f"GitHub profile '@{username}' was not found.",
                items_found=0,
            ),
            {},
            0,
        )
    if user_resp.status_code in (403, 429):
        reset_raw = user_resp.headers.get("x-ratelimit-reset")
        reset_note = ""
        if reset_raw and reset_raw.isdigit():
            wait_sec = max(1, int(reset_raw) - int(datetime.now(timezone.utc).timestamp()))
            reset_note = f" Resets in ~{max(1, wait_sec // 60)} min."
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="github",
                status="inaccessible",
                message=f"GitHub API rate limit or access restriction encountered.{reset_note} Add GITHUB_TOKEN in backend/.env or retry shortly.",
                items_found=0,
            ),
            {},
            0,
        )
    if user_resp.status_code >= 400:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="github",
                status="inaccessible",
                message=f"GitHub API returned status {user_resp.status_code}.",
                items_found=0,
            ),
            {},
            0,
        )

    profile = user_resp.json()
    resolved_login = str(profile.get("login") or username).strip()
    skills: list[str] = []
    projects: list[ExtractedProjectItem] = []

    try:
        repos_resp = _http_get_with_retry(
            client,
            f"https://api.github.com/users/{resolved_login}/repos?sort=updated&per_page=15&type=owner",
            headers=gh_headers,
            follow_redirects=False,
        )
        if repos_resp.status_code == 200 and isinstance(repos_resp.json(), list):
            repos = repos_resp.json()
            rate_remaining = _parse_rate_limit_remaining(repos_resp.headers) or rate_remaining
        else:
            repos = []
    except httpx.HTTPError:
        repos = []

    non_fork_repos = [r for r in repos if isinstance(r, dict) and not r.get("fork")]
    candidate_repos = non_fork_repos or [r for r in repos if isinstance(r, dict)]

    # Deduplicate repos by lowercase name while sorting
    dedup_repos: list[dict] = []
    seen_repo_names: set[str] = set()
    for repo in candidate_repos:
        r_key = str(repo.get("name") or "").strip().lower()
        if not r_key:
            continue
        if r_key in seen_repo_names:
            dupes_removed += 1
            continue
        seen_repo_names.add(r_key)
        dedup_repos.append(repo)

    # If a specific repo path was provided, prioritize that repo at top
    if len(segments) >= 2:
        target_repo_name = segments[1].lower()
        dedup_repos.sort(
            key=lambda r: (0 if str(r.get("name", "")).lower() == target_repo_name else 1, -(r.get("stargazers_count") or 0))
        )
    else:
        dedup_repos.sort(key=lambda r: -(r.get("stargazers_count") or 0))

    raw_skill_tokens: list[str] = []
    aggregate_languages: dict[str, int] = {}

    for idx, repo in enumerate(dedup_repos[:6]):
        repo_name = str(repo.get("name") or "").strip()
        lang = str(repo.get("language") or "").strip()
        topics = [str(t).strip() for t in (repo.get("topics") or []) if str(t).strip()]
        desc = str(repo.get("description") or "").strip()
        stars = int(repo.get("stargazers_count") or 0)
        repo_url = str(repo.get("html_url") or f"https://github.com/{resolved_login}/{repo_name}").strip()

        repo_languages: list[str] = [lang] if lang else []
        readme_summary = ""

        # Enrich top 4 repos via official /languages and /readme endpoints when rate limit permits
        if idx < 4 and (rate_remaining is None or rate_remaining > 8):
            try:
                lang_resp = client.get(
                    f"https://api.github.com/repos/{resolved_login}/{repo_name}/languages",
                    headers=gh_headers,
                )
                if lang_resp.status_code == 200 and isinstance(lang_resp.json(), dict):
                    lang_bytes = lang_resp.json()
                    for l_name, l_bytes in lang_bytes.items():
                        if isinstance(l_bytes, (int, float)) and l_name:
                            aggregate_languages[l_name] = aggregate_languages.get(l_name, 0) + int(l_bytes)
                            if l_name not in repo_languages:
                                repo_languages.append(l_name)
                    rate_remaining = _parse_rate_limit_remaining(lang_resp.headers) or rate_remaining
            except httpx.HTTPError:
                pass

            try:
                rd_resp = client.get(
                    f"https://api.github.com/repos/{resolved_login}/{repo_name}/readme",
                    headers=gh_headers,
                )
                if rd_resp.status_code == 200 and isinstance(rd_resp.json(), dict):
                    encoded = str(rd_resp.json().get("content") or "")
                    if encoded:
                        decoded_md = base64.b64decode(encoded).decode("utf-8", errors="ignore")
                        readme_summary = _clean_readme_excerpt(decoded_md)
                        if readme_summary:
                            raw_skill_tokens.extend(ats_engine._extract_canonical_skills(decoded_md[:4000]))
                    rate_remaining = _parse_rate_limit_remaining(rd_resp.headers) or rate_remaining
            except Exception:
                pass

        raw_skill_tokens.extend(repo_languages[:5])
        raw_skill_tokens.extend(topics[:6])
        if desc:
            raw_skill_tokens.extend(ats_engine._extract_canonical_skills(desc))

        tech_list: list[str] = []
        for item in repo_languages[:4] + topics[:4]:
            if item and item.lower() not in {t.lower() for t in tech_list}:
                tech_list.append(item)

        star_note = f" ({stars}★ on GitHub)" if stars > 0 else ""
        base_desc = desc or readme_summary or f"Public repository for {repo_name}"
        full_desc = f"• {base_desc}{star_note}".strip()
        if not full_desc.endswith("."):
            full_desc += "."
        if readme_summary and desc and readme_summary.lower() not in desc.lower():
            full_desc = f"{full_desc}\n• {readme_summary}"
            if not full_desc.endswith("."):
                full_desc += "."

        projects.append(
            ExtractedProjectItem(
                name=repo_name.replace("-", " ").replace("_", " ").title(),
                tech=", ".join(tech_list) or "GitHub Repository",
                desc=full_desc,
                url=repo_url,
                stars=stars,
                languages=repo_languages[:6],
                readme_summary=readme_summary,
            )
        )

    # Fetch recent public contribution activity if rate limit permits
    recent_events = 0
    push_events = 0
    pr_events = 0
    if rate_remaining is None or rate_remaining > 5:
        try:
            ev_resp = client.get(
                f"https://api.github.com/users/{resolved_login}/events/public?per_page=30",
                headers=gh_headers,
            )
            if ev_resp.status_code == 200 and isinstance(ev_resp.json(), list):
                events = ev_resp.json()
                recent_events = len(events)
                for ev in events:
                    if not isinstance(ev, dict):
                        continue
                    etype = str(ev.get("type") or "")
                    if etype == "PushEvent":
                        push_events += 1
                    elif etype in {"PullRequestEvent", "PullRequestReviewEvent"}:
                        pr_events += 1
                rate_remaining = _parse_rate_limit_remaining(ev_resp.headers) or rate_remaining
        except httpx.HTTPError:
            pass

    skills_before = len(raw_skill_tokens)
    skills = _merge_skills(skills, ats_engine._extract_canonical_skills(" ".join(raw_skill_tokens)) or raw_skill_tokens)
    for tok in raw_skill_tokens:
        if len(skills) < 20 and tok.lower() not in {s.lower() for s in skills}:
            skills.append(tok)
    dupes_removed += max(0, skills_before - len(skills))

    raw_bio = str(profile.get("bio") or "").strip()
    bio = _clean_markdown_inline(raw_bio) if raw_bio else None
    if bio:
        skills = _merge_skills(skills, ats_engine._extract_canonical_skills(bio))

    public_email = str(profile.get("email") or "").strip() or None

    discovered_links: dict[str, str] = {
        "github": f"https://github.com/{resolved_login}",
    }
    blog = str(profile.get("blog") or "").strip()
    if blog:
        try:
            discovered_links["website"] = validate_public_http_url(blog)
        except _UnsafeUrlError:
            pass

    sorted_top_langs = dict(sorted(aggregate_languages.items(), key=lambda kv: -kv[1])[:8])
    github_stats = GitHubContributionSummary(
        username=resolved_login,
        public_repos=int(profile.get("public_repos") or len(dedup_repos)),
        followers=int(profile.get("followers") or 0),
        recent_public_events=recent_events,
        push_events=push_events,
        pr_events=pr_events,
        top_languages=sorted_top_langs,
        rate_limit_remaining=rate_remaining,
    )

    items_found = len(projects) + len(skills)
    status_val = "extracted" if (projects or skills or profile.get("name")) else "partial"
    msg = (
        f"Extracted {len(projects)} repository project(s) and {len(skills)} technical skill(s) from GitHub @{resolved_login}"
        + (f" ({recent_events} recent public events)." if recent_events > 0 else ".")
        if status_val == "extracted"
        else f"Found GitHub profile '@{resolved_login}', but no public repositories or skills were listed."
    )

    return (
        ExtractedSourceStatus(
            url=safe_url,
            platform="github",
            status=status_val,
            message=msg,
            items_found=items_found,
        ),
        {
            "name": str(profile.get("name") or "").strip() or None,
            "username": resolved_login,
            "email": public_email,
            "location": str(profile.get("location") or "").strip() or None,
            "summary": bio,
            "skills": skills,
            "projects": projects,
            "discovered_links": discovered_links,
            "github_stats": github_stats,
        },
        dupes_removed,
    )


def _extract_linkedin_permitted(raw_url: str, client: httpx.Client) -> tuple[ExtractedSourceStatus, dict]:
    """
    Permitted-access-only LinkedIn inspector. Never bypasses auth walls, logins, or anti-bot protections.
    """
    try:
        safe_url = validate_public_http_url(raw_url)
    except _UnsafeUrlError as exc:
        return (
            ExtractedSourceStatus(
                url=raw_url,
                platform="linkedin",
                status="inaccessible",
                message=str(exc),
                items_found=0,
            ),
            {},
        )

    parsed = urlparse(safe_url)
    if "linkedin.com" not in (parsed.hostname or "").lower():
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="linkedin",
                status="inaccessible",
                message="Provided LinkedIn URL must use linkedin.com.",
                items_found=0,
            ),
            {},
        )

    try:
        resp = client.get(
            safe_url,
            headers={
                "User-Agent": _USER_AGENT,
                "Accept": "text/html,application/xhtml+xml",
            },
            follow_redirects=False,
        )
    except httpx.HTTPError as exc:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="linkedin",
                status="inaccessible",
                message=f"Could not connect to LinkedIn ({exc.__class__.__name__}).",
                items_found=0,
            ),
            {},
        )

    redirect_loc = str(resp.headers.get("location") or "").lower()
    if resp.status_code in (401, 403, 429, 999) or (
        300 <= resp.status_code < 400 and ("authwall" in redirect_loc or "login" in redirect_loc)
    ):
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="linkedin",
                status="permitted_only",
                message=(
                    "LinkedIn blocked unauthenticated access (auth wall / HTTP "
                    f"{resp.status_code}). Permitted access only is enforced; paste your "
                    "LinkedIn profile/About text below to extract skills and experience."
                ),
                items_found=0,
            ),
            {},
        )

    if resp.status_code >= 400:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="linkedin",
                status="inaccessible",
                message=f"LinkedIn profile unavailable (HTTP {resp.status_code}).",
                items_found=0,
            ),
            {},
        )

    soup = BeautifulSoup(resp.text or "", "html.parser")
    page_title = (soup.title.string if soup.title and soup.title.string else "").strip()
    if any(marker in page_title.lower() for marker in ("sign in", "log in", "security verification", "authwall")):
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="linkedin",
                status="permitted_only",
                message=(
                    "LinkedIn requires sign-in to view this profile. Paste your LinkedIn "
                    "About/Experience text below to extract details safely."
                ),
                items_found=0,
            ),
            {},
        )

    og_title = ""
    og_desc = ""
    meta_title = soup.find("meta", property="og:title")
    meta_desc = soup.find("meta", property="og:description") or soup.find("meta", attrs={"name": "description"})
    if meta_title and meta_title.get("content"):
        og_title = str(meta_title["content"]).strip()
    if meta_desc and meta_desc.get("content"):
        og_desc = str(meta_desc["content"]).strip()

    name_guess = og_title.split("-")[0].split("|")[0].strip() if og_title else None
    skills = ats_engine._extract_canonical_skills(f"{og_title} {og_desc}")
    items = (1 if name_guess else 0) + (1 if og_desc else 0) + len(skills)
    if items == 0:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="linkedin",
                status="permitted_only",
                message="LinkedIn did not expose public profile metadata without sign-in. Paste your profile text to extract.",
                items_found=0,
            ),
            {},
        )

    return (
        ExtractedSourceStatus(
            url=safe_url,
            platform="linkedin",
            status="partial",
            message="Extracted permitted public LinkedIn headline/metadata.",
            items_found=items,
        ),
        {
            "name": name_guess,
            "summary": og_desc or None,
            "skills": skills,
        },
    )


def _refine_text_with_gemini_or_heuristics(
    text_blob: str,
    use_ai: bool,
    settings: Settings | None = None,
) -> tuple[dict, bool]:
    """
    Convert public portfolio webpage or pasted profile text into structured resume sections.
    Uses Gemini when configured & enabled, falling back cleanly to deterministic NLP heuristics.
    """
    cleaned = ats_engine.clean_html_text(text_blob)
    if not cleaned:
        return {}, False

    skills_found = ats_engine._extract_canonical_skills(cleaned)
    email_match = _EMAIL_IN_TEXT_RE.search(cleaned)

    if use_ai and gemini_service.is_gemini_configured(settings):
        system = (
            "You extract structured resume details from public personal portfolio text or candidate-provided profile text. "
            "CRITICAL RULE: Extract ONLY facts explicitly stated in the source text. Do NOT invent employers, job titles, "
            "dates, degrees, or projects not present in the input."
        )
        prompt = (
            f"Source Text:\n{cleaned[:6500]}\n\n"
            "Return JSON with optional summary, concise skills list, experience entries (company, role, period, desc), "
            "project entries (name, tech, desc), and education entries (school, degree, year)."
        )
        try:
            parsed, _ = gemini_service._generate_structured_json(
                _GeminiExtractedStructuredPayload,
                system,
                prompt,
                settings,
            )
            combined_skills = _merge_skills(skills_found, parsed.skills)
            return (
                {
                    "email": email_match.group(0) if email_match else None,
                    "summary": parsed.summary.strip() if parsed.summary and parsed.summary.strip() else None,
                    "skills": combined_skills,
                    "experience": parsed.experience,
                    "projects": parsed.projects,
                    "education": parsed.education,
                },
                True,
            )
        except Exception as exc:
            logger.info("Portfolio AI refinement fell back to deterministic NLP: %s", exc.__class__.__name__)

    # Deterministic fallback extraction
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", cleaned) if len(s.strip()) > 25]
    summary_hint = " ".join(sentences[:2])[:450] if sentences else None
    return (
        {
            "email": email_match.group(0) if email_match else None,
            "summary": summary_hint,
            "skills": skills_found,
            "experience": [],
            "projects": [],
            "education": [],
        },
        False,
    )


def _extract_website(
    raw_url: str,
    platform: str,
    client: httpx.Client,
    use_ai: bool,
    settings: Settings | None = None,
) -> tuple[ExtractedSourceStatus, dict, bool]:
    try:
        safe_url = validate_public_http_url(raw_url)
    except _UnsafeUrlError as exc:
        return (
            ExtractedSourceStatus(
                url=raw_url,
                platform=platform,  # type: ignore[arg-type]
                status="inaccessible",
                message=str(exc),
                items_found=0,
            ),
            {},
            False,
        )

    try:
        resp = _http_get_with_retry(
            client,
            safe_url,
            headers={"User-Agent": _USER_AGENT, "Accept": "text/html,application/xhtml+xml"},
            follow_redirects=True,
        )
        _normalize_url_after_redirect(str(resp.url))
    except _UnsafeUrlError as exc:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform=platform,  # type: ignore[arg-type]
                status="inaccessible",
                message=str(exc),
                items_found=0,
            ),
            {},
            False,
        )
    except httpx.HTTPError as exc:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform=platform,  # type: ignore[arg-type]
                status="inaccessible",
                message=f"Could not fetch URL ({exc.__class__.__name__}).",
                items_found=0,
            ),
            {},
            False,
        )

    if resp.status_code >= 400:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform=platform,  # type: ignore[arg-type]
                status="inaccessible",
                message=f"Website returned HTTP {resp.status_code} (access denied or unavailable).",
                items_found=0,
            ),
            {},
            False,
        )

    content_type = (resp.headers.get("content-type") or "").lower()
    if "text/html" not in content_type and "application/xhtml" not in content_type:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform=platform,  # type: ignore[arg-type]
                status="inaccessible",
                message=f"Unsupported content type '{content_type or 'unknown'}'; expected HTML webpage.",
                items_found=0,
            ),
            {},
            False,
        )

    soup = BeautifulSoup(resp.text or "", "html.parser")

    # Inspect JSON-LD Person schema metadata before stripping <script> tags
    ld_name: str | None = None
    ld_headline: str | None = None
    ld_email: str | None = None
    for ld_script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        try:
            raw_ld = ld_script.string or ld_script.get_text() or ""
            parsed_ld = json.loads(raw_ld)
            nodes = parsed_ld if isinstance(parsed_ld, list) else (parsed_ld.get("@graph") if isinstance(parsed_ld, dict) and "@graph" in parsed_ld else [parsed_ld])
            for node in nodes:
                if isinstance(node, dict) and str(node.get("@type") or "").lower() == "person":
                    if node.get("name") and not ld_name:
                        ld_name = str(node["name"]).strip()
                    if node.get("jobTitle") and not ld_headline:
                        ld_headline = str(node["jobTitle"]).strip()
                    if node.get("email") and not ld_email:
                        ld_email = str(node["email"]).replace("mailto:", "").strip()
        except Exception:
            continue

    for noisy in soup(["script", "style", "noscript", "svg", "iframe", "template"]):
        noisy.decompose()

    title_text = (soup.title.string if soup.title and soup.title.string else "").strip()
    meta_desc = ""
    desc_tag = soup.find("meta", attrs={"name": "description"}) or soup.find("meta", property="og:description")
    if desc_tag and desc_tag.get("content"):
        meta_desc = str(desc_tag["content"]).strip()

    # Discover social/github links embedded on personal portfolio page
    discovered_links: dict[str, str] = {}
    for anchor in soup.find_all("a", href=True):
        href = str(anchor["href"]).strip()
        lower_href = href.lower()
        if "github.com/" in lower_href and "github" not in discovered_links:
            try:
                discovered_links["github"] = validate_public_http_url(href)
            except _UnsafeUrlError:
                pass
        elif "linkedin.com/in/" in lower_href and "linkedin" not in discovered_links:
            try:
                discovered_links["linkedin"] = validate_public_http_url(href)
            except _UnsafeUrlError:
                pass

    # Extract mailto if present
    mailto_email = None
    for anchor in soup.find_all("a", href=True):
        href = str(anchor["href"]).strip()
        if href.lower().startswith("mailto:"):
            candidate_email = href[7:].split("?")[0].strip()
            if "@" in candidate_email:
                mailto_email = candidate_email
                break

    headings_and_body = "\n".join(
        el.get_text(" ", strip=True)
        for el in soup.find_all(["h1", "h2", "h3", "p", "li"])
        if el.get_text(strip=True)
    )
    visible_text = re.sub(r"\s+", " ", f"{title_text}\n{meta_desc}\n{headings_and_body}").strip()

    if len(visible_text) < 60:
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform=platform,  # type: ignore[arg-type]
                status="partial",
                message="Minimal static HTML text detected (site may rely on client-side JS rendering).",
                items_found=0,
            ),
            {"email": mailto_email, "discovered_links": discovered_links},
            False,
        )

    refined, ai_used = _refine_text_with_gemini_or_heuristics(visible_text, use_ai, settings)
    if (mailto_email or ld_email) and not refined.get("email"):
        refined["email"] = mailto_email or ld_email
    if ld_headline and not refined.get("headline"):
        refined["headline"] = ld_headline
    refined["discovered_links"] = discovered_links

    generic_site_words = {
        "home", "welcome", "portfolio", "example", "domain", "website", "site",
        "app", "page", "untitled", "blog", "docs", "documentation", "login", "index",
    }
    name_guess = ld_name
    if not name_guess and title_text:
        head = re.split(r"\s*[|\-–—:]\s*", title_text)[0].strip()
        head_words = [w.lower().strip(".,!?") for w in head.split()]
        if 2 <= len(head_words) <= 4 and not any(w in generic_site_words for w in head_words):
            name_guess = head
    refined["name"] = name_guess

    items_count = (
        len(refined.get("skills") or [])
        + len(refined.get("projects") or [])
        + len(refined.get("experience") or [])
    )
    status_val = "extracted" if items_count > 0 else "partial"
    msg = (
        f"Parsed webpage metadata ({len(refined.get('skills') or [])} skill(s), "
        f"{len(refined.get('projects') or [])} project(s), {len(refined.get('experience') or [])} experience item(s))."
        if status_val == "extracted"
        else "Fetched public page metadata cleanly, though few structured resume items were detected."
    )
    return (
        ExtractedSourceStatus(
            url=safe_url,
            platform=platform,  # type: ignore[arg-type]
            status=status_val,
            message=msg,
            items_found=items_count,
        ),
        refined,
        ai_used,
    )


def extract_portfolio(
    req: PortfolioExtractRequest,
    http_client: httpx.Client | None = None,
    settings: Settings | None = None,
) -> PortfolioExtractResponse:
    """
    Extract resume skills, projects, and experience from GitHub, permitted LinkedIn metadata,
    personal portfolio/website URLs, and optional candidate-pasted profile text.
    """
    cfg = settings or get_settings()
    sources: list[ExtractedSourceStatus] = []
    warnings: list[str] = []
    errors: list[str] = []
    ai_refined = False
    duplicates_removed = 0

    merged_name: str | None = None
    merged_username: str | None = None
    merged_headline: str | None = None
    merged_email: str | None = None
    merged_location: str | None = None
    merged_summary: str | None = None
    merged_skills: list[str] = []
    merged_experience: list[ExtractedExperienceItem] = []
    merged_projects: list[ExtractedProjectItem] = []
    merged_education: list[ExtractedEducationItem] = []
    discovered_links: dict[str, str] = {}
    github_stats: GitHubContributionSummary | None = None

    def _absorb(payload: dict) -> None:
        nonlocal merged_name, merged_username, merged_headline, merged_email, merged_location
        nonlocal merged_summary, merged_skills, merged_projects, merged_experience, merged_education
        nonlocal duplicates_removed, github_stats
        if not payload:
            return
        if not merged_name and payload.get("name"):
            merged_name = payload["name"]
        if not merged_username and payload.get("username"):
            merged_username = payload["username"]
        if not merged_headline and payload.get("headline"):
            merged_headline = payload["headline"]
        if not merged_email and payload.get("email"):
            merged_email = payload["email"]
        if not merged_location and payload.get("location"):
            merged_location = payload["location"]
        if payload.get("summary") and (not merged_summary or len(payload["summary"]) > len(merged_summary)):
            merged_summary = payload["summary"]
        if payload.get("github_stats") and github_stats is None:
            github_stats = payload["github_stats"]
        if payload.get("skills"):
            before_cnt = len(merged_skills) + len(payload["skills"])
            merged_skills = _merge_skills(merged_skills, payload["skills"])
            duplicates_removed += max(0, before_cnt - len(merged_skills))
        if payload.get("projects"):
            before_p = len(merged_projects) + len(payload["projects"])
            merged_projects = _merge_projects(merged_projects, payload["projects"])
            duplicates_removed += max(0, before_p - len(merged_projects))
        for exp in payload.get("experience") or []:
            if exp not in merged_experience:
                merged_experience.append(exp)
        for edu in payload.get("education") or []:
            if edu not in merged_education:
                merged_education.append(edu)
        for k, v in (payload.get("discovered_links") or {}).items():
            discovered_links.setdefault(k, v)

    close_client = http_client is None
    client = http_client or httpx.Client(timeout=_HTTP_TIMEOUT)

    try:
        if req.github and req.github.strip():
            status_obj, payload, gh_dupes = _extract_github(req.github, client, cfg)
            duplicates_removed += gh_dupes
            sources.append(status_obj)
            _absorb(payload)
            if status_obj.status == "inaccessible":
                warnings.append(status_obj.message)
                errors.append(status_obj.message)

        if req.linkedin and req.linkedin.strip():
            status_obj, payload = _extract_linkedin_permitted(req.linkedin, client)
            sources.append(status_obj)
            _absorb(payload)
            if status_obj.status in {"permitted_only", "inaccessible"}:
                warnings.append(status_obj.message)
                if status_obj.status == "inaccessible":
                    errors.append(status_obj.message)

        seen_site_urls: set[str] = set()
        for platform, raw_link in (("portfolio", req.portfolio), ("website", req.website)):
            if raw_link and raw_link.strip():
                normalized_key = raw_link.strip().lower().rstrip("/")
                if normalized_key in seen_site_urls:
                    duplicates_removed += 1
                    continue
                seen_site_urls.add(normalized_key)
                status_obj, payload, used_ai = _extract_website(
                    raw_link, platform, client, req.use_ai_refinement, cfg
                )
                sources.append(status_obj)
                _absorb(payload)
                ai_refined = ai_refined or used_ai
                if status_obj.status == "inaccessible":
                    warnings.append(f"{platform.title()}: {status_obj.message}")
                    errors.append(f"{platform.title()}: {status_obj.message}")
                elif status_obj.status == "partial":
                    warnings.append(f"{platform.title()}: {status_obj.message}")

        # Auto-follow a GitHub profile discovered from a personal portfolio if none was supplied
        if not (req.github and req.github.strip()) and discovered_links.get("github"):
            status_obj, payload, gh_dupes = _extract_github(discovered_links["github"], client, cfg)
            duplicates_removed += gh_dupes
            sources.append(status_obj)
            _absorb(payload)

        if req.pasted_text and req.pasted_text.strip():
            refined, used_ai = _refine_text_with_gemini_or_heuristics(
                req.pasted_text, req.use_ai_refinement, cfg
            )
            _absorb(refined)
            ai_refined = ai_refined or used_ai
            items = (
                len(refined.get("skills") or [])
                + len(refined.get("experience") or [])
                + len(refined.get("projects") or [])
                + len(refined.get("education") or [])
            )
            sources.append(
                ExtractedSourceStatus(
                    url="pasted-text",
                    platform="pasted_text",
                    status="extracted" if items > 0 or refined.get("summary") else "partial",
                    message=f"Extracted {items} structured item(s) from pasted profile text.",
                    items_found=items,
                )
            )
    finally:
        if close_client:
            client.close()

    missing_fields: list[str] = []
    if not merged_name:
        missing_fields.append("full_name")
    if not merged_email:
        missing_fields.append("email")
    missing_fields.append("phone")  # Public profiles rarely expose personal phone numbers
    if not merged_education:
        missing_fields.append("education")
    if not merged_experience:
        missing_fields.append("experience")

    return PortfolioExtractResponse(
        sources=sources,
        extracted=ExtractedResumeDraft(
            name=merged_name,
            username=merged_username,
            headline=merged_headline,
            email=merged_email,
            location=merged_location,
            summary=merged_summary,
            skills=merged_skills,
            experience=merged_experience,
            projects=merged_projects,
            education=merged_education,
            achievements=[],
            discovered_links=discovered_links,
            github_stats=github_stats,
            missing_fields=missing_fields,
        ),
        ai_refined=ai_refined,
        warnings=warnings,
        errors=errors,
        duplicates_removed=duplicates_removed,
    )
