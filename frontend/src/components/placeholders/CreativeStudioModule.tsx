import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { getInitials } from '../../lib/formatters'
import type { Client } from '../../types/agency'

interface CreativeStudioModuleProps {
  clients: Client[]
}

export function CreativeStudioModule({ clients }: CreativeStudioModuleProps) {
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
              Estúdio Criativo
            </h1>
            <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
              Fase 3
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Criativos estáticos (Feed/Stories) e roteiros de Reels usando o Brand Kit do cliente.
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

      {selectedClient && (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {selectedClient.logo_url ? (
                <img
                  src={selectedClient.logo_url}
                  alt={selectedClient.name}
                  className="h-10 w-10 rounded-lg border border-zinc-800 object-cover"
                />
              ) : (
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 text-xs font-semibold text-zinc-100"
                  style={{
                    backgroundColor: `${selectedClient.brand_colors.primary}25`,
                  }}
                >
                  {getInitials(selectedClient.name)}
                </div>
              )}
              <div>
                <p className="text-sm font-medium text-zinc-100">
                  Brand Kit carregado: {selectedClient.name}
                </p>
                <p className="text-xs text-zinc-500">
                  {selectedClient.niche || 'Nicho não definido'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {Object.values(selectedClient.brand_colors).map((hex, i) => (
                <span
                  key={`${hex}-${i}`}
                  title={hex}
                  className="h-6 w-6 rounded border border-white/10"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/70 bg-zinc-900/40 p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-500">
              Tom de Voz ativo
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">
              {selectedClient.tone_of_voice || 'Defina o tom de voz no Brand Kit do cliente.'}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
            <span>
              Geração de artes e renderização de vídeos curtos (FFmpeg/Remotion) conectada a este Brand Kit na Fase 3.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
