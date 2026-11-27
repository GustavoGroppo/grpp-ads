import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Gauge,
  Globe,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { cleanDomain } from '../../lib/formatters'
import { operationsService } from '../../services/operationsService'
import type { Client, SiteDiagnosticCheck, SiteMonitorResult } from '../../types/agency'

interface SiteMonitorTabProps {
  clients: Client[]
}

const PILLAR_META: Array<{
  key: 'performance' | 'seguranca' | 'seo' | 'conversao'
  label: string
  icon: typeof Gauge
}> = [
  { key: 'performance', label: 'Performance & Infra', icon: Gauge },
  { key: 'seguranca', label: 'Segurança & SSL', icon: ShieldCheck },
  { key: 'seo', label: 'SEO On-Page & Mobile', icon: Search },
  { key: 'conversao', label: 'Conversão & Tracking', icon: Target },
]

function scoreColor(score: number): string {
  if (score >= 85) return 'text-emerald-400'
  if (score >= 65) return 'text-amber-400'
  return 'text-rose-400'
}

function scoreBarColor(score: number): string {
  if (score >= 85) return 'bg-emerald-500'
  if (score >= 65) return 'bg-amber-500'
  return 'bg-rose-500'
}

function scoreGradeLabel(score: number): string {
  if (score >= 90) return 'Excelente (Pronto p/ Escala)'
  if (score >= 80) return 'Bom (Pequenos Ajustes)'
  if (score >= 60) return 'Atenção (Perdendo Conversão)'
  return 'Crítico (Corrigir Antes de Anunciar)'
}

export function SiteMonitorTab({ clients }: SiteMonitorTabProps) {
  const [results, setResults] = useState<SiteMonitorResult[]>([])
  const [checking, setChecking] = useState(false)
  const [selectedClientId, setSelectedClientId] = useState<string>('')
  const [copiedReportId, setCopiedReportId] = useState<string>('')

  const runMonitor = async () => {
    setChecking(true)
    try {
      const data = await operationsService.monitorSites(clients)
      setResults(data)
      if (data.length > 0 && !data.some((r) => r.client_id === selectedClientId)) {
        setSelectedClientId(data[0].client_id)
      }
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    let active = true
    operationsService.monitorSites(clients).then((data) => {
      if (!active) return
      setResults(data)
      setSelectedClientId((prev) =>
        prev && data.some((r) => r.client_id === prev) ? prev : (data[0]?.client_id ?? ''),
      )
    })
    return () => {
      active = false
    }
  }, [clients])

  const onlineCount = results.filter((r) => r.status === 'online').length
  const alertCount = results.filter(
    (r) => r.status === 'warning' || r.status === 'offline',
  ).length
  const avgScore =
    results.length > 0
      ? Math.round(
          results.reduce((acc, item) => acc + (item.health_score ?? 0), 0) /
            results.length,
        )
      : 0

  const selectedResult =
    results.find((r) => r.client_id === selectedClientId) ?? results[0] ?? null

  const handleCopyDiagnostic = async (item: SiteMonitorResult) => {
    const score = item.health_score ?? 0
    const pillars = item.pillar_scores ?? {}
    const lines = [
      `*Diagnóstico Técnico & Conversão — ${item.client_name}*`,
      `Site: ${item.website_url || 'Não cadastrado'}`,
      `Score Geral: *${score}/100* (${scoreGradeLabel(score)})`,
      '',
      `• Performance: ${pillars.performance ?? 0}/100 (${item.response_time_ms ?? '—'} ms)`,
      `• Segurança/SSL: ${pillars.seguranca ?? 0}/100 (${item.ssl_days_remaining !== null ? `${item.ssl_days_remaining}d` : item.is_https ? 'HTTPS' : 'Sem SSL'})`,
      `• SEO & Mobile: ${pillars.seo ?? 0}/100`,
      `• Conversão & Tags: ${pillars.conversao ?? 0}/100 (WA: ${item.has_whatsapp_cta ? 'OK' : 'Falta'} | GA4: ${item.has_google_tag ? 'OK' : 'Falta'} | Pixel: ${item.has_meta_pixel ? 'OK' : 'Falta'})`,
      '',
      ...(item.recommendations && item.recommendations.length > 0
        ? ['*Prioridades de Melhoria:*', ...item.recommendations.map((rec, i) => `${i + 1}. ${rec}`)]
        : ['*Status:* Tudo operando dentro dos padrões recomendados!']),
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopiedReportId(item.client_id)
    setTimeout(() => setCopiedReportId(''), 2500)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#111114] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Auditoria Completa de Sites, SSL, SEO &amp; Conversão
          </h2>
          <p className="text-xs text-zinc-400">
            Analisa em tempo real velocidade, certificado SSL, cabeçalhos de segurança, SEO on-page, responsividade mobile, WhatsApp, GA4 e Meta Pixel.
          </p>
        </div>

        <button
          type="button"
          onClick={runMonitor}
          disabled={checking}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Auditando sites...' : 'Executar Varredura Agora'}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <span className="text-xs text-zinc-400">Sites Monitorados</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-zinc-100">
            {results.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <span className="text-xs text-zinc-400">Score Médio</span>
          <p className={`mt-1 font-mono text-2xl font-semibold ${scoreColor(avgScore)}`}>
            {avgScore}/100
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <span className="text-xs text-zinc-400">100% Saudáveis</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400">
            {onlineCount}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <span className="text-xs text-zinc-400">Com Alertas / Atenção</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-400">
            {alertCount}
          </p>
        </div>
      </div>

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
        {results.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-200">
              Nenhum site cadastrado para monitoramento
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Cadastre clientes com URL do site na aba Dashboard &amp; Clientes e clique em Executar Varredura.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-800 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3">Cliente / Site</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tempo Resp.</th>
                  <th className="px-4 py-3">SSL / HTTPS</th>
                  <th className="px-4 py-3">WhatsApp &amp; Tags</th>
                  <th className="px-4 py-3 text-right">Raio-X</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-xs">
                {results.map((item) => {
                  const score = item.health_score ?? 0
                  const isSelected = selectedResult?.client_id === item.client_id
                  const badge =
                    item.status === 'online'
                      ? {
                          label: 'Online OK',
                          cls: 'text-emerald-400',
                          icon: CheckCircle2,
                        }
                      : item.status === 'warning'
                        ? {
                            label: 'Atenção',
                            cls: 'text-amber-400',
                            icon: AlertTriangle,
                          }
                        : item.status === 'offline'
                          ? {
                              label: 'Fora do Ar',
                              cls: 'text-rose-400',
                              icon: XCircle,
                            }
                          : {
                              label: 'Sem URL',
                              cls: 'text-zinc-500',
                              icon: Activity,
                            }
                  const Icon = badge.icon

                  return (
                    <tr
                      key={item.client_id}
                      onClick={() => setSelectedClientId(item.client_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-500/10' : 'hover:bg-zinc-900/60'
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-zinc-100">{item.client_name}</p>
                        {item.website_url ? (
                          <a
                            href={item.website_url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline"
                          >
                            {cleanDomain(item.website_url)}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-zinc-500">
                            Sem site cadastrado
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono text-sm font-semibold ${scoreColor(score)}`}>
                            {score}
                          </span>
                          <span className="text-[10px] text-zinc-500">/100</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${badge.cls}`}>
                          <Icon className="h-3.5 w-3.5" />
                          {badge.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-zinc-300">
                        {item.response_time_ms !== null ? (
                          <div className="w-24 space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span
                                className={
                                  item.response_time_ms < 600
                                    ? 'text-emerald-400'
                                    : item.response_time_ms < 1500
                                      ? 'text-amber-400'
                                      : 'text-rose-400'
                                }
                              >
                                {item.response_time_ms} ms
                              </span>
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                              <div
                                style={{
                                  width: `${Math.min(100, Math.max(8, Math.round((item.response_time_ms / 2000) * 100)))}%`,
                                }}
                                className={`h-full rounded-full ${
                                  item.response_time_ms < 600
                                    ? 'bg-emerald-500'
                                    : item.response_time_ms < 1500
                                      ? 'bg-amber-500'
                                      : 'bg-rose-500'
                                }`}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-zinc-500">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-mono">
                        {item.is_https ? (
                          <div className="w-24 space-y-1">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] ${
                                item.ssl_days_remaining !== null &&
                                item.ssl_days_remaining < 30
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                              }`}
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              {item.ssl_days_remaining !== null
                                ? `${item.ssl_days_remaining}d`
                                : 'HTTPS'}
                            </span>
                            {item.ssl_days_remaining !== null && (
                              <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                                <div
                                  style={{
                                    width: `${Math.min(100, Math.max(8, Math.round((item.ssl_days_remaining / 365) * 100)))}%`,
                                  }}
                                  className={`h-full rounded-full ${
                                    item.ssl_days_remaining < 30
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-500'
                                  }`}
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-zinc-500">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              item.has_whatsapp_cta
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-zinc-900 text-zinc-500'
                            }`}
                          >
                            WA
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              item.has_google_tag
                                ? 'bg-blue-500/15 text-blue-300'
                                : 'bg-zinc-900 text-zinc-500'
                            }`}
                          >
                            GA4
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              item.has_meta_pixel
                                ? 'bg-sky-500/15 text-sky-300'
                                : 'bg-zinc-900 text-zinc-500'
                            }`}
                          >
                            Pixel
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedClientId(item.client_id)
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
                        >
                          Diagnóstico
                          {isSelected ? (
                            <ChevronUp className="h-3 w-3 text-blue-400" />
                          ) : (
                            <ChevronDown className="h-3 w-3 text-zinc-500" />
                          )}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Painel Detalhado de Diagnóstico do Site Selecionado */}
      {selectedResult && (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-6 space-y-6">
          <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-blue-400" />
                <h3 className="text-base font-semibold text-zinc-100">
                  Diagnóstico Completo · {selectedResult.client_name}
                </h3>
              </div>
              <p className="text-xs text-zinc-400">
                {selectedResult.page_title
                  ? `Título detectado: "${selectedResult.page_title}"`
                  : selectedResult.website_url || 'Nenhuma URL cadastrada'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-right">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Nota de Prontidão
                </p>
                <p className={`font-mono text-lg font-bold ${scoreColor(selectedResult.health_score ?? 0)}`}>
                  {selectedResult.health_score ?? 0}/100{' '}
                  <span className="font-sans text-[11px] font-normal text-zinc-400">
                    · {scoreGradeLabel(selectedResult.health_score ?? 0)}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyDiagnostic(selectedResult)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800"
              >
                {copiedReportId === selectedResult.client_id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-blue-400" />
                    Copiar Diagnóstico p/ WhatsApp
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 4 Pilares de Nota */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PILLAR_META.map((pillar) => {
              const Icon = pillar.icon
              const val = selectedResult.pillar_scores?.[pillar.key] ?? 0
              return (
                <div
                  key={pillar.key}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                      <Icon className="h-3.5 w-3.5 text-blue-400" />
                      {pillar.label}
                    </span>
                    <span className={`font-mono text-sm font-semibold ${scoreColor(val)}`}>
                      {val}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      style={{ width: `${Math.max(4, val)}%` }}
                      className={`h-full rounded-full ${scoreBarColor(val)}`}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Raio-X Rápido de Metadados & Infra */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
              <p className="text-[10px] text-zinc-500">Peso HTML / Compressão</p>
              <p className="mt-0.5 font-mono text-xs text-zinc-100">
                {selectedResult.html_kb ?? 0} KB ·{' '}
                {selectedResult.compression ? selectedResult.compression.toUpperCase() : 'Sem Gzip'}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
              <p className="text-[10px] text-zinc-500">Mobile Viewport</p>
              <p className={`mt-0.5 font-mono text-xs ${selectedResult.has_viewport ? 'text-emerald-400' : 'text-rose-400'}`}>
                {selectedResult.has_viewport ? 'Responsivo OK' : 'Ausente'}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
              <p className="text-[10px] text-zinc-500">Tags H1</p>
              <p className="mt-0.5 font-mono text-xs text-zinc-100">
                {selectedResult.h1_count ?? 0} encontrada(s)
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
              <p className="text-[10px] text-zinc-500">Imagens sem Alt</p>
              <p className="mt-0.5 font-mono text-xs text-zinc-100">
                {selectedResult.images_missing_alt ?? 0} de {selectedResult.images_total ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
              <p className="text-[10px] text-zinc-500">OpenGraph / Schema</p>
              <p className="mt-0.5 font-mono text-xs text-zinc-100">
                {selectedResult.has_og_tags ? 'OG OK' : 'Sem OG'} ·{' '}
                {selectedResult.has_schema_org ? 'Schema OK' : 'Sem Schema'}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
              <p className="text-[10px] text-zinc-500">Formulários &amp; Tel</p>
              <p className="mt-0.5 font-mono text-xs text-zinc-100">
                {selectedResult.forms_count ?? 0} form(s) ·{' '}
                {selectedResult.has_phone_cta ? 'Tel OK' : 'Sem tel:'}
              </p>
            </div>
          </div>

          {/* Checklist Técnico + Plano de Ação */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-8">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Checklist de Auditoria ({selectedResult.checks?.length ?? 0} verificações)
              </h4>
              <div className="space-y-2">
                {(selectedResult.checks ?? []).map((chk: SiteDiagnosticCheck, idx: number) => {
                  const isOk = chk.status === 'ok'
                  const isCrit = chk.status === 'critical'
                  return (
                    <div
                      key={`${chk.label}-${idx}`}
                      className={`rounded-lg border p-3 ${
                        isOk
                          ? 'border-zinc-800/80 bg-zinc-950/40'
                          : isCrit
                            ? 'border-rose-500/30 bg-rose-500/5'
                            : 'border-amber-500/25 bg-amber-500/5'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {isOk ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : isCrit ? (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          )}
                          <span className="text-xs font-medium text-zinc-100">
                            {chk.label}
                          </span>
                        </div>
                        <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
                          {chk.category}
                        </span>
                      </div>
                      <p className="mt-1 pl-5 text-[11px] text-zinc-300">{chk.detail}</p>
                      {chk.recommendation && (
                        <p className="mt-1 pl-5 text-[11px] text-blue-300">
                          &rarr; Como melhorar: {chk.recommendation}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="space-y-3 lg:col-span-4">
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Plano de Ação Prioritário
                </div>
                {selectedResult.recommendations && selectedResult.recommendations.length > 0 ? (
                  <ol className="space-y-2 text-[11px] text-zinc-300">
                    {selectedResult.recommendations.map((rec, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="font-mono font-semibold text-blue-400">
                          {i + 1}.
                        </span>
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-emerald-300">
                    Excelente! Este site passou em todas as verificações críticas para tráfego pago e conversão.
                  </p>
                )}
              </div>

              {selectedResult.meta_description && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Prévia no Google (Snippet)
                  </p>
                  <p className="text-xs font-medium text-blue-400 truncate">
                    {selectedResult.page_title || cleanDomain(selectedResult.website_url)}
                  </p>
                  <p className="text-[10px] text-emerald-400 truncate">
                    {selectedResult.website_url}
                  </p>
                  <p className="text-[11px] text-zinc-400 line-clamp-3">
                    {selectedResult.meta_description}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
