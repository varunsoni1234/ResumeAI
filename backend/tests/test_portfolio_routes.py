from unittest.mock import patch
import socket
import httpx
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.schemas.portfolio import PortfolioExtractRequest
from app.services.portfolio_extractor import extract_portfolio, validate_public_http_url


_TEST_CLAIMS = {
    "uid": "firebase-portfolio-user",
    "email": "portfolio@example.com",
    "name": "Portfolio Tester",
    "firebase": {"sign_in_provider": "password"},
}


def _auth_header() -> dict[str, str]:
    return {"Authorization": "Bearer valid-test-token"}


def _fake_public_dns(*_args, **_kwargs):
    return [(socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("93.184.216.34", 0))]


def test_portfolio_endpoint_auth_and_validation(client: TestClient) -> None:
    assert client.post("/api/v1/portfolio/extract", json={"github": "https://github.com/octocat"}).status_code == 401

    with patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS):
        empty_res = client.post("/api/v1/portfolio/extract", headers=_auth_header(), json={})
        assert empty_res.status_code == 422


def test_ssrf_url_validation_blocks_internal_targets() -> None:
    blocked = [
        "http://127.0.0.1:8000/secret",
        "http://localhost:8080",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "ftp://github.com/octocat",
        "https://user:pass@github.com/octocat",
    ]
    for bad_url in blocked:
        try:
            validate_public_http_url(bad_url)
            raise AssertionError(f"Expected _UnsafeUrlError for {bad_url}")
        except ValueError:
            pass

    with patch("app.services.portfolio_extractor.socket.getaddrinfo", side_effect=_fake_public_dns):
        assert validate_public_http_url("https://github.com/octocat") == "https://github.com/octocat"
        assert validate_public_http_url("example.dev") == "https://example.dev"


def test_github_and_portfolio_extraction_with_mock_http() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url == "https://api.github.com/users/devjane":
            return httpx.Response(
                200,
                json={
                    "login": "devjane",
                    "name": "Jane Developer",
                    "location": "Seattle, WA",
                    "bio": "Backend engineer working with Python, FastAPI, and PostgreSQL.",
                    "blog": "https://janedev.example.com",
                },
            )
        if "api.github.com/users/devjane/repos" in url:
            return httpx.Response(
                200,
                json=[
                    {
                        "name": "ml-ats-engine",
                        "fork": False,
                        "language": "Python",
                        "topics": ["fastapi", "scikit-learn", "docker"],
                        "description": "ATS resume parser built with FastAPI and Redis.",
                        "stargazers_count": 42,
                    },
                    {
                        "name": "cloud-infra",
                        "fork": False,
                        "language": "Terraform",
                        "topics": ["aws", "kubernetes"],
                        "description": "Reusable cloud infrastructure modules.",
                        "stargazers_count": 12,
                    },
                ],
            )
        if url == "https://janedev.example.com":
            return httpx.Response(
                200,
                headers={"content-type": "text/html; charset=utf-8"},
                text="""
                <html>
                  <head>
                    <title>Jane Developer | Software Portfolio</title>
                    <meta name="description" content="Senior developer building TypeScript, React, and AWS applications." />
                  </head>
                  <body>
                    <h1>Jane Developer</h1>
                    <p>Contact me at <a href="mailto:jane@example.com">jane@example.com</a>. Experience with Docker and CI/CD pipelines.</p>
                    <a href="https://github.com/devjane">GitHub</a>
                  </body>
                </html>
                """,
            )
        return httpx.Response(404)

    mock_http = httpx.Client(transport=httpx.MockTransport(handler))
    no_ai_settings = Settings(GEMINI_API_KEY="")

    with patch("app.services.portfolio_extractor.socket.getaddrinfo", side_effect=_fake_public_dns):
        res = extract_portfolio(
            PortfolioExtractRequest(
                github="https://github.com/devjane",
                portfolio="https://janedev.example.com",
                use_ai_refinement=False,
            ),
            http_client=mock_http,
            settings=no_ai_settings,
        )

    assert len(res.sources) == 2
    assert all(s.status == "extracted" for s in res.sources)
    assert res.extracted.name == "Jane Developer"
    assert res.extracted.email == "jane@example.com"
    assert res.extracted.location == "Seattle, WA"
    assert "Python" in res.extracted.skills
    assert "FastAPI" in res.extracted.skills
    assert "Docker" in res.extracted.skills
    assert len(res.extracted.projects) == 2
    assert res.extracted.projects[0].name == "Ml Ats Engine"


def test_inaccessible_urls_and_linkedin_permitted_only_handled_gracefully() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "linkedin.com" in url:
            return httpx.Response(999, text="Authwall")
        if "api.github.com/users/missinguser" in url:
            return httpx.Response(404, json={"message": "Not Found"})
        if "broken.example.com" in url:
            return httpx.Response(403, text="Forbidden")
        if "spa.example.com" in url:
            return httpx.Response(
                200,
                headers={"content-type": "text/html"},
                text="<html><head><title>App</title></head><body><div id='root'></div></body></html>",
            )
        return httpx.Response(500)

    mock_http = httpx.Client(transport=httpx.MockTransport(handler))
    no_ai_settings = Settings(GEMINI_API_KEY="")

    with patch("app.services.portfolio_extractor.socket.getaddrinfo", side_effect=_fake_public_dns):
        res = extract_portfolio(
            PortfolioExtractRequest(
                github="https://github.com/missinguser",
                linkedin="https://linkedin.com/in/restricted-user",
                portfolio="https://broken.example.com",
                website="https://spa.example.com",
                pasted_text="Senior Product Manager experienced with Agile, Scrum, OKRs, SQL, and Roadmapping.",
                use_ai_refinement=False,
            ),
            http_client=mock_http,
            settings=no_ai_settings,
        )

    by_platform = {s.platform: s for s in res.sources}
    assert by_platform["github"].status == "inaccessible"
    assert by_platform["linkedin"].status == "permitted_only"
    assert by_platform["portfolio"].status == "inaccessible"
    assert by_platform["website"].status == "partial"
    assert by_platform["pasted_text"].status == "extracted"
    assert "Agile" in res.extracted.skills
    assert "SQL" in res.extracted.skills
    assert len(res.warnings) >= 3


def test_portfolio_route_api_contract(client: TestClient) -> None:
    no_ai_settings = Settings(GEMINI_API_KEY="")
    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.gemini_service.get_settings", return_value=no_ai_settings),
    ):
        res = client.post(
            "/api/v1/portfolio/extract",
            headers=_auth_header(),
            json={
                "pasted_text": "Data Analyst skilled in Python, SQL, Tableau, and Power BI. Email: analyst@example.com",
                "use_ai_refinement": False,
            },
        )

    assert res.status_code == 200
    body = res.json()
    assert body["extracted"]["email"] == "analyst@example.com"
    assert "Python" in body["extracted"]["skills"]
    assert "Tableau" in body["extracted"]["skills"]


def test_nat64_ipv6_ssrf_and_generic_title_and_skill_alias_dedup() -> None:
    from app.services.portfolio_extractor import _merge_skills

    # NAT64 embedding public IPv4 is allowed; NAT64 embedding 127.0.0.1 must be blocked
    nat64_public = [(socket.AF_INET6, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("64:ff9b::4ba:9dc0", 443, 0, 0))]
    with patch("app.services.portfolio_extractor.socket.getaddrinfo", return_value=nat64_public):
        assert validate_public_http_url("https://github.com/octocat") == "https://github.com/octocat"

    nat64_loopback = [(socket.AF_INET6, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("64:ff9b::7f00:1", 443, 0, 0))]
    with patch("app.services.portfolio_extractor.socket.getaddrinfo", return_value=nat64_loopback):
        try:
            validate_public_http_url("https://example.com")
            raise AssertionError("Expected NAT64 loopback IP to be rejected")
        except ValueError:
            pass

    # Generic site titles must not become candidate name; canonical skill aliases deduplicate
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={"content-type": "text/html"},
            text="<html><head><title>Example Domain</title></head><body><p>Public domain placeholder text.</p></body></html>",
        )

    mock_http = httpx.Client(transport=httpx.MockTransport(handler))
    no_ai_settings = Settings(GEMINI_API_KEY="")
    with patch("app.services.portfolio_extractor.socket.getaddrinfo", side_effect=_fake_public_dns):
        res = extract_portfolio(
            PortfolioExtractRequest(website="https://example.com", use_ai_refinement=False),
            http_client=mock_http,
            settings=no_ai_settings,
        )
    assert res.extracted.name is None

    deduped = _merge_skills(["Apache Spark", "PostgreSQL"], ["Spark", "postgres", "FastAPI"])
    assert deduped == ["Apache Spark", "PostgreSQL", "FastAPI"]


def test_github_languages_readme_contributions_retry_and_rate_limit() -> None:
    import base64

    calls: dict[str, int] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        calls[url] = calls.get(url, 0) + 1
        if url == "https://api.github.com/users/richdev":
            # First call simulates transient 503 to verify retry behavior
            if calls[url] == 1:
                return httpx.Response(503, text="Upstream busy")
            return httpx.Response(
                200,
                headers={"x-ratelimit-remaining": "55"},
                json={
                    "login": "richdev",
                    "name": "Richa Patel",
                    "email": "richa@opensource.dev",
                    "location": "Ahmedabad, India",
                    "bio": "ML Engineer specializing in PyTorch and NLP.",
                    "public_repos": 18,
                    "followers": 120,
                },
            )
        if "api.github.com/users/richdev/repos" in url:
            return httpx.Response(
                200,
                json=[
                    {
                        "name": "ats-core",
                        "html_url": "https://github.com/richdev/ats-core",
                        "fork": False,
                        "language": "Python",
                        "topics": ["nlp", "scikit-learn"],
                        "description": "Independent Python ATS analyzer.",
                        "stargazers_count": 30,
                    }
                ],
            )
        if url == "https://api.github.com/repos/richdev/ats-core/languages":
            return httpx.Response(200, json={"Python": 42000, "TypeScript": 15000})
        if url == "https://api.github.com/repos/richdev/ats-core/readme":
            md = "# ATS Core\n\n![badge](img.png)\n\nBuilt semantic ranking pipeline using scikit-learn and Docker containers for cloud deployments.\n"
            return httpx.Response(200, json={"content": base64.b64encode(md.encode("utf-8")).decode("ascii")})
        if "api.github.com/users/richdev/events/public" in url:
            return httpx.Response(
                200,
                json=[
                    {"type": "PushEvent"},
                    {"type": "PullRequestEvent"},
                    {"type": "PushEvent"},
                ],
            )
        if url == "https://api.github.com/users/ratelimited":
            return httpx.Response(403, headers={"x-ratelimit-remaining": "0", "x-ratelimit-reset": "9999999999"})
        return httpx.Response(404)

    mock_http = httpx.Client(transport=httpx.MockTransport(handler))
    no_ai_settings = Settings(GEMINI_API_KEY="")

    with patch("app.services.portfolio_extractor.socket.getaddrinfo", side_effect=_fake_public_dns):
        res = extract_portfolio(
            PortfolioExtractRequest(github="https://github.com/richdev", use_ai_refinement=False),
            http_client=mock_http,
            settings=no_ai_settings,
        )
        limited = extract_portfolio(
            PortfolioExtractRequest(github="https://github.com/ratelimited", use_ai_refinement=False),
            http_client=mock_http,
            settings=no_ai_settings,
        )

    assert res.extracted.name == "Richa Patel"
    assert res.extracted.email == "richa@opensource.dev"
    assert res.extracted.github_stats is not None
    assert res.extracted.github_stats.push_events == 2
    assert res.extracted.github_stats.pr_events == 1
    assert "TypeScript" in res.extracted.github_stats.top_languages
    assert "Docker" in res.extracted.skills
    assert "scikit-learn" in res.extracted.projects[0].readme_summary

    assert limited.sources[0].status == "inaccessible"
    assert len(limited.errors) == 1
    assert "rate limit" in limited.errors[0].lower()
