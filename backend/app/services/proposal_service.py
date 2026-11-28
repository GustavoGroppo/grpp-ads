from __future__ import annotations

import base64
from typing import Literal
from fpdf import FPDF
from pydantic import BaseModel

from app.core.config import settings


class PortfolioSiteItem(BaseModel):
    name: str
    niche: str = ""
    website_url: str


class ProposalRequest(BaseModel):
    client_name: str
    niche: str = "Negócio Local"
    city: str = ""
    mode: Literal["presentation", "commercial"] = "commercial"
    services: list[str] = ["landing_page", "google_ads", "gbp"]
    primary_color: str = "#3b82f6"
    # Setup / Taxas Únicas (iniciam em zero por padrão)
    setup_lp: float = 0.0
    setup_ads: float = 0.0
    setup_gbp: float = 0.0
    setup_automation: float = 0.0
    setup_discount_pct: float = 0.0
    # Mensalidades Agência (iniciam em zero por padrão)
    monthly_ads_fee: float = 0.0
    monthly_lp_hosting_fee: float = 0.0
    monthly_gbp_fee: float = 0.0
    monthly_automation_fee: float = 0.0
    # Custos Diretos / Infraestrutura (Hostinger & Verba Google)
    ad_spend_budget: float = 0.0
    domain_yearly_cost: float = 0.0
    hosting_monthly_cost: float = 0.0
    hosting_provider: str = "Hostinger"
    contract_months: int = 3
    portfolio_sites: list[PortfolioSiteItem] = []
    # ROI Projection
    estimated_clicks: int = 0
    estimated_leads: int = 0
    estimated_sales: int = 0
    estimated_revenue: float = 0.0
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
        "→": "->",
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
    gross_setup = (
        (req.setup_lp if "landing_page" in active else 0.0)
        + (req.setup_ads if "google_ads" in active else 0.0)
        + (req.setup_gbp if "gbp" in active else 0.0)
        + (req.setup_automation if "automation" in active else 0.0)
    )
    discount_pct = max(0.0, min(90.0, float(req.setup_discount_pct or 0.0)))
    total_setup = max(0.0, gross_setup * (1.0 - discount_pct / 100.0))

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
    provider = (req.hosting_provider or "Hostinger").strip()

    r, g, b = _hex_to_rgb(req.primary_color)
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    title_doc = (
        "Apresentacao Tecnica & Projeto Digital"
        if req.mode == "presentation"
        else "Proposta Comercial Oficial & Escopo Completo"
    )

    pdf.set_fill_color(17, 17, 20)
    pdf.rect(0, 0, 210, 38, "F")
    pdf.set_fill_color(r, g, b)
    pdf.rect(0, 36.5, 210, 1.5, "F")

    pdf.set_xy(14, 9)
    pdf.set_font("Helvetica", "B", 14)
    pdf.set_text_color(250, 250, 250)
    pdf.cell(0, 8, _latin1_safe(f"{settings.agency_name}  |  {title_doc}"), new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_text_color(190, 190, 200)
    pdf.cell(
        0,
        6,
        _latin1_safe(
            f"Cliente: {req.client_name} ({req.niche})  |  {req.city or 'Brasil'}  |  Vigencia sugerida: {req.contract_months} meses"
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    pdf.ln(11)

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

    add_section(
        "1. Visao Geral do Projeto & Objetivo de Conversao",
        [
            f"Este documento apresenta a estrutura digital completa planejada para a {req.client_name} "
            f"atrair clientes qualificados em {req.city or 'sua regiao'}, fortalecer a credibilidade da marca "
            "e transformar visitantes do Google e Instagram em atendimentos reais no WhatsApp.",
        ],
    )

    if "landing_page" in active:
        add_section(
            "2. O Que Esta Incluso no Site / Landing Page Profissional",
            [
                "- Arquitetura CRO (Otimizacao para Conversao): Dobra principal estrategica explicando o servico em 3 segundos, diferenciais claros e chamadas diretas de acao.",
                "- Design Exclusivo & Mobile-First: Layout moderno criado com a paleta, logotipo e identidade visual da marca, otimizado para abertura rapida no celular (4G/5G).",
                "- Botao Flutuante de WhatsApp Inteligente: Botao fixo sempre acessivel com mensagem pre-preenchida identificando a origem do contato + formulario de orcamento.",
                "- Prova Social & Vitrine Integrada: Secoes dedicadas para avaliacoes do Google, fotos reais, duvidas frequentes (FAQ) e posicionamento de autoridade.",
                "- Rastreamento & Inteligencia (GTM + GA4 + Pixel): Instalacao completa do Google Tag Manager, Google Analytics 4, Eventos de Conversao do Google Ads e Meta Pixel.",
                f"- Dominio, Hospedagem & Seguranca SSL ({provider}): Aquisicao/configuracao do dominio e hospedagem na {provider} com certificado HTTPS/SSL ativo em nome e posse 100% do cliente.",
                "- SEO Local Estruturado: Titulos H1/H2, meta descriptions, tags OpenGraph e estrutura semantica pronta para buscas no Google.",
            ],
        )

    if "google_ads" in active:
        add_section(
            "3. Gestao Estrategica de Google Ads (Rede de Pesquisa)",
            [
                "- Campanha Focada em Intencao de Compra: Anuncios exibidos exclusivamente para quem pesquisa pelos servicos na cidade ou raio definido.",
                "- Alinhamento 10/10 com a Pagina: Grupos de anuncios e palavras exatas/de frase alinhadas ao texto do site para baixar o Custo por Clique (CPC).",
                "- Protecao de Verba (Negativacao): Bloqueio ativo de termos curiosos ('gratis', 'vaga', 'curso', etc.) desde o primeiro dia.",
                "- Otimizacao Semanal & Relatorio Mensal: Ajuste de lances, dispositivos, horarios de pico, faixas etarias e entrega de relatorio didatico.",
            ],
        )

    if "gbp" in active:
        add_section(
            "4. Google Meu Negocio (Google Maps & Busca Local)",
            [
                "- Configuracao completa de categoria principal, categorias secundarias e servicos cadastrados.",
                "- Descricao estrategica de 750 caracteres otimizada para ranqueamento no Maps + link do site com UTM.",
                "- Pacote de atualizacao visual (fotos de fachada, equipe e estrutura) + rotina de postagens locais.",
                "- Entrega de Link Direto e QR Code de Avaliacoes 5 Estrelas para multiplicar a nota no Google.",
            ],
        )

    if "automation" in active:
        add_section(
            "5. Automacao de Atendimento & CRM",
            [
                "- Integracao automatica dos leads captados no site para planilha/CRM com aviso instantaneo.",
                "- Fluxo inicial de recepcao e qualificacao agil no WhatsApp para diminuir tempo de resposta.",
            ],
        )

    if req.portfolio_sites:
        port_lines = [
            "Abaixo estao projetos e sites ativos desenvolvidos pela agencia para referencia de qualidade e velocidade:"
        ]
        for site in req.portfolio_sites[:8]:
            niche_tag = f" ({site.niche})" if site.niche else ""
            port_lines.append(f"- {site.name}{niche_tag}: {site.website_url}")
        add_section("Portfolio de Sites Desenvolvidos (Clientes Ativos)", port_lines)

    add_section(
        f"Infraestrutura {provider}, Cronograma (3 Semanas) & Transparencia",
        [
            f"- Dominio & Hospedagem na {provider}: O registro do dominio (.com.br/.com) e a hospedagem na {provider} sao contratados diretamente em nome e titularidade do cliente, garantindo autonomia e posse vitalicia sobre todo o ativo digital.",
            "- Semana 1 (Onboarding & Acessos): Aquisicao do dominio/hospedagem na Hostinger, coleta de logo/fotos e alinhamento comercial.",
            "- Semana 2 (Desenvolvimento & Tags): Criacao da Landing Page, botao de WhatsApp, SSL/HTTPS, GA4, Pixel e validacao com o cliente.",
            "- Semana 3 (Go-Live & Otimizacao): Publicacao oficial no dominio, ativacao do Google Ads/Google Meu Negocio e inicio dos contatos.",
            "- Compromisso do Cliente: Aprovar layouts em ate 48h e responder os leads recebidos no WhatsApp com agilidade.",
        ],
    )

    if req.estimated_clicks > 0 or req.estimated_leads > 0:
        add_section(
            "Projecao Estimada de Resultados (Cenario Referencial)",
            [
                f"- Estimativa mensal com base na verba e nicho: ~{req.estimated_clicks} cliques qualificados -> ~{req.estimated_leads} contatos no WhatsApp -> ~{req.estimated_sales} fechamentos estimados (potencial de {_fmt_brl(req.estimated_revenue)}/mes).",
            ],
        )

    if req.mode == "commercial":
        invest_lines = [
            "A) INVESTIMENTO UNICO DE IMPLANTACAO (SETUP):",
        ]
        if "landing_page" in active:
            invest_lines.append(f"  - Criacao da Landing Page + Rastreamento + Config. {provider}: {_fmt_brl(req.setup_lp)}")
        if "google_ads" in active:
            invest_lines.append(f"  - Setup Estrategico Google Ads + Conversoes: {_fmt_brl(req.setup_ads)}")
        if "gbp" in active:
            invest_lines.append(f"  - Otimizacao Completa Google Meu Negocio: {_fmt_brl(req.setup_gbp)}")
        if "automation" in active:
            invest_lines.append(f"  - Implantacao de Automacoes: {_fmt_brl(req.setup_automation)}")
        if discount_pct > 0:
            invest_lines.append(f"  - Desconto comercial aplicado: -{discount_pct:.0f}%")
        invest_lines.append(f"  => TOTAL SETUP UNICO: {_fmt_brl(total_setup)}")
        invest_lines.append("")
        invest_lines.append("B) MENSALIDADE RECORRENTE DA AGENCIA:")
        if "google_ads" in active:
            invest_lines.append(f"  - Gestao Mensal de Google Ads & Otimizacoes: {_fmt_brl(req.monthly_ads_fee)}/mes")
        if "landing_page" in active:
            invest_lines.append(f"  - Suporte, Atualizacoes, SSL & Monitoramento do Site: {_fmt_brl(req.monthly_lp_hosting_fee)}/mes")
        if "gbp" in active:
            invest_lines.append(f"  - Gestao Recorrente Google Meu Negocio: {_fmt_brl(req.monthly_gbp_fee)}/mes")
        if "automation" in active:
            invest_lines.append(f"  - Suporte & Manutencao de Automacoes: {_fmt_brl(req.monthly_automation_fee)}/mes")
        invest_lines.append(f"  => TOTAL MENSALIDADE AGENCIA: {_fmt_brl(total_monthly_agency)}/mes")
        invest_lines.append("")
        invest_lines.append(f"C) CUSTOS DIRETOS DO CLIENTE ({provider.upper()} & MIDIA GOOGLE):")
        if "google_ads" in active:
            invest_lines.append(f"  - Verba de anuncios (paga direto no boleto/cartao ao Google Ads): {_fmt_brl(req.ad_spend_budget)}/mes")
        invest_lines.append(f"  - Compra do Dominio na {provider} (em nome do cliente): {_fmt_brl(req.domain_yearly_cost)}/ano")
        if req.hosting_monthly_cost > 0:
            invest_lines.append(f"  - Plano de Hospedagem na {provider}: {_fmt_brl(req.hosting_monthly_cost)}/mes")
        invest_lines.append("")
        invest_lines.append(f"Condicoes: {req.payment_terms} (Validade: {req.validity_days} dias).")
        add_section("Investimento Detalhado & Transparencia Financeira", invest_lines)

    pdf_b64 = base64.b64encode(bytes(pdf.output())).decode("ascii")

    portfolio_wa = ""
    if req.portfolio_sites:
        portfolio_wa = "\n\n🌐 *Alguns sites ativos que desenvolvemos:*\n" + "\n".join(
            f"• {s.name}: {s.website_url}" for s in req.portfolio_sites[:5]
        )

    if req.mode == "presentation":
        wa_summary = (
            f"Olá! Preparei a *Apresentação Técnica & Escopo Completo* para a *{req.client_name}*.\n\n"
            f"Nela explico em detalhes tudo o que vai incluso no site (CRO, WhatsApp rastreável, GA4/Pixel, SEO local), domínio/hospedagem na *{provider}* em seu nome e o cronograma de entrega em 3 semanas."
            f"{portfolio_wa}\n\nPosso te mandar o PDF completo para revisarmos?"
        )
    else:
        wa_summary = (
            f"Olá! Segue a *Proposta Comercial Detalhada* para a *{req.client_name}*:\n\n"
            f"• *Setup Único de Implantação:* {_fmt_brl(total_setup)}\n"
            f"• *Mensalidade da Agência:* {_fmt_brl(total_monthly_agency)}/mês\n"
            + (
                f"• *Verba Google Ads (direto ao Google):* {_fmt_brl(req.ad_spend_budget)}/mês\n"
                if "google_ads" in active and req.ad_spend_budget > 0
                else ""
            )
            + f"• *Domínio/Hospedagem ({provider}):* {_fmt_brl(req.domain_yearly_cost)}/ano (em nome do cliente)"
            f"{portfolio_wa}\n\nValidade: {req.validity_days} dias. Qualquer dúvida estou à disposição!"
        )

    return ProposalResponse(
        mode=req.mode,
        total_setup=total_setup,
        total_monthly_agency=total_monthly_agency,
        total_client_direct_monthly=total_client_direct,
        whatsapp_summary=wa_summary,
        pdf_base64=pdf_b64,
    )
