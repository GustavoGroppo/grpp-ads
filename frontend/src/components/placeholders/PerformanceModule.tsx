import { BarChart3, UploadCloud, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { Client } from '../../types/agency'

interface PerformanceModuleProps {
  clients: Client[]
}

export function PerformanceModule({ clients }: PerformanceModuleProps) {
  const activeClients = clients.filter((c) => c.status === 'ativo')
  const [selectedClientId, setSelectedClientId] = useState<string>(
    activeClients[0]?.id ?? clients[0]?.id ?? '',
  )

  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              Performance & Dados
            </h1>
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
              Fase 2
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Histórico mensal consolidado de Google Ads, GA4 e Meta Ads por cliente.
          </p>
        </div>

        <select
          value={selectedClientId}
          onChange={(e) => setSelectedClientId(e.target.value)}
          className="rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
        >
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="flex items-center gap-2.5 text-sm font-medium text-zinc-100">
            <UploadCloud className="h-4 w-4 text-blue-400" />
            Importação CSV (Google Ads / GA4)
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Na Fase 2, você poderá subir planilhas exportadas diretamente para popular a
            tabela <code className="font-mono text-zinc-200">metrics_snapshots</code> e
            renderizar os gráficos de evolução mensal.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="flex items-center gap-2.5 text-sm font-medium text-zinc-100">
            <RefreshCw className="h-4 w-4 text-zinc-400" />
            Sincronização Automática (MCC & GA4)
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Estrutura pronta para coletar dados usando os IDs já salvos na ficha do
            cliente:
          </p>
          {selectedClient && (
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-300">
                Ads: {selectedClient.google_ads_id || 'não definido'}
              </span>
              <span className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-300">
                GA4: {selectedClient.ga4_property_id || 'não definido'}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-[#111114]/60 px-6 py-14 text-center">
        <BarChart3 className="h-7 w-7 text-zinc-600" />
        <p className="mt-3 text-sm font-medium text-zinc-200">
          Painel Recharts preparado para a Fase 2
        </p>
        <p className="mt-1 max-w-md text-xs text-zinc-500">
          Investimento, Cliques, Conversões, CPC, ROAS e Sessões serão exibidos aqui
          assim que validarmos a Fase 1.
        </p>
      </div>
    </div>
  )
}
