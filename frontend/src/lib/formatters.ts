import type { Client, Prospect } from '../types/agency'

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

export function formatBRLDetailed(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value || 0)
}

export function cleanDomain(url: string): string {
  if (!url) return ''
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

export function normalizeUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'AG'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export function getDaysUntilBilling(billingDay: number, referenceDate = new Date()): number {
  const todayDay = referenceDate.getDate()
  if (billingDay >= todayDay) {
    return billingDay - todayDay
  }
  const daysInMonth = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    0,
  ).getDate()
  return daysInMonth - todayDay + billingDay
}

export function getUpcomingBillings(clients: Client[], limit = 3): Array<{
  client: Client
  daysUntil: number
}> {
  const now = new Date()
  return clients
    .filter((c) => c.status === 'ativo')
    .map((client) => ({
      client,
      daysUntil: getDaysUntilBilling(client.billing_day, now),
    }))
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, limit)
}

export function getProspectOpportunities(prospect: Pick<Prospect, 'website_url' | 'reviews_count' | 'google_rating'>): string[] {
  const flags: string[] = []
  if (!prospect.website_url.trim()) {
    flags.push('Sem site')
  }
  if ((prospect.reviews_count ?? 0) < 15) {
    flags.push('Poucas avaliações')
  }
  if (prospect.google_rating !== null && prospect.google_rating < 4.2) {
    flags.push('Nota baixa')
  }
  return flags
}
