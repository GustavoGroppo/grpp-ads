from __future__ import annotations

import base64
from typing import Literal
from fpdf import FPDF
from pydantic import BaseModel

from app.core.config import settings


class ProposalRequest(BaseModel):
    client_name: str
    niche: str = "Negócio Local"
    city: str = ""
    mode: Literal["presentation", "commercial"] = "commercial"
    services: list[str] = ["landing_page", "google_ads", "gbp"]
    primary_color: str = "#3b82f6"
    # Setup / Taxas Únicas
    setup_lp: float = 1800.0
    setup_ads: float = 700.0
    setup_gbp: float = 600.0
    setup_automation: float = 0.0
    # Mensalidades Agência
    monthly_ads_fee: float = 1500.0
    monthly_lp_hosting_fee: float = 180.0
    monthly_gbp_fee: float = 400.0
    monthly_automation_fee: float = 0.0
    # Custos Diretos / Infraestrutura (pagos pelo cliente)
    ad_spend_budget: float = 1500.0
    domain_yearly_cost: float = 40.0
    hosting_monthly_cost: float = 0.0
    # ROI Projection
    estimated_clicks: int = 680
    estimated_leads: int = 54
    estimated_sales: int = 10
    estimated_revenue: float = 8000.0
    validity_days: int = 7
    payment_terms: str = "Setup 50% na aprovação + 50% na entrega. Mensalidade via Pix ou Boleto."


class ProposalResponse(BaseModel):
    mode: Literal["presentation", "commercial"]
    total_setup: float
    total_monthly_agency: float
    total_client_direct_monthly: float
    whatsapp_summary: str
    pdf_base64: str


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


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    clean = (hex_color or "#3b82f6").lstrip("#")
    if len(clean) == 6:
        try:
            return (int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))
        except ValueError:
            pass
    return (59, 130, 246)


def _fmt_brl(value: float) -> str:
    return f"R$ {value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def build_proposal(req: ProposalRequest) -> ProposalResponse:
    active = set(req.services)
    total_setup = (
        (req.setup_lp if "landing_page" in active else 0.0)
        + (req.setup_ads if "google_ads" in active else 0.0)
        + (req.setup_gbp if "gbp" in active else 0.0)
        + (req.setup_automation if "automation" in active else 0.0)
    )
    total_monthly_agency = (
        (req.monthly_ads_fee if "google_ads" in active else 0.0)
        + (req.monthly_lp_hosting_fee if "landing_page" in active else 0.0)
        + (req.monthly_gbp_fee if "gbp" in active else 0.0)
        + (req.monthly_automation_fee if "automation" in active else 0.0)
    )
    total_client_direct = (
        (req.ad_spend_budget if "google_ads" in active else 0.0)
        + req.hosting_monthly_cost
    )

    r, g, b = _hex_to_rgb(req.primary_color)
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    title_doc = (
        "Apresentacao Estrategica & Escopo Tecnico"
        if req.mode == "presentation"
        else "Proposta Comercial & Escopo Detalhado"
    )

    pdf.set_fill_color(17, 17, 20)
    pdf.rect(0, 0, 210, 36, "F")
    pdf.set_fill_color(r, g, b)
    pdf.rect(0, 35, 210, 1.5, "F")

    pdf.set_xy(14, 9)
    pdf.set_font("Helvetica", "B", 14)
    pdf.set_text_color(250, 250, 250)
    pdf.cell(0, 8, _latin1_safe(f"{settings.agency_name}  |  {title_doc}"), new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(180, 180, 190)
    pdf.cell(
        0,
        6,
        _latin1_safe(f"Preparado para: {req.client_name} ({req.niche})  |  {req.city or 'Brasil'}"),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    pdf.ln(10)

    def add_section(heading: str, lines: list[str]) -> None:
        pdf.set_x(pdf.l_margin)
        pdf.set_font("Helvetica", "B", 11.5)
        pdf.set_text_color(r, g, b)
        pdf.cell(0, 7, _latin1_safe(heading), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9.5)
        pdf.set_text_color(55, 55, 65)
        for line in lines:
            pdf.multi_cell(0, 5.2, _latin1_safe(line), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

    scope_blocks: list[tuple[str, list[str]]] = []
    if "landing_page" in active:
        scope_blocks.append(
            (
                "1. Criacao de Landing Page de Alta Conversao",
                [
                    "- Arquitetura focada em vendas e abertura ultra-rapida no celular (4G/5G).",
                    "- Copy persuasiva com identidade visual exclusiva, prova social e secoes estrategicas.",
                    "- Botao direto e rastreavel para WhatsApp + Formulario de Orcamento.",
                    "- Instalacao tecnica completa: SSL/HTTPS, Google Tag Manager, GA4 e Meta Pixel.",
                    "- Configuracao de dominio proprio (.com.br) e infraestrutura de hospedagem.",
                ],
            )
        )
    if "google_ads" in active:
        scope_blocks.append(
            (
                "2. Gestao Estrategica de Google Ads (Rede de Pesquisa)",
                [
                    "- Estruturacao completa de grupos de anuncios alinhados 10/10 com a Landing Page.",
                    "- Pesquisa de palavras-chave de alta intencao comercial + lista de palavras negativas.",
                    "- Configuracao de conversoes reais (cliques no WhatsApp / agendamentos).",
                    "- Acompanhamento semanal de lances, negativacao de termos e relatorio executivo mensal.",
                ],
            )
        )
    if "gbp" in active:
        scope_blocks.append(
            (
                "3. Otimizacao & Gestao de Google Meu Negocio (Maps / Local)",
                [
                    "- Ajuste completo de categoria principal, categorias secundarias e descricao SEO local.",
                    "- Padronizacao de horarios, servicos/produtos e links com rastreamento UTM.",
                    "- Estrategia com link direto e QR Code para multiplicacao de avaliacoes 5 estrelas.",
                    "- Calendario de postagens locais e respostas profissionais as avaliacoes.",
                ],
            )
        )
    if "automation" in active:
        scope_blocks.append(
            (
                "4. Automacao & Atendimento Inteligente",
                [
                    "- Integracao automatica de leads do site para CRM / Planilha e alerta instantaneo.",
                    "- Fluxo de resposta rapida inicial no WhatsApp para nao esfriar nenhum contato.",
                ],
            )
        )

    for heading, lines in scope_blocks:
        add_section(heading, lines)

    add_section(
        "Cronograma Estimado & Responsabilidades do Cliente",
        [
            "- Semana 1: Reuniao de alinhamento, envio de acessos (dominio, Google/GBP), logo e fotos.",
            "- Semana 2: Desenvolvimento, integracoes de rastreamento (GA4/GTM) e validacao da Landing Page.",
            "- Semana 3: Subida das campanhas no Google Ads, otimizacao do Perfil Google e inicio da captacao.",
            "- Responsabilidade do cliente: Aprovar materiais em ate 48h, manter o atendimento agil no WhatsApp e arcar diretamente com dominio/hospedagem e verba paga ao Google.",
        ],
    )

    add_section(
        "Projecao Estimada de Resultados (Simulador)",
        [
            f"- Estimativa mensal com base no nicho: ~{req.estimated_clicks} cliques qualificados -> ~{req.estimated_leads} leads no WhatsApp -> ~{req.estimated_sales} vendas/atendimentos estimados (receita potencial de {_fmt_brl(req.estimated_revenue)}/mes).",
        ],
    )

    if req.mode == "commercial":
        invest_lines = [
            "A) INVESTIMENTO UNICO DE IMPLANTACAO (SETUP):",
        ]
        if "landing_page" in active:
            invest_lines.append(f"  - Criacao da Landing Page + Integracoes: {_fmt_brl(req.setup_lp)}")
        if "google_ads" in active:
            invest_lines.append(f"  - Setup Estrategico Google Ads + Rastreamento: {_fmt_brl(req.setup_ads)}")
        if "gbp" in active:
            invest_lines.append(f"  - Otimizacao Completa Google Meu Negocio: {_fmt_brl(req.setup_gbp)}")
        if "automation" in active and req.setup_automation > 0:
            invest_lines.append(f"  - Implantacao de Automacoes: {_fmt_brl(req.setup_automation)}")
        invest_lines.append(f"  => TOTAL SETUP UNICO: {_fmt_brl(total_setup)}")
        invest_lines.append("")
        invest_lines.append("B) MENSALIDADE RECORRENTE DA AGENCIA:")
        if "google_ads" in active:
            invest_lines.append(f"  - Gestao Mensal de Google Ads & Otimizacoes: {_fmt_brl(req.monthly_ads_fee)}/mes")
        if "landing_page" in active and req.monthly_lp_hosting_fee > 0:
            invest_lines.append(f"  - Manutencao, Hospedagem Gerenciada, SSL & Backups do Site: {_fmt_brl(req.monthly_lp_hosting_fee)}/mes")
        if "gbp" in active and req.monthly_gbp_fee > 0:
            invest_lines.append(f"  - Gestao Recorrente Google Meu Negocio: {_fmt_brl(req.monthly_gbp_fee)}/mes")
        if "automation" in active and req.monthly_automation_fee > 0:
            invest_lines.append(f"  - Suporte & Manutencao de Automacoes: {_fmt_brl(req.monthly_automation_fee)}/mes")
        invest_lines.append(f"  => TOTAL MENSALIDADE AGENCIA: {_fmt_brl(total_monthly_agency)}/mes")
        invest_lines.append("")
        invest_lines.append("C) CUSTOS DIRETOS DE INFRAESTRUTURA & MIDIA (PAGOS PELO CLIENTE):")
        if "google_ads" in active:
            invest_lines.append(f"  - Verba sugerida para anúncios (paga direto ao Google): {_fmt_brl(req.ad_spend_budget)}/mes")
        invest_lines.append(f"  - Registro de Dominio proprio (.com.br): aprox. {_fmt_brl(req.domain_yearly_cost)}/ano")
        if req.hosting_monthly_cost > 0:
            invest_lines.append(f"  - Servidor/Hospedagem externa: {_fmt_brl(req.hosting_monthly_cost)}/mes")
        invest_lines.append("")
        invest_lines.append(f"Condicoes: {req.payment_terms} (Validade: {req.validity_days} dias).")
        add_section("Investimento Detalhado & Transparencia de Custos", invest_lines)

    pdf_b64 = base64.b64encode(bytes(pdf.output())).decode("ascii")

    if req.mode == "presentation":
        wa_summary = (
            f"Olá! Preparei a *Apresentação Técnica de Escopo* para a *{req.client_name}*.\n\n"
            "Nela detalhei exatamente o que vamos implementar na Landing Page, Google Ads, Google Meu Negócio, cronograma de 3 semanas e a projeção estimada de contatos.\n\n"
            "Estou enviando o PDF da apresentação para analisarmos juntos antes de falarmos dos pacotes de investimento!"
        )
    else:
        wa_summary = (
            f"Olá! Segue a *Proposta Comercial Detalhada* para a *{req.client_name}*:\n\n"
            f"• *Setup Único de Implantação:* {_fmt_brl(total_setup)}\n"
            f"• *Mensalidade da Agência:* {_fmt_brl(total_monthly_agency)}/mês\n"
            + (
                f"• *Verba de Anúncios (direto no Google):* {_fmt_brl(req.ad_spend_budget)}/mês\n"
                if "google_ads" in active
                else ""
            )
            + f"• *Domínio (.com.br):* ~{_fmt_brl(req.domain_yearly_cost)}/ano (em nome do cliente)\n\n"
            f"Validade da proposta: {req.validity_days} dias. Qualquer dúvida estou à disposição!"
        )

    return ProposalResponse(
        mode=req.mode,
        total_setup=total_setup,
        total_monthly_agency=total_monthly_agency,
        total_client_direct_monthly=total_client_direct,
        whatsapp_summary=wa_summary,
        pdf_base64=pdf_b64,
    )
