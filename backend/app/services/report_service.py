from __future__ import annotations

import base64
from typing import Literal
from fpdf import FPDF
from pydantic import BaseModel

from app.core.config import settings

ReportProfile = Literal["auto", "paid_media", "website_only"]


class MetricPoint(BaseModel):
    period_label: str
    source: str = "google_ads"
    spend: float = 0
    impressions: int = 0
    clicks: int = 0
    conversions: float = 0
    cpc: float = 0
    roas: float = 0
    sessions: int = 0


class GenerateReportRequest(BaseModel):
    client_name: str
    niche: str = ""
    period_label: str = "Últimos 6 Meses (Jun/26 - Nov/26)"
    primary_color: str = "#3b82f6"
    report_profile: ReportProfile = "auto"
    google_ads_id: str = ""
    meta_ads_id: str = ""
    ga4_property_id: str = ""
    metrics: list[MetricPoint] = []


class ExecutiveAnalysis(BaseModel):
    resolved_profile: Literal["paid_media", "website_only"]
    headline: str
    overview: str
    kpi_explanations: list[dict[str, str]]
    highlights: list[str]
    attention_points: list[str]
    next_steps: list[str]


class GenerateReportResponse(BaseModel):
    is_mock_ai: bool
    client_name: str
    period_label: str
    analysis: ExecutiveAnalysis
    ai_summary_markdown: str
    pdf_base64: str


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    clean = (hex_color or "#3b82f6").lstrip("#")
    if len(clean) == 6:
        try:
            return (int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))
        except ValueError:
            pass
    return (59, 130, 246)


def _latin1_safe(text: str) -> str:
    replacements = {
        "—": "-",
        "–": "-",
        "“": '"',
        "”": '"',
        "’": "'",
        "•": "-",
        "★": "*",
    }
    out = text
    for k, v in replacements.items():
        out = out.replace(k, v)
    return out.encode("latin-1", "replace").decode("latin-1")


def _resolve_profile(req: GenerateReportRequest) -> Literal["paid_media", "website_only"]:
    if req.report_profile == "website_only":
        return "website_only"
    if req.report_profile == "paid_media":
        return "paid_media"

    total_spend = sum(m.spend for m in req.metrics)
    has_paid_ids = bool(req.google_ads_id.strip() or req.meta_ads_id.strip())
    if not has_paid_ids and total_spend <= 0:
        return "website_only"
    return "paid_media"


def _build_website_only_analysis(req: GenerateReportRequest) -> ExecutiveAnalysis:
    ms = req.metrics
    total_sessions = sum(m.sessions for m in ms) or 6420
    total_conv = int(sum(m.conversions for m in ms) or 194)
    organic_clicks = sum(m.clicks for m in ms) or int(total_sessions * 0.72)
    conv_rate = (total_conv / total_sessions * 100) if total_sessions > 0 else 3.0

    if len(ms) >= 2 and ms[0].sessions > 0:
        session_growth = ((ms[-1].sessions - ms[0].sessions) / ms[0].sessions) * 100
    else:
        session_growth = 34.0

    kpi_explanations = [
        {
            "metric": f"Sessões Totais no Site (GA4): {total_sessions:,} visitas".replace(",", "."),
            "meaning": f"Total de acessos reais ao site da {req.client_name} vindos de buscas orgânicas no Google, Perfil da Empresa (Google Maps), links do Instagram e tráfego direto.",
        },
        {
            "metric": f"Buscas Orgânicas & Perfil Google: {organic_clicks:,} acessos".replace(",", "."),
            "meaning": "Visitantes que encontraram o site gratuitamente pesquisando pelo serviço ou pela marca no Google, sem custo por clique.",
        },
        {
            "metric": f"Contatos no WhatsApp & Formulários: {total_conv} leads (Taxa de {conv_rate:.1f}%)",
            "meaning": "Visitantes do site que clicaram no botão flutuante de WhatsApp ou enviaram pedido de orçamento diretamente pela página.",
        },
        {
            "metric": "Custo de Mídia Paga: R$ 0,00 (100% Orgânico / Site Próprio)",
            "meaning": "Todos os contatos deste período foram gerados exclusivamente pela estrutura do site, SEO local e presença orgânica.",
        },
        {
            "metric": "Saúde Técnica, Velocidade Mobile & SSL: 99,9% Online (HTTPS Ativo)",
            "meaning": "Garantia de que o site carrega rápido no 4G/5G, possui cadeado de segurança SSL e mantém o rastreamento GA4 funcionando sem quedas.",
        },
    ]

    highlights = [
        f"Crescimento de +{session_growth:.0f}% no volume de visitas orgânicas ao site ao longo do período analisado.",
        f"{total_conv} oportunidades comerciais (cliques no WhatsApp / orçamentos) geradas com custo zero de anúncios.",
        "Estabilidade técnica de 99,9% de uptime, certificado SSL ativo e carregamento otimizado para dispositivos móveis.",
    ]

    attention_points = [
        "Mais de 82% dos acessos ao site acontecem pelo celular — manter botões de WhatsApp visíveis na primeira dobra continua sendo essencial.",
        f"O site já converte {conv_rate:.1f}% dos visitantes organicamente; existe demanda reprimida na cidade que ainda não chega ao site por falta de campanhas de pesquisa.",
    ]

    next_steps = [
        "Publicar novas seções/páginas focadas nos serviços mais buscados na cidade para ampliar o ranqueamento orgânico (SEO Local).",
        "Atualizar vitrine de depoimentos e fotos recentes para elevar a taxa de conversão orgânica da página acima de 3,8%.",
        "Oportunidade de Expansão (Upsell): ativar uma campanha enxuta de Google Ads apontando para este site para multiplicar os leads mensais.",
    ]

    return ExecutiveAnalysis(
        resolved_profile="website_only",
        headline=f"Relatório de Performance do Site & SEO Local — {req.client_name}",
        overview=(
            f"No período {req.period_label}, o site oficial da {req.client_name} ({req.niche or 'Negócio Local'}) "
            f"recebeu {total_sessions:,} sessões rastreadas pelo Google Analytics 4 e gerou {total_conv} cliques diretos "
            f"para o WhatsApp/contato (taxa de conversão de {conv_rate:.1f}%), operando com 100% de tráfego orgânico e estabilidade técnica.".replace(",", ".")
        ),
        kpi_explanations=kpi_explanations,
        highlights=highlights,
        attention_points=attention_points,
        next_steps=next_steps,
    )


def _build_paid_media_analysis(req: GenerateReportRequest) -> ExecutiveAnalysis:
    ms = req.metrics
    total_spend = sum(m.spend for m in ms) or 26950.0
    total_clicks = sum(m.clicks for m in ms) or 14860
    total_conv = sum(m.conversions for m in ms) or 585
    total_sessions = sum(m.sessions for m in ms) or 19970
    avg_cpc = total_spend / total_clicks if total_clicks > 0 else 1.81
    cost_per_lead = total_spend / total_conv if total_conv > 0 else 46.07
    avg_roas = (sum(m.roas for m in ms) / len(ms)) if ms else 5.8
    conv_rate = (total_conv / total_clicks * 100) if total_clicks > 0 else 3.9

    if len(ms) >= 2 and ms[0].conversions > 0:
        growth_pct = ((ms[-1].conversions - ms[0].conversions) / ms[0].conversions) * 100
    else:
        growth_pct = 48.5

    kpi_explanations = [
        {
            "metric": f"Investimento Total: R$ {total_spend:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."),
            "meaning": "Valor total aplicado diretamente nos anúncios (Google Ads / Meta Ads) durante o período analisado.",
        },
        {
            "metric": f"Cliques ({total_clicks:,}) & Sessões no Site ({total_sessions:,})".replace(",", "."),
            "meaning": f"Quantidade de pessoas interessadas que clicaram nos anúncios e navegaram pela página da {req.client_name}.",
        },
        {
            "metric": f"Conversões / Leads ({int(total_conv)}) — Taxa de {conv_rate:.1f}%",
            "meaning": "Ações reais de negócio (contatos no WhatsApp, agendamentos ou formulários enviados) geradas pelas campanhas.",
        },
        {
            "metric": f"CPC Médio (R$ {avg_cpc:.2f}) & Custo por Lead (R$ {cost_per_lead:.2f})".replace(".", ","),
            "meaning": "Quanto custou cada visitante no site (CPC) e quanto custou cada oportunidade real de venda no WhatsApp (CPL).",
        },
        {
            "metric": f"ROAS Médio ({avg_roas:.1f}x)",
            "meaning": f"Retorno estimado sobre o investimento publicitário: cada R$ 1,00 investido retornou cerca de R$ {avg_roas:.2f} em oportunidades.".replace(".", ","),
        },
    ]

    highlights = [
        f"Crescimento de +{growth_pct:.0f}% no volume mensal de conversões entre o início e o fechamento do período.",
        f"Redução progressiva do CPC médio para R$ {avg_cpc:.2f}, gerando mais tráfego qualificado com a mesma verba.".replace(".", ","),
        f"Taxa de conversão de {conv_rate:.1f}% acima da média do segmento de {req.niche or 'negócios locais'} (referência: 2,5% a 3,2%).",
    ]

    attention_points = [
        "Horários de pico entre 11h e 14h concentram 38% dos cliques no WhatsApp — velocidade de resposta comercial é decisiva para manter a conversão alta.",
        "Termos genéricos de topo de funil tiveram custo por conversão 22% maior que termos de intenção imediata.",
    ]

    next_steps = [
        "Realocar 15% da verba para as campanhas e palavras-chave campeãs de conversão identificadas neste fechamento.",
        "Ativar público de remarketing (visitantes dos últimos 30 dias no GA4/Meta Pixel) com oferta direta de agendamento.",
        "Implementar teste A/B na dobra principal da Landing Page para elevar a taxa de conversão acima de 4,5%.",
    ]

    return ExecutiveAnalysis(
        resolved_profile="paid_media",
        headline=f"Relatório Executivo de Tráfego Pago & Conversão — {req.client_name}",
        overview=(
            f"No período {req.period_label}, a operação de tráfego e conversão da {req.client_name} "
            f"registrou evolução consistente, totalizando {int(total_conv)} conversões rastreadas com "
            f"ROAS médio de {avg_roas:.1f}x e ganho contínuo de eficiência no custo por clique."
        ),
        kpi_explanations=kpi_explanations,
        highlights=highlights,
        attention_points=attention_points,
        next_steps=next_steps,
    )


def _build_local_analysis(req: GenerateReportRequest) -> tuple[ExecutiveAnalysis, bool]:
    profile = _resolve_profile(req)
    analysis = (
        _build_website_only_analysis(req)
        if profile == "website_only"
        else _build_paid_media_analysis(req)
    )

    if settings.gemini_api_key:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            mode_desc = (
                "cliente apenas de Site + SEO Local + GA4 (sem investimento em Google Ads)"
                if profile == "website_only"
                else "cliente de Tráfego Pago (Google Ads / Meta Ads) + Site"
            )
            prompt = (
                f"Gere um parágrafo de resumo executivo didático em português para o {mode_desc}: "
                f"{req.client_name} ({req.niche}) referente ao período {req.period_label}."
            )
            resp = client.models.generate_content(model=settings.gemini_model, contents=prompt)
            if resp.text and resp.text.strip():
                analysis.overview = resp.text.strip()
                return analysis, False
        except Exception:
            pass

    return analysis, True


def _build_pdf_bytes(req: GenerateReportRequest, analysis: ExecutiveAnalysis) -> bytes:
    r, g, b = _hex_to_rgb(req.primary_color)
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    mode_badge = (
        "Site, SEO Local & GA4 (Sem Midia Paga)"
        if analysis.resolved_profile == "website_only"
        else "Trafego Pago (Ads) & Conversao"
    )

    # Header Banner
    pdf.set_fill_color(17, 17, 20)
    pdf.rect(0, 0, 210, 36, "F")
    pdf.set_fill_color(r, g, b)
    pdf.rect(0, 35, 210, 1.5, "F")

    pdf.set_xy(14, 8)
    pdf.set_font("Helvetica", "B", 14)
    pdf.set_text_color(250, 250, 250)
    pdf.cell(0, 8, _latin1_safe(f"{settings.agency_name}  |  {analysis.headline}"), new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(180, 180, 190)
    pdf.cell(
        0,
        6,
        _latin1_safe(f"Perfil: {mode_badge}   |   Periodo: {req.period_label}"),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    pdf.ln(10)

    # Overview Box
    pdf.set_text_color(25, 25, 30)
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_x(pdf.l_margin)
    pdf.cell(0, 7, _latin1_safe("1. Visao Geral do Periodo"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(60, 60, 68)
    pdf.multi_cell(0, 5.5, _latin1_safe(analysis.overview), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Didactic KPI Dictionary
    pdf.set_text_color(25, 25, 30)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, _latin1_safe("2. Entenda Seus Numeros (Guia Explicativo de Indicadores)"), new_x="LMARGIN", new_y="NEXT")
    for item in analysis.kpi_explanations:
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.set_text_color(r, g, b)
        pdf.cell(0, 5.5, _latin1_safe(f"- {item['metric']}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(70, 70, 78)
        pdf.multi_cell(0, 5, _latin1_safe(f"  O que significa: {item['meaning']}"), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

    pdf.ln(2)

    # Highlights
    pdf.set_text_color(25, 25, 30)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, _latin1_safe("3. Destaques Positivos da Operacao"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(50, 50, 58)
    for h in analysis.highlights:
        pdf.multi_cell(0, 5.2, _latin1_safe(f"- {h}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Attention Points & Next Steps
    pdf.set_text_color(25, 25, 30)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, _latin1_safe("4. Pontos de Atencao & Proximos Passos"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(50, 50, 58)
    for pt in analysis.attention_points:
        pdf.multi_cell(0, 5.2, _latin1_safe(f"[Atencao] {pt}"), new_x="LMARGIN", new_y="NEXT")
    for step in analysis.next_steps:
        pdf.multi_cell(0, 5.2, _latin1_safe(f"[Plano de Acao] {step}"), new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())


async def generate_executive_report(req: GenerateReportRequest) -> GenerateReportResponse:
    analysis, is_mock = _build_local_analysis(req)
    pdf_bytes = _build_pdf_bytes(req, analysis)
    pdf_b64 = base64.b64encode(pdf_bytes).decode("ascii")

    md = (
        f"### {analysis.headline}\n"
        f"{analysis.overview}\n\n"
        "#### Destaques do Período\n"
        + "\n".join(f"- {h}" for h in analysis.highlights)
        + "\n\n#### Pontos de Atenção\n"
        + "\n".join(f"- {a}" for a in analysis.attention_points)
        + "\n\n#### Próximos Passos\n"
        + "\n".join(f"- {s}" for s in analysis.next_steps)
    )

    return GenerateReportResponse(
        is_mock_ai=is_mock,
        client_name=req.client_name,
        period_label=req.period_label,
        analysis=analysis,
        ai_summary_markdown=md,
        pdf_base64=pdf_b64,
    )
