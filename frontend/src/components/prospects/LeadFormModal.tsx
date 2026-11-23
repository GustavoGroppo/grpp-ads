import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { PROSPECT_STAGES, type ProspectInput, type ProspectStage } from '../../types/agency'

interface LeadFormModalProps {
  onClose: () => void
  onSubmit: (input: ProspectInput) => Promise<void>
}

const INITIAL_FORM: ProspectInput = {
  company_name: '',
  niche: '',
  city: '',
  phone: '',
  website_url: '',
  google_rating: null,
  reviews_count: 0,
  stage: 'novo',
  audit_notes: '',
}

export function LeadFormModal({ onClose, onSubmit }: LeadFormModalProps) {
  const [form, setForm] = useState<ProspectInput>(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.company_name.trim()) {
      setError('O nome da empresa é obrigatório.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSubmit({
        ...form,
        company_name: form.company_name.trim(),
        niche: form.niche.trim(),
        city: form.city.trim(),
        phone: form.phone.trim(),
        website_url: form.website_url.trim(),
        audit_notes: form.audit_notes.trim(),
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar lead.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-xl border border-zinc-800 bg-[#111114] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <h2 className="text-base font-semibold text-zinc-100">Novo Lead</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Nome da Empresa *
              </label>
              <input
                type="text"
                required
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                placeholder="Ex: Clínica Odonto Vida"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Nicho</label>
              <input
                type="text"
                value={form.niche}
                onChange={(e) => setForm({ ...form, niche: e.target.value })}
                placeholder="Ex: Odontologia"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Cidade</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Ex: Campinas, SP"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Telefone / WhatsApp</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="(19) 99999-0000"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Etapa Inicial</label>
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

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-300">Site</label>
              <input
                type="text"
                value={form.website_url}
                onChange={(e) => setForm({ ...form, website_url: e.target.value })}
                placeholder="Deixe vazio caso não possua site"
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
                placeholder="4.7"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Qtd. Avaliações
              </label>
              <input
                type="number"
                min={0}
                value={form.reviews_count}
                onChange={(e) =>
                  setForm({ ...form, reviews_count: Number(e.target.value) || 0 })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Notas de Auditoria
              </label>
              <textarea
                rows={3}
                value={form.audit_notes}
                onChange={(e) => setForm({ ...form, audit_notes: e.target.value })}
                placeholder="Oportunidades identificadas na pré-análise..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Adicionar Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
