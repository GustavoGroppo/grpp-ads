import { API_BASE_URL } from '../lib/supabase'
import type { PitchResult, Prospect } from '../types/agency'

function buildLocalMockPitch(prospect: Prospect): PitchResult {
  const auditPoints: string[] = []
  if (!prospect.website_url.trim()) {
    auditPoints.push(
      'Empresa sem site próprio — oportunidade imediata de Landing Page + Google Ads.',
    )
  } else {
    auditPoints.push(
      'Site ativo, mas com espaço para capturar buscas locais de alta intenção via Google Ads.',
    )
  }

  if (prospect.reviews_count < 20) {
    auditPoints.push(
      `Apenas ${prospect.reviews_count} avaliações no Google — otimização de GBP gera ganho rápido.`,
    )
  } else {
    auditPoints.push(
      `Base sólida de ${prospect.reviews_count} avaliações para alavancar taxa de conversão.`,
    )
  }

  if (prospect.google_rating !== null && prospect.google_rating < 4.3) {
    auditPoints.push(
      `Nota ${prospect.google_rating.toFixed(1)} abaixo de concorrentes diretos nas primeiras posições.`,
    )
  }

  const cityPart = prospect.city ? ` em ${prospect.city}` : ''
  const nichePart = prospect.niche ? prospect.niche.toLowerCase() : 'seu segmento'
  const hook = !prospect.website_url.trim()
    ? `Notei que a ${prospect.company_name} tem excelente potencial para buscas de ${nichePart}${cityPart}, mas ainda não conta com uma página dedicada para converter quem pesquisa no Google.`
    : `Analisei a presença da ${prospect.company_name}${cityPart} no Google (${prospect.google_rating ?? 4.7}★ e ${prospect.reviews_count} avaliações) e identifiquei oportunidades práticas para gerar mais contatos qualificados.`

  const message = `Olá, tudo bem?\n\n${hook}\n\nPreparei um diagnóstico rápido de 3 minutos mostrando a demanda atual da região e os pontos de melhoria imediata. Posso enviar por aqui?`

  return {
    is_mock: true,
    message,
    audit_points: auditPoints,
  }
}

export const aiService = {
  async generateOutreachPitch(prospect: Prospect): Promise<PitchResult> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/prospects/pitch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: prospect.company_name,
          niche: prospect.niche,
          city: prospect.city,
          website_url: prospect.website_url,
          google_rating: prospect.google_rating,
          reviews_count: prospect.reviews_count,
          audit_notes: prospect.audit_notes,
        }),
        signal: AbortSignal.timeout(10000),
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      return (await response.json()) as PitchResult
    } catch {
      return buildLocalMockPitch(prospect)
    }
  },
}
