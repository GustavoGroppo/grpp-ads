import {
  AtSign,
  Bot,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { domToPng } from 'modern-screenshot'
import { useState } from 'react'
import { operationsService } from '../../services/operationsService'
import type {
  Client,
  LandingPageGenerateResult,
  LandingPageStyle,
  LandingPageVisualMode,
  LovablePresetType,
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
  { id: 'clean_clinic', label: 'Clean Studio', hint: 'Claro minimalista' },
  { id: 'direct_conversion', label: 'Conversão Direta', hint: 'Contraste & WhatsApp' },
]

const VISUAL_MODES: Array<{
  id: LandingPageVisualMode
  label: string
}> = [
  { id: 'auto', label: 'Auto (IA Grátis + Fotos)' },
  { id: 'ai', label: 'IA Visual (Cloudflare/Flux)' },
  { id: 'stock', label: 'Banco Real (Fotos Stock)' },
]

const LOVABLE_PRESETS: Array<{
  id: LovablePresetType
  label: string
}> = [
  { id: 'matched', label: 'Seguir Estilo Selecionado' },
  { id: 'luxury_editorial', label: 'Luxo Editorial Obsidian' },
  { id: 'clean_minimal', label: 'Minimalista Apple / Clínica' },
  { id: 'high_conversion', label: 'Foco Agressivo WhatsApp' },
]

async function captureHtmlClientFallback(
  htmlCode: string,
  width: number,
): Promise<string> {
  // 1. Electron Desktop nativo (offscreen BrowserWindow + CDP)
  if (window.agencyDesktop?.captureHtmlToPng) {
    try {
      const electronPng = await window.agencyDesktop.captureHtmlToPng({
        html: htmlCode,
        width,
      })
      if (electronPng.startsWith('data:image/')) {
        return electronPng
      }
    } catch {
      // Fallback para DOM capture no browser
    }
  }

  // 2. Navegador Web: renderiza HTML em iframe temporário invisível e captura PNG
  return await new Promise<string>((resolve) => {
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.left = '-99999px'
    iframe.style.top = '0'
    iframe.style.width = `${width}px`
    iframe.style.height = '3200px'
    iframe.style.border = '0'
    iframe.style.opacity = '0'
    iframe.setAttribute('aria-hidden', 'true')
    iframe.srcdoc = htmlCode

    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe)
      }
    }

    const timer = window.setTimeout(() => {
      cleanup()
      resolve('')
    }, 15000)

    iframe.onload = () => {
      window.setTimeout(async () => {
        try {
          const doc = iframe.contentDocument
          if (!doc || !doc.body) {
            window.clearTimeout(timer)
            cleanup()
            resolve('')
            return
          }
          const h = Math.min(
            Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight),
            8500,
          )
          iframe.style.height = `${h}px`
          const png = await domToPng(doc.documentElement, {
            width,
            height: h,
            scale: width < 600 ? 1.5 : 1.1,
          })
          window.clearTimeout(timer)
          cleanup()
          resolve(png)
        } catch {
          window.clearTimeout(timer)
          cleanup()
          resolve('')
        }
      }, 350)
    }

    document.body.appendChild(iframe)
  })
}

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
  const [instagramHandle, setInstagramHandle] = useState('')
  const [primaryColor, setPrimaryColor] = useState(
    selectedClient?.brand_colors.primary || '#3b82f6',
  )
  const [secondaryColor, setSecondaryColor] = useState(
    selectedClient?.brand_colors.secondary || '#09090b',
  )
  const [logoUrl, setLogoUrl] = useState(selectedClient?.logo_url ?? '')
  const [heroImageUrl, setHeroImageUrl] = useState('')
  const [style, setStyle] = useState<LandingPageStyle>('luxury_dark')
  const [visualMode, setVisualMode] = useState<LandingPageVisualMode>('auto')
  const [lovablePreset, setLovablePreset] = useState<LovablePresetType>('matched')
  const [lovableNotes, setLovableNotes] = useState('')
  const [useAi, setUseAi] = useState(true)

  const [generating, setGenerating] = useState(false)
  const [renderingViewport, setRenderingViewport] = useState(false)
  const [updatingPrompt, setUpdatingPrompt] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<LandingPageGenerateResult | null>(null)
  const [desktopImageUrl, setDesktopImageUrl] = useState('')
  const [mobileImageUrl, setMobileImageUrl] = useState('')

  const [activeTab, setActiveTab] = useState<
    'image' | 'lovable' | 'guide' | 'interactive'
  >('image')
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop')
  const [imageZoomFull, setImageZoomFull] = useState(false)

  const [copiedPng, setCopiedPng] = useState(false)
  const [copiedLovable, setCopiedLovable] = useState(false)
  const [copiedPitch, setCopiedPitch] = useState(false)
  const [copiedHtml, setCopiedHtml] = useState(false)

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
      setError('Informe o nome da empresa/cliente para gerar a imagem e o prompt.')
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
        instagram_handle: instagramHandle.trim(),
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        accent_color: '#f4f4f5',
        logo_url: logoUrl.trim(),
        hero_image_url: heroImageUrl.trim(),
        style,
        visual_mode: visualMode,
        lovable_preset: lovablePreset,
        lovable_notes: lovableNotes.trim(),
        use_ai: useAi,
      })

      let desktopPng = res.preview_image_data_url || ''
      if (!desktopPng && res.html_code) {
        desktopPng = await captureHtmlClientFallback(res.html_code, 1240)
      }

      setResult(res)
      setDesktopImageUrl(desktopPng)
      setMobileImageUrl(res.mobile_image_data_url || '')
      setViewportMode('desktop')
      setActiveTab('image')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao gerar imagem e modelo da Landing Page.',
      )
    } finally {
      setGenerating(false)
    }
  }

  const handleSwitchImageViewport = async (target: 'desktop' | 'mobile') => {
    setViewportMode(target)
    if (!result?.html_code) return
    if (target === 'desktop' && desktopImageUrl) return
    if (target === 'mobile' && mobileImageUrl) return

    setRenderingViewport(true)
    try {
      let rendered = ''
      const serverRes = await operationsService.renderLandingPageImage({
        html_code: result.html_code,
        viewport: target,
      })
      if (serverRes.ok && serverRes.image_data_url) {
        rendered = serverRes.image_data_url
      } else {
        rendered = await captureHtmlClientFallback(
          result.html_code,
          target === 'mobile' ? 420 : 1240,
        )
      }
      if (rendered) {
        if (target === 'mobile') setMobileImageUrl(rendered)
        else setDesktopImageUrl(rendered)
      }
    } finally {
      setRenderingViewport(false)
    }
  }

  const handleRegenerateLovablePrompt = async () => {
    if (!clientName.trim()) return
    setUpdatingPrompt(true)
    try {
      const res = await operationsService.rebuildLovablePrompt({
        client_name: clientName.trim(),
        niche: niche.trim() || 'Negócio Local',
        city: city.trim(),
        offer: offer.trim(),
        target_audience: targetAudience.trim(),
        whatsapp_number: whatsappNumber.trim(),
        instagram_handle: instagramHandle.trim(),
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        logo_url: logoUrl.trim(),
        style,
        lovable_preset: lovablePreset,
        lovable_notes: lovableNotes.trim(),
        hero_headline: result?.copy.hero_headline,
        hero_subheadline: result?.copy.hero_subheadline,
        hero_cta: result?.copy.hero_cta,
        benefits: result?.copy.benefits,
        use_ai: useAi,
      })
      setResult((prev) =>
        prev ? { ...prev, lovable_prompt: res.lovable_prompt } : prev,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao atualizar prompt do Lovable.',
      )
    } finally {
      setUpdatingPrompt(false)
    }
  }

  const activeImageDataUrl =
    viewportMode === 'mobile' ? mobileImageUrl : desktopImageUrl

  const handleDownloadPng = () => {
    if (!activeImageDataUrl) return
    const slug = (clientName || 'landing-page')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
    const link = document.createElement('a')
    link.href = activeImageDataUrl
    link.download = `landing-page-${slug}-${viewportMode}.png`
    link.click()
  }

  const handleCopyPngImage = async () => {
    if (!activeImageDataUrl) return
    try {
      if (window.agencyDesktop?.copyPngToClipboard) {
        const ok = await window.agencyDesktop.copyPngToClipboard(activeImageDataUrl)
        if (ok) {
          setCopiedPng(true)
          setTimeout(() => setCopiedPng(false), 2200)
          return
        }
      }
      const res = await fetch(activeImageDataUrl)
      const blob = await res.blob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopiedPng(true)
      setTimeout(() => setCopiedPng(false), 2200)
    } catch {
      handleDownloadPng()
    }
  }

  const handleCopyLovable = async () => {
    if (!result?.lovable_prompt) return
    await navigator.clipboard.writeText(result.lovable_prompt)
    setCopiedLovable(true)
    setTimeout(() => setCopiedLovable(false), 2200)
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

  const handleCopyClientExplanation = async () => {
    const text = result?.client_explanation_whatsapp || result?.whatsapp_pitch
    if (!text) return
    await navigator.clipboard.writeText(text)
    setCopiedPitch(true)
    setTimeout(() => setCopiedPitch(false), 2200)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Esquerda: Configuração e Exportação */}
      <div className="space-y-4 lg:col-span-4">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
              <Sparkles className="h-3.5 w-3.5" />
              Gerador de Landing Page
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
                placeholder="Ex: Clínica Lumina Estética"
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
                  placeholder="Ex: Harmonização Facial"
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
                placeholder="Ex: Avaliação Facial 3D Personalizada"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  WhatsApp (Botão Flutuante)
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
                <label className="mb-1 flex items-center gap-1 text-[11px] text-zinc-400">
                  <AtSign className="h-3 w-3 text-pink-400" />
                  Instagram (@perfil)
                </label>
                <input
                  type="text"
                  value={instagramHandle}
                  onChange={(e) => setInstagramHandle(e.target.value)}
                  placeholder="@suaempresa"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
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
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Foto Hero (opcional)
                </label>
                <input
                  type="text"
                  value={heroImageUrl}
                  onChange={(e) => setHeroImageUrl(e.target.value)}
                  placeholder="Vazio = Foto Automática"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Fotos da Página (Hero &amp; Vitrine Instagram)
              </label>
              <select
                value={visualMode}
                onChange={(e) =>
                  setVisualMode(e.target.value as LandingPageVisualMode)
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200"
              >
                {VISUAL_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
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
              Copy + Prompts fotográficos com Gemini IA (se ativo)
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {generating
                ? 'Renderizando Imagem Completa + Prompt Lovable...'
                : 'Gerar Imagem da Página + Prompt Lovable'}
            </button>
          </div>
        </div>

        {result && (
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-zinc-200">
              Enviar p/ Cliente ou Abrir no Lovable
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={!activeImageDataUrl}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar Imagem Única Completa (.PNG)
              </button>

              <button
                type="button"
                onClick={() => void handleCopyPngImage()}
                disabled={!activeImageDataUrl}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40"
              >
                {copiedPng ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Imagem Copiada! (Dê Ctrl+V no WhatsApp)
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
                    Copiar Imagem Direto p/ WhatsApp
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleCopyLovable()
                  setActiveTab('lovable')
                }}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-2 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
              >
                {copiedLovable ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Prompt Copiado p/ Lovable!
                  </>
                ) : (
                  <>
                    <Bot className="h-3.5 w-3.5 text-violet-300" />
                    Copiar Prompt para Usar no Lovable
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyClientExplanation()}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-2 text-xs font-medium text-blue-200 hover:bg-blue-500/25"
              >
                {copiedPitch ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Texto Explicativo Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-blue-400" />
                    Copiar Explicação p/ Mandar junto no WhatsApp
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadHtml}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-zinc-800"
              >
                <Download className="h-3 w-3" />
                Baixar .HTML
              </button>
              <button
                type="button"
                onClick={handleOpenNewTab}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-zinc-800"
              >
                <ExternalLink className="h-3 w-3" />
                Abrir .HTML
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Direita: Imagem Única (Principal) + Prompt Lovable + Explicação + Interativo */}
      <div className="lg:col-span-8">
        <div className="flex h-full min-h-[700px] flex-col overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('image')}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium ${
                  activeTab === 'image'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <ImageIcon className="h-3 w-3 text-emerald-400" />
                Imagem Única (.PNG)
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('lovable')}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium ${
                  activeTab === 'lovable'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Bot className="h-3 w-3 text-violet-400" />
                Prompt p/ Lovable
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('guide')}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium ${
                  activeTab === 'guide'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <FileText className="h-3 w-3 text-blue-400" />
                Explicação p/ Cliente
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('interactive')}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium ${
                  activeTab === 'interactive'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Code2 className="h-3 w-3 text-zinc-400" />
                HTML Interativo
              </button>
            </div>

            {(activeTab === 'image' || activeTab === 'interactive') && (
              <div className="flex items-center gap-1.5">
                {activeTab === 'image' && activeImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setImageZoomFull((z) => !z)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                    title="Alternar ajuste de largura ou zoom real"
                  >
                    {imageZoomFull ? (
                      <>
                        <ZoomOut className="h-3 w-3" />
                        Ajustar
                      </>
                    ) : (
                      <>
                        <ZoomIn className="h-3 w-3" />
                        Zoom 100%
                      </>
                    )}
                  </button>
                )}

                <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                  <button
                    type="button"
                    onClick={() =>
                      activeTab === 'image'
                        ? void handleSwitchImageViewport('desktop')
                        : setViewportMode('desktop')
                    }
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
                    onClick={() =>
                      activeTab === 'image'
                        ? void handleSwitchImageViewport('mobile')
                        : setViewportMode('mobile')
                    }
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
            )}
          </div>

          {/* TAB 1: IMAGEM ÚNICA COMPLETA (.PNG) */}
          {activeTab === 'image' && (
            <div className="flex-1 overflow-auto bg-[#07070a] p-4 sm:p-6">
              {renderingViewport ? (
                <div className="flex h-[560px] flex-col items-center justify-center gap-2 text-zinc-400">
                  <RefreshCw className="h-5 w-5 animate-spin text-blue-400" />
                  <p className="text-xs">Renderizando imagem completa em modo {viewportMode === 'mobile' ? 'Celular' : 'Desktop'}...</p>
                </div>
              ) : activeImageDataUrl ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/70 px-3 py-2 text-[11px]">
                    <span className="text-zinc-300">
                      <strong className="text-emerald-400">Imagem única pronta:</strong> toda a Landing Page do topo ao rodapé ({viewportMode === 'mobile' ? 'versão celular' : 'versão desktop'}).
                      {result?.visual_sources_used?.length
                        ? ` · Fotos: ${result.visual_sources_used.join(', ')}`
                        : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyPngImage()}
                        className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2.5 py-1 font-medium text-zinc-100 hover:bg-zinc-700"
                      >
                        <Copy className="h-3 w-3 text-emerald-400" />
                        {copiedPng ? 'Copiada!' : 'Copiar'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadPng}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
                      >
                        <Download className="h-3 w-3" />
                        Baixar .PNG
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <img
                      src={activeImageDataUrl}
                      alt={`Imagem única Landing Page ${clientName}`}
                      className={`rounded-xl border border-zinc-800 shadow-2xl ${
                        imageZoomFull
                          ? 'max-w-none'
                          : viewportMode === 'mobile'
                            ? 'w-full max-w-[390px]'
                            : 'w-full max-w-[920px]'
                      }`}
                    />
                  </div>
                </div>
              ) : result?.html_code ? (
                <div className="flex h-[540px] flex-col items-center justify-center gap-3 text-center">
                  <p className="text-xs text-zinc-400 max-w-md">
                    A captura instantânea de PNG não retornou imagem neste ambiente. Você pode tentar gerar a imagem localmente ou visualizar na aba HTML Interativo.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleSwitchImageViewport(viewportMode)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Tentar Capturar PNG Novamente
                  </button>
                </div>
              ) : (
                <div className="flex h-[560px] flex-col items-center justify-center text-center space-y-3 px-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-500/30 bg-blue-500/10 text-blue-400">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-medium text-zinc-200">
                    Gere UMA IMAGEM COMPLETA de como ficaria toda a Landing Page do cliente
                  </p>
                  <p className="max-w-lg text-xs text-zinc-500">
                    Inclui fotos automáticas do nicho, Vitrine Instagram, Bento Grid, WhatsApp Flutuante em imagem única <strong className="text-zinc-300">.PNG</strong> pronta para mandar no WhatsApp — além do <strong className="text-zinc-300">Prompt completo para o Lovable</strong> e o <strong className="text-zinc-300">Texto Explicativo</strong>.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PROMPT PARA LOVABLE */}
          {activeTab === 'lovable' && (
            <div className="flex-1 overflow-y-auto bg-[#09090b] p-6 space-y-4">
              <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-violet-200 flex items-center gap-2">
                      <Bot className="h-4 w-4 text-violet-400" />
                      Prompt Profissional para Criar no Lovable (lovable.dev)
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      Não gostou do visual gerado ou quer construir uma página publicada com link e animações React avançadas no Lovable? Copie o prompt estruturado abaixo e cole direto lá.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyLovable()}
                      disabled={!result?.lovable_prompt}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
                    >
                      {copiedLovable ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Prompt Copiado!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copiar Prompt
                        </>
                      )}
                    </button>
                    <a
                      href="https://lovable.dev"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                    >
                      Abrir Lovable
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {/* Personalização rápida do Prompt para Lovable */}
                <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Direção Visual no Lovable
                    </label>
                    <select
                      value={lovablePreset}
                      onChange={(e) =>
                        setLovablePreset(e.target.value as LovablePresetType)
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-200"
                    >
                      {LOVABLE_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-6">
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Pedido Extra (opcional — ex: antes e depois, planos, mapa)
                    </label>
                    <input
                      type="text"
                      value={lovableNotes}
                      onChange={(e) => setLovableNotes(e.target.value)}
                      placeholder="Ex: Adicionar tabela de pacotes e galeria antes/depois"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                    />
                  </div>
                  <div className="flex items-end sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => void handleRegenerateLovablePrompt()}
                      disabled={updatingPrompt || !clientName.trim()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-2 text-xs font-medium text-violet-200 hover:bg-violet-500/25 disabled:opacity-40"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${updatingPrompt ? 'animate-spin' : ''}`}
                      />
                      Atualizar
                    </button>
                  </div>
                </div>
              </div>

              {result?.lovable_prompt ? (
                <pre className="whitespace-pre-wrap rounded-xl border border-zinc-800 bg-[#111114] p-4 font-mono text-xs leading-relaxed text-zinc-200">
                  {result.lovable_prompt}
                </pre>
              ) : (
                <div className="flex h-[320px] items-center justify-center text-center">
                  <p className="max-w-sm text-xs text-zinc-500">
                    Preencha o briefing à esquerda e clique em <strong className="text-zinc-300">Gerar Imagem da Página + Prompt Lovable</strong> (ou clique em <strong className="text-zinc-300">Atualizar</strong> acima após colocar o nome da empresa).
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: EXPLICAÇÃO P/ CLIENTE */}
          {activeTab === 'guide' && (
            <div className="flex-1 overflow-y-auto bg-[#09090b] p-6 space-y-5">
              {result ? (
                <>
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-emerald-300">
                        Por que uma Landing Page assim vende de 2x a 4x mais?
                      </h3>
                      <button
                        type="button"
                        onClick={() => void handleCopyClientExplanation()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedPitch ? 'Copiado!' : 'Copiar Tudo p/ WhatsApp'}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {result.why_landing_page_sells}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      O que faz cada botão e seção da imagem para converter mais clientes
                    </h4>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {(result.element_explanations ?? []).map((item, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2"
                        >
                          <p className="text-xs font-semibold text-blue-300">
                            {item.element}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            <strong className="text-zinc-200">Para que serve:</strong>{' '}
                            {item.what_it_is}
                          </p>
                          <p className="text-[11px] text-emerald-300/90">
                            <strong className="text-emerald-300">Como converte mais:</strong>{' '}
                            {item.how_it_converts}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {result.client_explanation_whatsapp && (
                    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-zinc-300">
                          Mensagem Pronta para Mandar Junto com a Imagem no WhatsApp
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyClientExplanation()}
                          className="text-[11px] text-blue-400 hover:underline"
                        >
                          {copiedPitch ? '✓ Copiada' : 'Copiar texto'}
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap rounded-lg border border-zinc-800/80 bg-zinc-950 p-3.5 font-sans text-xs leading-relaxed text-zinc-300">
                        {result.client_explanation_whatsapp}
                      </pre>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-center">
                  <p className="max-w-sm text-xs text-zinc-500">
                    Clique em <strong className="text-zinc-300">Gerar Imagem da Página + Prompt Lovable</strong> para montar o roteiro consultivo completo de vendas deste cliente.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: HTML INTERATIVO */}
          {activeTab === 'interactive' && (
            <div className="flex flex-1 flex-col items-center justify-center bg-[#09090b] p-4 gap-3">
              {result?.html_code ? (
                <>
                  <div className="flex w-full items-center justify-between px-1">
                    <span className="text-[11px] text-zinc-500">
                      Prévia navegável com formulário WhatsApp e links ativos
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyHtml()}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                    >
                      <Code2 className="h-3 w-3" />
                      {copiedHtml ? 'HTML Copiado!' : 'Copiar HTML Puro'}
                    </button>
                  </div>
                  <iframe
                    title="Preview Landing Page"
                    srcDoc={result.html_code}
                    sandbox="allow-scripts allow-popups allow-forms"
                    className={`h-[630px] rounded-xl border border-zinc-800 bg-white transition-all duration-200 ${
                      viewportMode === 'mobile' ? 'w-[390px]' : 'w-full'
                    }`}
                  />
                </>
              ) : (
                <div className="max-w-md text-center space-y-2 px-4">
                  <p className="text-xs text-zinc-500">
                    Gere primeiro o protótipo à esquerda para navegar no HTML interativo ou baixar o arquivo.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
