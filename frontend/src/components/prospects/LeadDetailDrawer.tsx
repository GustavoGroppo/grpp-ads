import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LayoutTemplate,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { useState } from 'react'
import {
  cleanDomain,
  getProspectOpportunities,
  normalizeUrl,
} from '../../lib/formatters'
import { aiService } from '../../services/aiService'
import {
  PROSPECT_STAGES,
  type PitchResult,
  type Prospect,
  type ProspectInput,
  type ProspectStage,
} from '../../types/agency'
import { SiteShowcaseModal } from './SiteShowcaseModal'

interface LeadDetailDrawerProps {
  prospect: Prospect
  onClose: () => void
  onUpdate: (id: string, patch: Partial<ProspectInput>) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onRequestConvert: (prospect: Prospect) => void
  onOpenConvertedClient: (clientId: string) => void
}

export function LeadDetailDrawer({
  prospect,
  onClose,
  onUpdate,
  onDelete,
  onRequestConvert,
  onOpenConvertedClient,
}: LeadDetailDrawerProps) {
  const [form, setForm] = useState<ProspectInput>(() => ({
    company_name: prospect.company_name,
    niche: prospect.niche,
    city: prospect.city,
    phone: prospect.phone,
    website_url: prospect.website_url,
    google_rating: prospect.google_rating,
    reviews_count: prospect.reviews_count,
    stage: prospect.stage,
    audit_notes: prospect.audit_notes,
  }))
  const [saving, setSaving] = useState(false)
  const [pitch, setPitch] = useState<PitchResult | null>(null)
  const [generatingPitch, setGeneratingPitch] = useState(false)
  const [copiedPitch, setCopiedPitch] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showcaseOpen, setShowcaseOpen] = useState(false)

  const opportunities = getProspectOpportunities(form)

  const handleSaveChanges = async () => {
    setSaving(true)
    try {
      await onUpdate(prospect.id, {
        ...form,
        company_name: form.company_name.trim() || prospect.company_name,
        niche: form.niche.trim(),
        city: form.city.trim(),
        phone: form.phone.trim(),
        website_url: form.website_url.trim(),
        audit_notes: form.audit_notes.trim(),
      })
    } finally {
      setSaving(false)
    }
  }

  const handleGeneratePitch = async () => {
    setGeneratingPitch(true)
    try {
      const result = await aiService.generateOutreachPitch({
        ...prospect,
        ...form,
      })
      setPitch(result)
    } finally {
      setGeneratingPitch(false)
    }
  }

  const handleCopyPitch = async () => {
    if (!pitch?.message) return
    await navigator.clipboard.writeText(pitch.message)
    setCopiedPitch(true)
    setTimeout(() => setCopiedPitch(false), 1500)
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-xs"
        onClick={onClose}
      />

      <aside className="relative z-50 flex h-full w-full max-w-xl flex-col border-l border-zinc-800 bg-[#111114] shadow-2xl">
        {/* Header */}
        <div className="border-b border-zinc-800 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-zinc-50">
                {prospect.company_name}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {[prospect.niche, prospect.city].filter(Boolean).join(' · ') || 'Lead'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {prospect.converted_client_id ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenConvertedClient(prospect.converted_client_id!)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Ver Cliente no CRM
                </button>
              ) : (
                <button
                  id="btn-convert-to-client"
                  type="button"
                  onClick={() => onRequestConvert(prospect)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Converter para Cliente
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                aria-label="Fechar detalhes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {opportunities.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {opportunities.map((flag) => (
                <span
                  key={flag}
                  className="rounded border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
                >
                  {flag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Gerador de Site & Proposta Visual */}
          <section className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold text-zinc-100">
                Prévia de Site + Proposta de Integrações
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Gera um site vitrine em HTML na identidade visual do cliente para tirar print ou enviar junto da proposta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowcaseOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              Gerar Site Vitrine
            </button>
          </section>

          {/* AI Outreach Pitch Generator */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-zinc-100">
                  Abordagem & Pré-Auditoria (IA)
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Gera mensagem personalizada com base no perfil da empresa
                </p>
              </div>
              <button
                type="button"
                onClick={handleGeneratePitch}
                disabled={generatingPitch}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generatingPitch ? 'Gerando...' : 'Gerar Abordagem'}
              </button>
            </div>

            {pitch && (
              <div className="space-y-3 border-t border-zinc-800 pt-3">
                {pitch.audit_points.length > 0 && (
                  <ul className="space-y-1 text-xs text-zinc-400">
                    {pitch.audit_points.map((pt, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="text-blue-400">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-3">
                  <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-200">
                    {pitch.message}
                  </p>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-zinc-500">
                    {pitch.is_mock
                      ? 'Gerado via fallback local (configure GEMINI_API_KEY no backend)'
                      : 'Gerado com Gemini API'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPitch}
                    className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    {copiedPitch ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copiar Mensagem
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Editable Lead Details */}
          <section className="space-y-3">
            <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Dados do Lead
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Empresa
                </label>
                <input
                  type="text"
                  value={form.company_name}
                  onChange={(e) =>
                    setForm({ ...form, company_name: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Etapa do Funil
                </label>
                <select
                  value={form.stage}
                  onChange={(e) =>
                    setForm({ ...form, stage: e.target.value as ProspectStage })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                >
                  {PROSPECT_STAGES.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Telefone
                </label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Nicho
                </label>
                <input
                  type="text"
                  value={form.niche}
                  onChange={(e) => setForm({ ...form, niche: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Cidade
                </label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">Site</label>
                  {form.website_url && (
                    <a
                      href={normalizeUrl(form.website_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
                    >
                      {cleanDomain(form.website_url)}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={form.website_url}
                  onChange={(e) =>
                    setForm({ ...form, website_url: e.target.value })
                  }
                  placeholder="Sem site cadastrado"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Nota Google
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={5}
                  value={form.google_rating ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      google_rating: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Avaliações
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.reviews_count}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      reviews_count: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Notas de Auditoria
                </label>
                <textarea
                  rows={4}
                  value={form.audit_notes}
                  onChange={(e) =>
                    setForm({ ...form, audit_notes: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleSaveChanges}
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-800 px-6 py-3.5">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir lead
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-300">Excluir este lead?</span>
              <button
                type="button"
                onClick={async () => {
                  await onDelete(prospect.id)
                  onClose()
                }}
                className="rounded bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-500"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
              >
                Cancelar
              </button>
            </div>
          )}

          <span className="font-mono text-[11px] text-zinc-600">
            ID: {prospect.id}
          </span>
        </div>
      </aside>

      {showcaseOpen && (
        <SiteShowcaseModal
          prospect={{ ...prospect, ...form }}
          onClose={() => setShowcaseOpen(false)}
        />
      )}
    </div>
  )
}
