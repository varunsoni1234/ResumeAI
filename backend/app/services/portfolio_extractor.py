from __future__ import annotations

import ipaddress
import logging
import re
import socket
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
    PortfolioExtractRequest,
    PortfolioExtractResponse,
)
from app.services import ats_engine, gemini_service

logger = logging.getLogger(__name__)

_HTTP_TIMEOUT = httpx.Timeout(10.0, connect=5.0)
_USER_AGENT = "ResumeAI-PortfolioExtractor/1.0 (+public-profile-reader)"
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
    try:
        infos = socket.getaddrinfo(host, port)
    except socket.gaierror as exc:
        raise _UnsafeUrlError(f"Could not resolve hostname: {host}") from exc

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


def _extract_github(raw_url: str, client: httpx.Client) -> tuple[ExtractedSourceStatus, dict]:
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
        )

    username = segments[0]
    gh_headers = {
        "User-Agent": _USER_AGENT,
        "Accept": "application/vnd.github+json",
    }

    try:
        user_resp = client.get(f"https://api.github.com/users/{username}", headers=gh_headers)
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
        )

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
        )
    if user_resp.status_code in (403, 429):
        return (
            ExtractedSourceStatus(
                url=safe_url,
                platform="github",
                status="inaccessible",
                message="GitHub API rate limit or access restriction encountered; try again shortly.",
                items_found=0,
            ),
            {},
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
        )

    profile = user_resp.json()
    skills: list[str] = []
    projects: list[ExtractedProjectItem] = []

    try:
        repos_resp = client.get(
            f"https://api.github.com/users/{username}/repos?sort=updated&per_page=15&type=owner",
            headers=gh_headers,
        )
        repos = repos_resp.json() if repos_resp.status_code == 200 and isinstance(repos_resp.json(), list) else []
    except httpx.HTTPError:
        repos = []

    non_fork_repos = [r for r in repos if isinstance(r, dict) and not r.get("fork")]
    candidate_repos = non_fork_repos or [r for r in repos if isinstance(r, dict)]

    # If a specific repo path was provided, prioritize that repo at top
    if len(segments) >= 2:
        target_repo_name = segments[1].lower()
        candidate_repos.sort(
            key=lambda r: (0 if str(r.get("name", "")).lower() == target_repo_name else 1, -(r.get("stargazers_count") or 0))
        )
    else:
        candidate_repos.sort(key=lambda r: -(r.get("stargazers_count") or 0))

    raw_skill_tokens: list[str] = []
    for repo in candidate_repos[:6]:
        repo_name = str(repo.get("name") or "").strip()
        if not repo_name:
            continue
        lang = str(repo.get("language") or "").strip()
        topics = [str(t).strip() for t in (repo.get("topics") or []) if str(t).strip()]
        desc = str(repo.get("description") or "").strip()
        stars = int(repo.get("stargazers_count") or 0)

        if lang:
            raw_skill_tokens.append(lang)
        raw_skill_tokens.extend(topics[:6])
        if desc:
            raw_skill_tokens.extend(ats_engine._extract_canonical_skills(desc))

        tech_list: list[str] = []
        for item in ([lang] if lang else []) + topics[:4]:
            if item and item not in tech_list:
                tech_list.append(item)

        star_note = f" ({stars}★ on GitHub)" if stars > 0 else ""
        full_desc = f"• {desc or f'Public open-source repository for {repo_name}'}{star_note}".strip()
        if not full_desc.endswith("."):
            full_desc += "."

        projects.append(
            ExtractedProjectItem(
                name=repo_name.replace("-", " ").replace("_", " ").title(),
                tech=", ".join(tech_list) or "GitHub Repository",
                desc=full_desc,
            )
        )

    skills = _merge_skills(skills, ats_engine._extract_canonical_skills(" ".join(raw_skill_tokens)) or raw_skill_tokens)
    for tok in raw_skill_tokens:
        if len(skills) < 16 and tok.lower() not in {s.lower() for s in skills}:
            skills.append(tok)

    bio = str(profile.get("bio") or "").strip() or None
    if bio:
        skills = _merge_skills(skills, ats_engine._extract_canonical_skills(bio))

    discovered_links: dict[str, str] = {}
    blog = str(profile.get("blog") or "").strip()
    if blog:
        try:
            discovered_links["website"] = validate_public_http_url(blog)
        except _UnsafeUrlError:
            pass

    items_found = len(projects) + len(skills)
    status_val = "extracted" if (projects or skills or profile.get("name")) else "partial"
    msg = (
        f"Extracted {len(projects)} repository project(s) and {len(skills)} technical skill(s) from GitHub @{username}."
        if status_val == "extracted"
        else f"Found GitHub profile '@{username}', but no public repositories or skills were listed."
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
            "location": str(profile.get("location") or "").strip() or None,
            "summary": bio,
            "skills": skills,
            "projects": projects,
            "discovered_links": discovered_links,
        },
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
        resp = client.get(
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
    if mailto_email and not refined.get("email"):
        refined["email"] = mailto_email
    refined["discovered_links"] = discovered_links

    generic_site_words = {
        "home", "welcome", "portfolio", "example", "domain", "website", "site",
        "app", "page", "untitled", "blog", "docs", "documentation", "login", "index",
    }
    name_guess = None
    if title_text:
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
    ai_refined = False

    merged_name: str | None = None
    merged_email: str | None = None
    merged_location: str | None = None
    merged_summary: str | None = None
    merged_skills: list[str] = []
    merged_experience: list[ExtractedExperienceItem] = []
    merged_projects: list[ExtractedProjectItem] = []
    merged_education: list[ExtractedEducationItem] = []
    discovered_links: dict[str, str] = {}

    def _absorb(payload: dict) -> None:
        nonlocal merged_name, merged_email, merged_location, merged_summary, merged_skills
        nonlocal merged_projects, merged_experience, merged_education
        if not payload:
            return
        if not merged_name and payload.get("name"):
            merged_name = payload["name"]
        if not merged_email and payload.get("email"):
            merged_email = payload["email"]
        if not merged_location and payload.get("location"):
            merged_location = payload["location"]
        if payload.get("summary") and (not merged_summary or len(payload["summary"]) > len(merged_summary)):
            merged_summary = payload["summary"]
        if payload.get("skills"):
            merged_skills = _merge_skills(merged_skills, payload["skills"])
        if payload.get("projects"):
            merged_projects = _merge_projects(merged_projects, payload["projects"])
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
            status_obj, payload = _extract_github(req.github, client)
            sources.append(status_obj)
            _absorb(payload)
            if status_obj.status == "inaccessible":
                warnings.append(status_obj.message)

        if req.linkedin and req.linkedin.strip():
            status_obj, payload = _extract_linkedin_permitted(req.linkedin, client)
            sources.append(status_obj)
            _absorb(payload)
            if status_obj.status in {"permitted_only", "inaccessible"}:
                warnings.append(status_obj.message)

        seen_site_urls: set[str] = set()
        for platform, raw_link in (("portfolio", req.portfolio), ("website", req.website)):
            if raw_link and raw_link.strip():
                normalized_key = raw_link.strip().lower().rstrip("/")
                if normalized_key in seen_site_urls:
                    continue
                seen_site_urls.add(normalized_key)
                status_obj, payload, used_ai = _extract_website(
                    raw_link, platform, client, req.use_ai_refinement, cfg
                )
                sources.append(status_obj)
                _absorb(payload)
                ai_refined = ai_refined or used_ai
                if status_obj.status in {"inaccessible", "partial"}:
                    warnings.append(f"{platform.title()}: {status_obj.message}")

        # Auto-follow a GitHub profile discovered from a personal portfolio if none was supplied
        if not (req.github and req.github.strip()) and discovered_links.get("github"):
            status_obj, payload = _extract_github(discovered_links["github"], client)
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

    return PortfolioExtractResponse(
        sources=sources,
        extracted=ExtractedResumeDraft(
            name=merged_name,
            email=merged_email,
            location=merged_location,
            summary=merged_summary,
            skills=merged_skills,
            experience=merged_experience,
            projects=merged_projects,
            education=merged_education,
            discovered_links=discovered_links,
        ),
        ai_refined=ai_refined,
        warnings=warnings,
    )
