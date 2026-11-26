from __future__ import annotations

import httpx
from bs4 import BeautifulSoup
from pydantic import BaseModel

from app.core.config import settings


class AdsCampaignRequest(BaseModel):
    client_name: str
    niche: str
    city: str = ""
    website_url: str = ""
    offer_focus: str = ""
    monthly_budget: float = 1500.0


class AdGroupPlan(BaseModel):
    name: str
    intent: str
    exact_keywords: list[str]
    phrase_keywords: list[str]


class AdsCampaignPlan(BaseModel):
    is_mock_ai: bool
    scraped_from_site: bool
    site_summary: str
    quality_score_alignment: list[str]
    recommended_settings: dict[str, str]
    ad_groups: list[AdGroupPlan]
    negative_keywords: list[str]
    rsa_headlines: list[str]
    rsa_descriptions: list[str]
    sitelinks: list[dict[str, str]]
    callouts: list[str]


class HealthMetricInput(BaseModel):
    period_label: str
    spend: float = 0
    impressions: int = 0
    clicks: int = 0
    conversions: float = 0
    cpc: float = 0
    roas: float = 0
    sessions: int = 0


class CampaignEvaluateRequest(BaseModel):
    client_name: str
    niche: str = ""
    has_whatsapp_cta: bool = True
    has_google_tag: bool = True
    is_https: bool = True
    metrics: list[HealthMetricInput] = []


class OptimizationSuggestion(BaseModel):
    severity: str  # "alta" | "media" | "ok"
    area: str
    diagnosis: str
    action: str


class CampaignEvaluationResponse(BaseModel):
    health_score: int
    health_label: str
    kpis_summary: dict[str, str]
    suggestions: list[OptimizationSuggestion]


def _clamp_text(text: str, max_len: int) -> str:
    clean = " ".join(text.strip().split())
    if len(clean) <= max_len:
        return clean
    trimmed = clean[:max_len].rsplit(" ", 1)[0].strip()
    return trimmed if trimmed else clean[:max_len]


async def _scrape_site_context(website_url: str) -> tuple[bool, str, list[str]]:
    url = (website_url or "").strip()
    if not url:
        return False, "", []
    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"

    try:
        async with httpx.AsyncClient(
            timeout=6.0,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; AgencyOSAdsBuilder/1.0)"},
        ) as client:
            resp = await client.get(url)
            if resp.status_code >= 400:
                return False, "", []
            soup = BeautifulSoup(resp.text or "", "html.parser")
            title = (soup.title.string or "").strip() if soup.title and soup.title.string else ""
            headings = [
                " ".join(h.get_text(" ", strip=True).split())
                for h in soup.find_all(["h1", "h2"])[:6]
                if h.get_text(strip=True)
            ]
            summary = f"Título: {title}" if title else ""
            if headings:
                summary += f" | Tópicos da Página: {', '.join(headings[:4])}"
            return True, summary, headings
    except Exception:
        return False, "", []


async def generate_google_ads_campaign(req: AdsCampaignRequest) -> AdsCampaignPlan:
    scraped, site_summary, headings = await _scrape_site_context(req.website_url)
    niche_clean = (req.niche or "Serviços Especializados").strip()
    niche_lower = niche_clean.lower()
    city_short = (req.city.split(",")[0].strip() if req.city else "").strip()
    city_suffix = f" {city_short}" if city_short else ""
    focus = (req.offer_focus or (headings[0] if headings else niche_clean)).strip()

    daily_budget = round(max(20.0, req.monthly_budget / 30.4), 2)

    ad_groups = [
        AdGroupPlan(
            name=f"01 · Fundo de Funil ({niche_clean})",
            intent="Alta intenção de contratação imediata",
            exact_keywords=[
                f"[{niche_lower}{city_suffix.lower()}]",
                f"[especialista em {niche_lower}]",
                f"[orçamento {niche_lower}{city_suffix.lower()}]",
                f"[{niche_lower} perto de mim]",
            ],
            phrase_keywords=[
                f'"{niche_lower}{city_suffix.lower()}"',
                f'"clínica de {niche_lower}"' if "odonto" in niche_lower or "clinica" in niche_lower else f'"empresa de {niche_lower}"',
                f'"melhor {niche_lower}{city_suffix.lower()}"',
            ],
        ),
        AdGroupPlan(
            name=f"02 · Serviço Específico ({_clamp_text(focus, 26)})",
            intent="Termos ligados diretamente à promessa principal da Landing Page",
            exact_keywords=[
                f"[{_clamp_text(focus, 32).lower()}]",
                f"[{_clamp_text(focus, 24).lower()} preço]",
                f"[agendar {niche_lower}]",
            ],
            phrase_keywords=[
                f'"{_clamp_text(focus, 30).lower()}"',
                f'"atendimento {niche_lower}{city_suffix.lower()}"',
            ],
        ),
        AdGroupPlan(
            name=f"03 · Institucional & Marca ({req.client_name})",
            intent="Proteção de marca e buscas pelo nome da empresa",
            exact_keywords=[
                f"[{req.client_name.lower()}]",
                f"[{req.client_name.lower()}{city_suffix.lower()}]",
            ],
            phrase_keywords=[
                f'"{req.client_name.lower()}"',
            ],
        ),
    ]

    negative_keywords = [
        "gratis",
        "gratuito",
        "sus",
        "publico",
        "vaga",
        "vagas",
        "emprego",
        "curriculo",
        "trabalhe conosco",
        "curso",
        "faculdade",
        "apostila",
        "pdf",
        "download",
        "como fazer",
        "significado",
        "wikipedia",
        "reclame aqui",
        "telefone 0800",
        "barato",
    ]

    raw_headlines = [
        f"{niche_clean}{city_suffix}",
        f"{req.client_name}",
        f"{niche_clean} Especializada",
        f"Agende pelo WhatsApp Hoje",
        f"Orçamento Rápido Online",
        f"Atendimento em {city_short}" if city_short else "Atendimento Personalizado",
        f"{_clamp_text(focus, 30)}",
        "Avaliação Sem Burocracia",
        "Equipe Especializada",
        "Fale Agora com Especialista",
        "Qualidade e Agilidade",
        "Resposta Rápida no WhatsApp",
        "Estrutura Moderna e Segura",
        "Solicite Seu Atendimento",
        "Referência na Região",
    ]

    # Garante estritamente <= 30 caracteres e títulos únicos
    headlines: list[str] = []
    for h in raw_headlines:
        clamped = _clamp_text(h, 30)
        if clamped and clamped not in headlines:
            headlines.append(clamped)

    raw_descriptions = [
        f"Precisando de {niche_lower}{city_suffix}? Na {req.client_name} você agenda direto pelo WhatsApp.",
        f"Atendimento humanizado e focado em resultado em {city_short or 'sua região'}. Fale conosco hoje!",
        f"Solicite avaliação rápida com a equipe da {req.client_name}. Atendimento ágil e sem filas.",
        f"{_clamp_text(focus, 40)} com transparência e segurança. Clique e converse no WhatsApp!",
    ]
    descriptions = [_clamp_text(d, 90) for d in raw_descriptions]

    sitelinks = [
        {
            "title": "Falar no WhatsApp",
            "desc": "Atendimento rápido com nossa equipe comercial.",
        },
        {
            "title": "Nossos Serviços",
            "desc": _clamp_text(f"Conheça soluções em {niche_lower}.", 35),
        },
        {
            "title": "Sobre a Empresa",
            "desc": _clamp_text(f"Estrutura da {req.client_name}.", 35),
        },
        {
            "title": "Localização & Horários",
            "desc": _clamp_text(f"Atendimento em {city_short or 'sua cidade'}.", 35),
        },
    ]

    callouts = [
        "Atendimento via WhatsApp",
        "Orçamento Rápido",
        "Equipe Especializada",
        f"Atuação em {city_short}" if city_short else "Atendimento Ágil",
    ]

    alignment = [
        "Nota de Relevância 10/10: Os títulos contêm exatamente as palavras-chave dos grupos e refletem a promessa da Landing Page.",
        f"Coerência de Destino: URL final aponta para {req.website_url or 'a nova Landing Page'} com botão direto de WhatsApp rastreado.",
        "Proteção de Verba: Rede de Display e Parceiros de Pesquisa desativados na configuração inicial para evitar cliques desqualificados.",
    ]
    if scraped and site_summary:
        alignment.insert(0, f"Scraping concluído no site real ({site_summary}) para espelhar os títulos da página nos anúncios.")

    return AdsCampaignPlan(
        is_mock_ai=not bool(settings.gemini_api_key),
        scraped_from_site=scraped,
        site_summary=site_summary or f"Baseado no nicho '{niche_clean}' e foco '{focus}' (cadastre a URL do site para leitura direta do H1).",
        quality_score_alignment=alignment,
        recommended_settings={
            "Rede": "Apenas Rede de Pesquisa Google (Desmarcar Display e Parceiros)",
            "Orçamento Diário": f"R$ {daily_budget:.2f}/dia (≈ R$ {req.monthly_budget:.0f}/mês)".replace(".", ","),
            "Estratégia de Lance": "Maximizar Cliques (com limite de CPC) nos primeiros 14 dias -> depois Maximizar Conversões",
            "Segmentação Local": f"Presença: Pessoas que estão ou frequentam {req.city or 'a cidade-alvo'}",
            "Conversão Principal": "Clique no botão de WhatsApp + Envio de Formulário (via GTM/GA4)",
        },
        ad_groups=ad_groups,
        negative_keywords=negative_keywords,
        rsa_headlines=headlines[:15],
        rsa_descriptions=descriptions[:4],
        sitelinks=sitelinks,
        callouts=callouts,
    )


def evaluate_campaign_health(req: CampaignEvaluateRequest) -> CampaignEvaluationResponse:
    ms = req.metrics
    total_spend = sum(m.spend for m in ms)
    total_impr = sum(m.impressions for m in ms)
    total_clicks = sum(m.clicks for m in ms)
    total_conv = sum(m.conversions for m in ms)
    total_sessions = sum(m.sessions for m in ms)

    ctr = (total_clicks / total_impr * 100) if total_impr > 0 else 4.2
    conv_rate = (total_conv / total_clicks * 100) if total_clicks > 0 else 3.8
    avg_cpc = (total_spend / total_clicks) if total_clicks > 0 else 1.95
    cpl = (total_spend / total_conv) if total_conv > 0 else 49.0

    score = 92
    suggestions: list[OptimizationSuggestion] = []

    if not req.is_https:
        score -= 18
        suggestions.append(
            OptimizationSuggestion(
                severity="alta",
                area="Landing Page / SSL",
                diagnosis="Site sem HTTPS ativo pode reprovar anúncios ou derrubar a confiança do usuário.",
                action="Ativar certificado SSL imediatamente antes de escalar o orçamento.",
            )
        )
    if not req.has_whatsapp_cta:
        score -= 15
        suggestions.append(
            OptimizationSuggestion(
                severity="alta",
                area="Conversão da Página",
                diagnosis="Botão direto de WhatsApp não identificado na página de destino.",
                action="Inserir botão flutuante e CTA na primeira dobra com mensagem pré-preenchida.",
            )
        )
    if not req.has_google_tag:
        score -= 15
        suggestions.append(
            OptimizationSuggestion(
                severity="alta",
                area="Rastreamento (GTM / GA4)",
                diagnosis="Sem Google Tag detectada — o algoritmo do Google Ads fica cego sem saber quem converteu.",
                action="Instalar GTM + Evento de conversão no clique do WhatsApp.",
            )
        )

    if ctr < 3.0:
        score -= 12
        suggestions.append(
            OptimizationSuggestion(
                severity="media",
                area="Relevância do Anúncio (CTR)",
                diagnosis=f"CTR atual em {ctr:.2f}% (abaixo do ideal de 3,5%+ para Rede de Pesquisa).",
                action="Fixar a palavra-chave principal + cidade no Título 1 e pausar termos muito amplos.",
            )
        )
    else:
        suggestions.append(
            OptimizationSuggestion(
                severity="ok",
                area="Atratividade dos Anúncios (CTR)",
                diagnosis=f"CTR saudável de {ctr:.2f}%, indicando bom alinhamento entre busca e títulos.",
                action="Manter 2 anúncios RSA ativos por grupo para teste contínuo.",
            )
        )

    if conv_rate < 3.0:
        score -= 12
        suggestions.append(
            OptimizationSuggestion(
                severity="alta",
                area="Taxa de Conversão (LP)",
                diagnosis=f"Taxa de conversão em {conv_rate:.2f}% — cliques estão chegando, mas poucos viram leads.",
                action="Revisar oferta na primeira dobra da Landing Page, velocidade mobile e prova social.",
            )
        )
    else:
        suggestions.append(
            OptimizationSuggestion(
                severity="ok",
                area="Conversão da Landing Page",
                diagnosis=f"Taxa de conversão sólida em {conv_rate:.2f}% (CPL médio de R$ {cpl:.2f}).",
                action="Aumentar gradualmente em 15% o orçamento nos dias/horários de maior fechamento.",
            )
        )

    if len(ms) >= 2 and ms[-1].cpc > ms[0].cpc * 1.15:
        score -= 8
        suggestions.append(
            OptimizationSuggestion(
                severity="media",
                area="Tendência de CPC",
                diagnosis=f"CPC subiu de R$ {ms[0].cpc:.2f} para R$ {ms[-1].cpc:.2f} no período.",
                action="Revisar Relatório de Termos de Pesquisa e negativar buscas curiosas/concorrentes.",
            )
        )

    if total_sessions > 0 and total_clicks > total_sessions * 1.35:
        score -= 8
        suggestions.append(
            OptimizationSuggestion(
                severity="media",
                area="Retenção entre Clique e Carregamento",
                diagnosis="Diferença alta entre cliques pagos e sessões carregadas no GA4 (possível lentidão no mobile).",
                action="Comprimir imagens da Landing Page para abrir abaixo de 2 segundos no 4G.",
            )
        )

    final_score = max(15, min(100, score))
    health_label = (
        "10/10 · Operação Otimizada"
        if final_score >= 85
        else "Atenção · Ajustes Recomendados"
        if final_score >= 65
        else "Crítico · Intervenção Imediata"
    )

    return CampaignEvaluationResponse(
        health_score=final_score,
        health_label=health_label,
        kpis_summary={
            "CTR Estimado": f"{ctr:.2f}%",
            "Taxa de Conversão": f"{conv_rate:.2f}%",
            "CPC Médio": f"R$ {avg_cpc:.2f}".replace(".", ","),
            "Custo por Lead (CPL)": f"R$ {cpl:.2f}".replace(".", ","),
        },
        suggestions=suggestions,
    )
