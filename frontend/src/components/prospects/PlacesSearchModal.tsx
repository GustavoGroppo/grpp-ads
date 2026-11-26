import { Check, Globe, MapPin, Plus, Search, ShieldAlert, Star, X } from 'lucide-react'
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
  const [onlyHighOpportunity, setOnlyHighOpportunity] = useState(false)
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
      const auditIssues = candidate.audit?.issues ?? candidate.opportunities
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
          auditIssues.length > 0
            ? `Auditoria Web: ${auditIssues.join(' | ')}.`
            : 'Capturado via Webscraping & Google Places.',
      })
    } finally {
      setAddingName(null)
    }
  }

  const displayedResults = onlyHighOpportunity
    ? results.filter((r) => !r.website_url || (r.audit?.opportunity_score ?? 80) >= 75)
    : results

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111114] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Radar de Prospecção & Webscraping de Sites
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Encontra empresas por nicho/cidade e analisa o site automaticamente (SSL, WhatsApp, Google Tag, Meta Pixel).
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
          className="space-y-3 border-b border-zinc-800/80 bg-zinc-900/40 px-6 py-4"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Nicho (ex: clínica odontológica, estética, advocacia)"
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
              {searching ? 'Varrendo sites...' : 'Varredura & Scraping'}
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={onlyHighOpportunity}
              onChange={(e) => setOnlyHighOpportunity(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
            />
            Mostrar apenas empresas sem site ou com falhas técnicas graves (Score ≥ 75%)
          </label>
        </form>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {!hasSearched ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              Digite um nicho e cidade acima para buscar empresas e auditar a presença web delas.
            </div>
          ) : (
            <>
              {isMock && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-[11px] text-zinc-400">
                  Modo Simulação ativo. Quando configurar{' '}
                  <code className="font-mono text-zinc-200">GOOGLE_PLACES_API_KEY</code>{' '}
                  no backend, o scraper fará a requisição HTTP real em cada site encontrado.
                </div>
              )}

              {displayedResults.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Nenhuma empresa encontrada com esses critérios.
                </p>
              ) : (
                displayedResults.map((item) => {
                  const alreadyInFunnel = existingNames.has(
                    item.company_name.toLowerCase(),
                  )
                  const score = item.audit?.opportunity_score ?? 85
                  const issues = item.audit?.issues ?? item.opportunities

                  return (
                    <div
                      key={item.company_name}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {item.company_name}
                          </p>
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              score >= 85
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                            }`}
                          >
                            Potencial de Venda: {score}%
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                          {item.google_rating !== null && (
                            <span className="inline-flex items-center gap-1 font-mono text-zinc-300">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {item.google_rating.toFixed(1)} ({item.reviews_count})
                            </span>
                          )}
                          <span>{item.phone || 'Sem telefone'}</span>
                          <span className="inline-flex items-center gap-1 truncate max-w-[210px]">
                            <Globe className="h-3 w-3 shrink-0" />
                            {item.website_url || 'Sem site próprio'}
                          </span>
                        </div>

                        {issues.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {issues.map((issue) => (
                              <div
                                key={issue}
                                className="flex items-center gap-1.5 text-[11px] text-amber-300/90"
                              >
                                <ShieldAlert className="h-3 w-3 shrink-0 text-amber-400" />
                                <span>{issue}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={alreadyInFunnel || addingName === item.company_name}
                        onClick={() => handleAdd(item)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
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
                              ? 'Importando...'
                              : 'Capturar p/ Funil'}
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
