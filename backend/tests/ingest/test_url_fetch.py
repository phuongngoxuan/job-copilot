"""T-012: fetching a user-supplied URL must never reach internal addresses (SSRF).

No test touches the network: DNS goes through a fake resolver and HTTP through
httpx.MockTransport, so every request the code makes is visible to the test.
"""

import ipaddress
from collections.abc import Callable

import httpx
import pytest

from app.ingest.url_fetch import (
    MAX_BODY_BYTES,
    MAX_REDIRECTS,
    BlockedUrlError,
    FetchError,
    IpAddress,
    Resolver,
    fetch_url_text,
)

PUBLIC_IP = "93.184.216.34"

JD_HTML = """<!doctype html>
<html><head><meta charset="utf-8"><title>Senior Python Developer</title></head>
<body>
<nav><a href="/">Trang chủ</a> | <a href="/jobs">Việc làm</a> | <a href="/login">Đăng nhập</a></nav>
<article>
<h1>Senior Python Developer (FastAPI, AI)</h1>
<p>Công ty ABC tại Hà Nội tuyển Senior Python Developer làm việc với FastAPI, PostgreSQL và
các mô hình ngôn ngữ lớn. Bạn sẽ thiết kế API, xây dựng pipeline RAG và tối ưu chi phí gọi LLM.</p>
<h2>Yêu cầu</h2>
<ul>
<li>Tối thiểu 4 năm kinh nghiệm Python, thành thạo asyncio và SQLAlchemy 2.0.</li>
<li>Có kinh nghiệm với Docker, CI/CD và viết test tự động bằng pytest.</li>
<li>Tiếng Anh đọc hiểu tài liệu kỹ thuật tốt.</li>
</ul>
<h2>Quyền lợi</h2>
<p>Lương 40 - 60 triệu, làm việc hybrid 3 ngày tại văn phòng, 15 ngày phép mỗi năm.</p>
</article>
<footer>© 2026 Trang tuyển dụng mẫu. Liên hệ: hr@example.com</footer>
</body></html>
"""


def fake_resolver(table: dict[str, list[str]]) -> Resolver:
    async def resolve(host: str, port: int) -> list[IpAddress]:
        if host not in table:
            raise AssertionError(f"unexpected DNS lookup for {host!r}")
        return [ipaddress.ip_address(ip) for ip in table[host]]

    return resolve


def recording_transport(
    handler: Callable[[httpx.Request], httpx.Response],
) -> tuple[httpx.MockTransport, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def wrapped(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    return httpx.MockTransport(wrapped), seen


def html_response(body: str | bytes = JD_HTML, status: int = 200) -> httpx.Response:
    content = body.encode() if isinstance(body, str) else body
    return httpx.Response(status, headers={"content-type": "text/html; charset=utf-8"}, content=content)


def never_called(request: httpx.Request) -> httpx.Response:
    raise AssertionError(f"no HTTP request should be sent, got {request.url}")


# --- Acceptance: blocked targets ---------------------------------------------------------


@pytest.mark.parametrize(
    "url",
    [
        "http://127.0.0.1",
        "http://127.0.0.1:8000/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.1",
        "http://192.168.1.1/",
        "http://172.16.0.5/",
        "http://100.64.0.1/",  # carrier-grade NAT, not private but also not public
        "http://0.0.0.0/",
        "http://[::1]/",
        "http://[fe80::1]/",
        "http://[::ffff:127.0.0.1]/",  # IPv4-mapped IPv6 wrapping loopback
        "http://[64:ff9b::a00:1]/",  # NAT64 → 10.0.0.1; Python calls this range global
        "http://[::7f00:1]/",  # deprecated IPv4-compatible → 127.0.0.1
        "http://[fec0::1]/",  # deprecated site-local
    ],
)
async def test_blocks_internal_ip_literals_without_sending_request(url: str) -> None:
    transport, seen = recording_transport(never_called)

    with pytest.raises(BlockedUrlError):
        await fetch_url_text(url, transport=transport, resolver=fake_resolver({}))

    assert seen == []


@pytest.mark.parametrize(
    "url",
    ["file:///etc/passwd", "ftp://example.com/jd.txt", "gopher://example.com/", "javascript:alert(1)"],
)
async def test_blocks_non_http_schemes(url: str) -> None:
    transport, seen = recording_transport(never_called)

    with pytest.raises(BlockedUrlError):
        await fetch_url_text(url, transport=transport, resolver=fake_resolver({}))

    assert seen == []


async def test_blocks_hostname_that_resolves_to_internal_ip() -> None:
    transport, seen = recording_transport(never_called)
    resolver = fake_resolver({"metadata.internal.example": ["169.254.169.254"]})

    with pytest.raises(BlockedUrlError):
        await fetch_url_text("http://metadata.internal.example/", transport=transport, resolver=resolver)

    assert seen == []


async def test_blocks_hostname_when_any_resolved_ip_is_internal() -> None:
    # An attacker controlling DNS can return [public, private]; trying the public one first
    # would still leave the private one reachable on a retry, so any internal answer blocks.
    transport, seen = recording_transport(never_called)
    resolver = fake_resolver({"mixed.example": [PUBLIC_IP, "10.1.2.3"]})

    with pytest.raises(BlockedUrlError):
        await fetch_url_text("https://mixed.example/job", transport=transport, resolver=resolver)

    assert seen == []


@pytest.mark.parametrize(
    "location",
    ["http://10.0.0.1/", "http://127.0.0.1:5432/", "http://169.254.169.254/latest/", "http://evil.example/"],
)
async def test_blocks_redirect_to_internal_address(location: str) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["host"] == "jobs.example.com"
        return httpx.Response(302, headers={"location": location})

    transport, seen = recording_transport(handler)
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP], "evil.example": ["192.168.0.10"]})

    with pytest.raises(BlockedUrlError):
        await fetch_url_text("https://jobs.example.com/job/1", transport=transport, resolver=resolver)

    # Only the first (public) hop was ever requested.
    assert len(seen) == 1


async def test_blocks_url_with_credentials() -> None:
    transport, seen = recording_transport(never_called)

    with pytest.raises(BlockedUrlError):
        await fetch_url_text(
            "http://user:pass@jobs.example.com/", transport=transport, resolver=fake_resolver({})
        )

    assert seen == []


# --- Acceptance: extracting text from sample HTML ----------------------------------------


async def test_extracts_main_text_from_html() -> None:
    transport, _ = recording_transport(lambda request: html_response())
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    text = await fetch_url_text("https://jobs.example.com/job/1", transport=transport, resolver=resolver)

    assert "Senior Python Developer" in text
    assert "Tối thiểu 4 năm kinh nghiệm Python" in text
    assert "Lương 40 - 60 triệu" in text
    # Boilerplate (nav/footer) is dropped by trafilatura.
    assert "Đăng nhập" not in text
    assert "hr@example.com" not in text


async def test_connects_to_the_checked_ip_not_a_fresh_dns_lookup() -> None:
    # DNS rebinding: if httpx resolved the host again it could get a different (internal) IP
    # than the one we validated. The request must go to the validated IP, with the original
    # Host header so virtual hosting still works.
    transport, seen = recording_transport(lambda request: html_response())
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    await fetch_url_text("https://jobs.example.com:8443/job/1?x=2", transport=transport, resolver=resolver)

    request = seen[0]
    assert request.url.host == PUBLIC_IP
    assert request.url.port == 8443
    assert request.url.raw_path == b"/job/1?x=2"
    assert request.headers["host"] == "jobs.example.com:8443"
    assert request.extensions["sni_hostname"] == "jobs.example.com"
    # Uncompressed only, so the 2 MB cap is not dodged by a gzip bomb.
    assert request.headers["accept-encoding"] == "identity"


async def test_allows_public_ipv6_and_nat64_of_public_ipv4() -> None:
    transport, seen = recording_transport(lambda request: html_response())
    resolver = fake_resolver({"v6.example": ["2606:4700::1111", "64:ff9b::5db8:d822"]})

    text = await fetch_url_text("https://v6.example/job", transport=transport, resolver=resolver)

    assert "Senior Python Developer" in text
    assert seen[0].url.host == "2606:4700::1111"


async def test_follows_relative_redirect_on_public_host() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/old":
            return httpx.Response(301, headers={"location": "/new"})
        return html_response()

    transport, seen = recording_transport(handler)
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    text = await fetch_url_text("https://jobs.example.com/old", transport=transport, resolver=resolver)

    assert "Senior Python Developer" in text
    assert [r.url.path for r in seen] == ["/old", "/new"]
    assert seen[1].headers["host"] == "jobs.example.com"


async def test_too_many_redirects_fails() -> None:
    counter = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        counter["n"] += 1
        return httpx.Response(302, headers={"location": f"/hop{counter['n']}"})

    transport, seen = recording_transport(handler)
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    with pytest.raises(FetchError):
        await fetch_url_text("https://jobs.example.com/start", transport=transport, resolver=resolver)

    assert len(seen) == MAX_REDIRECTS + 1


async def test_body_larger_than_limit_fails() -> None:
    big = b"<html><body>" + b"a" * (MAX_BODY_BYTES + 1) + b"</body></html>"
    transport, _ = recording_transport(lambda request: html_response(big))
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    with pytest.raises(FetchError) as exc_info:
        await fetch_url_text("https://jobs.example.com/", transport=transport, resolver=resolver)

    assert not isinstance(exc_info.value, BlockedUrlError)


@pytest.mark.parametrize("status", [401, 403])
async def test_login_required_asks_user_to_paste(status: int) -> None:
    transport, _ = recording_transport(lambda request: html_response("<html>Please sign in</html>", status))
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    with pytest.raises(FetchError, match="Hãy dán nội dung JD"):
        await fetch_url_text("https://jobs.example.com/", transport=transport, resolver=resolver)


async def test_page_without_main_text_asks_user_to_paste() -> None:
    # Typical of JS-rendered or login-walled pages: a 200 with an almost empty body.
    shell = '<html><body><div id="root"></div><script>app()</script></body></html>'
    transport, _ = recording_transport(lambda request: html_response(shell))
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    with pytest.raises(FetchError, match="Hãy dán nội dung JD"):
        await fetch_url_text("https://jobs.example.com/", transport=transport, resolver=resolver)


async def test_non_html_content_type_fails() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-type": "application/pdf"}, content=b"%PDF-1.7")

    transport, _ = recording_transport(handler)
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    with pytest.raises(FetchError, match="Hãy dán nội dung JD"):
        await fetch_url_text("https://jobs.example.com/jd.pdf", transport=transport, resolver=resolver)


async def test_network_error_becomes_fetch_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("timed out", request=request)

    transport, _ = recording_transport(handler)
    resolver = fake_resolver({"jobs.example.com": [PUBLIC_IP]})

    with pytest.raises(FetchError, match="Hãy dán nội dung JD"):
        await fetch_url_text("https://jobs.example.com/", transport=transport, resolver=resolver)


async def test_dns_failure_becomes_fetch_error() -> None:
    async def failing_resolver(host: str, port: int) -> list[IpAddress]:
        raise OSError("Name or service not known")

    transport, seen = recording_transport(never_called)

    with pytest.raises(FetchError):
        await fetch_url_text("https://nope.example/", transport=transport, resolver=failing_resolver)

    assert seen == []
