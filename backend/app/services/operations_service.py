from __future__ import annotations

import asyncio
import datetime
import html as html_lib
import ipaddress
import json
import re
import socket
import ssl
import time
from collections import Counter
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup
from pydantic import BaseModel

from app.core.config import settings


class SiteMonitorTarget(BaseModel):
    client_id: str = ""
    client_name: str
    website_url: str


class SiteDiagnosticCheck(BaseModel):
    category: str  # "performance" | "seguranca" | "seo" | "conversao"
    label: str
    status: str  # "ok" | "warning" | "critical"
    detail: str
    recommendation: str = ""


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
    meta_description: str = ""
    h1_text: str = ""
    h1_count: int = 0
    has_viewport: bool = False
    has_canonical: bool = False
    has_og_tags: bool = False
    has_schema_org: bool = False
    has_phone_cta: bool = False
    forms_count: int = 0
    images_total: int = 0
    images_missing_alt: int = 0
    html_kb: float = 0.0
    compression: str = ""
    health_score: int = 0
    pillar_scores: dict[str, int] = {}
    checks: list[SiteDiagnosticCheck] = []
    recommendations: list[str] = []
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
            health_score=0,
            pillar_scores={"performance": 0, "seguranca": 0, "seo": 0, "conversao": 0},
            alerts=["Nenhum site cadastrado na ficha deste cliente."],
            recommendations=["Cadastre a URL completa do site na ficha do cliente para habilitar a auditoria automática."],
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
            timeout=9.0,
            follow_redirects=True,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
            },
        ) as client:
            resp = await client.get(normalized)
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            html = resp.text or ""
            final_url = str(resp.url)
            is_https = final_url.startswith("https://")
    except Exception as exc:
        return SiteMonitorResult(
            client_id=target.client_id,
            client_name=target.client_name,
            website_url=normalized,
            status="offline",
            is_https=is_https,
            ssl_days_remaining=ssl_days,
            health_score=10 if is_https else 0,
            pillar_scores={"performance": 0, "seguranca": 40 if is_https else 0, "seo": 0, "conversao": 0},
            alerts=[f"Site inacessível ou fora do ar ({type(exc).__name__})."],
            recommendations=["Verifique DNS, servidor de hospedagem e firewall/CDN imediatamente."],
            checked_at=now_iso,
        )

    soup = BeautifulSoup(html, "html.parser")
    lower = html.lower()
    headers_lower = {k.lower(): v for k, v in resp.headers.items()}

    # 1. Performance & Infra
    html_kb = round(len(html.encode("utf-8", errors="ignore")) / 1024, 1)
    compression = headers_lower.get("content-encoding", "").strip()
    redirects_count = len(resp.history)

    # 2. Segurança
    has_hsts = "strict-transport-security" in headers_lower
    has_xfo_or_csp = ("x-frame-options" in headers_lower) or ("content-security-policy" in headers_lower)

    # 3. SEO On-Page & Mobile
    title = (soup.title.string or "").strip() if soup.title and soup.title.string else ""
    meta_desc_tag = soup.find("meta", attrs={"name": lambda v: isinstance(v, str) and v.lower() == "description"})
    meta_desc = (meta_desc_tag.get("content") or "").strip() if meta_desc_tag else ""
    h1_tags = soup.find_all("h1")
    h1_count = len(h1_tags)
    h1_text = h1_tags[0].get_text(" ", strip=True)[:120] if h1_tags else ""
    has_viewport = bool(soup.find("meta", attrs={"name": lambda v: isinstance(v, str) and v.lower() == "viewport"}))
    has_canonical = bool(soup.find("link", attrs={"rel": lambda v: v and "canonical" in [x.lower() for x in (v if isinstance(v, list) else [v])]}))
    has_og_tags = bool(soup.find("meta", attrs={"property": lambda v: isinstance(v, str) and v.lower().startswith("og:")}))
    has_schema_org = bool(soup.find("script", attrs={"type": "application/ld+json"}))
    robots_tag = soup.find("meta", attrs={"name": lambda v: isinstance(v, str) and v.lower() == "robots"})
    has_noindex = bool(robots_tag and "noindex" in str(robots_tag.get("content") or "").lower())

    imgs = soup.find_all("img")
    images_total = len(imgs)
    images_missing_alt = sum(1 for img in imgs if not str(img.get("alt") or "").strip())

    # 4. Conversão & Rastreamento
    has_whatsapp = any(
        t in lower
        for t in ("wa.me/", "api.whatsapp.com", "web.whatsapp.com", "whatsapp://", "whatsapp")
    )
    has_phone_cta = bool(soup.find("a", href=lambda h: isinstance(h, str) and h.lower().startswith("tel:")))
    forms_count = len(soup.find_all("form"))
    has_google_tag = any(t in lower for t in ("googletagmanager.com", "gtag(", "aw-", "g-"))
    has_meta_pixel = any(t in lower for t in ("connect.facebook.net", "fbq(", "fbevents.js"))

    checks: list[SiteDiagnosticCheck] = []
    alerts: list[str] = []
    recommendations: list[str] = []

    # --- Avaliação Performance (0..100) ---
    perf_score = 100
    if resp.status_code >= 400:
        perf_score -= 60
        checks.append(SiteDiagnosticCheck(
            category="performance",
            label="Disponibilidade HTTP",
            status="critical",
            detail=f"Servidor respondeu com HTTP {resp.status_code}",
            recommendation="Corrija o erro do servidor/rota para não desperdiçar cliques pagos de anúncios.",
        ))
        alerts.append(f"Erro HTTP {resp.status_code} ao carregar a página.")
    else:
        checks.append(SiteDiagnosticCheck(
            category="performance",
            label="Disponibilidade HTTP",
            status="ok",
            detail=f"HTTP {resp.status_code} OK ({redirects_count} redirecionamento(s))",
        ))

    if elapsed_ms <= 600:
        checks.append(SiteDiagnosticCheck(
            category="performance",
            label="Tempo de Resposta (TTFB)",
            status="ok",
            detail=f"{elapsed_ms} ms (Rápido)",
        ))
    elif elapsed_ms <= 1500:
        perf_score -= 15
        checks.append(SiteDiagnosticCheck(
            category="performance",
            label="Tempo de Resposta (TTFB)",
            status="warning",
            detail=f"{elapsed_ms} ms (Moderado — ideal < 600 ms)",
            recommendation="Ative cache de página/CDN (ex: Cloudflare) para reduzir o tempo de resposta.",
        ))
    else:
        perf_score -= 35
        checks.append(SiteDiagnosticCheck(
            category="performance",
            label="Tempo de Resposta (TTFB)",
            status="critical",
            detail=f"{elapsed_ms} ms (Lento — risco de fuga no tráfego pago)",
            recommendation="Otimize hospedagem, cache e scripts bloqueantes; cada segundo extra derruba a conversão.",
        ))
        alerts.append(f"Carregamento lento ({elapsed_ms} ms).")

    if compression:
        checks.append(SiteDiagnosticCheck(
            category="performance",
            label="Compressão & Peso HTML",
            status="ok" if html_kb <= 250 else "warning",
            detail=f"{html_kb} KB · Compressão {compression.upper()}",
            recommendation="" if html_kb <= 250 else "Reduza HTML/CSS inline acima de 250 KB.",
        ))
        if html_kb > 250:
            perf_score -= 10
    else:
        perf_score -= 10
        checks.append(SiteDiagnosticCheck(
            category="performance",
            label="Compressão & Peso HTML",
            status="warning",
            detail=f"{html_kb} KB · Sem compressão gzip/brotli detectada",
            recommendation="Habilite Brotli ou Gzip no servidor/CDN para acelerar o carregamento mobile.",
        ))

    # --- Avaliação Segurança (0..100) ---
    sec_score = 100
    if not is_https:
        sec_score -= 65
        checks.append(SiteDiagnosticCheck(
            category="seguranca",
            label="HTTPS & Certificado SSL",
            status="critical",
            detail="Site carregando sem HTTPS",
            recommendation="Instale certificado SSL gratuito (Let's Encrypt / Cloudflare) imediatamente.",
        ))
        alerts.append("Site sem HTTPS/SSL ativo.")
    elif ssl_days is not None and ssl_days < 15:
        sec_score -= 35
        checks.append(SiteDiagnosticCheck(
            category="seguranca",
            label="HTTPS & Certificado SSL",
            status="warning",
            detail=f"SSL ativo, porém expira em {ssl_days} dia(s)",
            recommendation="Renove o SSL antes do vencimento para evitar tela de bloqueio no navegador.",
        ))
        alerts.append(f"Certificado SSL expira em {ssl_days} dia(s).")
    else:
        checks.append(SiteDiagnosticCheck(
            category="seguranca",
            label="HTTPS & Certificado SSL",
            status="ok",
            detail=f"HTTPS ativo · SSL válido ({ssl_days}d restantes)" if ssl_days is not None else "HTTPS ativo",
        ))

    if has_hsts and has_xfo_or_csp:
        checks.append(SiteDiagnosticCheck(
            category="seguranca",
            label="Cabeçalhos de Proteção",
            status="ok",
            detail="HSTS e proteção contra clickjacking (X-Frame/CSP) ativos",
        ))
    else:
        sec_score -= 15
        checks.append(SiteDiagnosticCheck(
            category="seguranca",
            label="Cabeçalhos de Proteção",
            status="warning",
            detail="Faltam headers HSTS ou X-Frame-Options/CSP",
            recommendation="Configure HSTS e X-Frame-Options/CSP no servidor ou Cloudflare para elevar a segurança.",
        ))

    # --- Avaliação SEO On-Page & Mobile (0..100) ---
    seo_score = 100
    if has_noindex:
        seo_score -= 50
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Indexação (Robots)",
            status="critical",
            detail="Meta robots contém 'noindex' — Google está bloqueado!",
            recommendation="Remova 'noindex' se esta página precisa aparecer no Google.",
        ))
        alerts.append("Tag 'noindex' bloqueando indexação no Google.")

    if 25 <= len(title) <= 65:
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Tag <title>",
            status="ok",
            detail=f"{len(title)} caracteres: \"{title[:60]}\"",
        ))
    elif title:
        seo_score -= 12
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Tag <title>",
            status="warning",
            detail=f"{len(title)} caracteres (ideal entre 25 e 65)",
            recommendation="Ajuste o título SEO para 50–60 caracteres com palavra-chave principal + cidade/marca.",
        ))
    else:
        seo_score -= 22
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Tag <title>",
            status="critical",
            detail="Tag <title> ausente",
            recommendation="Adicione uma tag <title> descritiva para SEO e cliques orgânicos.",
        ))
        alerts.append("Tag <title> ausente.")

    if 70 <= len(meta_desc) <= 165:
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Meta Description",
            status="ok",
            detail=f"{len(meta_desc)} caracteres configurados",
        ))
    elif meta_desc:
        seo_score -= 8
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Meta Description",
            status="warning",
            detail=f"{len(meta_desc)} caracteres (ideal entre 70 e 160)",
            recommendation="Otimize a meta description para ~140 caracteres com chamada para ação.",
        ))
    else:
        seo_score -= 18
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Meta Description",
            status="warning",
            detail="Meta description ausente",
            recommendation="Crie uma meta description persuasiva para melhorar o CTR no Google.",
        ))

    if h1_count == 1:
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Estrutura H1",
            status="ok",
            detail=f"1 H1 principal: \"{h1_text[:55]}\"",
        ))
    elif h1_count == 0:
        seo_score -= 15
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Estrutura H1",
            status="warning",
            detail="Nenhum H1 encontrado na página",
            recommendation="Defina um título principal <h1> claro com a proposta de valor logo na dobra inicial.",
        ))
    else:
        seo_score -= 8
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Estrutura H1",
            status="warning",
            detail=f"{h1_count} tags H1 encontradas (ideal: apenas 1)",
            recommendation="Mantenha apenas um <h1> por página e use <h2>/<h3> para subtítulos.",
        ))

    if has_viewport:
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Responsividade Mobile",
            status="ok",
            detail="Meta viewport configurada para celulares",
        ))
    else:
        seo_score -= 20
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Responsividade Mobile",
            status="critical",
            detail="Meta viewport ausente",
            recommendation="Adicione <meta name='viewport' content='width=device-width, initial-scale=1'>.",
        ))
        alerts.append("Site sem meta viewport mobile.")

    if has_canonical and has_og_tags and has_schema_org:
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Canonical, Social & Schema",
            status="ok",
            detail="Canonical, OpenGraph (WhatsApp/Insta) e Schema.org ativos",
        ))
    else:
        missing_seo = [
            name
            for name, ok in (
                ("Canonical", has_canonical),
                ("OpenGraph", has_og_tags),
                ("Schema.org", has_schema_org),
            )
            if not ok
        ]
        seo_score -= 5 * len(missing_seo)
        checks.append(SiteDiagnosticCheck(
            category="seo",
            label="Canonical, Social & Schema",
            status="warning",
            detail=f"Ausente: {', '.join(missing_seo)}",
            recommendation="Adicione tags og:image/og:title (preview bonito ao enviar link no WhatsApp) e Schema LocalBusiness.",
        ))

    if images_total > 0:
        if images_missing_alt == 0:
            checks.append(SiteDiagnosticCheck(
                category="seo",
                label="Acessibilidade & SEO de Imagens",
                status="ok",
                detail=f"Todas as {images_total} imagens possuem atributo alt",
            ))
        else:
            seo_score -= min(15, images_missing_alt * 3)
            checks.append(SiteDiagnosticCheck(
                category="seo",
                label="Acessibilidade & SEO de Imagens",
                status="warning",
                detail=f"{images_missing_alt} de {images_total} imagens sem texto alternativo (alt)",
                recommendation="Preencha o atributo alt das imagens para melhorar SEO no Google Imagens.",
            ))

    # --- Avaliação Conversão & Tracking (0..100) ---
    conv_score = 100
    if has_whatsapp:
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Botão / Link WhatsApp",
            status="ok",
            detail="Link ou widget de WhatsApp detectado no HTML",
        ))
    else:
        conv_score -= 35
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Botão / Link WhatsApp",
            status="warning",
            detail="Botão/link de WhatsApp não detectado no HTML inicial",
            recommendation="Adicione botão flutuante e CTAs diretos (wa.me/55...) com mensagem pré-preenchida para elevar conversão.",
        ))
        alerts.append("Botão/link de WhatsApp não detectado no HTML.")

    if has_phone_cta or forms_count > 0:
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Canais de Captação",
            status="ok",
            detail=f"{forms_count} formulário(s) · Telefone clicável (tel:): {'Sim' if has_phone_cta else 'Não'}",
        ))
    else:
        conv_score -= 15
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Canais de Captação",
            status="warning",
            detail="Nenhum formulário (<form>) ou link tel: detectado",
            recommendation="Inclua formulário curto ou link tel: clicável no mobile como alternativa ao WhatsApp.",
        ))

    if has_google_tag:
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Google Tag (GA4 / Google Ads)",
            status="ok",
            detail="Tag do Google (gtag / GTM / GA4) detectada",
        ))
    else:
        conv_score -= 30
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Google Tag (GA4 / Google Ads)",
            status="critical",
            detail="Google Tag (GA4 / Google Ads) não encontrada",
            recommendation="Instale o Google Tag Manager ou gtag.js (GA4 + Conversão Google Ads) antes de rodar campanhas.",
        ))
        alerts.append("Google Tag (GA4 / Google Ads) não encontrada.")

    if has_meta_pixel:
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Meta Pixel (Facebook / Instagram)",
            status="ok",
            detail="Pixel da Meta ativo no HTML",
        ))
    else:
        conv_score -= 20
        checks.append(SiteDiagnosticCheck(
            category="conversao",
            label="Meta Pixel (Facebook / Instagram)",
            status="warning",
            detail="Meta Pixel não detectado (importante para Remarketing)",
            recommendation="Instale o Meta Pixel (e API de Conversões) para criar públicos de remarketing no Instagram/Facebook.",
        ))

    perf_score = max(0, min(100, perf_score))
    sec_score = max(0, min(100, sec_score))
    seo_score = max(0, min(100, seo_score))
    conv_score = max(0, min(100, conv_score))
    health_score = round(perf_score * 0.25 + sec_score * 0.20 + seo_score * 0.25 + conv_score * 0.30)

    for chk in checks:
        if chk.status in ("critical", "warning") and chk.recommendation:
            recommendations.append(chk.recommendation)

    status = "online"
    if resp.status_code >= 500:
        status = "offline"
    elif alerts or health_score < 80:
        status = "warning"

    return SiteMonitorResult(
        client_id=target.client_id,
        client_name=target.client_name,
        website_url=final_url,
        status=status,
        http_code=resp.status_code,
        response_time_ms=elapsed_ms,
        is_https=is_https,
        ssl_days_remaining=ssl_days,
        has_whatsapp_cta=has_whatsapp,
        has_google_tag=has_google_tag,
        has_meta_pixel=has_meta_pixel,
        page_title=title,
        meta_description=meta_desc,
        h1_text=h1_text,
        h1_count=h1_count,
        has_viewport=has_viewport,
        has_canonical=has_canonical,
        has_og_tags=has_og_tags,
        has_schema_org=has_schema_org,
        has_phone_cta=has_phone_cta,
        forms_count=forms_count,
        images_total=images_total,
        images_missing_alt=images_missing_alt,
        html_kb=html_kb,
        compression=compression,
        health_score=health_score,
        pillar_scores={
            "performance": perf_score,
            "seguranca": sec_score,
            "seo": seo_score,
            "conversao": conv_score,
        },
        checks=checks,
        recommendations=recommendations[:6],
        alerts=alerts,
        checked_at=now_iso,
    )


async def monitor_websites_batch(targets: list[SiteMonitorTarget]) -> list[SiteMonitorResult]:
    tasks = [check_single_website(t) for t in targets]
    return list(await asyncio.gather(*tasks))


class BrandExtractRequest(BaseModel):
    website_url: str


class BrandExtractResponse(BaseModel):
    ok: bool
    website_url: str
    site_name: str = ""
    description: str = ""
    logo_url: str = ""
    primary_color: str = "#3b82f6"
    secondary_color: str = "#18181b"
    accent_color: str = "#f4f4f5"
    palette: list[str] = []
    error: str = ""


def _is_safe_public_url(raw_url: str) -> bool:
    parsed = urlparse(raw_url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        return False
    try:
        ip = ipaddress.ip_address(socket.gethostbyname(host))
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False
    except Exception:
        return False
    return True


def _normalize_hex(raw: str) -> str | None:
    s = raw.strip().lower()
    if not s.startswith("#"):
        return None
    body = s[1:]
    if len(body) == 3 and all(c in "0123456789abcdef" for c in body):
        return "#" + "".join(c * 2 for c in body)
    if len(body) == 6 and all(c in "0123456789abcdef" for c in body):
        return "#" + body
    return None


def _hex_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _is_chromatic(hex_color: str) -> bool:
    r, g, b = _hex_rgb(hex_color)
    return (max(r, g, b) - min(r, g, b)) >= 28


def _luminance(hex_color: str) -> float:
    r, g, b = _hex_rgb(hex_color)
    return 0.299 * r + 0.587 * g + 0.114 * b


async def extract_brand_from_site(req: BrandExtractRequest) -> BrandExtractResponse:
    raw = (req.website_url or "").strip()
    if not raw:
        return BrandExtractResponse(ok=False, website_url="", error="Informe a URL do site.")

    normalized = raw if raw.startswith(("http://", "https://")) else f"https://{raw}"
    if not _is_safe_public_url(normalized):
        return BrandExtractResponse(
            ok=False,
            website_url=normalized,
            error="URL inválida ou bloqueada por segurança.",
        )

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True, headers=headers) as client:
            resp = await client.get(normalized)
            resp.raise_for_status()
            final_url = str(resp.url)
            html_text = resp.text or ""
            soup = BeautifulSoup(html_text, "html.parser")

            css_chunks: list[str] = [s.get_text(" ", strip=True) for s in soup.find_all("style")]
            for tag in soup.find_all(style=True):
                css_chunks.append(str(tag.get("style") or ""))

            # Busca até 2 folhas de estilo externas do mesmo domínio
            base_host = urlparse(final_url).hostname or ""
            css_links: list[str] = []
            for link in soup.find_all("link", rel=lambda r: r and "stylesheet" in str(r).lower()):
                href = link.get("href")
                if isinstance(href, str) and href.strip():
                    abs_css = urljoin(final_url, href.strip())
                    if urlparse(abs_css).hostname == base_host and _is_safe_public_url(abs_css):
                        css_links.append(abs_css)
                if len(css_links) >= 2:
                    break

            for css_url in css_links:
                try:
                    c_resp = await client.get(css_url, timeout=4.0)
                    if c_resp.status_code == 200:
                        css_chunks.append((c_resp.text or "")[:120_000])
                except Exception:
                    pass
    except Exception as exc:
        return BrandExtractResponse(
            ok=False,
            website_url=normalized,
            error=f"Não foi possível acessar o site ({type(exc).__name__}).",
        )

    combined_css = "\n".join(css_chunks)

    # 1. Meta theme-color / msapplication-TileColor
    theme_colors: list[str] = []
    for meta_name in ("theme-color", "msapplication-tilecolor"):
        tag = soup.find("meta", attrs={"name": lambda v: isinstance(v, str) and v.lower() == meta_name})
        if tag and isinstance(tag.get("content"), str):
            norm = _normalize_hex(tag["content"])
            if norm:
                theme_colors.append(norm)

    # 2. CSS custom properties (--primary, --brand, --accent, --secondary)
    var_matches = re.findall(
        r"--[a-z0-9_-]*(?:primary|brand|main|accent|secondary|cor)[a-z0-9_-]*\s*:\s*(#[0-9a-fA-F]{3,6})\b",
        combined_css,
        flags=re.IGNORECASE,
    )
    var_colors = [c for c in (_normalize_hex(m) for m in var_matches) if c]

    # 3. Frequência geral de cores hex no CSS/HTML
    all_hex_raw = re.findall(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b", combined_css + "\n" + html_text[:60_000])
    counts: Counter[str] = Counter()
    for raw_hex in all_hex_raw:
        norm = _normalize_hex(raw_hex)
        if norm:
            counts[norm] += 1

    chromatic_ranked = [
        c for c, _ in counts.most_common(40)
        if _is_chromatic(c) and 22 < _luminance(c) < 238
    ]
    dark_ranked = [c for c, _ in counts.most_common(40) if _luminance(c) <= 55]
    light_ranked = [c for c, _ in counts.most_common(40) if _luminance(c) >= 210]

    palette: list[str] = []
    for c in [*theme_colors, *var_colors, *chromatic_ranked, *dark_ranked, *light_ranked]:
        if c not in palette:
            palette.append(c)
        if len(palette) >= 8:
            break

    primary = (
        next((c for c in [*theme_colors, *var_colors] if _is_chromatic(c)), None)
        or (chromatic_ranked[0] if chromatic_ranked else None)
        or (theme_colors[0] if theme_colors else "#3b82f6")
    )
    secondary = (
        next((c for c in dark_ranked if c != primary), None)
        or next((c for c in var_colors if c != primary), None)
        or "#18181b"
    )
    accent = (
        next((c for c in chromatic_ranked if c != primary and c != secondary), None)
        or (light_ranked[0] if light_ranked else "#f4f4f5")
    )

    # 4. Nome, Descrição e Logo
    og_site = soup.find("meta", attrs={"property": "og:site_name"})
    raw_title = (
        (og_site.get("content") or "").strip()
        if og_site
        else ((soup.title.string or "").strip() if soup.title and soup.title.string else "")
    )
    site_name = re.split(r"\s*[|\-–—:]\s*", raw_title)[0].strip()[:60] if raw_title else ""

    meta_desc_tag = soup.find("meta", attrs={"name": lambda v: isinstance(v, str) and v.lower() == "description"})
    description = (meta_desc_tag.get("content") or "").strip()[:180] if meta_desc_tag else ""

    logo_url = ""
    for img in soup.find_all("img"):
        src = str(img.get("src") or img.get("data-src") or "").strip()
        if not src or src.startswith("data:image/svg"):
            continue
        blob = " ".join([
            src.lower(),
            str(img.get("alt") or "").lower(),
            " ".join(img.get("class") or []).lower() if isinstance(img.get("class"), list) else str(img.get("class") or "").lower(),
            str(img.get("id") or "").lower(),
        ])
        if "logo" in blob:
            logo_url = urljoin(final_url, src)
            break

    if not logo_url:
        og_img = soup.find("meta", attrs={"property": "og:image"})
        if og_img and isinstance(og_img.get("content"), str):
            logo_url = urljoin(final_url, og_img["content"].strip())
    if not logo_url:
        icon_link = soup.find("link", attrs={"rel": lambda r: r and any(k in str(r).lower() for k in ("apple-touch-icon", "icon"))})
        if icon_link and isinstance(icon_link.get("href"), str):
            logo_url = urljoin(final_url, icon_link["href"].strip())

    return BrandExtractResponse(
        ok=True,
        website_url=final_url,
        site_name=site_name,
        description=description,
        logo_url=logo_url,
        primary_color=primary,
        secondary_color=secondary,
        accent_color=accent,
        palette=palette,
    )


class LandingPageGenerateRequest(BaseModel):
    client_name: str
    niche: str = "Negócio Local"
    city: str = ""
    offer: str = ""
    target_audience: str = ""
    whatsapp_number: str = ""
    instagram_handle: str = ""
    primary_color: str = "#3b82f6"
    secondary_color: str = "#09090b"
    accent_color: str = "#f4f4f5"
    logo_url: str = ""
    hero_image_url: str = ""
    style: str = "luxury_dark"  # "luxury_dark" | "clean_clinic" | "direct_conversion"
    use_ai: bool = True


class LandingPageSectionCopy(BaseModel):
    hero_badge: str
    hero_headline: str
    hero_subheadline: str
    hero_cta: str
    benefits: list[dict[str, str]]
    steps: list[dict[str, str]]
    testimonials: list[dict[str, str]]
    faqs: list[dict[str, str]]


class LandingPageGenerateResponse(BaseModel):
    is_mock_ai: bool
    style: str
    copy: LandingPageSectionCopy
    html_code: str
    whatsapp_pitch: str
    why_landing_page_sells: str = ""
    element_explanations: list[dict[str, str]] = []
    client_explanation_whatsapp: str = ""


def _clean_wa_digits(phone: str) -> str:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if digits and not digits.startswith("55") and len(digits) in (10, 11):
        digits = f"55{digits}"
    return digits


def _clean_wa_link(phone: str, client_name: str, offer: str) -> str:
    digits = _clean_wa_digits(phone)
    msg = f"Olá! Vim pela página da {client_name} e gostaria de saber mais sobre {offer}."
    from urllib.parse import quote
    if digits:
        return f"https://wa.me/{digits}?text={quote(msg)}"
    return f"https://wa.me/?text={quote(msg)}"


def _resolve_instagram(handle: str, client_name: str) -> tuple[str, str]:
    raw = (handle or "").strip().lstrip("@").split("/")[-1]
    if not raw:
        slug = re.sub(r"[^a-z0-9]", "", client_name.lower()) or "suaempresa"
        raw = slug
    return f"@{raw}", f"https://instagram.com/{raw}"


def _render_landing_page_html(
    req: LandingPageGenerateRequest,
    copy_data: LandingPageSectionCopy,
) -> str:
    esc = html_lib.escape
    is_light = req.style == "clean_clinic"
    is_direct = req.style == "direct_conversion"
    is_luxury = req.style == "luxury_dark"

    bg_page = "#f8fafc" if is_light else "#070709"
    bg_card = "#ffffff" if is_light else "#101015"
    bg_soft = "#f1f5f9" if is_light else "#15151c"
    text_main = "#0f172a" if is_light else "#fafafa"
    text_muted = "#475569" if is_light else "#a1a1aa"
    border_col = "#e2e8f0" if is_light else "rgba(255,255,255,0.09)"
    glass_bg = "rgba(255,255,255,0.88)" if is_light else "rgba(18,18,24,0.82)"

    primary = req.primary_color if req.primary_color.startswith("#") else "#3b82f6"
    offer_display = req.offer.strip() or req.niche.strip() or "Atendimento VIP"
    wa_digits = _clean_wa_digits(req.whatsapp_number)
    wa_url = _clean_wa_link(req.whatsapp_number, req.client_name, offer_display)
    ig_handle, ig_url = _resolve_instagram(req.instagram_handle, req.client_name)
    city_badge = f" · {esc(req.city)}" if req.city.strip() else ""
    heading_font = "'Playfair Display', Georgia, serif" if is_luxury else "'Plus Jakarta Sans', Inter, sans-serif"

    logo_html = (
        f'<img src="{esc(req.logo_url)}" alt="{esc(req.client_name)}" class="h-10 w-10 rounded-xl object-cover border shadow-sm" style="border-color:{border_col}">'
        if req.logo_url.strip()
        else f'<div class="h-10 w-10 rounded-xl flex items-center justify-center font-extrabold text-white text-sm shadow-lg" style="background:linear-gradient(135deg, {primary}, {primary}aa)">{esc(req.client_name[:2].upper())}</div>'
    )

    benefit_icons = [
        '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>',
        '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>',
        '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"/></svg>',
        '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>',
    ]

    # Bento Grid assimétrico (2 grandes + 2 médios)
    bento_spans = [
        "lg:col-span-7",
        "lg:col-span-5",
        "lg:col-span-5",
        "lg:col-span-7",
    ]

    benefits_html = "\n".join(
        f"""
        <div class="{bento_spans[idx % 4]} group relative rounded-2xl p-7 border transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl overflow-hidden"
             style="background:{bg_card};border-color:{border_col}">
          <div class="flex items-start justify-between gap-4 mb-5">
            <div class="w-11 h-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110"
                 style="background:{primary}1a;color:{primary};border:1px solid {primary}33">
              {benefit_icons[idx % len(benefit_icons)]}
            </div>
            <span class="font-mono text-xs font-semibold opacity-40" style="color:{text_muted}">0{idx + 1}</span>
          </div>
          <h3 class="text-xl font-bold mb-2 tracking-tight" style="color:{text_main}">{esc(b.get('title', ''))}</h3>
          <p class="text-sm leading-relaxed" style="color:{text_muted}">{esc(b.get('desc', ''))}</p>
        </div>"""
        for idx, b in enumerate(copy_data.benefits[:4])
    )

    ig_cards_data = [
        ("Bastidores & Estrutura", f"Por dentro da {req.client_name} — padrão de atendimento", "342 curtidas"),
        ("Resultado em Destaque", f"Antes e depois em {offer_display} · Qualidade real", "518 curtidas"),
        ("Dica do Especialista", f"O que avaliar antes de contratar {req.niche.lower()}", "289 curtidas"),
        ("Cliente Satisfeito ★", f"Depoimento real de quem já atendeu com a equipe", "415 curtidas"),
    ]
    ig_cards_html = "\n".join(
        f"""
        <a href="{esc(ig_url)}" target="_blank" rel="noopener"
           class="group relative aspect-[4/5] rounded-2xl overflow-hidden border flex flex-col justify-between p-4 transition-transform duration-300 hover:-translate-y-1"
           style="background:linear-gradient(155deg, {primary}{30 + idx * 10:02x}, {bg_card} 68%);border-color:{border_col}">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full backdrop-blur-md"
                  style="background:rgba(0,0,0,0.45);color:#fff">Post Demonstração</span>
            <svg class="w-4 h-4 opacity-80" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" style="color:{text_main}">
              <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
            </svg>
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-bold leading-snug group-hover:underline" style="color:{text_main}">{esc(title_txt)}</p>
            <p class="text-[11px] leading-relaxed line-clamp-2" style="color:{text_muted}">{esc(sub_txt)}</p>
            <div class="pt-2 flex items-center justify-between text-[10px] font-medium" style="color:{primary}">
              <span>♥ {esc(likes_txt)}</span>
              <span>Abrir no Instagram &rarr;</span>
            </div>
          </div>
        </a>"""
        for idx, (title_txt, sub_txt, likes_txt) in enumerate(ig_cards_data)
    )

    steps_html = "\n".join(
        f"""
        <div class="relative rounded-2xl p-6 border transition hover:border-opacity-60" style="background:{bg_card};border-color:{border_col}">
          <div class="flex items-center gap-3 mb-3">
            <span class="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shadow-md" style="background:{primary}">0{idx + 1}</span>
            <span class="text-[11px] font-semibold uppercase tracking-wider" style="color:{primary}">Etapa {idx + 1}</span>
          </div>
          <h4 class="font-bold text-base mb-1.5" style="color:{text_main}">{esc(s.get('title', ''))}</h4>
          <p class="text-sm leading-relaxed" style="color:{text_muted}">{esc(s.get('desc', ''))}</p>
        </div>"""
        for idx, s in enumerate(copy_data.steps[:3])
    )

    testimonials_html = "\n".join(
        f"""
        <div class="rounded-2xl p-6 border flex flex-col justify-between" style="background:{bg_card};border-color:{border_col}">
          <div>
            <div class="flex items-center justify-between mb-4">
              <div class="text-amber-400 text-sm tracking-widest">★★★★★</div>
              <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full" style="background:{primary}18;color:{primary}">Exemplo Ilustrativo</span>
            </div>
            <p class="text-sm leading-relaxed mb-5" style="color:{text_main}">&ldquo;{esc(t.get('quote', ''))}&rdquo;</p>
          </div>
          <div class="flex items-center gap-3 pt-4 border-t" style="border-color:{border_col}">
            <div class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white" style="background:{primary}">{esc((t.get('author', 'CL')[:2]).upper())}</div>
            <p class="text-xs font-semibold" style="color:{text_muted}">{esc(t.get('author', ''))}</p>
          </div>
        </div>"""
        for t in copy_data.testimonials[:3]
    )

    faqs_html = "\n".join(
        f"""
        <details class="group rounded-2xl border p-5 transition" style="background:{bg_card};border-color:{border_col}">
          <summary class="cursor-pointer font-semibold text-sm flex items-center justify-between gap-4 list-none" style="color:{text_main}">
            <span>{esc(f.get('q', ''))}</span>
            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0 transition-transform group-open:rotate-45" style="background:{primary}1a;color:{primary}">+</span>
          </summary>
          <p class="mt-3 text-sm leading-relaxed" style="color:{text_muted}">{esc(f.get('a', ''))}</p>
        </details>"""
        for f in copy_data.faqs[:4]
    )

    if req.hero_image_url.strip():
        hero_right_html = f"""
        <div class="relative">
          <div class="relative rounded-3xl overflow-hidden border shadow-2xl aspect-[4/5] sm:aspect-square lg:aspect-[4/4.3]" style="border-color:{border_col}">
            <img src="{esc(req.hero_image_url.strip())}" alt="{esc(req.client_name)}" class="w-full h-full object-cover">
            <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
            <div class="absolute bottom-5 left-5 right-5 rounded-2xl p-4 backdrop-blur-md border" style="background:rgba(10,10,14,0.75);border-color:rgba(255,255,255,0.14)">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <p class="text-[11px] uppercase tracking-wider font-semibold" style="color:{primary}">Atendimento Exclusivo</p>
                  <p class="text-sm font-bold text-white">{esc(req.client_name)}</p>
                </div>
                <a href="{esc(wa_url)}" target="_blank" rel="noopener"
                   class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30">
                  WhatsApp Online &rarr;
                </a>
              </div>
            </div>
          </div>
        </div>"""
    else:
        hero_right_html = f"""
        <div class="relative">
          <div class="absolute -inset-4 rounded-3xl blur-2xl opacity-20 pointer-events-none" style="background:{primary}"></div>
          <div class="relative rounded-3xl border p-6 sm:p-7 shadow-2xl backdrop-blur-xl space-y-5" style="background:{glass_bg};border-color:{border_col}">
            <div class="flex items-center justify-between border-b pb-4" style="border-color:{border_col}">
              <div class="flex items-center gap-3">
                {logo_html}
                <div>
                  <p class="text-sm font-bold" style="color:{text_main}">Orçamento Rápido · {esc(req.client_name)}</p>
                  <p class="text-[11px] text-emerald-400 font-medium">Atendimento direto no WhatsApp</p>
                </div>
              </div>
              <span class="text-xs font-bold px-2.5 py-1 rounded-lg" style="background:{primary}1a;color:{primary}">4.9 ★</span>
            </div>

            <div class="space-y-3">
              <p class="text-xs font-semibold uppercase tracking-wider" style="color:{text_muted}">Preencha em 20 segundos para iniciar no WhatsApp</p>
              <form id="waHeroForm" class="space-y-3">
                <input id="waNome" type="text" required placeholder="Seu nome completo"
                       class="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                       style="background:{bg_soft};border-color:{border_col};color:{text_main}">
                <input id="waTel" type="tel" required placeholder="Seu WhatsApp (DDD + número)"
                       class="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                       style="background:{bg_soft};border-color:{border_col};color:{text_main}">
                <input id="waAssunto" type="text" value="{esc(offer_display)}" placeholder="O que você procura?"
                       class="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                       style="background:{bg_soft};border-color:{border_col};color:{text_main}">
                <button type="submit"
                        class="w-full rounded-xl py-3.5 px-5 text-sm font-bold text-white shadow-xl transition hover:opacity-95 cursor-pointer"
                        style="background:linear-gradient(135deg, {primary}, {primary}dd)">
                  {esc(copy_data.hero_cta)} &rarr;
                </button>
              </form>
            </div>

            <div class="grid grid-cols-3 gap-2 pt-2 text-center border-t" style="border-color:{border_col}">
              <div>
                <p class="text-sm font-extrabold" style="color:{text_main}">&lt; 5 min</p>
                <p class="text-[10px]" style="color:{text_muted}">Resposta média</p>
              </div>
              <div>
                <p class="text-sm font-extrabold" style="color:{text_main}">4.9 ★</p>
                <p class="text-[10px]" style="color:{text_muted}">Avaliações</p>
              </div>
              <div>
                <p class="text-sm font-extrabold" style="color:{text_main}">100%</p>
                <p class="text-[10px]" style="color:{text_muted}">Consultivo</p>
              </div>
            </div>
          </div>
        </div>"""

    return f"""<!doctype html>
<html lang="pt-BR" class="scroll-smooth">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{esc(req.client_name)} | {esc(offer_display)}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    body {{ font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; background: {bg_page}; color: {text_main}; }}
    h1, h2, .font-display {{ font-family: {heading_font}; }}
    @keyframes waPulse {{
      0%, 100% {{ box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.55); }}
      70% {{ box-shadow: 0 0 0 14px rgba(22, 163, 74, 0); }}
    }}
    .wa-float-btn {{ animation: waPulse 2.4s infinite; }}
  </style>
</head>
<body class="antialiased pb-20 sm:pb-0">
  <!-- Barra Discreta de Demonstração -->
  <div class="border-b px-4 py-2 text-center text-[11px] font-medium"
       style="background:{primary}14;border-color:{border_col};color:{text_main}">
    <span class="font-bold uppercase tracking-wider" style="color:{primary}">Modelo Demonstrativo de Potencial</span>
    <span style="color:{text_muted}"> · Prévia interativa (WhatsApp flutuante, formulário e vitrine Instagram) que será personalizada com fotos e dados reais da {esc(req.client_name)}.</span>
  </div>

  <!-- Header Minimalista Focado em Conversão -->
  <header class="sticky top-0 z-40 backdrop-blur-xl border-b" style="background:{bg_page}d9;border-color:{border_col}">
    <div class="max-w-6xl mx-auto px-5 py-3.5 flex items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        {logo_html}
        <div>
          <span class="font-bold text-sm sm:text-base tracking-tight block leading-none">{esc(req.client_name)}</span>
          <span class="text-[11px]" style="color:{text_muted}">{esc(req.niche)}{city_badge}</span>
        </div>
      </div>
      <div class="flex items-center gap-2.5">
        <a href="{esc(ig_url)}" target="_blank" rel="noopener"
           class="hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-80"
           style="border-color:{border_col};background:{bg_card};color:{text_main}">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
          </svg>
          {esc(ig_handle)}
        </a>
        <a href="{esc(wa_url)}" target="_blank" rel="noopener"
           class="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg transition hover:scale-[1.02]"
           style="background:{primary}">
          {esc(copy_data.hero_cta)}
        </a>
      </div>
    </div>
  </header>

  <!-- Hero Split 2 Colunas -->
  <section class="relative overflow-hidden py-14 sm:py-20 px-5">
    <div class="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full blur-3xl opacity-20 pointer-events-none"
         style="background: radial-gradient(circle, {primary}, transparent 70%);"></div>
    <div class="relative max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
      <div class="lg:col-span-7 space-y-6">
        <p class="text-xs font-bold uppercase tracking-[0.2em]" style="color:{primary}">
          {esc(copy_data.hero_badge)}
        </p>
        <h1 class="text-3xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.12]">
          {esc(copy_data.hero_headline)}
        </h1>
        <p class="text-base sm:text-lg leading-relaxed max-w-2xl" style="color:{text_muted}">
          {esc(copy_data.hero_subheadline)}
        </p>
        <div class="space-y-2.5 pt-1">
          <div class="flex flex-wrap items-center gap-3">
            <a href="{esc(wa_url)}" target="_blank" rel="noopener"
               class="inline-flex items-center justify-center rounded-xl px-7 py-4 text-sm sm:text-base font-bold text-white shadow-2xl transition hover:scale-[1.02]"
               style="background:linear-gradient(135deg, {primary}, {primary}dd)">
              {esc(copy_data.hero_cta)} &rarr;
            </a>
            <a href="#instagram"
               class="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-4 text-sm font-semibold border transition hover:opacity-80"
               style="border-color:{border_col};background:{bg_card};color:{text_main}">
              Ver Instagram &amp; Portfólio
            </a>
          </div>
          <p class="text-xs" style="color:{text_muted}">
            ✓ Sem compromisso · Resposta rápida em horário comercial · Atendimento humanizado
          </p>
        </div>

        <div class="grid grid-cols-3 gap-4 pt-4 border-t max-w-lg" style="border-color:{border_col}">
          <div>
            <p class="text-lg font-extrabold" style="color:{text_main}">4.9 ★</p>
            <p class="text-[11px]" style="color:{text_muted}">Satisfação média</p>
          </div>
          <div>
            <p class="text-lg font-extrabold" style="color:{text_main}">&lt; 5 min</p>
            <p class="text-[11px]" style="color:{text_muted}">Atendimento WhatsApp</p>
          </div>
          <div>
            <p class="text-lg font-extrabold" style="color:{text_main}">+Conversão</p>
            <p class="text-[11px]" style="color:{text_muted}">Foco 100% em vendas</p>
          </div>
        </div>
      </div>

      <div class="lg:col-span-5">
        {hero_right_html}
      </div>
    </div>
  </section>

  <!-- Bento Grid de Diferenciais -->
  <section id="diferenciais" class="py-16 px-5 border-t" style="border-color:{border_col};background:{bg_soft}66">
    <div class="max-w-6xl mx-auto">
      <div class="max-w-2xl mb-10">
        <span class="text-xs font-bold uppercase tracking-widest" style="color:{primary}">Diferenciais Exclusivos</span>
        <h2 class="text-2xl sm:text-4xl font-bold mt-2 tracking-tight">Por que escolher a {esc(req.client_name)}</h2>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {benefits_html}
      </div>
    </div>
  </section>

  <!-- Vitrine Instagram Integrada (Demonstração) -->
  <section id="instagram" class="py-16 px-5 border-t" style="border-color:{border_col}">
    <div class="max-w-6xl mx-auto space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span class="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest" style="color:{primary}">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
            </svg>
            Instagram Integrado (Demonstração)
          </span>
          <h2 class="text-2xl sm:text-4xl font-bold mt-2">Acompanhe nosso trabalho no Instagram {esc(ig_handle)}</h2>
          <p class="text-sm mt-2 max-w-2xl" style="color:{text_muted}">
            Conectamos seu feed oficial na página para o visitante comprovar resultados reais, bastidores e autoridade antes mesmo de chamar no WhatsApp.
          </p>
        </div>
        <a href="{esc(ig_url)}" target="_blank" rel="noopener"
           class="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-lg transition hover:opacity-90"
           style="background:linear-gradient(135deg, #f59e0b, #ec4899, #6366f1)">
          Seguir {esc(ig_handle)} &rarr;
        </a>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ig_cards_html}
      </div>
    </div>
  </section>

  <!-- Comparativo Exclusivo -->
  <section class="py-16 px-5 border-t" style="border-color:{border_col};background:{bg_soft}66">
    <div class="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
      <div class="rounded-2xl p-6 border" style="background:{bg_card};border-color:{border_col}">
        <p class="text-xs font-bold uppercase tracking-wider text-rose-400 mb-4">✕ O que você evita aqui</p>
        <ul class="space-y-3 text-sm" style="color:{text_muted}">
          <li>• Demora para responder no WhatsApp e falta de clareza</li>
          <li>• Atendimento genérico sem entender sua necessidade</li>
          <li>• Surpresas de valores ou prazos no meio do caminho</li>
        </ul>
      </div>
      <div class="rounded-2xl p-6 border relative overflow-hidden" style="background:{bg_card};border-color:{primary}66">
        <p class="text-xs font-bold uppercase tracking-wider mb-4" style="color:{primary}">✓ Padrão {esc(req.client_name)}</p>
        <ul class="space-y-3 text-sm font-medium" style="color:{text_main}">
          <li>✓ Atendimento ágil, próximo e 100% consultivo</li>
          <li>✓ Solução sob medida em {esc(offer_display)}</li>
          <li>✓ Transparência total e suporte do início ao fim</li>
        </ul>
      </div>
    </div>
  </section>

  <!-- Passo a Passo -->
  <section id="como-funciona" class="py-16 px-5 border-t" style="border-color:{border_col}">
    <div class="max-w-6xl mx-auto">
      <div class="text-center max-w-2xl mx-auto mb-10">
        <span class="text-xs font-bold uppercase tracking-widest" style="color:{primary}">Sem Burocracia</span>
        <h2 class="text-2xl sm:text-4xl font-bold mt-2">Como funciona em 3 passos simples</h2>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        {steps_html}
      </div>
    </div>
  </section>

  <!-- Prova Social -->
  <section id="depoimentos" class="py-16 px-5 border-t" style="border-color:{border_col};background:{bg_soft}66">
    <div class="max-w-6xl mx-auto">
      <div class="text-center max-w-2xl mx-auto mb-10">
        <span class="text-xs font-bold uppercase tracking-widest" style="color:{primary}">Prova Social</span>
        <h2 class="text-2xl sm:text-4xl font-bold mt-2">Clientes reais que recomendam</h2>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        {testimonials_html}
      </div>
    </div>
  </section>

  <!-- FAQ -->
  <section id="faq" class="py-16 px-5 border-t" style="border-color:{border_col}">
    <div class="max-w-3xl mx-auto">
      <div class="text-center mb-8">
        <span class="text-xs font-bold uppercase tracking-widest" style="color:{primary}">Tire suas dúvidas</span>
        <h2 class="text-2xl sm:text-3xl font-bold mt-2">Perguntas Frequentes</h2>
      </div>
      <div class="space-y-3">
        {faqs_html}
      </div>
    </div>
  </section>

  <!-- CTA Final -->
  <section class="py-16 px-5 border-t" style="border-color:{border_col};background:{bg_soft}66">
    <div class="max-w-4xl mx-auto rounded-3xl p-8 sm:p-14 text-center border relative overflow-hidden"
         style="background:linear-gradient(135deg, {primary}26, {bg_card});border-color:{primary}55">
      <h2 class="text-2xl sm:text-4xl font-bold mb-4">Pronto para falar com a {esc(req.client_name)}?</h2>
      <p class="text-sm sm:text-base mb-8 max-w-xl mx-auto" style="color:{text_muted}">
        Clique no botão abaixo e receba atendimento prioritário agora mesmo pelo WhatsApp, ou acompanhe novidades no {esc(ig_handle)}.
      </p>
      <div class="flex flex-wrap items-center justify-center gap-3">
        <a href="{esc(wa_url)}" target="_blank" rel="noopener"
           class="inline-flex items-center justify-center rounded-xl px-8 py-4 text-base font-bold text-white shadow-2xl transition hover:scale-[1.03]"
           style="background:{primary}">
          {esc(copy_data.hero_cta)} &rarr;
        </a>
        <a href="{esc(ig_url)}" target="_blank" rel="noopener"
           class="inline-flex items-center justify-center rounded-xl border px-6 py-4 text-sm font-semibold transition hover:opacity-85"
           style="border-color:{border_col};background:{bg_card};color:{text_main}">
          Ver Instagram {esc(ig_handle)}
        </a>
      </div>
    </div>
  </section>

  <footer class="border-t py-8 px-5 text-center text-xs space-y-1.5" style="border-color:{border_col};color:{text_muted}">
    <p>© {datetime.datetime.now().year} {esc(req.client_name)} · {esc(req.niche)}{city_badge} · Instagram: {esc(ig_handle)}</p>
    <p class="opacity-75">Protótipo demonstrativo de alto impacto para visualização do potencial comercial.</p>
  </footer>

  <!-- Botão Flutuante do WhatsApp (Visível em Desktop e Celular) -->
  <a href="{esc(wa_url)}" target="_blank" rel="noopener" aria-label="Falar no WhatsApp agora"
     class="wa-float-btn fixed bottom-20 sm:bottom-6 right-5 z-50 inline-flex items-center gap-2.5 rounded-full py-3 px-4 sm:px-5 text-white shadow-2xl transition hover:scale-105"
     style="background:#16a34a">
    <svg class="w-6 h-6 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M20.52 3.48A11.86 11.86 0 0012.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.33-1.66a11.86 11.86 0 005.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42zM12.07 21.8h-.01a9.86 9.86 0 01-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.87 9.87 0 01-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 012.9 6.99c0 5.45-4.44 9.9-9.88 9.9zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.05 1.03-1.05 2.5 0 1.48 1.08 2.9 1.23 3.1.15.2 2.12 3.24 5.14 4.54.72.31 1.28.5 1.72.64.72.23 1.38.2 1.9.12.58-.09 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35z"/></svg>
    <span class="text-xs font-bold whitespace-nowrap">Chamar no WhatsApp</span>
  </a>

  <!-- Barra Fixa Mobile -->
  <div class="sm:hidden fixed bottom-0 inset-x-0 z-40 p-3 border-t backdrop-blur-lg flex items-center gap-2" style="background:{bg_page}ee;border-color:{border_col}">
    <a href="{esc(wa_url)}" target="_blank" rel="noopener"
       class="flex-1 text-center rounded-xl py-3 text-sm font-bold text-white shadow-xl"
       style="background:{primary}">
      {esc(copy_data.hero_cta)}
    </a>
  </div>

  <script>
    (function() {{
      var form = document.getElementById('waHeroForm');
      if (!form) return;
      form.addEventListener('submit', function(e) {{
        e.preventDefault();
        var nome = (document.getElementById('waNome') || {{}}).value || '';
        var tel = (document.getElementById('waTel') || {{}}).value || '';
        var assunto = (document.getElementById('waAssunto') || {{}}).value || '';
        var text = 'Olá! Meu nome é ' + nome + ' (' + tel + '). Vim pela página da {esc(req.client_name)} e tenho interesse em: ' + assunto;
        var base = '{("https://wa.me/" + wa_digits) if wa_digits else "https://wa.me/"}';
        window.open(base + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
      }});
    }})();
  </script>
</body>
</html>"""


def _build_client_conversion_guide(
    req: LandingPageGenerateRequest,
    offer: str,
    ig_handle: str,
) -> tuple[str, list[dict[str, str]], str]:
    why_sells = (
        f"Diferente de um site comum cheio de menus ou de mandar tráfego pago direto para o perfil do Instagram "
        f"(onde o cliente se distrai com dezenas de outros posts), uma Landing Page profissional conduz 100% da atenção "
        f"do visitante interessado em {offer} até o clique no WhatsApp da {req.client_name}. "
        "Na prática, páginas estruturadas com essa arquitetura convertem de 2x a 4x mais visitantes em orçamentos reais, "
        "fazendo o mesmo investimento em Google Ads ou Meta Ads gerar muito mais vendas."
    )

    elements = [
        {
            "element": "1. Dobra Inicial (Headline + Proposta em 5 segundos)",
            "what_it_is": "O título principal, subtítulo e botão logo que a página abre — antes de qualquer rolagem.",
            "how_it_converts": (
                f"Quem clica em um anúncio decide em menos de 5 segundos se fica ou sai. Uma chamada clara para {offer} "
                "com prova social rápida (4.9★ e tempo de resposta) prende a atenção do cliente certo e evita cliques desperdiçados."
            ),
        },
        {
            "element": "2. Formulário VIP de Pré-Qualificação no Topo",
            "what_it_is": "Caixinha interativa onde o visitante informa Nome, WhatsApp e o que procura antes de ir para a conversa.",
            "how_it_converts": (
                "Filtra curiosos e faz o lead chegar no seu WhatsApp já com a mensagem preenchida e sabendo exatamente qual "
                "serviço/produto deseja, facilitando e agilizando o fechamento da sua equipe."
            ),
        },
        {
            "element": "3. Botão Flutuante do WhatsApp + Barra Fixa no Celular",
            "what_it_is": "Botão verde visível no canto da tela o tempo inteiro (no computador e no celular) acompanhando a leitura.",
            "how_it_converts": (
                "Muitos clientes decidem chamar no meio da página, enquanto leem um benefício ou dúvida. Como o botão está sempre "
                "a um toque de distância, você não perde vendas quentes por preguiça de rolar a tela de volta."
            ),
        },
        {
            "element": f"4. Vitrine Integrada do Instagram ({ig_handle})",
            "what_it_is": "Bloco visual que exibe posts em destaque e leva direto para o Instagram oficial da empresa.",
            "how_it_converts": (
                "Clientes que vêm do Google Ads costumam checar se a marca é real e ativa antes de comprar. Mostrar o Instagram "
                "na própria página transmite credibilidade instantânea e ainda transforma visitantes em novos seguidores."
            ),
        },
        {
            "element": "5. Bento Grid de Diferenciais + Comparativo Exclusivo",
            "what_it_is": "Cards visuais modernos mostrando os pontos fortes da empresa e o contraste contra atendimentos comuns.",
            "how_it_converts": (
                "Faz o cliente perceber valor e qualidade na marca antes de perguntar preço — evitando guerra de desconto contra concorrentes."
            ),
        },
        {
            "element": "6. Passo a Passo + Avaliações + FAQ Anti-Objeção",
            "what_it_is": "Etapas claras do atendimento (01, 02, 03), depoimentos 5★ e respostas às principais dúvidas.",
            "how_it_converts": (
                "Quebra inseguranças (horários, pagamento, confiança, como funciona) para que o cliente chame no WhatsApp pronto para fechar."
            ),
        },
    ]

    wa_script = (
        f"Olá! Preparei um *modelo demonstrativo exclusivo da nova Landing Page* para a *{req.client_name}* "
        f"(com as cores da marca, vitrine para o {ig_handle} e botões inteligentes de conversão).\n\n"
        f"⚠️ _Importante:_ Os números, textos e depoimentos dessa prévia são *ilustrativos* para você visualizar o potencial visual e comercial — quando aprovar, colocamos as fotos, avaliações e links reais da empresa.\n\n"
        f"*Por que uma página assim faz a {req.client_name} vender muito mais?*\n"
        f"Quando investimos em anúncios, mandar a pessoa direto para o perfil do Instagram ou um site comum faz muitos clientes se distraírem e irem embora. Essa página guia o cliente focado em *{offer}* do início ao fim até chamar no seu WhatsApp.\n\n"
        f"*Para que serve cada item que coloquei no seu modelo:*\n"
        f"1️⃣ *Dobra Principal + Micro-compromisso:* Logo nos primeiros 5 segundos o cliente já entende o seu diferencial e encontra um botão claro de ação.\n"
        f"2️⃣ *Formulário VIP no Topo:* O interessado preenche Nome e Assunto e já abre o seu WhatsApp com a mensagem pronta — economiza tempo e filtra curiosos.\n"
        f"3️⃣ *Botão Flutuante do WhatsApp (sempre visível):* Acompanha toda a rolagem no celular e no PC; na hora que o cliente decide falar com vocês, o botão está debaixo do dedo dele.\n"
        f"4️⃣ *Vitrine Instagram ({ig_handle}):* Mostra estrutura, bastidores e prova que a empresa é sólida — traz confiança sem tirar a pessoa do funil de orçamento.\n"
        f"5️⃣ *Diferenciais + Comparativo + FAQ:* Quebra as principais objeções antes mesmo do contato, valorizando o serviço para você fechar mais clientes com menos esforço.\n\n"
        f"Abre a prévia no celular/computador e me diz o que achou desse visual para já prepararmos a versão oficial da *{req.client_name}*!"
    )

    return why_sells, elements, wa_script


async def generate_landing_page_model(
    req: LandingPageGenerateRequest,
) -> LandingPageGenerateResponse:
    offer = req.offer.strip() or req.niche.strip() or "Atendimento Especializado"
    city_txt = f" em {req.city.strip()}" if req.city.strip() else ""
    ig_handle, _ = _resolve_instagram(req.instagram_handle, req.client_name)

    copy_data = LandingPageSectionCopy(
        hero_badge=f"Especialista em {req.niche}{city_txt}",
        hero_headline=f"Solução completa em {offer} com atendimento ágil e padrão superior",
        hero_subheadline=(
            f"Na {req.client_name}, unimos atendimento próximo, transparência e alta especialização para entregar "
            f"exatamente o que {req.target_audience.strip() or 'você e sua família'} procuram."
        ),
        hero_cta="Falar no WhatsApp Agora",
        benefits=[
            {
                "title": "Atendimento Consultivo Personalizado",
                "desc": f"Avaliação individual para indicar a melhor opção em {offer.lower()}, entendendo exatamente o que você precisa.",
            },
            {
                "title": "Agilidade Real no WhatsApp",
                "desc": "Resposta rápida, orçamento claro e agendamento simples direto com nossa equipe.",
            },
            {
                "title": "Qualidade e Acabamento Comprovados",
                "desc": f"Referência em {req.niche.lower()} com foco em resultado visível e satisfação.",
            },
            {
                "title": "Transparência do Início ao Fim",
                "desc": "Sem letras miúdas ou surpresas — você acompanha prazos, valores e orientação completa em cada etapa.",
            },
        ],
        steps=[
            {"title": "Toque no botão de WhatsApp", "desc": "Você inicia uma conversa direta com nossa equipe em poucos segundos."},
            {"title": "Entendimento da sua necessidade", "desc": "Fazemos uma triagem rápida e tiramos todas as suas dúvidas."},
            {"title": "Atendimento & Resultado", "desc": f"Iniciamos ou agendamos seu atendimento na {req.client_name} com total suporte."},
        ],
        testimonials=[
            {"author": "Mariana S. · Cliente Verificada", "quote": f"Atendimento impecável da {req.client_name}! Desde o primeiro contato no WhatsApp me senti super segura."},
            {"author": "Ricardo M. · Cliente Verificado", "quote": "Superou minhas expectativas em qualidade, agilidade e atenção aos detalhes. Recomendo muito!"},
            {"author": "Camila F. · Cliente Verificada", "quote": "Excelente experiência do início ao fim. Equipe muito preparada e transparente."},
        ],
        faqs=[
            {"q": "Como funciona o primeiro atendimento?", "a": "Basta clicar em qualquer botão de WhatsApp desta página para falar direto com nossa equipe e tirar dúvidas sem compromisso."},
            {"q": "Vocês atendem com horário marcado?", "a": "Sim! Organizamos os horários pelo WhatsApp para que você seja atendido com pontualidade e calma."},
            {"q": "Quais são as formas de pagamento?", "a": "Trabalhamos com Pix, cartões de crédito e condições facilitadas apresentadas na avaliação."},
            {"q": "Onde fica localizada a empresa?", "a": f"Atendemos{city_txt or ' em nossa região'} com estrutura preparada e fácil acesso. Envie um oi no WhatsApp para receber a localização exata."},
        ],
    )
    is_mock = True

    if req.use_ai and settings.gemini_api_key:
        try:
            from google import genai

            prompt = (
                "Você é copywriter especialista em Landing Pages de altíssima conversão para negócios locais.\n"
                f"Empresa: {req.client_name}\nNicho: {req.niche}\nOferta: {offer}\nCidade: {req.city or 'Brasil'}\n"
                f"Público: {req.target_audience or 'Público qualificado'}\n\n"
                "Retorne APENAS um JSON válido com as chaves exatas:\n"
                "{\n"
                '  "hero_badge": "curta de 3 a 6 palavras",\n'
                '  "hero_headline": "headline forte e persuasiva de até 12 palavras em PT-BR",\n'
                '  "hero_subheadline": "subtítulo de até 24 palavras",\n'
                '  "hero_cta": "texto curto do botão (ex: Solicitar Atendimento no WhatsApp)",\n'
                '  "benefits": [{"title": "...", "desc": "..."} (4 itens)],\n'
                '  "steps": [{"title": "...", "desc": "..."} (3 itens)],\n'
                '  "testimonials": [{"author": "...", "quote": "..."} (3 itens)],\n'
                '  "faqs": [{"q": "...", "a": "..."} (4 itens)]\n'
                "}"
            )
            gclient = genai.Client(api_key=settings.gemini_api_key)
            resp = gclient.models.generate_content(model=settings.gemini_model, contents=prompt)
            raw = (resp.text or "").strip()
            s_idx, e_idx = raw.find("{"), raw.rfind("}")
            if s_idx != -1 and e_idx > s_idx:
                parsed = json.loads(raw[s_idx : e_idx + 1])
                if isinstance(parsed, dict) and parsed.get("hero_headline"):
                    copy_data = LandingPageSectionCopy(
                        hero_badge=str(parsed.get("hero_badge") or copy_data.hero_badge),
                        hero_headline=str(parsed.get("hero_headline") or copy_data.hero_headline),
                        hero_subheadline=str(parsed.get("hero_subheadline") or copy_data.hero_subheadline),
                        hero_cta=str(parsed.get("hero_cta") or copy_data.hero_cta),
                        benefits=parsed.get("benefits") or copy_data.benefits,
                        steps=parsed.get("steps") or copy_data.steps,
                        testimonials=parsed.get("testimonials") or copy_data.testimonials,
                        faqs=parsed.get("faqs") or copy_data.faqs,
                    )
                    is_mock = False
        except Exception:
            pass

    html_code = _render_landing_page_html(req, copy_data)
    why_sells, elements, client_explanation_wa = _build_client_conversion_guide(
        req,
        offer,
        ig_handle,
    )
    whatsapp_pitch = (
        f"Olá! Preparei um *modelo demonstrativo exclusivo da nova Landing Page* para a *{req.client_name}* "
        f"com a identidade da marca, Instagram {ig_handle} integrado e botão flutuante do WhatsApp.\n\n"
        f"Veja a prévia interativa (no celular ou computador) e me diga o que achou!"
    )

    return LandingPageGenerateResponse(
        is_mock_ai=is_mock,
        style=req.style,
        copy=copy_data,
        html_code=html_code,
        whatsapp_pitch=whatsapp_pitch,
        why_landing_page_sells=why_sells,
        element_explanations=elements,
        client_explanation_whatsapp=client_explanation_wa,
    )

