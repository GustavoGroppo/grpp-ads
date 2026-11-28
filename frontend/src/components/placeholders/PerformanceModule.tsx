import { Plus, RefreshCw, TrendingUp, UploadCloud } from 'lucide-react'
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatBRL, formatBRLDetailed } from '../../lib/formatters'
import { metricsService } from '../../services/metricsService'
import type { Client, MetricSnapshot, MetricSource } from '../../types/agency'

interface PerformanceModuleProps {
  clients: Client[]
}

export function PerformanceModule({ clients }: PerformanceModuleProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? '',
  )
  const effectiveClientId = useMemo(
    () =>
      clients.some((c) => c.id === selectedClientId)
        ? selectedClientId
        : (clients[0]?.id ?? ''),
    [clients, selectedClientId],
  )
  const [sourceFilter, setSourceFilter] = useState<'all' | 'google_ads' | 'ga4'>('all')
  const [snapshots, setSnapshots] = useState<MetricSnapshot[]>([])
  const [showAddForm, setShowAddForm] = useState(false)
  const [periodStart, setPeriodStart] = useState(
    () => `${new Date().toISOString().slice(0, 7)}-01`,
  )
  const [source, setSource] = useState<MetricSource>('google_ads')
  const [spend, setSpend] = useState(0)
  const [clicks, setClicks] = useState(0)
  const [conversions, setConversions] = useState(0)
  const [sessions, setSessions] = useState(0)
  const roas = 0
  const [feedback, setFeedback] = useState('')
  const [syncingApis, setSyncingApis] = useState(false)
  const [syncError, setSyncError] = useState('')

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === effectiveClientId) ?? null,
    [clients, effectiveClientId],
  )

  useEffect(() => {
    if (!effectiveClientId) return
    let active = true
    metricsService
      .listByClient(effectiveClientId)
      .then((rows) => {
        if (active) setSnapshots(rows)
      })
      .catch((err) => {
        if (active) {
          setSyncError(
            err instanceof Error ? err.message : 'Erro ao carregar métricas do cliente.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [effectiveClientId])

  const filteredSnapshots = useMemo(() => {
    if (sourceFilter === 'all') return snapshots
    return snapshots.filter((s) => s.source === sourceFilter)
  }, [snapshots, sourceFilter])

  const chartSeries = useMemo(() => {
    if (sourceFilter !== 'all') return filteredSnapshots
    const byMonth = new Map<string, MetricSnapshot>()
    for (const s of filteredSnapshots) {
      const existing = byMonth.get(s.period_start)
      if (!existing) {
        byMonth.set(s.period_start, { ...s })
      } else {
        const mergedSpend = existing.spend + s.spend
        const mergedClicks = existing.clicks + s.clicks
        byMonth.set(s.period_start, {
          ...existing,
          spend: mergedSpend,
          impressions: existing.impressions + s.impressions,
          clicks: mergedClicks,
          conversions:
            existing.source === 'google_ads'
              ? existing.conversions
              : s.source === 'google_ads'
                ? s.conversions
                : existing.conversions + s.conversions,
          sessions: existing.sessions + s.sessions,
          cpc: mergedClicks > 0 ? Number((mergedSpend / mergedClicks).toFixed(2)) : existing.cpc || s.cpc,
          roas: existing.roas || s.roas,
        })
      }
    }
    return Array.from(byMonth.values()).sort((a, b) =>
      a.period_start.localeCompare(b.period_start),
    )
  }, [filteredSnapshots, sourceFilter])

  const totals = useMemo(() => {
    const totalSpend = chartSeries.reduce((sum, s) => sum + s.spend, 0)
    const totalClicks = chartSeries.reduce((sum, s) => sum + s.clicks, 0)
    const totalConversions = chartSeries.reduce((sum, s) => sum + s.conversions, 0)
    const totalSessions = chartSeries.reduce((sum, s) => sum + s.sessions, 0)
    const avgCpc = totalClicks > 0 ? totalSpend / totalClicks : 0
    const roasRows = chartSeries.filter((s) => s.roas > 0)
    const avgRoas =
      roasRows.length > 0
        ? roasRows.reduce((sum, s) => sum + s.roas, 0) / roasRows.length
        : 0

    const last = chartSeries[chartSeries.length - 1]
    const prev = chartSeries[chartSeries.length - 2]
    const convDeltaPct =
      last && prev && prev.conversions > 0
        ? ((last.conversions - prev.conversions) / prev.conversions) * 100
        : 0
    const cpcDeltaPct =
      last && prev && prev.cpc > 0
        ? ((last.cpc - prev.cpc) / prev.cpc) * 100
        : 0

    return {
      totalSpend,
      totalClicks,
      totalConversions,
      totalSessions,
      avgCpc,
      avgRoas,
      convDeltaPct,
      cpcDeltaPct,
    }
  }, [chartSeries])

  const handleAddSnapshot = async (e: FormEvent) => {
    e.preventDefault()
    if (!effectiveClientId) return
    const cpc = clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
    const parts = periodStart.split('-')
    const label =
      parts.length >= 2
        ? `${months[Math.max(0, Math.min(11, Number(parts[1]) - 1))]}/${parts[0].slice(-2)}`
        : periodStart

    await metricsService.create({
      client_id: effectiveClientId,
      period_start: periodStart,
      period_end: periodStart,
      period_label: label,
      source,
      spend: Number(spend),
      impressions: Number(clicks) * 19,
      clicks: Number(clicks),
      conversions: Number(conversions),
      cpc,
      roas: Number(roas),
      sessions: Number(sessions),
    })
    const updated = await metricsService.listByClient(effectiveClientId)
    setSnapshots(updated)
    setShowAddForm(false)
    setFeedback('Período registrado nos gráficos do cliente.')
    setTimeout(() => setFeedback(''), 3000)
  }

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !effectiveClientId) return
    const text = await file.text()
    try {
      const imported = await metricsService.importCsv(effectiveClientId, text)
      const updated = await metricsService.listByClient(effectiveClientId)
      setSnapshots(updated)
      setFeedback(`${imported.length} período(s) importado(s) do CSV com sucesso.`)
      setTimeout(() => setFeedback(''), 3500)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao importar CSV.')
    }
  }

  const handleSyncApis = async () => {
    if (!selectedClient) return
    setSyncingApis(true)
    setSyncError('')
    setFeedback('')
    try {
      const res = await metricsService.syncFromApis({
        client_id: selectedClient.id,
        google_ads_id: selectedClient.google_ads_id ?? '',
        ga4_property_id: selectedClient.ga4_property_id ?? '',
        months: 6,
      })
      if (!res.ok) {
        setSyncError(res.error || 'Não foi possível sincronizar.')
        return
      }
      if (res.snapshots && res.snapshots.length > 0) {
        setSnapshots(res.snapshots)
      } else {
        const updated = await metricsService.listByClient(selectedClient.id)
        setSnapshots(updated)
      }
      const origins = [
        res.google_ads_synced ? 'Google Ads' : null,
        res.ga4_synced ? 'GA4' : null,
      ]
        .filter(Boolean)
        .join(' + ')
      const warnSuffix = res.warnings.length ? ` (${res.warnings.join(' | ')})` : ''
      if (res.imported_count === 0 && !(res.snapshots && res.snapshots.length > 0)) {
        setSyncError(
          `Conectado em ${origins || 'API'}, mas nenhum dado foi retornado nos últimos 6 meses. Confira o ID do Google Ads / GA4 na ficha do cliente.${warnSuffix}`,
        )
        return
      }
      setFeedback(
        `Sincronizado via ${origins}: ${res.imported_count || res.snapshots?.length || 0} registro(s) carregados.${warnSuffix}`,
      )
      setTimeout(() => setFeedback(''), 6000)
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Erro ao sincronizar Google Ads / GA4.',
      )
    } finally {
      setSyncingApis(false)
    }
  }

  const brandColor = selectedClient?.brand_colors.primary || '#3b82f6'

  if (clients.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Performance & Histórico por Cliente
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Evolução mensal de Investimento, Cliques, Conversões, CPC, ROAS e Sessões.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhum cliente cadastrado ainda
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cadastre seu primeiro cliente na aba Dashboard &amp; Clientes para lançar métricas mensais ou importar CSV.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header & Client Selector */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Performance & Histórico por Cliente
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Evolução mensal de Investimento, Cliques, Conversões, CPC, ROAS e Sessões.
          </p>
          {selectedClient && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
              <span className="rounded border border-zinc-800 bg-zinc-900/70 px-2 py-0.5">
                Ads ID: {selectedClient.google_ads_id || 'não informado'}
              </span>
              <span className="rounded border border-zinc-800 bg-zinc-900/70 px-2 py-0.5">
                GA4 ID: {selectedClient.ga4_property_id || 'não informado'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={effectiveClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
          >
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name} ({client.niche || 'Geral'})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-zinc-800 bg-[#111114] p-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'google_ads', label: 'Só Google Ads' },
                { id: 'ga4', label: 'Só GA4' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                  sourceFilter === opt.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleSyncApis()}
            disabled={syncingApis}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
            title="Puxar dados automáticos dos últimos 6 meses via Google Ads API e GA4 Data API"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingApis ? 'animate-spin' : ''}`} />
            {syncingApis ? 'Sincronizando...' : 'Sincronizar Ads / GA4'}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900">
            <UploadCloud className="h-3.5 w-3.5 text-blue-400" />
            Importar CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleCsvUpload}
            />
          </label>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Lançar Mês
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {feedback}
        </div>
      )}

      {syncError && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          {syncError}
        </div>
      )}

      {/* Manual Month Entry Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSnapshot}
          className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Novo Snapshot Mensal — {selectedClient?.name}
            </h3>
            <span className="text-[11px] text-zinc-500">
              Formato CSV suportado: data,investimento,cliques,conversoes,sessoes
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Período</label>
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Fonte</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as MetricSource)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="google_ads">Google Ads</option>
                <option value="meta_ads">Meta Ads</option>
                <option value="ga4">GA4</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Investimento (R$)</label>
              <input
                type="number"
                value={spend}
                onChange={(e) => setSpend(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Cliques</label>
              <input
                type="number"
                value={clicks}
                onChange={(e) => setClicks(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Conversões</label>
              <input
                type="number"
                value={conversions}
                onChange={(e) => setConversions(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Sessões (GA4)</label>
              <input
                type="number"
                value={sessions}
                onChange={(e) => setSessions(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              Salvar Snapshot
            </button>
          </div>
        </form>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">Investimento Acumulado</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {formatBRL(totals.totalSpend)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">Cliques Totais</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {totals.totalClicks.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">Conversões (Leads)</span>
            {totals.convDeltaPct !== 0 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                <TrendingUp className="h-2.5 w-2.5" />
                {totals.convDeltaPct > 0 ? '+' : ''}
                {totals.convDeltaPct.toFixed(0)}%
              </span>
            )}
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            {totals.totalConversions.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">CPC Médio</span>
            {totals.cpcDeltaPct !== 0 && (
              <span className="rounded bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] text-blue-300">
                {totals.cpcDeltaPct > 0 ? '+' : ''}
                {totals.cpcDeltaPct.toFixed(0)}%
              </span>
            )}
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {formatBRLDetailed(totals.avgCpc)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">ROAS Médio</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-blue-400 tabular-nums">
            {totals.avgRoas.toFixed(1)}x
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">Sessões no Site (GA4)</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {totals.totalSessions.toLocaleString('pt-BR')}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 1: Investimento vs Conversões */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Evolução de Investimento (R$) & Conversões
              </h3>
              <p className="text-xs text-zinc-500">
                Comparativo mensal de verba aplicada vs. leads gerados
              </p>
            </div>
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: brandColor }}
            />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries}>
                <defs>
                  <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={brandColor} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={brandColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="period_label" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181b',
                    borderColor: '#27272a',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="spend"
                  name="Investimento (R$)"
                  stroke={brandColor}
                  fillOpacity={1}
                  fill="url(#spendGradient)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="conversions"
                  name="Conversões"
                  stroke="#10b981"
                  fillOpacity={0.1}
                  fill="#10b981"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Cliques vs Sessões GA4 */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Tráfego: Cliques nos Anúncios vs. Sessões no Site (GA4)
              </h3>
              <p className="text-xs text-zinc-500">
                Volume de visitantes qualificados chegando na Landing Page
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="period_label" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181b',
                    borderColor: '#27272a',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="clicks"
                  name="Cliques Ads"
                  fill={brandColor}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="sessions"
                  name="Sessões GA4"
                  fill="#3f3f46"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart 3: Eficiência CPC vs ROAS */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Eficiência da Operação: CPC Médio (R$) vs. Retorno ROAS (x)
            </h3>
            <p className="text-xs text-zinc-500">
              Quanto menor o CPC e maior o ROAS, maior a lucratividade do cliente
            </p>
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="period_label" stroke="#71717a" fontSize={11} />
              <YAxis stroke="#71717a" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#18181b',
                  borderColor: '#27272a',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Line
                type="monotone"
                dataKey="roas"
                name="ROAS (x)"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="cpc"
                name="CPC Médio (R$)"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Historical Monthly Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
        <div className="border-b border-zinc-800 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Histórico Mensal Detalhado ({selectedClient?.name})
          </h3>
          <span className="font-mono text-xs text-zinc-500">
            {filteredSnapshots.length} registro(s) exibidos
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-zinc-800/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <th className="px-5 py-3">Mês</th>
                <th className="px-4 py-3">Canal</th>
                <th className="px-4 py-3">Investimento</th>
                <th className="px-4 py-3">Cliques</th>
                <th className="px-4 py-3">Conversões</th>
                <th className="px-4 py-3">CPC Médio</th>
                <th className="px-4 py-3">ROAS</th>
                <th className="px-4 py-3">Sessões (GA4)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 font-mono text-xs">
              {filteredSnapshots.map((snap) => (
                <tr key={snap.id} className="hover:bg-zinc-900/60">
                  <td className="px-5 py-3 font-sans font-medium text-zinc-100">
                    {snap.period_label}
                  </td>
                  <td className="px-4 py-3 font-sans text-zinc-400">
                    {snap.source === 'google_ads'
                      ? 'Google Ads'
                      : snap.source === 'meta_ads'
                        ? 'Meta Ads'
                        : 'GA4'}
                  </td>
                  <td className="px-4 py-3 text-zinc-100">{formatBRL(snap.spend)}</td>
                  <td className="px-4 py-3 text-zinc-300">
                    {snap.clicks.toLocaleString('pt-BR')}
                  </td>
                  <td className="px-4 py-3 font-semibold text-emerald-400">
                    {snap.conversions}
                  </td>
                  <td className="px-4 py-3 text-zinc-300">
                    {formatBRLDetailed(snap.cpc)}
                  </td>
                  <td className="px-4 py-3 text-blue-400">{snap.roas.toFixed(1)}x</td>
                  <td className="px-4 py-3 text-zinc-300">
                    {snap.sessions.toLocaleString('pt-BR')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
