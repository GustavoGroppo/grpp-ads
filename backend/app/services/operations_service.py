from __future__ import annotations

import asyncio
import datetime
import socket
import ssl
import time
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup
from pydantic import BaseModel


class SiteMonitorTarget(BaseModel):
    client_id: str = ""
    client_name: str
    website_url: str


class SiteMonitorResult(BaseModel):
    client_id: str = ""
    client_name: str
    website_url: str
    status: str  # "online" | "warning" | "offline" | "no_url"
    http_code: int | None = None
    response_time_ms: int | None = None
    is_https: bool = False
    ssl_days_remaining: int | None = None
    has_whatsapp_cta: bool = False
    has_google_tag: bool = False
    has_meta_pixel: bool = False
    page_title: str = ""
    alerts: list[str] = []
    checked_at: str


def _inspect_ssl_days(hostname: str, port: int = 443) -> int | None:
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((hostname, port), timeout=4.0) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                cert = ssock.getpeercert()
                not_after = cert.get("notAfter")
                if not not_after:
                    return None
                expires = datetime.datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z")
                delta = expires - datetime.datetime.utcnow()
                return max(0, delta.days)
    except Exception:
        return None


async def check_single_website(target: SiteMonitorTarget) -> SiteMonitorResult:
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    raw_url = (target.website_url or "").strip()

    if not raw_url:
        return SiteMonitorResult(
            client_id=target.client_id,
            client_name=target.client_name,
            website_url="",
            status="no_url",
            alerts=["Nenhum site cadastrado na ficha deste cliente."],
            checked_at=now_iso,
        )

    normalized = raw_url if raw_url.startswith(("http://", "https://")) else f"https://{raw_url}"
    parsed = urlparse(normalized)
    hostname = parsed.hostname or ""
    is_https = normalized.startswith("https://")

    ssl_days: int | None = None
    if is_https and hostname:
        ssl_days = await asyncio.to_thread(_inspect_ssl_days, hostname)

    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(
            timeout=7.0,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; AgencyOSMonitor/1.0)"},
        ) as client:
            resp = await client.get(normalized)
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            html = resp.text or ""
    except Exception as exc:
        return SiteMonitorResult(
            client_id=target.client_id,
            client_name=target.client_name,
            website_url=normalized,
            status="offline",
            is_https=is_https,
            ssl_days_remaining=ssl_days,
            alerts=[f"Site inacessível ou fora do ar ({type(exc).__name__})."],
            checked_at=now_iso,
        )

    soup = BeautifulSoup(html, "html.parser")
    title = (soup.title.string or "").strip() if soup.title and soup.title.string else ""
    lower = html.lower()

    has_whatsapp = any(t in lower for t in ("wa.me/", "api.whatsapp.com", "whatsapp"))
    has_google_tag = any(t in lower for t in ("googletagmanager.com", "gtag(", "aw-", "g-"))
    has_meta_pixel = any(t in lower for t in ("connect.facebook.net", "fbq(", "fbevents.js"))

    alerts: list[str] = []
    if resp.status_code >= 400:
        alerts.append(f"Erro HTTP {resp.status_code} ao carregar a página.")
    if not is_https:
        alerts.append("Site sem HTTPS/SSL ativo.")
    elif ssl_days is not None and ssl_days < 15:
        alerts.append(f"Certificado SSL expira em {ssl_days} dia(s).")
    if elapsed_ms > 2500:
        alerts.append(f"Carregamento lento ({elapsed_ms} ms).")
    if not has_whatsapp:
        alerts.append("Botão/link de WhatsApp não detectado no HTML.")
    if not has_google_tag:
        alerts.append("Google Tag (GA4 / Google Ads) não encontrada.")

    status = "online"
    if resp.status_code >= 500:
        status = "offline"
    elif alerts:
        status = "warning"

    return SiteMonitorResult(
        client_id=target.client_id,
        client_name=target.client_name,
        website_url=normalized,
        status=status,
        http_code=resp.status_code,
        response_time_ms=elapsed_ms,
        is_https=is_https,
        ssl_days_remaining=ssl_days,
        has_whatsapp_cta=has_whatsapp,
        has_google_tag=has_google_tag,
        has_meta_pixel=has_meta_pixel,
        page_title=title,
        alerts=alerts,
        checked_at=now_iso,
    )


async def monitor_websites_batch(targets: list[SiteMonitorTarget]) -> list[SiteMonitorResult]:
    tasks = [check_single_website(t) for t in targets]
    return list(await asyncio.gather(*tasks))
