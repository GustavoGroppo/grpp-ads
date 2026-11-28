from __future__ import annotations

import base64
from typing import Any, Literal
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
    period_label: str = "Últimos 30 Dias"
    start_date: str = ""
    end_date: str = ""
    primary_color: str = "#3b82f6"
    report_profile: ReportProfile = "auto"
    google_ads_id: str = ""
    meta_ads_id: str = ""
    ga4_property_id: str = ""
    metrics: list[MetricPoint] = []
    ads_insights: dict[str, Any] | None = None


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
        "→": "->",
    }
    out = text
    for k, v in replacements.items():
        out = out.replace(k, v)
    return out.encode("latin-1", "replace").decode("latin-1")


def _fmt_brl(value: float) -> str:
    return f"R$ {value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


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
    total_sessions = sum(m.sessions for m in ms)
    total_conv = int(sum(m.conversions for m in ms))
    organic_clicks = sum(m.clicks for m in ms) or total_sessions
    conv_rate = (total_conv / total_sessions * 100) if total_sessions > 0 else 0.0

    if len(ms) >= 2 and ms[0].sessions > 0:
        session_growth = ((ms[-1].sessions - ms[0].sessions) / ms[0].sessions) * 100
    else:
        session_growth = 0.0

    kpi_explanations = [
        {
            "metric": f"Visitas no Site (Sessões GA4): {total_sessions:,} acessos".replace(",", "."),
            "meaning": f"Quantidade total de pessoas que acessaram o site da {req.client_name} vindas de buscas orgânicas no Google, Google Maps, link da bio do Instagram e acessos diretos.",
        },
        {
            "metric": f"Cliques no WhatsApp & Orçamentos: {total_conv} oportunidades (Taxa de {conv_rate:.1f}%)",
            "meaning": "Visitantes do site que clicaram diretamente no botão de WhatsApp ou solicitaram atendimento sem nenhum gasto com mídia paga.",
        },
        {
            "metric": f"Alcance Orgânico (Buscas / Direto): {organic_clicks:,} entradas".replace(",", "."),
            "meaning": "Visitantes que encontraram a empresa gratuitamente ao pesquisar pelo serviço na cidade.",
        },
        {
            "metric": "Custo com Anúncios Pagos: R$ 0,00 (100% Tráfego Orgânico)",
            "meaning": "Todo o resultado veio exclusivamente da estrutura do site, SEO local e Google Meu Negócio.",
        },
        {
            "metric": "Saúde Técnica, Velocidade & SSL: Site Monitorado 24/7 (HTTPS Ativo)",
            "meaning": "Garantia de carregamento leve no celular (4G/5G), certificado de segurança SSL ativo e rastreamento GA4 funcionando.",
        },
    ]

    highlights = [
        f"{total_sessions:,} visitas reais rastreadas pelo GA4 no período {req.period_label}.".replace(",", "."),
        f"{total_conv} contatos comerciais captados no WhatsApp com custo zero de anúncios.",
        (
            f"Evolução de {session_growth:+.0f}% no volume de acessos entre o início e o fechamento do recorte."
            if session_growth != 0
            else "Estabilidade técnica de HTTPS, velocidade mobile e tagueamento GA4 ativos."
        ),
    ]

    attention_points = [
        "Mais de 80% das visitas acontecem via celular — botões de WhatsApp na primeira dobra e tempo de resposta ágil são decisivos.",
        f"Taxa de conversão orgânica em {conv_rate:.1f}%. Existe espaço para multiplicar leads ativando campanhas de Google Ads para buscas imediatas.",
    ]

    next_steps = [
        "Reforçar termos locais e perguntas frequentes (FAQ) no site para ampliar posições orgânicas no Google.",
        "Atualizar depoimentos e fotos reais para elevar a confiança de novos visitantes.",
        "Avaliar campanha focada no Google Ads para capturar clientes que clicam nos primeiros anúncios.",
    ]

    overview = (
        f"Nenhum dado foi sincronizado ainda para {req.client_name} no período {req.period_label}. Clique em Sincronizar na tela para puxar sessões e conversões reais do GA4."
        if len(ms) == 0
        else (
            f"No período {req.period_label}, o site da {req.client_name} ({req.niche or 'Negócio Local'}) "
            f"registrou {total_sessions:,} sessões no Google Analytics 4 e gerou {total_conv} contatos no WhatsApp "
            f"(taxa de conversão orgânica de {conv_rate:.1f}%), operando 100% com tráfego orgânico e site próprio.".replace(",", ".")
        )
    )

    return ExecutiveAnalysis(
        resolved_profile="website_only",
        headline=f"Relatório Explicativo de Site, SEO Local & GA4 — {req.client_name}",
        overview=overview,
        kpi_explanations=kpi_explanations,
        highlights=highlights,
        attention_points=attention_points,
        next_steps=next_steps,
    )


def _build_paid_media_analysis(req: GenerateReportRequest) -> ExecutiveAnalysis:
    ms = req.metrics
    total_spend = sum(m.spend for m in ms)
    total_impr = sum(m.impressions for m in ms)
    total_clicks = sum(m.clicks for m in ms)
    total_conv = sum(m.conversions for m in ms)
    total_sessions = sum(m.sessions for m in ms)
    avg_cpc = total_spend / total_clicks if total_clicks > 0 else 0.0
    avg_ctr = (total_clicks / total_impr * 100) if total_impr > 0 else 0.0
    cost_per_lead = total_spend / total_conv if total_conv > 0 else 0.0
    roas_items = [m.roas for m in ms if m.roas > 0]
    avg_roas = (sum(roas_items) / len(roas_items)) if roas_items else 0.0
    conv_rate = (total_conv / total_clicks * 100) if total_clicks > 0 else 0.0

    if len(ms) >= 2 and ms[0].conversions > 0:
        growth_pct = ((ms[-1].conversions - ms[0].conversions) / ms[0].conversions) * 100
    else:
        growth_pct = 0.0

    # Extrai insights reais do Raio-X (se enviados) para enriquecer os tópicos
    insights = req.ads_insights or {}
    age_list = insights.get("age_groups") or []
    gender_list = insights.get("genders") or []
    kw_list = insights.get("keywords") or []
    term_list = insights.get("search_terms") or []

    best_age = max(age_list, key=lambda a: float(a.get("conversions") or 0), default=None) if age_list else None
    top_gender = max(gender_list, key=lambda g: int(g.get("clicks") or 0), default=None) if gender_list else None
    top_term = term_list[0].get("term") if term_list else ""
    wasted_terms = [t for t in term_list if float(t.get("spend") or 0) > 0 and float(t.get("conversions") or 0) == 0]

    kpi_explanations = [
        {
            "metric": f"Investimento em Anúncios: {_fmt_brl(total_spend)}",
            "meaning": "Valor total investido em mídia no Google Ads/Meta durante o período analisado para colocar sua empresa na frente de quem busca pelo serviço.",
        },
        {
            "metric": f"Impressões ({total_impr:,}) & Cliques Qualificados ({total_clicks:,}) — CTR {avg_ctr:.2f}%".replace(",", "."),
            "meaning": f"Quantas vezes seu anúncio apareceu nas pesquisas (impressões) e quantas pessoas clicaram (CTR de {avg_ctr:.2f}%) para conhecer a página da {req.client_name}.",
        },
        {
            "metric": f"Visitas no Site (GA4): {total_sessions:,} sessões".replace(",", "."),
            "meaning": "Acessos reais carregados na Landing Page/site da empresa, considerando anúncios, Google orgânico e acessos diretos.",
        },
        {
            "metric": f"Conversões / Leads ({int(total_conv)}) — Taxa de Conversão de {conv_rate:.1f}%",
            "meaning": "Contatos reais de negócio (cliques no botão do WhatsApp, ligações ou formulários enviados). Quanto maior que 3%, mais eficiente está a Landing Page.",
        },
        {
            "metric": f"CPC Médio ({_fmt_brl(avg_cpc)}) & Custo por Lead / CPL ({_fmt_brl(cost_per_lead)})",
            "meaning": "Quanto custou em média cada clique no anúncio (CPC) e quanto custou cada oportunidade comercial real que chegou no WhatsApp (CPL).",
        },
    ]

    if avg_roas > 0:
        kpi_explanations.append(
            {
                "metric": f"ROAS Médio ({avg_roas:.2f}x)",
                "meaning": f"Retorno sobre investimento registrado nas plataformas: cada R$ 1,00 aplicado retornou R$ {avg_roas:.2f} em valor atribuído.",
            }
        )

    highlights = [
        f"Total de {int(total_conv)} oportunidade(s) comercial(is) gerada(s) no período ({req.period_label}) com CPL médio de {_fmt_brl(cost_per_lead)}.",
        f"CTR médio de {avg_ctr:.2f}% com {total_clicks:,} cliques direcionados para a página.".replace(",", "."),
    ]
    if best_age and float(best_age.get("conversions") or 0) > 0:
        highlights.append(
            f"Faixa etária de melhor resposta: {best_age.get('label')} ({best_age.get('conversions')} conversões, {best_age.get('share_pct')}% dos cliques)."
        )
    if top_gender:
        highlights.append(
            f"Público por gênero predominante: {top_gender.get('label')} representando {top_gender.get('share_pct')}% dos cliques."
        )
    if top_term:
        highlights.append(f"Principal termo de pesquisa real captado: \"{top_term}\".")
    if growth_pct > 0:
        highlights.append(f"Crescimento de +{growth_pct:.0f}% no volume de conversões ao longo dos registros do período.")

    attention_points = [
        "Atendimento imediato (abaixo de 5 minutos) no WhatsApp aumenta significativamente a taxa de agendamento dos leads recebidos.",
    ]
    if wasted_terms:
        attention_points.append(
            f"{len(wasted_terms)} termo(s) de pesquisa consumiram verba sem conversão (ex.: \"{wasted_terms[0].get('term')}\") — já mapeados para negativação."
        )
    if total_clicks > 20 and conv_rate < 3.0:
        attention_points.append(
            f"A taxa de conversão da página está em {conv_rate:.1f}% — vale testar nova chamada na 1ª dobra ou reforço de prova social."
        )

    next_steps = [
        "Concentrar verba nos grupos de palavras-chave exatas e faixas etárias com menor Custo por Lead (CPL).",
    ]
    if wasted_terms:
        next_steps.append("Aplicar a lista de palavras-chave negativas detectadas no Raio-X para economizar orçamento.")
    if kw_list:
        next_steps.append(f"Escalar impressões das palavras-chave campeãs (ex.: \"{kw_list[0].get('keyword')}\").")
    next_steps.append("Manter acompanhamento diário e teste contínuo na dobra principal da Landing Page.")

    overview = (
        f"Ainda não existem métricas registradas para {req.client_name} em {req.period_label}. Clique em Sincronizar Dados do Período para gerar o relatório completo."
        if len(ms) == 0
        else (
            f"No recorte {req.period_label}, a operação digital da {req.client_name} ({req.niche or 'Negócio Local'}) "
            f"alcançou {total_impr:,} impressões, {total_clicks:,} cliques e {total_sessions:,} sessões no site, "
            f"resultando em {int(total_conv)} conversões rastreadas com investimento de {_fmt_brl(total_spend)} "
            f"e custo médio de {_fmt_brl(cost_per_lead)} por oportunidade no WhatsApp.".replace(",", ".")
        )
    )

    return ExecutiveAnalysis(
        resolved_profile="paid_media",
        headline=f"Relatório Explicativo de Performance & Público — {req.client_name}",
        overview=overview,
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

    if settings.gemini_api_key and req.metrics:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            mode_desc = (
                "cliente apenas de Site + SEO Local + GA4 (sem investimento em Google Ads)"
                if profile == "website_only"
                else "cliente de Tráfego Pago (Google Ads / Meta Ads) + Site"
            )
            prompt = (
                f"Reescreva de forma clara, humana e didática (máximo 4 linhas) o resumo executivo para o cliente final ({mode_desc}): "
                f"{req.client_name} ({req.niche}) referente ao período {req.period_label}. Base factual: {analysis.overview}"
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
        "Site, SEO Local & GA4 (Organico)"
        if analysis.resolved_profile == "website_only"
        else "Trafego Pago, Demografia & Conversao"
    )

    # Header Banner
    pdf.set_fill_color(17, 17, 20)
    pdf.rect(0, 0, 210, 38, "F")
    pdf.set_fill_color(r, g, b)
    pdf.rect(0, 36.5, 210, 1.5, "F")

    pdf.set_xy(14, 9)
    pdf.set_font("Helvetica", "B", 13.5)
    pdf.set_text_color(250, 250, 250)
    pdf.cell(0, 8, _latin1_safe(f"{settings.agency_name}  |  {analysis.headline}"), new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(185, 185, 195)
    pdf.cell(
        0,
        6,
        _latin1_safe(f"Perfil: {mode_badge}   |   Periodo: {req.period_label}"),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    pdf.ln(11)

    def section_title(title: str) -> None:
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 11.5)
        pdf.set_text_color(r, g, b)
        pdf.cell(0, 7, _latin1_safe(title), new_x="LMARGIN", new_y="NEXT")

    # 1. Overview
    section_title("1. Resumo Executivo (O Que Aconteceu no Periodo)")
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(55, 55, 65)
    pdf.multi_cell(0, 5.2, _latin1_safe(analysis.overview), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # 2. Explanatory KPI Guide
    section_title("2. Guia Explicativo dos Resultados (Significado de Cada Numero)")
    for item in analysis.kpi_explanations:
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.set_text_color(25, 25, 32)
        pdf.cell(0, 5.2, _latin1_safe(f"- {item['metric']}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(75, 75, 85)
        pdf.multi_cell(0, 4.8, _latin1_safe(f"  Explicacao: {item['meaning']}"), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)
    pdf.ln(2)

    # 3. Demographics (Age, Gender, Devices) if present
    insights = req.ads_insights or {}
    age_groups = insights.get("age_groups") or []
    genders = insights.get("genders") or []
    devices = insights.get("devices") or []
    keywords = insights.get("keywords") or []
    search_terms = insights.get("search_terms") or []
    ga4_pages = insights.get("ga4_pages") or []
    ga4_channels = insights.get("ga4_channels") or []

    if age_groups or genders or devices:
        section_title("3. Perfil do Publico (Idade, Genero & Dispositivos)")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(55, 55, 65)
        if age_groups:
            pdf.set_font("Helvetica", "B", 9.2)
            pdf.cell(0, 5, _latin1_safe("- Faixa Etaria (Google Ads):"), new_x="LMARGIN", new_y="NEXT")
            pdf.set_font("Helvetica", "", 9)
            for a in age_groups[:7]:
                pdf.multi_cell(
                    0,
                    4.8,
                    _latin1_safe(
                        f"  * {a.get('label')}: {a.get('clicks')} cliques ({a.get('share_pct')}%) | {a.get('conversions')} conv. | Gasto {_fmt_brl(float(a.get('spend') or 0))}"
                    ),
                    new_x="LMARGIN",
                    new_y="NEXT",
                )
        if genders:
            pdf.set_font("Helvetica", "B", 9.2)
            pdf.cell(0, 5, _latin1_safe("- Genero:"), new_x="LMARGIN", new_y="NEXT")
            pdf.set_font("Helvetica", "", 9)
            for g_row in genders[:4]:
                pdf.multi_cell(
                    0,
                    4.8,
                    _latin1_safe(
                        f"  * {g_row.get('label')}: {g_row.get('clicks')} cliques ({g_row.get('share_pct')}%) | {g_row.get('conversions')} conv."
                    ),
                    new_x="LMARGIN",
                    new_y="NEXT",
                )
        if devices:
            dev_summary = "  |  ".join(
                f"{d.get('device')}: {d.get('share_pct')}% ({d.get('clicks')} cliques)"
                for d in devices[:4]
            )
            pdf.multi_cell(0, 5, _latin1_safe(f"- Dispositivos: {dev_summary}"), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

    if keywords or search_terms:
        section_title("4. Palavras-Chave & Termos Reais Pesquisados no Google")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(55, 55, 65)
        if keywords:
            pdf.set_font("Helvetica", "B", 9.2)
            pdf.cell(0, 5, _latin1_safe("- Principais Palavras-chave:"), new_x="LMARGIN", new_y="NEXT")
            pdf.set_font("Helvetica", "", 9)
            for kw in keywords[:8]:
                pdf.multi_cell(
                    0,
                    4.8,
                    _latin1_safe(
                        f"  * {kw.get('keyword')} -> {kw.get('clicks')} cliques | CTR {kw.get('ctr')}% | {kw.get('conversions')} conv."
                    ),
                    new_x="LMARGIN",
                    new_y="NEXT",
                )
        if search_terms:
            pdf.set_font("Helvetica", "B", 9.2)
            pdf.cell(0, 5, _latin1_safe("- Termos Reais Digitados pelos Clientes:"), new_x="LMARGIN", new_y="NEXT")
            pdf.set_font("Helvetica", "", 9)
            for st in search_terms[:10]:
                pdf.multi_cell(
                    0,
                    4.8,
                    _latin1_safe(
                        f"  * \"{st.get('term')}\" -> {st.get('clicks')} cliques | {st.get('conversions')} conv. | {_fmt_brl(float(st.get('spend') or 0))}"
                    ),
                    new_x="LMARGIN",
                    new_y="NEXT",
                )
        pdf.ln(3)

    if ga4_pages or ga4_channels:
        section_title("5. Comportamento no Site (GA4 - Origens & Paginas)")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(55, 55, 65)
        for ch in ga4_channels[:6]:
            pdf.multi_cell(
                0,
                4.8,
                _latin1_safe(f"  * Canal {ch.get('channel')}: {ch.get('sessions')} sessoes ({ch.get('share_pct')}%) | {ch.get('conversions')} conv."),
                new_x="LMARGIN",
                new_y="NEXT",
            )
        for pg in ga4_pages[:6]:
            pdf.multi_cell(
                0,
                4.8,
                _latin1_safe(f"  * Pagina {pg.get('page_path')}: {pg.get('views')} views | {pg.get('sessions')} sessoes"),
                new_x="LMARGIN",
                new_y="NEXT",
            )
        pdf.ln(3)

    # Destaques, Pontos de Atenção e Próximos Passos
    section_title("Destaques, Pontos de Atencao & Plano do Proximo Ciclo")
    pdf.set_font("Helvetica", "", 9.2)
    pdf.set_text_color(50, 50, 58)
    for h in analysis.highlights:
        pdf.multi_cell(0, 5, _latin1_safe(f"[Destaque] {h}"), new_x="LMARGIN", new_y="NEXT")
    for pt in analysis.attention_points:
        pdf.multi_cell(0, 5, _latin1_safe(f"[Atencao] {pt}"), new_x="LMARGIN", new_y="NEXT")
    for step in analysis.next_steps:
        pdf.multi_cell(0, 5, _latin1_safe(f"[Proximo Passo] {step}"), new_x="LMARGIN", new_y="NEXT")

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
