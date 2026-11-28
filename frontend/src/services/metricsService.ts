import { API_BASE_URL, getSupabase } from '../lib/supabase'
import type {
  GoogleAdsInsights,
  MetricSnapshot,
  MetricSnapshotInput,
  MetricSource,
  MetricsSyncResult,
} from '../types/agency'

const STORAGE_KEY = 'agency_os_metrics_v2'
const INSIGHTS_STORAGE_KEY = 'agency_os_ads_insights_v1'
const DAILY_STORAGE_KEY = 'agency_os_daily_metrics_v1'

function readLocalDailyMap(): Record<string, MetricSnapshot[]> {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, MetricSnapshot[]>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalDaily(clientId: string, rows: MetricSnapshot[]): void {
  try {
    const map = readLocalDailyMap()
    const existing = map[clientId] ?? []
    const merged = new Map<string, MetricSnapshot>()
    for (const item of existing) {
      merged.set(`${item.source}::${item.period_start}`, item)
    }
    for (const item of rows) {
      merged.set(`${item.source}::${item.period_start}`, item)
    }
    map[clientId] = Array.from(merged.values()).sort((a, b) =>
      a.period_start.localeCompare(b.period_start),
    )
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalInsightsMap(): Record<string, GoogleAdsInsights> {
  try {
    const raw = localStorage.getItem(INSIGHTS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, GoogleAdsInsights>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalInsights(clientId: string, insights: GoogleAdsInsights): void {
  try {
    const map = readLocalInsightsMap()
    map[clientId] = insights
    localStorage.setItem(INSIGHTS_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota errors
  }
}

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
      const remoteRows = (data ?? []).map((row: Record<string, unknown>) => ({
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
      if (remoteRows.length > 0) return remoteRows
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

  getCachedAdsInsights(clientId: string): GoogleAdsInsights | null {
    const map = readLocalInsightsMap()
    return map[clientId] ?? null
  },

  getCachedDailyMetrics(clientId: string): MetricSnapshot[] {
    const map = readLocalDailyMap()
    return map[clientId] ?? []
  },

  async syncFromApis(params: {
    client_id: string
    google_ads_id: string
    ga4_property_id: string
    months?: number
    start_date?: string
    end_date?: string
  }): Promise<MetricsSyncResult> {
    const resp = await fetch(`${API_BASE_URL}/api/metrics/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: params.client_id,
        google_ads_id: params.google_ads_id,
        ga4_property_id: params.ga4_property_id,
        months: params.months ?? 6,
        start_date: params.start_date ?? '',
        end_date: params.end_date ?? '',
      }),
      signal: AbortSignal.timeout(65000),
    })

    if (!resp.ok) {
      throw new Error(`Erro HTTP ${resp.status} ao sincronizar Google Ads / GA4.`)
    }

    const data = (await resp.json()) as {
      ok: boolean
      google_ads_synced: boolean
      ga4_synced: boolean
      snapshots: Array<{
        period_start: string
        period_end: string
        period_label: string
        source: MetricSource
        spend: number
        impressions: number
        clicks: number
        conversions: number
        cpc: number
        roas: number
        sessions: number
      }>
      daily_snapshots?: Array<{
        period_start: string
        period_end: string
        period_label: string
        source: MetricSource
        spend: number
        impressions: number
        clicks: number
        conversions: number
        cpc: number
        roas: number
        sessions: number
      }>
      ads_insights?: GoogleAdsInsights | null
      warnings?: string[]
      error?: string
    }

    if (!data.ok) {
      return {
        ok: false,
        google_ads_synced: data.google_ads_synced,
        ga4_synced: data.ga4_synced,
        imported_count: 0,
        warnings: data.warnings ?? [],
        error: data.error || 'Falha ao sincronizar métricas.',
      }
    }

    if (data.ads_insights) {
      writeLocalInsights(params.client_id, data.ads_insights)
    }

    const nowIso = new Date().toISOString()
    const mappedDaily: MetricSnapshot[] = (data.daily_snapshots ?? []).map((row, idx) => ({
      id: `daily-${row.source}-${row.period_start}-${idx}`,
      client_id: params.client_id,
      period_start: row.period_start,
      period_end: row.period_end,
      period_label: row.period_label,
      source: row.source,
      spend: row.spend,
      impressions: row.impressions,
      clicks: row.clicks,
      conversions: row.conversions,
      cpc: row.cpc,
      roas: row.roas,
      sessions: row.sessions,
      created_at: nowIso,
    }))
    if (mappedDaily.length > 0) {
      writeLocalDaily(params.client_id, mappedDaily)
    }

    const mappedSnapshots: MetricSnapshot[] = data.snapshots.map((row, idx) => ({
      id: `sync-${row.source}-${row.period_start}-${idx}`,
      client_id: params.client_id,
      period_start: row.period_start,
      period_end: row.period_end,
      period_label: row.period_label,
      source: row.source,
      spend: row.spend,
      impressions: row.impressions,
      clicks: row.clicks,
      conversions: row.conversions,
      cpc: row.cpc,
      roas: row.roas,
      sessions: row.sessions,
      created_at: nowIso,
    }))

    const warnings = [...(data.warnings ?? [])]
    const supabase = getSupabase()
    let importedCount = 0

    if (supabase) {
      try {
        const existing = await this.listByClient(params.client_id)
        const toInsert: Array<Record<string, unknown>> = []

        for (const row of data.snapshots) {
          const match = existing.find(
            (item) => item.period_start === row.period_start && item.source === row.source,
          )
          if (match) {
            const { error } = await supabase
              .from('metrics_snapshots')
              .update({
                spend: row.spend,
                impressions: row.impressions,
                clicks: row.clicks,
                conversions: row.conversions,
                cpc: row.cpc,
                roas: row.roas,
                sessions: row.sessions,
              })
              .eq('id', match.id)
            if (error) throw new Error(error.message)
            importedCount += 1
          } else {
            toInsert.push({
              client_id: params.client_id,
              period_start: row.period_start,
              period_end: row.period_end,
              source: row.source,
              spend: row.spend,
              impressions: row.impressions,
              clicks: row.clicks,
              conversions: row.conversions,
              cpc: row.cpc,
              roas: row.roas,
              sessions: row.sessions,
            })
          }
        }

        if (toInsert.length > 0) {
          const { error: insertErr } = await supabase
            .from('metrics_snapshots')
            .insert(toInsert)
          if (insertErr) throw new Error(insertErr.message)
          importedCount += toInsert.length
        }

        const refreshed = await this.listByClient(params.client_id)
        return {
          ok: true,
          google_ads_synced: data.google_ads_synced,
          ga4_synced: data.ga4_synced,
          imported_count: importedCount || refreshed.length,
          snapshots: refreshed.length > 0 ? refreshed : mappedSnapshots,
          daily_snapshots: this.getCachedDailyMetrics(params.client_id),
          ads_insights: data.ads_insights ?? this.getCachedAdsInsights(params.client_id),
          warnings,
          error: '',
        }
      } catch (dbErr) {
        const msg = dbErr instanceof Error ? dbErr.message : 'Erro ao gravar no Supabase.'
        warnings.push(`Aviso Supabase: ${msg}`)
      }
    }

    // Fallback localStorage (ou caso Supabase tenha falhado permissão/schema)
    const allLocal = readLocalMetrics()
    const otherClients = allLocal.filter((m) => m.client_id !== params.client_id)
    const existingLocal = allLocal.filter((m) => m.client_id === params.client_id)
    const mergedLocal = [...existingLocal]

    for (const snap of mappedSnapshots) {
      const idx = mergedLocal.findIndex(
        (m) => m.period_start === snap.period_start && m.source === snap.source,
      )
      if (idx >= 0) {
        mergedLocal[idx] = { ...mergedLocal[idx], ...snap, id: mergedLocal[idx].id }
      } else {
        mergedLocal.push(snap)
      }
      importedCount += 1
    }

    writeLocalMetrics([...otherClients, ...mergedLocal])
    return {
      ok: true,
      google_ads_synced: data.google_ads_synced,
      ga4_synced: data.ga4_synced,
      imported_count: importedCount,
      snapshots: mergedLocal.sort((a, b) => a.period_start.localeCompare(b.period_start)),
      daily_snapshots: this.getCachedDailyMetrics(params.client_id),
      ads_insights: data.ads_insights ?? this.getCachedAdsInsights(params.client_id),
      warnings,
      error: '',
    }
  },
}
