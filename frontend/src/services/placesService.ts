import { API_BASE_URL } from '../lib/supabase'
import type {
  BrandColors,
  PlaceCandidate,
  PlacesSearchResult,
  Prospect,
  SiteAuditReport,
  SiteShowcaseResult,
} from '../types/agency'

function pickPaletteForNiche(niche: string): BrandColors {
  const lower = (niche || '').toLowerCase()
  if (lower.includes('odonto') || lower.includes('clinica')) {
    return { primary: '#0ea5e9', secondary: '#0f172a', accent: '#38bdf8' }
  }
  if (lower.includes('imob') || lower.includes('auto')) {
    return { primary: '#d97706', secondary: '#18181b', accent: '#fbbf24' }
  }
  if (lower.includes('energia') || lower.includes('solar') || lower.includes('saude')) {
    return { primary: '#10b981', secondary: '#0f172a', accent: '#34d399' }
  }
  return { primary: '#3b82f6', secondary: '#111827', accent: '#60a5fa' }
}

export function buildLocalShowcase(
  prospect: Pick<
    Prospect,
    'company_name' | 'niche' | 'city' | 'phone' | 'website_url' | 'audit_notes'
  >,
  customColor?: string,
): SiteShowcaseResult {
  const palette = pickPaletteForNiche(prospect.niche)
  const primary = (customColor || palette.primary).trim() || '#3b82f6'
  const nicheLabel = prospect.niche.trim() || 'Atendimento Especializado'
  const cityLabel = prospect.city.trim() || 'Sua Região'
  const phoneLabel = prospect.phone.trim() || '(11) 99999-0000'

  const issues = !prospect.website_url.trim()
    ? [
        'Sem site próprio cadastrado no Google Meu Negócio',
        'Sem Landing Page com botão rastreável de WhatsApp',
        'Sem Google Tag (GA4/Ads) e sem Meta Pixel instalados',
      ]
    : [
        'Site atual sem foco em conversão rápida no celular',
        'Falta de rastreamento avançado de cliques no WhatsApp (GA4 + Meta Pixel)',
        'Sem dobra de prova social integrada com avaliações do Google',
      ]

  const proposalText =
    `Olá! Analisei a presença digital da *${prospect.company_name}* em ${cityLabel} e montei uma prévia visual de como um novo site estruturado para conversão pode destacar a sua marca.\n\n` +
    `🔍 *O que detectamos hoje:*\n` +
    issues.map((i) => `• ${i}`).join('\n') +
    `\n\n🚀 *O que já incluímos nessa proposta para vocês:*\n` +
    `• Layout moderno na identidade visual da empresa (rápido no celular)\n` +
    `• Botão de WhatsApp integrado para agendamento imediato\n` +
    `• Integração completa com Google Analytics 4, Google Ads e Meta Pixel\n\n` +
    `Posso te enviar o arquivo ou print dessa prévia que criei para a ${prospect.company_name}?`

  const showcaseHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${prospect.company_name} — Prévia de Site</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: #09090b;
    color: #f4f4f5;
    line-height: 1.5;
  }
  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 32px;
    border-bottom: 1px solid rgba(255,255,255,0.08);
    background: #0d0d11;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-size: 17px;
  }
  .brand-dot {
    width: 12px;
    height: 12px;
    border-radius: 999px;
    background: ${primary};
  }
  .cta-top {
    background: ${primary};
    color: #fff;
    padding: 8px 16px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
  }
  .hero {
    padding: 54px 32px;
    background: radial-gradient(circle at 85% 15%, ${primary}33, transparent 50%), #09090b;
    border-bottom: 1px solid rgba(255,255,255,0.08);
  }
  .tag {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: ${primary}22;
    color: #fff;
    border: 1px solid ${primary}66;
    margin-bottom: 16px;
  }
  .hero h1 {
    font-size: 30px;
    line-height: 1.2;
    max-width: 620px;
    margin-bottom: 14px;
  }
  .hero p {
    font-size: 14px;
    color: #a1a1aa;
    max-width: 540px;
    margin-bottom: 24px;
  }
  .hero-actions {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
  }
  .btn-main {
    background: ${primary};
    color: #fff;
    padding: 11px 20px;
    border-radius: 9px;
    font-weight: 600;
    font-size: 13px;
    text-decoration: none;
  }
  .btn-ghost {
    border: 1px solid #27272a;
    background: #141418;
    color: #e4e4e7;
    padding: 11px 18px;
    border-radius: 9px;
    font-size: 13px;
    text-decoration: none;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
    padding: 32px;
  }
  .feature-card {
    background: #121216;
    border: 1px solid #232329;
    border-top: 3px solid ${primary};
    border-radius: 10px;
    padding: 18px;
  }
  .feature-card h3 {
    font-size: 14px;
    margin-bottom: 6px;
  }
  .feature-card p {
    font-size: 12px;
    color: #a1a1aa;
  }
  .integrations-banner {
    margin: 0 32px 32px 32px;
    padding: 20px 24px;
    border-radius: 10px;
    background: #121217;
    border: 1px solid #27272a;
  }
  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .pill {
    padding: 5px 10px;
    border-radius: 6px;
    background: #18181f;
    border: 1px solid #2e2e38;
    font-size: 11px;
    color: #e4e4e7;
  }
</style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span class="brand-dot"></span>
      <span>${prospect.company_name}</span>
    </div>
    <a href="#contato" class="cta-top">WhatsApp · ${phoneLabel}</a>
  </header>

  <section class="hero">
    <span class="tag">${nicheLabel} · ${cityLabel}</span>
    <h1>Referência em ${nicheLabel.toLowerCase()} com atendimento imediato em ${cityLabel}.</h1>
    <p>Página de alta conversão desenhada na identidade visual da ${prospect.company_name}, pronta para capturar clientes do Google e Instagram.</p>
    <div class="hero-actions">
      <a href="#whatsapp" class="btn-main">Agendar pelo WhatsApp</a>
      <a href="#diferenciais" class="btn-ghost">Ver Diferenciais</a>
    </div>
  </section>

  <section class="grid" id="diferenciais">
    <div class="feature-card">
      <h3>WhatsApp Integrado</h3>
      <p>Botão flutuante com mensagem personalizada e rastreamento de cliques em tempo real.</p>
    </div>
    <div class="feature-card">
      <h3>Prova Social Google</h3>
      <p>Destaque para avaliações e depoimentos reais de clientes de ${cityLabel}.</p>
    </div>
    <div class="feature-card">
      <h3>Mobile-First Rápido</h3>
      <p>Estrutura otimizada para abrir em menos de 2 segundos no 4G/5G.</p>
    </div>
  </section>

  <section class="integrations-banner">
    <strong style="font-size:13px;display:block;">Integrações & Melhorias Técnicas Inclusas na Proposta</strong>
    <div class="pills">
      <span class="pill">✓ Botão WhatsApp Rastreável</span>
      <span class="pill">✓ Google Tag & GA4</span>
      <span class="pill">✓ Meta Pixel & API de Conversões</span>
      <span class="pill">✓ SEO Local (${cityLabel})</span>
      <span class="pill">✓ SSL / HTTPS Seguro</span>
    </div>
  </section>
</body>
</html>`

  return {
    company_name: prospect.company_name,
    primary_color: primary,
    proposal_text: proposalText,
    showcase_html: showcaseHtml,
  }
}

function buildLocalAuditedDiscovery(niche: string, city: string): PlacesSearchResult {
  const cleanNiche = niche.trim() || 'Clínica Odontológica'
  const cleanCity = city.trim() || 'Campinas, SP'
  const titleNiche = cleanNiche.charAt(0).toUpperCase() + cleanNiche.slice(1)
  const palette = pickPaletteForNiche(cleanNiche)

  const buildAudit = (hasSite: boolean, score: number, issues: string[]): SiteAuditReport => ({
    has_website: hasSite,
    is_https: hasSite,
    reachable: hasSite,
    page_title: hasSite ? `${titleNiche}` : '',
    meta_description: '',
    has_whatsapp_cta: hasSite,
    has_google_tag: false,
    has_meta_pixel: false,
    detected_colors: palette,
    opportunity_score: score,
    issues,
    pitch_hooks: [
      'Criar site/landing page com a identidade visual da empresa',
      'Integrar WhatsApp rastreável + Google Tag (GA4) + Meta Pixel',
    ],
  })

  const candidates: PlaceCandidate[] = [
    {
      company_name: `${titleNiche} Essencial`,
      niche: cleanNiche,
      city: cleanCity,
      phone: '(11) 98412-3301',
      website_url: '',
      google_rating: 4.8,
      reviews_count: 9,
      opportunities: ['Sem site', 'Sem Pixel/GA4', 'Poucas avaliações'],
      audit: buildAudit(false, 95, [
        'Sem site próprio cadastrado no Google Meu Negócio',
        'Sem Landing Page com CTA para WhatsApp',
        'Sem Google Tag (GA4) e sem Meta Pixel',
      ]),
    },
    {
      company_name: `Centro ${titleNiche} Nova Era`,
      niche: cleanNiche,
      city: cleanCity,
      phone: '(11) 96331-8812',
      website_url: '',
      google_rating: 4.5,
      reviews_count: 6,
      opportunities: ['Sem site', 'Sem WhatsApp LP', 'Poucas avaliações'],
      audit: buildAudit(false, 92, [
        'Sem site próprio (depende apenas do Instagram)',
        'Perde buscas diárias na rede de pesquisa do Google',
      ]),
    },
    {
      company_name: `Instituto ${titleNiche} Prime`,
      niche: cleanNiche,
      city: cleanCity,
      phone: '(11) 97220-4190',
      website_url: 'https://institutoprime.com.br',
      google_rating: 4.1,
      reviews_count: 14,
      opportunities: ['Site sem Pixel/GA4', 'Nota abaixo de 4.2'],
      audit: buildAudit(true, 78, [
        'Site atual não possui Meta Pixel nem Google Tag instalados',
        'Sem botão direto de WhatsApp rastreado para campanhas',
      ]),
    },
  ]

  return {
    is_mock: true,
    query: `${cleanNiche} em ${cleanCity}`,
    results: candidates,
  }
}

export const placesService = {
  async searchBusinesses(niche: string, city: string): Promise<PlacesSearchResult> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/prospects/discover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ niche, city }),
        signal: AbortSignal.timeout(10000),
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      return (await response.json()) as PlacesSearchResult
    } catch {
      return buildLocalAuditedDiscovery(niche, city)
    }
  },

  async generateSiteShowcase(
    prospect: Pick<
      Prospect,
      'company_name' | 'niche' | 'city' | 'phone' | 'website_url' | 'audit_notes'
    >,
    primaryColor?: string,
  ): Promise<SiteShowcaseResult> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/prospects/showcase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: prospect.company_name,
          niche: prospect.niche,
          city: prospect.city,
          phone: prospect.phone,
          website_url: prospect.website_url,
          primary_color: primaryColor || '',
        }),
        signal: AbortSignal.timeout(8000),
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      return (await response.json()) as SiteShowcaseResult
    } catch {
      return buildLocalShowcase(prospect, primaryColor)
    }
  },
}
