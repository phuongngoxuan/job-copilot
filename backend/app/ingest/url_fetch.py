"""Fetch a user-supplied URL and return the page's main text — without becoming an SSRF hole.

The server fetches whatever URL the user pastes, so a URL like http://169.254.169.254/ (cloud
metadata) or http://127.0.0.1:5432/ would make *our* server talk to internal services. Rules:

- only http/https, no credentials in the URL;
- every hop (the first URL and every redirect target) is resolved and EVERY resolved IP must be
  public — one internal answer blocks the whole host;
- the request is sent to the IP we just checked (Host header + TLS SNI keep the original name),
  so a second DNS lookup inside httpx cannot be rebound to an internal IP (DNS rebinding);
- redirects are followed by hand (max 3) so each target goes through the same check
  (known, accepted: a redirect to another hostname on the SAME IP may reuse the pooled TLS
  connection verified for the first name — same public IP, so not an SSRF path);
- body is streamed and capped at 2 MB (after decompression) so a huge/zip-bomb page can't
  exhaust memory.
"""

import asyncio
import ipaddress
import logging
import socket
from collections.abc import Awaitable, Callable

import httpx
import trafilatura

logger = logging.getLogger(__name__)

IpAddress = ipaddress.IPv4Address | ipaddress.IPv6Address
# Injected in tests so no test depends on real DNS.
Resolver = Callable[[str, int], Awaitable[list[IpAddress]]]

TIMEOUT_SECONDS = 10.0
# Per-operation timeouts don't stop a server that drips one byte every 9 s; this bounds the
# whole fetch (all hops + body) instead.
TOTAL_TIMEOUT_SECONDS = 30.0
MAX_REDIRECTS = 3
MAX_BODY_BYTES = 2 * 1024 * 1024
# Below this, what trafilatura found is a login wall / JS shell, not a JD.
MIN_TEXT_CHARS = 200

ALLOWED_SCHEMES = frozenset({"http", "https"})
HTML_CONTENT_TYPES = frozenset({"text/html", "application/xhtml+xml"})
REDIRECT_STATUSES = frozenset({301, 302, 303, 307, 308})
NAT64_NETWORK = ipaddress.IPv6Network("64:ff9b::/96")
IPV4_COMPATIBLE_NETWORK = ipaddress.IPv6Network("::/96")
USER_AGENT = "Mozilla/5.0 (compatible; JobCopilot/0.1)"

PASTE_HINT = "Hãy dán nội dung JD"


class FetchError(Exception):
    """The page could not be turned into JD text. The message is shown to the user as-is."""


class BlockedUrlError(FetchError):
    """The URL (or a redirect) points somewhere the server must never connect to."""


async def resolve_host(host: str, port: int) -> list[IpAddress]:
    loop = asyncio.get_running_loop()
    infos = await loop.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    # IPv6 link-local answers can carry a zone ("fe80::1%eth0"); ip_address() rejects the zone.
    return [ipaddress.ip_address(str(info[4][0]).split("%", 1)[0]) for info in infos]


def _embedded_ipv4(ip: ipaddress.IPv6Address) -> ipaddress.IPv4Address | None:
    if ip.ipv4_mapped is not None:
        return ip.ipv4_mapped
    # NAT64 (64:ff9b::a00:1 → 10.0.0.1 via the gateway) and deprecated IPv4-compatible
    # (::7f00:1) — Python reports both ranges as global, so unwrap them ourselves.
    if ip in NAT64_NETWORK or ip in IPV4_COMPATIBLE_NETWORK:
        return ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
    return None


def _is_public(ip: IpAddress) -> bool:
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.is_site_local:  # fec0::/10, deprecated but still "global" to Python
            return False
        # "::ffff:127.0.0.1" is loopback in disguise; judge the IPv4 address it wraps.
        embedded = _embedded_ipv4(ip)
        if embedded is not None:
            ip = embedded
    # is_global is False for private, loopback, link-local (incl. 169.254.169.254), reserved,
    # unspecified and 100.64/10 — an allow-list of "public", safer than listing bad ranges.
    return ip.is_global and not ip.is_multicast


def _check_url_shape(url: httpx.URL) -> None:
    if url.scheme not in ALLOWED_SCHEMES:
        raise BlockedUrlError(f"Chỉ hỗ trợ link http/https. {PASTE_HINT}.")
    if url.userinfo:
        raise BlockedUrlError(f"Link chứa tài khoản/mật khẩu, không được phép. {PASTE_HINT}.")
    if not url.raw_host:
        raise BlockedUrlError(f"Link không có tên miền. {PASTE_HINT}.")


async def _resolve_public_ip(url: httpx.URL, resolver: Resolver) -> IpAddress:
    host = url.raw_host.decode("ascii")
    try:
        literal: IpAddress | None = ipaddress.ip_address(host)
    except ValueError:
        literal = None

    if literal is not None:
        ips = [literal]
    else:
        port = url.port or (443 if url.scheme == "https" else 80)
        try:
            ips = await resolver(host, port)
        except OSError as exc:
            raise FetchError(f"Không tìm thấy tên miền {host}. {PASTE_HINT}.") from exc
        if not ips:
            raise FetchError(f"Không tìm thấy tên miền {host}. {PASTE_HINT}.")

    blocked = [ip for ip in ips if not _is_public(ip)]
    if blocked:
        logger.warning("Blocked URL fetch: host %s resolves to non-public %s", host, blocked)
        raise BlockedUrlError(f"Link trỏ tới địa chỉ nội bộ, không được phép. {PASTE_HINT}.")
    return ips[0]


def _pinned_request(client: httpx.AsyncClient, url: httpx.URL, ip: IpAddress) -> httpx.Request:
    host = url.raw_host.decode("ascii")
    return client.build_request(
        "GET",
        url.copy_with(host=str(ip)),
        # Original name for virtual hosting and for TLS: certificate is still verified
        # against the real hostname, so pinning the IP does not weaken HTTPS.
        headers={"Host": url.netloc.decode("ascii")},
        extensions={"sni_hostname": host},
    )


async def _read_capped(response: httpx.Response) -> bytes:
    declared = response.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > MAX_BODY_BYTES:
        raise FetchError(f"Trang quá lớn (> 2 MB). {PASTE_HINT}.")
    chunks: list[bytes] = []
    total = 0
    async for chunk in response.aiter_bytes():
        total += len(chunk)
        if total > MAX_BODY_BYTES:
            raise FetchError(f"Trang quá lớn (> 2 MB). {PASTE_HINT}.")
        chunks.append(chunk)
    return b"".join(chunks)


async def _download(url: httpx.URL, client: httpx.AsyncClient, resolver: Resolver) -> tuple[bytes, str]:
    """Returns (body, mime type) of the final page after following safe redirects."""
    for hop in range(MAX_REDIRECTS + 1):
        _check_url_shape(url)
        ip = await _resolve_public_ip(url, resolver)
        response = await client.send(_pinned_request(client, url, ip), stream=True)
        try:
            if response.status_code in REDIRECT_STATUSES:
                location = response.headers.get("location")
                if not location:
                    raise FetchError(f"Trang chuyển hướng không hợp lệ. {PASTE_HINT}.")
                if hop == MAX_REDIRECTS:
                    raise FetchError(f"Trang chuyển hướng quá nhiều lần. {PASTE_HINT}.")
                # Join against the original (unpinned) URL so a relative Location keeps the
                # hostname, and the next hop is re-resolved and re-checked.
                url = url.join(location)
                continue
            if response.status_code in (401, 403):
                raise FetchError(f"Trang yêu cầu đăng nhập. {PASTE_HINT}.")
            if response.status_code >= 400:
                raise FetchError(f"Không tải được trang (HTTP {response.status_code}). {PASTE_HINT}.")
            mime = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
            if mime and mime not in HTML_CONTENT_TYPES and mime != "text/plain":
                raise FetchError(f"Link không phải trang web ({mime}). {PASTE_HINT}.")
            return await _read_capped(response), mime
        finally:
            await response.aclose()
    # The loop either returns or raises on its last iteration; this satisfies the type checker.
    raise AssertionError("unreachable")


def _extract_main_text(body: bytes, mime: str) -> str | None:
    if mime == "text/plain":
        return body.decode("utf-8", errors="replace")
    # Bytes, not str: trafilatura detects the charset from <meta> itself.
    return trafilatura.extract(body, include_comments=False, include_tables=True)


async def fetch_url_text(
    url: str,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    resolver: Resolver = resolve_host,
) -> str:
    """Download `url` safely and return its main text. Raises FetchError / BlockedUrlError."""
    try:
        parsed = httpx.URL(url.strip())
    except httpx.InvalidURL as exc:
        raise FetchError(f"Link không hợp lệ. {PASTE_HINT}.") from exc

    async with httpx.AsyncClient(
        transport=transport,
        timeout=TIMEOUT_SECONDS,
        follow_redirects=False,
        # Ignore HTTP(S)_PROXY env vars: a proxy would resolve the hostname itself and undo
        # the IP pinning above.
        trust_env=False,
        # identity: the 2 MB cap is checked per decoded chunk, and one gzip chunk can inflate
        # to tens of MB before the check runs. A server that ignores this is still bounded
        # per chunk, just not to exactly 2 MB.
        headers={"User-Agent": USER_AGENT, "Accept-Encoding": "identity"},
    ) as client:
        try:
            async with asyncio.timeout(TOTAL_TIMEOUT_SECONDS):
                body, mime = await _download(parsed, client, resolver)
        except (httpx.HTTPError, TimeoutError) as exc:
            logger.info("URL fetch failed for %s: %r", parsed.host, exc)
            raise FetchError(f"Không tải được trang. {PASTE_HINT}.") from exc

    # trafilatura is CPU-bound and synchronous; keep it off the event loop.
    text = await asyncio.to_thread(_extract_main_text, body, mime)
    if text is None or len(text.strip()) < MIN_TEXT_CHARS:
        raise FetchError(f"Không đọc được nội dung JD từ trang này. {PASTE_HINT}.")
    return text.strip()
