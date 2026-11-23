import { FileText, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { Client } from '../../types/agency'

interface ReportsModuleProps {
  clients: Client[]
}

export function ReportsModule({ clients }: ReportsModuleProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? '',
  )

  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              Relatórios Automatizados
            </h1>
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
              Fase 2
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Resumo executivo com Gemini API e exportação em PDF padronizado.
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

      <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
              <FileText className="h-4 w-4 text-blue-400" />
              Pipeline de Relatório do Período
            </div>
            <p className="text-xs text-zinc-400">
              Cliente selecionado:{' '}
              <span className="font-medium text-zinc-200">
                {selectedClient?.name ?? 'Nenhum'}
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled
            className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Gerar Relatório do Período (Fase 2)
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-zinc-800/80 pt-5 sm:grid-cols-3">
          {[
            ['1. Consolidação', 'Lê métricas do período na tabela metrics_snapshots.'],
            ['2. Análise Gemini', 'Gera destaques, pontos de atenção e próximos passos.'],
            ['3. Exportação PDF', 'Micro-serviço FastAPI exporta PDF com logo e salva no Storage.'],
          ].map(([title, desc]) => (
            <div
              key={title}
              className="rounded-lg border border-zinc-800/70 bg-zinc-900/40 p-3.5"
            >
              <p className="text-xs font-medium text-zinc-200">{title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
