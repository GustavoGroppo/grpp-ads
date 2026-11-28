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
  const [hasSearched, setHasSearched] = useState(false)
  const [addingName, setAddingName] = useState<string | null>(null)
  const [batchImporting, setBatchImporting] = useState(false)

  if (!open) return null

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault()
    if (!niche.trim() && !city.trim()) return
    setSearching(true)
    try {
      const response = await placesService.searchBusinesses(niche, city)
      setResults(response.results)
      setHasSearched(true)
    } finally {
      setSearching(false)
    }
  }

  const buildAuditNotes = (candidate: PlaceCandidate): string => {
    const auditIssues = candidate.audit?.issues ?? candidate.opportunities
    const extraContacts = [
      candidate.audit?.instagram_handle ? `Instagram: ${candidate.audit.instagram_handle}` : '',
      candidate.audit?.extracted_email ? `E-mail: ${candidate.audit.extracted_email}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    const base =
      auditIssues.length > 0
        ? `Auditoria Web: ${auditIssues.join(' | ')}.`
        : 'Capturado via Webscraping & Overpass/Places.'
    return extraContacts ? `${base} [${extraContacts}]` : base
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
        audit_notes: buildAuditNotes(candidate),
      })
    } finally {
      setAddingName(null)
    }
  }

  const displayedResults = onlyHighOpportunity
    ? results.filter((r) => !r.website_url || (r.audit?.opportunity_score ?? 80) >= 75)
    : results

  const notAddedDisplayed = displayedResults.filter(
    (item) => !existingNames.has(item.company_name.toLowerCase()),
  )

  const handleBatchImportTop = async () => {
    const batch = notAddedDisplayed.slice(0, 10)
    if (batch.length === 0) return
    setBatchImporting(true)
    try {
      for (const candidate of batch) {
        await onAddProspect({
          company_name: candidate.company_name,
          niche: candidate.niche,
          city: candidate.city,
          phone: candidate.phone,
          website_url: candidate.website_url,
          google_rating: candidate.google_rating,
          reviews_count: candidate.reviews_count,
          stage: 'novo',
          audit_notes: buildAuditNotes(candidate),
        })
      }
    } finally {
      setBatchImporting(false)
    }
  }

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
              Radar de Prospecção & Webscraping Profundo de Sites
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Varre OpenStreetMap (Overpass + Nominatim) ou Google Places, encontra dezenas de empresas e audita SSL, WhatsApp, Pixel, Instagram e E-mail.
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
              placeholder="Nicho (ex: clínica odontológica, estética, advocacia, pet)"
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
              <input
                type="checkbox"
                checked={onlyHighOpportunity}
                onChange={(e) => setOnlyHighOpportunity(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
              />
              Mostrar apenas sem site ou falhas graves (Score ≥ 75%)
            </label>

            {hasSearched && results.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                  {displayedResults.length} de {results.length} empresa(s)
                </span>
                {notAddedDisplayed.length > 1 && (
                  <button
                    type="button"
                    disabled={batchImporting}
                    onClick={handleBatchImportTop}
                    className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
                  >
                    {batchImporting
                      ? 'Importando...'
                      : `+ Importar Top ${Math.min(10, notAddedDisplayed.length)} p/ Funil`}
                  </button>
                )}
              </div>
            )}
          </div>
        </form>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {!hasSearched ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              Digite um nicho e cidade acima para buscar dezenas de empresas reais e auditar a presença web delas.
            </div>
          ) : (
            <>
              {displayedResults.length === 0 ? (
                <div className="py-8 text-center space-y-1.5">
                  <p className="text-xs font-medium text-zinc-300">
                    Nenhuma empresa real encontrada para esta busca.
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    O radar usa busca gratuita combinada (Overpass API + Nominatim); para resultados adicionais com telefone e avaliações do Google Maps, conecte{' '}
                    <code className="font-mono text-zinc-300">GOOGLE_PLACES_API_KEY</code> em Conexões &amp; .env.
                  </p>
                </div>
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
                          {item.audit?.instagram_handle && (
                            <span className="rounded border border-pink-500/30 bg-pink-500/10 px-1.5 py-0.5 font-mono text-[10px] text-pink-300">
                              {item.audit.instagram_handle}
                            </span>
                          )}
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
                          {item.audit?.extracted_email && (
                            <span className="truncate max-w-[180px] text-zinc-400">
                              ✉ {item.audit.extracted_email}
                            </span>
                          )}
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
