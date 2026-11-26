import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Palette,
  Smartphone,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { buildLocalShowcase, placesService } from '../../services/placesService'
import type { Prospect, SiteShowcaseResult } from '../../types/agency'

interface SiteShowcaseModalProps {
  prospect: Prospect
  onClose: () => void
}

const COLOR_PRESETS = [
  { label: 'Azul Tech', hex: '#3b82f6' },
  { label: 'Ciano Clínica', hex: '#0ea5e9' },
  { label: 'Esmeralda', hex: '#10b981' },
  { label: 'Âmbar Premium', hex: '#d97706' },
  { label: 'Rosa Estética', hex: '#ec4899' },
]

export function SiteShowcaseModal({ prospect, onClose }: SiteShowcaseModalProps) {
  const [selectedColor, setSelectedColor] = useState('#0ea5e9')
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [showcase, setShowcase] = useState<SiteShowcaseResult>(() =>
    buildLocalShowcase(prospect, '#0ea5e9'),
  )
  const [copiedProposal, setCopiedProposal] = useState(false)

  const handleColorChange = async (hex: string) => {
    setSelectedColor(hex)
    const updated = await placesService.generateSiteShowcase(prospect, hex)
    setShowcase(updated)
  }

  const handleCopyProposal = async () => {
    if (!showcase.proposal_text) return
    await navigator.clipboard.writeText(showcase.proposal_text)
    setCopiedProposal(true)
    setTimeout(() => setCopiedProposal(false), 1800)
  }

  const handleDownloadHtml = () => {
    if (!showcase.showcase_html) return
    const blob = new Blob([showcase.showcase_html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const slug = prospect.company_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
    link.href = url
    link.download = `proposta-site-${slug || 'cliente'}.html`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleOpenNewTab = () => {
    if (!showcase.showcase_html) return
    const blob = new Blob([showcase.showcase_html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111114] shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Gerador de Site & Proposta Visual — {prospect.company_name}
            </h2>
            <p className="text-xs text-zinc-400">
              Prévia em HTML na identidade visual do lead para demonstrar potencial + integrações (WhatsApp, GA4, Meta Pixel).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
              <button
                type="button"
                onClick={() => setDevice('desktop')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs ${
                  device === 'desktop'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setDevice('mobile')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs ${
                  device === 'mobile'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Celular
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenNewTab}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Tela Cheia
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar .html
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content Grid */}
        <div className="grid flex-1 grid-cols-1 divide-y divide-zinc-800 overflow-y-auto lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {/* Left Panel: Brand Identity Picker + Proposal Copy */}
          <div className="space-y-5 p-5 lg:col-span-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <Palette className="h-3.5 w-3.5 text-blue-400" />
                Cor da Identidade Visual do Cliente
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => handleColorChange(preset.hex)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      selectedColor === preset.hex
                        ? 'border-zinc-400 bg-zinc-800 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: preset.hex }}
                    />
                    {preset.label}
                  </button>
                ))}
                <input
                  type="color"
                  value={selectedColor}
                  onChange={(e) => handleColorChange(e.target.value)}
                  className="h-7 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
                  title="Escolher outra cor"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  Proposta Pronta para WhatsApp
                </span>
                <button
                  type="button"
                  onClick={handleCopyProposal}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  {copiedProposal ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copiar Proposta
                    </>
                  )}
                </button>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-3.5 text-xs leading-relaxed text-zinc-300 whitespace-pre-line">
                {showcase.proposal_text || 'Gerando proposta...'}
              </div>
            </div>
          </div>

          {/* Right Panel: Live Visual Site Preview */}
          <div className="flex flex-col bg-[#09090b] p-4 lg:col-span-8">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-medium text-zinc-500">
                Prévia Visual ({device === 'desktop' ? 'Desktop Wide' : 'Celular 390px'})
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                {prospect.niche || 'Negócio Local'} · {prospect.city || 'Brasil'}
              </span>
            </div>

            <div className="flex flex-1 justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#050507] p-2">
              {showcase.showcase_html && (
                <iframe
                  title={`Prévia de site para ${prospect.company_name}`}
                  srcDoc={showcase.showcase_html}
                  className={`h-[480px] rounded-lg border border-zinc-800 transition-all ${
                    device === 'mobile' ? 'w-[390px]' : 'w-full'
                  }`}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
