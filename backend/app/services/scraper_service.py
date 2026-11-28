from __future__ import annotations

import asyncio
import re
import httpx
from bs4 import BeautifulSoup
from pydantic import BaseModel

from app.core.config import settings
from app.services.places_service import search_local_businesses

HEX_COLOR_RE = re.compile(r"#(?:[0-9a-fA-F]{6})\b")
EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
IG_RE = re.compile(r"https?://(?:www\.)?instagram\.com/([a-zA-Z0-9._]+)", re.I)
WA_PHONE_RE = re.compile(r"(?:wa\.me/|api\.whatsapp\.com/send\?phone=)(\d{10,14})")

NICHE_DEFAULT_PALETTES: dict[str, dict[str, str]] = {
    "odonto": {"primary": "#0ea5e9", "secondary": "#0f172a", "accent": "#38bdf8"},
    "estetica": {"primary": "#d97706", "secondary": "#18181b", "accent": "#f59e0b"},
    "advocacia": {"primary": "#2563eb", "secondary": "#111827", "accent": "#60a5fa"},
    "imob": {"primary": "#b45309", "secondary": "#18181b", "accent": "#fbbf24"},
    "energia": {"primary": "#10b981", "secondary": "#0f172a", "accent": "#34d399"},
    "default": {"primary": "#3b82f6", "secondary": "#111827", "accent": "#60a5fa"},
}


class SiteAuditReport(BaseModel):
    has_website: bool
    is_https: bool = False
    reachable: bool = False
    page_title: str = ""
    meta_description: str = ""
    has_whatsapp_cta: bool = False
    has_google_tag: bool = False
    has_meta_pixel: bool = False
    has_mobile_viewport: bool = False
    instagram_handle: str = ""
    extracted_email: str = ""
    extracted_phone: str = ""
    detected_colors: dict[str, str]
    opportunity_score: int
    issues: list[str]
    pitch_hooks: list[str]


class AuditedProspectCandidate(BaseModel):
    company_name: str
    niche: str
    city: str
    phone: str = ""
    website_url: str = ""
    google_rating: float | None = None
    reviews_count: int = 0
    opportunities: list[str] = []
    audit: SiteAuditReport


class AuditedDiscoveryResponse(BaseModel):
    is_mock: bool
    query: str
    results: list[AuditedProspectCandidate]


class SiteShowcaseRequest(BaseModel):
    company_name: str
    niche: str = "Negócio Local"
    city: str = "Sua Região"
    phone: str = "(11) 99999-0000"
    website_url: str = ""
    primary_color: str = ""
    issues: list[str] = []


class SiteShowcaseResponse(BaseModel):
    company_name: str
    primary_color: str
    proposal_text: str
    showcase_html: str


def _pick_palette_for_niche(niche: str) -> dict[str, str]:
    lower = (niche or "").lower()
    for key, palette in NICHE_DEFAULT_PALETTES.items():
        if key != "default" and key in lower:
            return dict(palette)
    return dict(NICHE_DEFAULT_PALETTES["default"])


async def audit_company_website(website_url: str, niche: str = "") -> SiteAuditReport:
    palette = _pick_palette_for_niche(niche)
    clean_url = (website_url or "").strip()

    if not clean_url:
        return SiteAuditReport(
            has_website=False,
            is_https=False,
            reachable=False,
            detected_colors=palette,
            opportunity_score=95,
            issues=[
                "Sem site próprio cadastrado no Google",
                "Sem página de captura com botão direto para WhatsApp",
                "Sem Pixel da Meta ou Tag de Conversão do Google Ads",
            ],
            pitch_hooks=[
                "Criar Landing Page de alta conversão com identidade visual própria",
                "Integrar botão flutuante de WhatsApp com rastreamento de cliques",
                "Instalar Google Tag (GA4/Ads) e Meta Pixel para remarketing",
            ],
        )

    if not clean_url.startswith(("http://", "https://")):
        clean_url = f"https://{clean_url}"

    is_https = clean_url.startswith("https://")
    issues: list[str] = []
    hooks: list[str] = []
    score = 35

    if not is_https:
        issues.append("Site sem certificado SSL seguro (HTTP)")
        hooks.append("Migrar para HTTPS seguro para evitar bloqueio no navegador")
        score += 20

    try:
        async with httpx.AsyncClient(
            timeout=5.0,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; AgencyOSAuditor/1.2)"},
        ) as client:
            resp = await client.get(clean_url)
            html = resp.text or ""
    except Exception:
        return SiteAuditReport(
            has_website=True,
            is_https=is_https,
            reachable=False,
            detected_colors=palette,
            opportunity_score=85,
            issues=[
                "Site fora do ar ou com carregamento muito lento",
                "Sem rastreamento ativo de conversões (Google Ads / Meta Pixel)",
            ],
            pitch_hooks=[
                "Substituir site instável por Landing Page rápida e responsiva",
                "Configurar rastreamento profissional de leads no WhatsApp",
            ],
        )

    soup = BeautifulSoup(html, "html.parser")
    title = (soup.title.string or "").strip() if soup.title and soup.title.string else ""
    meta_desc = ""
    desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.I)})
    if desc_tag and desc_tag.get("content"):
        meta_desc = str(desc_tag.get("content")).strip()

    has_viewport = bool(soup.find("meta", attrs={"name": re.compile(r"^viewport$", re.I)}))
    theme_tag = soup.find("meta", attrs={"name": re.compile(r"^theme-color$", re.I)})
    if theme_tag and theme_tag.get("content"):
        m = HEX_COLOR_RE.search(str(theme_tag.get("content")))
        if m:
            palette["primary"] = m.group(0)

    # Extração de contatos diretamente do site (Instagram, E-mail e WhatsApp)
    ig_match = IG_RE.search(html)
    ig_handle = ""
    if ig_match:
        cand_ig = ig_match.group(1).strip("/")
        if cand_ig.lower() not in {"p", "reel", "reels", "stories", "explore", "accounts"}:
            ig_handle = f"@{cand_ig}"

    emails_found = [
        em for em in EMAIL_RE.findall(html)
        if not em.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".svg", ".css", ".js"))
        and "wixpress" not in em.lower()
        and "sentry" not in em.lower()
    ]
    extracted_email = emails_found[0] if emails_found else ""

    wa_match = WA_PHONE_RE.search(html)
    extracted_phone = wa_match.group(1) if wa_match else ""

    lower_html = html.lower()
    has_whatsapp = any(
        token in lower_html
        for token in ("wa.me/", "api.whatsapp.com", "whatsapp")
    )
    has_google_tag = any(
        token in lower_html
        for token in ("googletagmanager.com", "gtag(", "g-4", "aw-")
    )
    has_meta_pixel = any(
        token in lower_html
        for token in ("connect.facebook.net", "fbq(", "fbevents.js")
    )

    if not has_whatsapp:
        issues.append("Sem chamada direta (CTA) para WhatsApp na página")
        hooks.append("Adicionar CTA direto para WhatsApp com mensagem pré-preenchida")
        score += 20
    if not has_google_tag:
        issues.append("Sem Google Tag (GA4 / Google Ads) instalada")
        hooks.append("Instalar Google Tag Manager + GA4 para medir cada lead gerado")
        score += 20
    if not has_meta_pixel:
        issues.append("Sem Meta Pixel instalado (perde público de remarketing no Instagram)")
        hooks.append("Configurar Meta Pixel e API de Conversões para anúncios no Instagram")
        score += 15
    if not has_viewport:
        issues.append("Site não adaptado para celular (sem tag mobile viewport)")
        hooks.append("Recriar Landing Page 100% responsiva (Mobile-First)")
        score += 12
    if not meta_desc:
        issues.append("SEO local incompleto (sem meta description para o Google)")
        hooks.append("Otimizar SEO local para ranquear nas buscas da cidade")
        score += 8

    if not issues:
        issues.append("Site institucional genérico sem foco em conversão de tráfego pago")
        hooks.append("Criar página dedicada de campanha com prova social e oferta clara")

    return SiteAuditReport(
        has_website=True,
        is_https=is_https,
        reachable=True,
        page_title=title,
        meta_description=meta_desc,
        has_whatsapp_cta=has_whatsapp,
        has_google_tag=has_google_tag,
        has_meta_pixel=has_meta_pixel,
        has_mobile_viewport=has_viewport,
        instagram_handle=ig_handle,
        extracted_email=extracted_email,
        extracted_phone=extracted_phone,
        detected_colors=palette,
        opportunity_score=min(98, score),
        issues=issues,
        pitch_hooks=hooks,
    )


async def discover_and_audit_businesses(niche: str, city: str) -> AuditedDiscoveryResponse:
    places_resp = await search_local_businesses(niche, city)
    sem = asyncio.Semaphore(8)

    async def _audit_candidate(candidate) -> AuditedProspectCandidate:
        if places_resp.is_mock:
            palette = _pick_palette_for_niche(candidate.niche)
            audit = SiteAuditReport(
                has_website=bool(candidate.website_url),
                is_https=candidate.website_url.startswith("https://"),
                reachable=bool(candidate.website_url),
                detected_colors=palette,
                opportunity_score=95 if not candidate.website_url else 78,
                issues=["Sem site próprio cadastrado" if not candidate.website_url else "Sem Meta Pixel/GA4"],
                pitch_hooks=["Criar Landing Page de alta conversão"],
            )
        else:
            async with sem:
                audit = await audit_company_website(candidate.website_url, candidate.niche)

        phone_final = candidate.phone or audit.extracted_phone
        combined_opps = list(dict.fromkeys([*candidate.opportunities, *audit.issues[:2]]))
        return AuditedProspectCandidate(
            company_name=candidate.company_name,
            niche=candidate.niche,
            city=candidate.city,
            phone=phone_final,
            website_url=candidate.website_url,
            google_rating=candidate.google_rating,
            reviews_count=candidate.reviews_count,
            opportunities=combined_opps,
            audit=audit,
        )

    audited_results = list(
        await asyncio.gather(*(_audit_candidate(c) for c in places_resp.results))
    )
    audited_results.sort(key=lambda item: item.audit.opportunity_score, reverse=True)
    return AuditedDiscoveryResponse(
        is_mock=places_resp.is_mock,
        query=places_resp.query,
        results=audited_results,
    )


def generate_site_showcase(req: SiteShowcaseRequest) -> SiteShowcaseResponse:
    palette = _pick_palette_for_niche(req.niche)
    primary = (req.primary_color or palette["primary"]).strip() or "#3b82f6"
    niche_label = (req.niche or "Atendimento Especializado").strip()
    city_label = (req.city or "Sua Região").strip()
    phone_label = (req.phone or "(11) 99999-0000").strip()

    issues_list = req.issues or [
        "Sem página de alta conversão otimizada para celular",
        "Sem rastreamento de cliques no WhatsApp (Google Tag & Meta Pixel)",
    ]

    proposal_text = (
        f"Olá! Analisei a presença digital da *{req.company_name}* em {city_label} e "
        f"criei uma prévia visual de como um novo site estruturado para conversão pode posicionar a sua marca.\n\n"
        f"🔍 *O que identificamos hoje:*\n"
        + "\n".join(f"• {item}" for item in issues_list[:3])
        + "\n\n🚀 *O que já deixamos pronto nesse modelo para vocês:*\n"
        "• Design moderno na identidade visual da empresa (100% rápido no celular)\n"
        "• Botão de WhatsApp integrado com rastreamento de origem do cliente\n"
        "• Integração com Google Analytics 4, Google Ads e Pixel da Meta\n\n"
        "Posso te mandar o link ou print dessa prévia que montei para a sua empresa?"
    )

    showcase_html = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>{req.company_name} — Prévia de Site & Proposta</title>
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: #09090b;
    color: #f4f4f5;
    line-height: 1.5;
  }}
  .topbar {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 18px 40px;
    border-bottom: 1px solid rgba(255,255,255,0.08);
    background: #0d0d11;
  }}
  .brand {{
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-size: 18px;
  }}
  .brand-dot {{
    width: 12px;
    height: 12px;
    border-radius: 999px;
    background: {primary};
  }}
  .cta-top {{
    background: {primary};
    color: #fff;
    padding: 9px 18px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    text-decoration: none;
  }}
  .hero {{
    padding: 64px 40px;
    background: radial-gradient(circle at 85% 15%, {primary}28, transparent 48%), #09090b;
    border-bottom: 1px solid rgba(255,255,255,0.08);
  }}
  .tag {{
    display: inline-block;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    background: {primary}22;
    color: #fff;
    border: 1px solid {primary}55;
    margin-bottom: 18px;
  }}
  .hero h1 {{
    font-size: 36px;
    line-height: 1.15;
    max-width: 680px;
    margin-bottom: 16px;
  }}
  .hero p {{
    font-size: 16px;
    color: #a1a1aa;
    max-width: 580px;
    margin-bottom: 28px;
  }}
  .hero-actions {{
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    align-items: center;
  }}
  .btn-main {{
    background: {primary};
    color: #fff;
    padding: 13px 24px;
    border-radius: 10px;
    font-weight: 600;
    font-size: 14px;
    text-decoration: none;
  }}
  .btn-ghost {{
    border: 1px solid #27272a;
    background: #141418;
    color: #e4e4e7;
    padding: 13px 20px;
    border-radius: 10px;
    font-size: 14px;
    text-decoration: none;
  }}
  .grid {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 18px;
    padding: 40px;
  }}
  .feature-card {{
    background: #121216;
    border: 1px solid #232329;
    border-top: 3px solid {primary};
    border-radius: 12px;
    padding: 22px;
  }}
  .feature-card h3 {{
    font-size: 15px;
    margin-bottom: 8px;
  }}
  .feature-card p {{
    font-size: 13px;
    color: #a1a1aa;
  }}
  .integrations-banner {{
    margin: 0 40px 40px 40px;
    padding: 24px 28px;
    border-radius: 12px;
    background: #121217;
    border: 1px solid #27272a;
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 16px;
  }}
  .pill {{
    display: inline-block;
    padding: 6px 12px;
    border-radius: 6px;
    background: #18181f;
    border: 1px solid #2e2e38;
    font-size: 12px;
    margin-right: 8px;
  }}
</style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span class="brand-dot"></span>
      <span>{req.company_name}</span>
    </div>
    <a href="#contato" class="cta-top">Agendar pelo WhatsApp · {phone_label}</a>
  </header>

  <section class="hero">
    <span class="tag">{niche_label} · Referência em {city_label}</span>
    <h1>Atendimento de excelência em {niche_label.lower()} com agendamento rápido em {city_label}.</h1>
    <p>Estrutura digital pensada para transformar visitantes do Google e Instagram em clientes reais todos os dias, com atendimento imediato via WhatsApp.</p>
    <div class="hero-actions">
      <a href="#whatsapp" class="btn-main">Falar no WhatsApp Agora</a>
      <a href="#diferenciais" class="btn-ghost">Conhecer Diferenciais</a>
    </div>
  </section>

  <section class="grid" id="diferenciais">
    <div class="feature-card">
      <h3>Atendimento Imediato</h3>
      <p>Integração direta com WhatsApp e triagem rápida para não perder nenhum orçamento vindo das buscas.</p>
    </div>
    <div class="feature-card">
      <h3>Autoridade em {city_label}</h3>
      <p>Seção de avaliações reais do Google integrada na página para aumentar a confiança antes do contato.</p>
    </div>
    <div class="feature-card">
      <h3>Alta Velocidade no Celular</h3>
      <p>Carregamento instantâneo no 4G/5G com botões de ação sempre visíveis durante a navegação.</p>
    </div>
  </section>

  <section class="integrations-banner">
    <div>
      <strong style="font-size:14px;display:block;margin-bottom:4px;">Integrações Prontas para Escalar Vendas ({settings.agency_name})</strong>
      <span style="font-size:12px;color:#a1a1aa;">Página preparada para rastrear cada clique e otimizar campanhas automaticamente:</span>
    </div>
    <div>
      <span class="pill">✓ Botão WhatsApp Rastreável</span>
      <span class="pill">✓ Google Tag & GA4</span>
      <span class="pill">✓ Meta Pixel & API</span>
      <span class="pill">✓ SEO Local ({city_label})</span>
    </div>
  </section>
</body>
</html>"""

    return SiteShowcaseResponse(
        company_name=req.company_name,
        primary_color=primary,
        proposal_text=proposal_text,
        showcase_html=showcase_html,
    )
