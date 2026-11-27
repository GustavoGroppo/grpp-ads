import { Sparkles, Upload, Wand2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { clientsService } from '../../services/clientsService'
import { operationsService } from '../../services/operationsService'
import {
  CLIENT_STATUS_OPTIONS,
  type Client,
  type ClientInput,
  type ClientStatus,
} from '../../types/agency'

interface ClientFormModalProps {
  editingClient: Client | null
  onClose: () => void
  onSubmit: (input: ClientInput, clientId?: string) => Promise<void>
}

function buildInitialState(client: Client | null): ClientInput {
  if (client) {
    return {
      name: client.name,
      niche: client.niche,
      monthly_fee: client.monthly_fee,
      billing_day: client.billing_day,
      status: client.status,
      website_url: client.website_url,
      google_ads_id: client.google_ads_id,
      ga4_property_id: client.ga4_property_id,
      meta_ads_id: client.meta_ads_id,
      brand_colors: { ...client.brand_colors },
      tone_of_voice: client.tone_of_voice,
      logo_url: client.logo_url,
      notes: client.notes,
    }
  }

  return {
    name: '',
    niche: '',
    monthly_fee: 2500,
    billing_day: 10,
    status: 'ativo',
    website_url: '',
    google_ads_id: '',
    ga4_property_id: '',
    meta_ads_id: '',
    brand_colors: {
      primary: '#3b82f6',
      secondary: '#18181b',
      accent: '#e4e4e7',
    },
    tone_of_voice: '',
    logo_url: '',
    notes: '',
  }
}

export function ClientFormModal({
  editingClient,
  onClose,
  onSubmit,
}: ClientFormModalProps) {
  const [form, setForm] = useState<ClientInput>(() => buildInitialState(editingClient))
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [extractingBrand, setExtractingBrand] = useState(false)
  const [extractedPalette, setExtractedPalette] = useState<string[]>([])
  const [brandHint, setBrandHint] = useState('')
  const [error, setError] = useState('')

  const handleExtractBrandFromSite = async () => {
    if (!form.website_url.trim()) {
      setError('Cole o endereço do site do cliente antes de extrair as cores.')
      return
    }
    setExtractingBrand(true)
    setError('')
    setBrandHint('')
    try {
      const res = await operationsService.extractBrandFromSite(form.website_url)
      if (!res.ok) {
        setError(res.error || 'Não foi possível ler as cores deste site.')
        return
      }
      setForm((prev) => ({
        ...prev,
        website_url: res.website_url || prev.website_url,
        name: prev.name.trim() ? prev.name : res.site_name || prev.name,
        logo_url: prev.logo_url.trim() ? prev.logo_url : res.logo_url || prev.logo_url,
        notes: prev.notes.trim() ? prev.notes : res.description || prev.notes,
        brand_colors: {
          primary: res.primary_color || prev.brand_colors.primary,
          secondary: res.secondary_color || prev.brand_colors.secondary,
          accent: res.accent_color || prev.brand_colors.accent,
        },
      }))
      setExtractedPalette(res.palette || [])
      setBrandHint(
        `Cores e marca extraídas de ${res.website_url}! Clique em qualquer cor da paleta abaixo se quiser ajustar.`,
      )
    } finally {
      setExtractingBrand(false)
    }
  }

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return
    setUploadingLogo(true)
    setError('')
    try {
      const url = await clientsService.uploadLogo(file)
      setForm((prev) => ({ ...prev, logo_url: url }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar logo.')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('O nome do cliente é obrigatório.')
      return
    }
    const billingDay = Math.min(31, Math.max(1, Number(form.billing_day) || 10))
    setSaving(true)
    setError('')
    try {
      await onSubmit(
        {
          ...form,
          name: form.name.trim(),
          niche: form.niche.trim(),
          monthly_fee: Number(form.monthly_fee) || 0,
          billing_day: billingDay,
          website_url: form.website_url.trim(),
          google_ads_id: form.google_ads_id.trim(),
          ga4_property_id: form.ga4_property_id.trim(),
          meta_ads_id: form.meta_ads_id.trim(),
          tone_of_voice: form.tone_of_voice.trim(),
          logo_url: form.logo_url.trim(),
          notes: form.notes.trim(),
        },
        editingClient?.id,
      )
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar cliente.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-modal-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111114] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <h2 id="client-modal-title" className="text-base font-semibold text-zinc-100">
            {editingClient ? `Editar ${editingClient.name}` : 'Novo Cliente'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Fechar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Dados Principais */}
          <section className="space-y-3">
            <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Dados Gerais
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Nome do Cliente *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Odonto Lumina"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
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
                  placeholder="Ex: Odontologia Estética"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Mensalidade (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  step="50"
                  value={form.monthly_fee}
                  onChange={(e) =>
                    setForm({ ...form, monthly_fee: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Dia Cobrança
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={form.billing_day}
                    onChange={(e) =>
                      setForm({ ...form, billing_day: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as ClientStatus })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-2 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none"
                  >
                    {CLIENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Site (para clientes que já têm site, extraia as cores automático)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={form.website_url}
                    onChange={(e) => setForm({ ...form, website_url: e.target.value })}
                    placeholder="https://empresa.com.br (deixe vazio se for cliente 100% novo)"
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleExtractBrandFromSite()}
                    disabled={extractingBrand || !form.website_url.trim()}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-blue-500/35 bg-blue-500/10 px-3.5 py-2 text-xs font-medium text-blue-300 hover:bg-blue-500/20 disabled:opacity-40"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {extractingBrand ? 'Extraindo...' : 'Extrair Cores & Logo'}
                  </button>
                </div>
                {brandHint && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-400">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    {brandHint}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* IDs de Integração */}
          <section className="space-y-3 border-t border-zinc-800/80 pt-5">
            <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              IDs de Integração
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Google Ads ID
                </label>
                <input
                  type="text"
                  value={form.google_ads_id}
                  onChange={(e) =>
                    setForm({ ...form, google_ads_id: e.target.value })
                  }
                  placeholder="123-456-7890"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  GA4 Property ID
                </label>
                <input
                  type="text"
                  value={form.ga4_property_id}
                  onChange={(e) =>
                    setForm({ ...form, ga4_property_id: e.target.value })
                  }
                  placeholder="394810294"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Meta Ads ID
                </label>
                <input
                  type="text"
                  value={form.meta_ads_id}
                  onChange={(e) => setForm({ ...form, meta_ads_id: e.target.value })}
                  placeholder="act_987654321"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Brand Kit */}
          <section className="space-y-3 border-t border-zinc-800/80 pt-5">
            <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Brand Kit (Automático pelo site ou manual se cliente 100% novo)
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Logo (Upload ou URL)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.logo_url}
                    onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                    placeholder="https://... ou faça upload"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                  <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingLogo ? 'Enviando...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleLogoFile(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Paleta de Cores
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['primary', 'Primária'],
                      ['secondary', 'Secundária'],
                      ['accent', 'Destaque'],
                    ] as const
                  ).map(([key, label]) => (
                    <div
                      key={key}
                      className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2 py-1.5"
                    >
                      <input
                        type="color"
                        aria-label={`Cor ${label}`}
                        value={form.brand_colors[key]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            brand_colors: {
                              ...form.brand_colors,
                              [key]: e.target.value,
                            },
                          })
                        }
                        className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="truncate font-mono text-[11px] text-zinc-400">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>
                {extractedPalette.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-zinc-500">
                      Cores do site (clique p/ usar como Primária):
                    </span>
                    {extractedPalette.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        title={`Definir ${hex} como cor primária`}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            brand_colors: { ...prev.brand_colors, primary: hex },
                          }))
                        }
                        style={{ backgroundColor: hex }}
                        className="h-4 w-4 rounded-full border border-white/25 transition-transform hover:scale-110"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Tom de Voz
                </label>
                <input
                  type="text"
                  value={form.tone_of_voice}
                  onChange={(e) =>
                    setForm({ ...form, tone_of_voice: e.target.value })
                  }
                  placeholder="Ex: Consultivo, direto, linguagem premium sem exageros"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Observações Operacionais
                </label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Metas, observações de campanha, rotina de reunião..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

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
              disabled={saving || uploadingLogo}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Salvando...' : editingClient ? 'Salvar Alterações' : 'Criar Cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
