import { getSupabase } from '../lib/supabase'
import type { MetricSnapshot, MetricSnapshotInput, MetricSource } from '../types/agency'

const STORAGE_KEY = 'agency_os_metrics_v2'

function readLocalMetrics(): MetricSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as MetricSnapshot[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalMetrics(items: MetricSnapshot[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}

function formatMonthLabel(dateStr: string): string {
  const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
  const parts = dateStr.split('-')
  if (parts.length >= 2) {
    const year = parts[0].slice(-2)
    const monthIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1))
    return `${months[monthIdx]}/${year}`
  }
  return dateStr
}

export const metricsService = {
  async listByClient(clientId: string): Promise<MetricSnapshot[]> {
    const supabase = getSupabase()
    if (supabase) {
      const { data, error } = await supabase
        .from('metrics_snapshots')
        .select('*')
        .eq('client_id', clientId)
        .order('period_start', { ascending: true })
      if (error) throw new Error(error.message)
      return (data ?? []).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        client_id: String(row.client_id),
        period_start: String(row.period_start),
        period_end: String(row.period_end),
        period_label: formatMonthLabel(String(row.period_start)),
        source: (row.source as MetricSource) ?? 'google_ads',
        spend: Number(row.spend ?? 0),
        impressions: Number(row.impressions ?? 0),
        clicks: Number(row.clicks ?? 0),
        conversions: Number(row.conversions ?? 0),
        cpc: Number(row.cpc ?? 0),
        roas: Number(row.roas ?? 0),
        sessions: Number(row.sessions ?? 0),
        created_at: String(row.created_at ?? new Date().toISOString()),
      }))
    }

    const all = readLocalMetrics()
    return all
      .filter((m) => m.client_id === clientId)
      .sort((a, b) => a.period_start.localeCompare(b.period_start))
  },

  async create(input: MetricSnapshotInput): Promise<MetricSnapshot> {
    const supabase = getSupabase()
    if (supabase) {
      const { data, error } = await supabase
        .from('metrics_snapshots')
        .insert([
          {
            client_id: input.client_id,
            period_start: input.period_start,
            period_end: input.period_end,
            source: input.source,
            spend: input.spend,
            impressions: input.impressions,
            clicks: input.clicks,
            conversions: input.conversions,
            cpc: input.cpc,
            roas: input.roas,
            sessions: input.sessions,
          },
        ])
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      const row = data as Record<string, unknown>
      return {
        ...input,
        id: String(row.id),
        created_at: String(row.created_at),
      }
    }

    const all = readLocalMetrics()
    const created: MetricSnapshot = {
      ...input,
      id: `m-${crypto.randomUUID().slice(0, 8)}`,
      created_at: new Date().toISOString(),
    }
    writeLocalMetrics([...all, created])
    return created
  },

  async importCsv(clientId: string, csvText: string, source: MetricSource = 'google_ads'): Promise<MetricSnapshot[]> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    if (lines.length < 2) {
      throw new Error('O CSV precisa ter cabeçalho e pelo menos 1 linha de dados.')
    }

    const createdList: MetricSnapshot[] = []
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(/[;,]/).map((c) => c.trim())
      if (cols.length < 5) continue
      // Formato esperado: period_start,spend,clicks,conversions,sessions[,impressions,roas]
      const periodStart = cols[0] || '2026-11-01'
      const spend = Number(cols[1]) || 0
      const clicks = Number(cols[2]) || 0
      const conversions = Number(cols[3]) || 0
      const sessions = Number(cols[4]) || clicks
      const impressions = Number(cols[5]) || clicks * 18
      const roas = Number(cols[6]) || 5.0
      const cpc = clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0

      const snap = await this.create({
        client_id: clientId,
        period_start: periodStart,
        period_end: periodStart,
        period_label: formatMonthLabel(periodStart),
        source,
        spend,
        impressions,
        clicks,
        conversions,
        cpc,
        roas,
        sessions,
      })
      createdList.push(snap)
    }

    return createdList
  },
}
