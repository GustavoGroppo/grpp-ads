import { Check, MapPin, Plus, Search, Star, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { placesService } from '../../services/placesService'
import type { PlaceCandidate, ProspectInput } from '../../types/agency'

interface PlacesSearchModalProps {
  open: boolean
  existingNames: Set<string>
  onClose: () => void
  onAddProspect: (input: ProspectInput) => Promise<void>
}

export function PlacesSearchModal({
  open,
  existingNames,
  onClose,
  onAddProspect,
}: PlacesSearchModalProps) {
  const [niche, setNiche] = useState('')
  const [city, setCity] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<PlaceCandidate[]>([])
  const [isMock, setIsMock] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [addingName, setAddingName] = useState<string | null>(null)

  if (!open) return null

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault()
    if (!niche.trim() && !city.trim()) return
    setSearching(true)
    try {
      const response = await placesService.searchBusinesses(niche, city)
      setResults(response.results)
      setIsMock(response.is_mock)
      setHasSearched(true)
    } finally {
      setSearching(false)
    }
  }

  const handleAdd = async (candidate: PlaceCandidate) => {
    setAddingName(candidate.company_name)
    try {
      await onAddProspect({
        company_name: candidate.company_name,
        niche: candidate.niche,
        city: candidate.city,
        phone: candidate.phone,
        website_url: candidate.website_url,
        google_rating: candidate.google_rating,
        reviews_count: candidate.reviews_count,
        stage: 'novo',
        audit_notes:
          candidate.opportunities.length > 0
            ? `Oportunidades detectadas: ${candidate.opportunities.join(', ')}.`
            : 'Empresa capturada via busca ativa.',
      })
    } finally {
      setAddingName(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111114] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Busca Ativa (Google Places)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Encontre empresas locais e identifique oportunidades sem site ou com poucas avaliações.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSearch}
          className="flex flex-col gap-2.5 border-b border-zinc-800/80 bg-zinc-900/40 px-6 py-4 sm:flex-row"
        >
          <input
            type="text"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            placeholder="Nicho (ex: clínica odontológica)"
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
          />
          <div className="relative flex-1">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Cidade (ex: Campinas, SP)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5" />
            {searching ? 'Buscando...' : 'Buscar'}
          </button>
        </form>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {!hasSearched ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              Informe um nicho e cidade para buscar oportunidades locais.
            </div>
          ) : (
            <>
              {isMock && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-[11px] text-zinc-400">
                  Exibindo resultados simulados (Modo Mock). Configure{' '}
                  <code className="font-mono text-zinc-200">GOOGLE_PLACES_API_KEY</code>{' '}
                  no backend para consultar empresas reais.
                </div>
              )}

              {results.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Nenhuma empresa encontrada para essa busca.
                </p>
              ) : (
                results.map((item) => {
                  const alreadyInFunnel = existingNames.has(
                    item.company_name.toLowerCase(),
                  )
                  return (
                    <div
                      key={item.company_name}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-medium text-zinc-100">
                          {item.company_name}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                          {item.google_rating !== null && (
                            <span className="inline-flex items-center gap-1 font-mono text-zinc-300">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {item.google_rating.toFixed(1)} ({item.reviews_count})
                            </span>
                          )}
                          <span>{item.phone || 'Sem telefone'}</span>
                          <span className="truncate max-w-[180px]">
                            {item.website_url || 'Sem site'}
                          </span>
                        </div>
                        {item.opportunities.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {item.opportunities.map((flag) => (
                              <span
                                key={flag}
                                className="rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
                              >
                                {flag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={alreadyInFunnel || addingName === item.company_name}
                        onClick={() => handleAdd(item)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          alreadyInFunnel
                            ? 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                            : 'border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                        }`}
                      >
                        {alreadyInFunnel ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            No Funil
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            {addingName === item.company_name
                              ? 'Adicionando...'
                              : 'Adicionar'}
                          </>
                        )}
                      </button>
                    </div>
                  )
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
