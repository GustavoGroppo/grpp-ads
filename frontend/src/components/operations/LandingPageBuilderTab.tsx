import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Smartphone,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { useState } from 'react'
import { operationsService } from '../../services/operationsService'
import type {
  Client,
  LandingPageGenerateResult,
  LandingPageStyle,
} from '../../types/agency'

interface LandingPageBuilderTabProps {
  clients: Client[]
  selectedClientId: string
  onSelectClientId: (id: string) => void
}

const LP_STYLES: Array<{
  id: LandingPageStyle
  label: string
  hint: string
}> = [
  { id: 'luxury_dark', label: 'Editorial Escuro', hint: 'Alto padrão & luxo' },
  { id: 'clean_clinic', label: 'Clean & Clínica', hint: 'Claro minimalista' },
  { id: 'direct_conversion', label: 'Conversão Direta', hint: 'Foco em WhatsApp' },
]

export function LandingPageBuilderTab({
  clients,
  selectedClientId,
  onSelectClientId,
}: LandingPageBuilderTabProps) {
  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null

  const [clientName, setClientName] = useState(selectedClient?.name ?? '')
  const [niche, setNiche] = useState(selectedClient?.niche ?? '')
  const [city, setCity] = useState('')
  const [offer, setOffer] = useState('')
  const [targetAudience, setTargetAudience] = useState('')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [primaryColor, setPrimaryColor] = useState(
    selectedClient?.brand_colors.primary || '#3b82f6',
  )
  const [secondaryColor, setSecondaryColor] = useState(
    selectedClient?.brand_colors.secondary || '#09090b',
  )
  const [logoUrl, setLogoUrl] = useState(selectedClient?.logo_url ?? '')
  const [heroImageUrl, setHeroImageUrl] = useState('')
  const [style, setStyle] = useState<LandingPageStyle>('luxury_dark')
  const [useAi, setUseAi] = useState(true)

  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<LandingPageGenerateResult | null>(null)
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop')
  const [copiedHtml, setCopiedHtml] = useState(false)
  const [copiedPitch, setCopiedPitch] = useState(false)

  const handleSelectClient = (id: string) => {
    onSelectClientId(id)
    const found = clients.find((c) => c.id === id)
    if (!found) return
    setClientName(found.name)
    setNiche(found.niche)
    setPrimaryColor(found.brand_colors.primary || '#3b82f6')
    setSecondaryColor(found.brand_colors.secondary || '#09090b')
    setLogoUrl(found.logo_url || '')
  }

  const handleGenerate = async () => {
    if (!clientName.trim()) {
      setError('Informe o nome da empresa/cliente para gerar o modelo.')
      return
    }
    setGenerating(true)
    setError('')
    try {
      const res = await operationsService.generateLandingPageModel({
        client_name: clientName.trim(),
        niche: niche.trim() || 'Negócio Local',
        city: city.trim(),
        offer: offer.trim(),
        target_audience: targetAudience.trim(),
        whatsapp_number: whatsappNumber.trim(),
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        accent_color: '#f4f4f5',
        logo_url: logoUrl.trim(),
        hero_image_url: heroImageUrl.trim(),
        style,
        use_ai: useAi,
      })
      setResult(res)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao gerar modelo de Landing Page.',
      )
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadHtml = () => {
    if (!result?.html_code) return
    const slug = (clientName || 'landing-page')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
    const blob = new Blob([result.html_code], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `modelo-lp-${slug}.html`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleOpenNewTab = () => {
    if (!result?.html_code) return
    const blob = new Blob([result.html_code], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleCopyHtml = async () => {
    if (!result?.html_code) return
    await navigator.clipboard.writeText(result.html_code)
    setCopiedHtml(true)
    setTimeout(() => setCopiedHtml(false), 2000)
  }

  const handleCopyPitch = async () => {
    if (!result?.whatsapp_pitch) return
    await navigator.clipboard.writeText(result.whatsapp_pitch)
    setCopiedPitch(true)
    setTimeout(() => setCopiedPitch(false), 2000)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Esquerda: Configuração do Modelo */}
      <div className="space-y-4 lg:col-span-4">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
              <Sparkles className="h-3.5 w-3.5" />
              Gerador de Modelo de LP
            </div>
            {clients.length > 0 && (
              <select
                value={selectedClientId}
                onChange={(e) => handleSelectClient(e.target.value)}
                className="max-w-[160px] rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Nome da Empresa / Cliente *
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Ex: RD SemiJoias ou Clínica Lumina"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Nicho</label>
                <input
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Ex: Semijoias 18k"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Cidade</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex: São Paulo"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Oferta / Serviço Principal
              </label>
              <input
                type="text"
                value={offer}
                onChange={(e) => setOffer(e.target.value)}
                placeholder="Ex: Catálogo Atacado e Varejo com Garantia"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  WhatsApp (Botão CTA)
                </label>
                <input
                  type="text"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="11999999999"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Público-alvo
                </label>
                <input
                  type="text"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  placeholder="Ex: Mulheres 25-45"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Foto de Destaque Hero (opcional — vazio exibe Formulário VIP)
              </label>
              <input
                type="text"
                value={heroImageUrl}
                onChange={(e) => setHeroImageUrl(e.target.value)}
                placeholder="https://... (deixe vazio p/ card interativo de WhatsApp)"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] text-zinc-400">
                Estilo Visual da Página
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {LP_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStyle(s.id)}
                    className={`rounded-lg border p-2 text-left transition-colors ${
                      style === s.id
                        ? 'border-blue-500/50 bg-blue-500/10 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    <p className="text-[11px] font-semibold truncate">{s.label}</p>
                    <p className="text-[10px] text-zinc-500 truncate">{s.hint}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span className="font-mono text-[11px] text-zinc-300">
                  Primária {primaryColor}
                </span>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5">
                <input
                  type="color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span className="font-mono text-[11px] text-zinc-300">
                  Fundo {secondaryColor}
                </span>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-zinc-400">
              <input
                type="checkbox"
                checked={useAi}
                onChange={(e) => setUseAi(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
              />
              Gerar copy persuasiva com Gemini IA (se conectado)
            </label>

            {error && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {generating ? 'Montando Landing Page...' : 'Gerar Modelo de Landing Page'}
            </button>
          </div>
        </div>

        {result && (
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4 space-y-3">
            <p className="text-xs font-semibold text-zinc-200">
              Enviar para Aprovação do Cliente
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar .HTML
              </button>
              <button
                type="button"
                onClick={handleOpenNewTab}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Tela Cheia
              </button>
              <button
                type="button"
                onClick={() => void handleCopyHtml()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-[11px] text-zinc-200 hover:bg-zinc-800"
              >
                {copiedHtml ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    HTML Copiado!
                  </>
                ) : (
                  <>
                    <Code2 className="h-3 w-3 text-blue-400" />
                    Copiar Código
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPitch()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-[11px] text-zinc-200 hover:bg-zinc-800"
              >
                {copiedPitch ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Texto Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-blue-400" />
                    Texto WhatsApp
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Direita: Preview Interativo ao Vivo */}
      <div className="lg:col-span-8">
        <div className="flex h-full min-h-[640px] flex-col overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
            <span className="text-xs font-medium text-zinc-300">
              Prévia Interativa da Landing Page
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
              <button
                type="button"
                onClick={() => setViewportMode('desktop')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] ${
                  viewportMode === 'desktop'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Monitor className="h-3 w-3" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('mobile')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] ${
                  viewportMode === 'mobile'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Smartphone className="h-3 w-3" />
                Celular
              </button>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center bg-[#09090b] p-4">
            {result?.html_code ? (
              <iframe
                title="Preview Landing Page"
                srcDoc={result.html_code}
                sandbox="allow-scripts allow-popups"
                className={`h-[620px] rounded-xl border border-zinc-800 bg-white transition-all duration-200 ${
                  viewportMode === 'mobile' ? 'w-[390px]' : 'w-full'
                }`}
              />
            ) : (
              <div className="max-w-md text-center space-y-2 px-4">
                <p className="text-sm font-medium text-zinc-200">
                  Pronto para gerar um modelo de Landing Page profissional
                </p>
                <p className="text-xs text-zinc-500">
                  Preencha os dados ao lado (ou selecione um cliente já cadastrado) e clique em{' '}
                  <strong className="text-zinc-300">Gerar Modelo de Landing Page</strong> para visualizar no Desktop/Celular e baixar o arquivo .HTML para enviar ao cliente.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
