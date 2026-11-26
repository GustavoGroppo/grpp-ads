import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { cleanDomain } from '../../lib/formatters'
import { operationsService } from '../../services/operationsService'
import type { Client, SiteMonitorResult } from '../../types/agency'

interface SiteMonitorTabProps {
  clients: Client[]
}

export function SiteMonitorTab({ clients }: SiteMonitorTabProps) {
  const [results, setResults] = useState<SiteMonitorResult[]>([])
  const [checking, setChecking] = useState(false)

  const runMonitor = async () => {
    setChecking(true)
    try {
      const data = await operationsService.monitorSites(clients)
      setResults(data)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    let active = true
    operationsService.monitorSites(clients).then((data) => {
      if (active) setResults(data)
    })
    return () => {
      active = false
    }
  }, [clients])

  const onlineCount = results.filter((r) => r.status === 'online').length
  const alertCount = results.filter(
    (r) => r.status === 'warning' || r.status === 'offline',
  ).length

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#111114] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Monitor Automático de Sites, SSL, Latência & Botão WhatsApp
          </h2>
          <p className="text-xs text-zinc-400">
            Verifica em tempo real se os sites dos clientes estão no ar, se o SSL vai vencer, velocidade de resposta e se o WhatsApp + GA4 continuam ativos.
          </p>
        </div>

        <button
          type="button"
          onClick={runMonitor}
          disabled={checking}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Verificando sites...' : 'Executar Varredura Agora'}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <span className="text-xs text-zinc-400">Sites Monitorados</span>
          <p className="mt-1 font-mono text-2xl font-semibold text-zinc-100">
            {results.length}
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
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tempo Resp.</th>
                <th className="px-4 py-3">SSL / HTTPS</th>
                <th className="px-4 py-3">WhatsApp & Tags</th>
                <th className="px-4 py-3">Diagnóstico</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-xs">
              {results.map((item) => {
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
                  <tr key={item.client_id} className="hover:bg-zinc-900/60">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-zinc-100">
                        {item.client_name}
                      </p>
                      {item.website_url ? (
                        <a
                          href={item.website_url}
                          target="_blank"
                          rel="noreferrer"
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
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${badge.cls}`}
                      >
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
                              : 'bg-zinc-900 text-zinc-600'
                          }`}
                        >
                          WA
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            item.has_google_tag
                              ? 'bg-blue-500/15 text-blue-300'
                              : 'bg-zinc-900 text-zinc-600'
                          }`}
                        >
                          GA4
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            item.has_meta_pixel
                              ? 'bg-sky-500/15 text-sky-300'
                              : 'bg-zinc-900 text-zinc-600'
                          }`}
                        >
                          Pixel
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-[11px] text-zinc-400">
                      {item.alerts.length > 0
                        ? item.alerts.join(' · ')
                        : 'Tudo operando normalmente.'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>
    </div>
  )
}
