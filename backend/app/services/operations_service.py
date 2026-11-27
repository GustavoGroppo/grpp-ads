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
