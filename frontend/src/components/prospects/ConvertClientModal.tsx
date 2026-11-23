import { ArrowRight, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { ClientInput, Prospect } from '../../types/agency'

interface ConvertClientModalProps {
  prospect: Prospect
  onClose: () => void
  onConfirm: (prospect: Prospect, clientInput: ClientInput) => Promise<void>
}

export function ConvertClientModal({
  prospect,
  onClose,
  onConfirm,
}: ConvertClientModalProps) {
  const [monthlyFee, setMonthlyFee] = useState(2500)
  const [billingDay, setBillingDay] = useState(10)
  const [googleAdsId, setGoogleAdsId] = useState('')
  const [ga4PropertyId, setGa4PropertyId] = useState('')
  const [metaAdsId, setMetaAdsId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onConfirm(prospect, {
        name: prospect.company_name,
        niche: prospect.niche,
        monthly_fee: Number(monthlyFee) || 0,
        billing_day: Math.min(31, Math.max(1, Number(billingDay) || 10)),
        status: 'ativo',
        website_url: prospect.website_url,
        google_ads_id: googleAdsId.trim(),
        ga4_property_id: ga4PropertyId.trim(),
        meta_ads_id: metaAdsId.trim(),
        brand_colors: {
          primary: '#3b82f6',
          secondary: '#18181b',
          accent: '#e4e4e7',
        },
        tone_of_voice: '',
        logo_url: '',
        notes: [
          prospect.city ? `Cidade: ${prospect.city}` : '',
          prospect.phone ? `Contato: ${prospect.phone}` : '',
          prospect.audit_notes ? `Auditoria inicial: ${prospect.audit_notes}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao converter lead.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl border border-zinc-800 bg-[#111114] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <h2 className="text-base font-semibold text-zinc-100">
            Converter para Cliente
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3.5">
            <p className="text-xs text-zinc-500">Lead selecionado</p>
            <p className="mt-0.5 text-sm font-semibold text-zinc-100">
              {prospect.company_name}
            </p>
            <p className="mt-0.5 text-xs text-zinc-400">
              {[prospect.niche, prospect.city].filter(Boolean).join(' · ')}
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Mensalidade (R$)
              </label>
              <input
                type="number"
                min={0}
                step="50"
                required
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Dia de Cobrança
              </label>
              <input
                type="number"
                min={1}
                max={31}
                required
                value={billingDay}
                onChange={(e) => setBillingDay(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-zinc-800/80 pt-3">
            <p className="text-xs font-medium text-zinc-400">
              IDs de Integração (opcional — preencha depois se preferir)
            </p>
            <input
              type="text"
              value={googleAdsId}
              onChange={(e) => setGoogleAdsId(e.target.value)}
              placeholder="Google Ads ID (ex: 123-456-7890)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
            />
            <input
              type="text"
              value={ga4PropertyId}
              onChange={(e) => setGa4PropertyId(e.target.value)}
              placeholder="GA4 Property ID"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
            />
            <input
              type="text"
              value={metaAdsId}
              onChange={(e) => setMetaAdsId(e.target.value)}
              placeholder="Meta Ads ID"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
            />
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {saving ? 'Convertendo...' : 'Criar Cliente & Fechar Lead'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
