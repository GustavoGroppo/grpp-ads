import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { getInitials } from '../../lib/formatters'
import {
  buildLocalCreativeConcept,
  creativesService,
} from '../../services/creativesService'
import type {
  Client,
  CreativeFormat,
  CreativeItem,
  CreativeType,
} from '../../types/agency'

interface CreativeStudioModuleProps {
  clients: Client[]
}

export function CreativeStudioModule({ clients }: CreativeStudioModuleProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? '',
  )
  const [type, setType] = useState<CreativeType>('image')
  const [format, setFormat] = useState<CreativeFormat>('feed')
  const [template, setTemplate] = useState<'minimal' | 'gradient' | 'split'>('minimal')
  const [objective, setObjective] = useState('Captação de Leads no WhatsApp')
  const [customTopic, setCustomTopic] = useState('')
  const [currentCreative, setCurrentCreative] = useState<CreativeItem | null>(
    null,
  )
  const [history, setHistory] = useState<CreativeItem[]>([])
  const [generating, setGenerating] = useState(false)
  const [copiedCaption, setCopiedCaption] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  )

  useEffect(() => {
    if (!selectedClient) return
    creativesService.listByClient(selectedClient.id).then((saved) => {
      setHistory(saved)
      const draft = buildLocalCreativeConcept(selectedClient, {
        type,
        format,
        objective,
        customTopic,
      })
      setCurrentCreative({
        ...draft,
        id: 'preview',
        created_at: new Date().toISOString(),
      })
    })
  }, [selectedClient, type, format, objective, customTopic])

  // Renderiza o criativo estático em um <canvas> real para download PNG em 1 clique
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !selectedClient || !currentCreative) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const width = 1080
    const height = format === 'stories_reels' ? 1920 : 1080
    canvas.width = width
    canvas.height = height

    const primary = selectedClient.brand_colors.primary || '#3b82f6'
    const secondary = selectedClient.brand_colors.secondary || '#0f172a'

    if (template === 'gradient') {
      const linear = ctx.createLinearGradient(0, 0, width, height)
      linear.addColorStop(0, primary)
      linear.addColorStop(1, '#09090b')
      ctx.fillStyle = linear
      ctx.fillRect(0, 0, width, height)
    } else if (template === 'split') {
      ctx.fillStyle = '#09090b'
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = primary
      ctx.fillRect(0, 0, width, intHeight(height, 0.18))
      ctx.fillStyle = 'rgba(255,255,255,0.03)'
      ctx.fillRect(60, intHeight(height, 0.24), width - 120, intHeight(height, 0.62))
    } else {
      ctx.fillStyle = secondary
      ctx.fillRect(0, 0, width, height)
      const grad = ctx.createRadialGradient(
        width * 0.82,
        height * 0.18,
        40,
        width * 0.82,
        height * 0.18,
        width * 0.75,
      )
      grad.addColorStop(0, `${primary}66`)
      grad.addColorStop(1, 'rgba(9, 9, 11, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = primary
      ctx.fillRect(0, 0, width, 16)
    }

    function intHeight(h: number, ratio: number) {
      return Math.round(h * ratio)
    }

    // Pill do Nicho
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.beginPath()
    ctx.roundRect(80, 96, 520, 56, 28)
    ctx.fill()

    ctx.fillStyle = '#f4f4f5'
    ctx.font = '600 24px Inter, sans-serif'
    ctx.fillText(
      `${selectedClient.name.toUpperCase()}  •  ${(selectedClient.niche || 'ESPECIALISTA').toUpperCase()}`.slice(
        0,
        42,
      ),
      108,
      132,
    )

    // Headline com quebra de linha automática
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 68px Inter, sans-serif'
    const words = currentCreative.headline.split(' ')
    let line = ''
    let y = format === 'stories_reels' ? 540 : 350
    const maxWidth = width - 160
    for (let i = 0; i < words.length; i++) {
      const testLine = line + words[i] + ' '
      if (ctx.measureText(testLine).width > maxWidth && i > 0) {
        ctx.fillText(line.trim(), 80, y)
        line = words[i] + ' '
        y += 84
      } else {
        line = testLine
      }
    }
    ctx.fillText(line.trim(), 80, y)

    // Subheadline
    y += 80
    ctx.fillStyle = '#e4e4e7'
    ctx.font = '400 34px Inter, sans-serif'
    const subWords = currentCreative.subheadline.split(' ')
    let subLine = ''
    for (let i = 0; i < subWords.length; i++) {
      const testLine = subLine + subWords[i] + ' '
      if (ctx.measureText(testLine).width > maxWidth && i > 0) {
        ctx.fillText(subLine.trim(), 80, y)
        subLine = subWords[i] + ' '
        y += 48
      } else {
        subLine = testLine
      }
    }
    ctx.fillText(subLine.trim(), 80, y)

    // Botão CTA
    const ctaY = height - 210
    ctx.fillStyle = template === 'gradient' ? '#09090b' : primary
    ctx.beginPath()
    ctx.roundRect(80, ctaY, 560, 96, 20)
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 32px Inter, sans-serif'
    ctx.fillText(currentCreative.cta_text.slice(0, 34), 124, ctaY + 59)
  }, [selectedClient, currentCreative, format, template])

  const handleGenerate = async () => {
    if (!selectedClient) return
    setGenerating(true)
    try {
      const created = await creativesService.generateAndSave(selectedClient, {
        type,
        format,
        objective,
        customTopic,
      })
      setCurrentCreative(created)
      setHistory((prev) => [created, ...prev])
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadPng = () => {
    const canvas = canvasRef.current
    if (!canvas || !selectedClient) return
    const url = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    const slug = selectedClient.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    link.href = url
    link.download = `criativo-${format}-${slug}.png`
    link.click()
  }

  const handleCopyCaption = async () => {
    if (!currentCreative) return
    const full = `${currentCreative.caption}\n\n${currentCreative.hashtags.join(' ')}`
    await navigator.clipboard.writeText(full)
    setCopiedCaption(true)
    setTimeout(() => setCopiedCaption(false), 1800)
  }

  if (clients.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Estúdio Criativo (Instagram Ads & Reels)
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Puxa automaticamente o nicho, tom de voz e paleta de cores do cliente para gerar artes estáticas (PNG) e roteiros de Reels.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhum cliente cadastrado ainda
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cadastre um cliente com Brand Kit na aba Dashboard &amp; Clientes para criar artes e roteiros com a marca dele.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Estúdio Criativo (Instagram Ads & Reels)
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Puxa automaticamente o nicho, tom de voz e paleta de cores do cliente para gerar artes estáticas (PNG) e roteiros de Reels.
          </p>
        </div>

        <select
          value={selectedClientId}
          onChange={(e) => setSelectedClientId(e.target.value)}
          className="rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
        >
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name} ({client.niche || 'Geral'})
            </option>
          ))}
        </select>
      </div>

      {/* Active Brand Kit Strip */}
      {selectedClient && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800/90 bg-[#111114] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-xs font-semibold text-zinc-100"
              style={{
                backgroundColor: `${selectedClient.brand_colors.primary}30`,
              }}
            >
              {getInitials(selectedClient.name)}
            </div>
            <div>
              <p className="text-xs font-semibold text-zinc-100">
                Brand Kit Conectado: {selectedClient.name}
              </p>
              <p className="text-[11px] text-zinc-400">
                Tom de voz: {selectedClient.tone_of_voice || 'Consultivo e direto'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-zinc-500">Paleta do cliente:</span>
            {Object.values(selectedClient.brand_colors).map((hex, i) => (
              <span
                key={`${hex}-${i}`}
                title={hex}
                className="h-5 w-5 rounded border border-white/15"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Controls + Copy / Reels Script */}
        <div className="space-y-5 lg:col-span-6">
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Tipo de Criativo
                </label>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                  <button
                    type="button"
                    onClick={() => setType('image')}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
                      type === 'image'
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Arte Estática
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('video')}
                    className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
                      type === 'video'
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Film className="h-3.5 w-3.5" />
                    Roteiro Reels
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Formato
                </label>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                  <button
                    type="button"
                    onClick={() => setFormat('feed')}
                    className={`rounded-md py-1.5 text-xs font-medium ${
                      format === 'feed'
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Feed (1:1)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('stories_reels')}
                    className={`rounded-md py-1.5 text-xs font-medium ${
                      format === 'stories_reels'
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Stories / Reels (9:16)
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Objetivo da Campanha
                </label>
                <select
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                >
                  <option value="Captação de Leads no WhatsApp">
                    Captação de Leads no WhatsApp
                  </option>
                  <option value="Agendamento de Avaliação / Consulta">
                    Agendamento de Avaliação / Consulta
                  </option>
                  <option value="Remarketing (Visitantes do Site)">
                    Remarketing (Visitantes do Site)
                  </option>
                  <option value="Autoridade & Prova Social">
                    Autoridade & Prova Social
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Tema / Oferta Específica (opcional)
                </label>
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder={`Ex: ${selectedClient?.niche || 'Implantes / Lançamento'}`}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-zinc-800/80 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  Estilo Visual da Arte
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      ['minimal', 'Minimal Dark'],
                      ['gradient', 'Gradiente Marca'],
                      ['split', 'Editorial Split'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTemplate(id)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                        template === id
                          ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {currentCreative && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={currentCreative.headline}
                    onChange={(e) =>
                      setCurrentCreative({ ...currentCreative, headline: e.target.value })
                    }
                    placeholder="Título principal da arte"
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    value={currentCreative.cta_text}
                    onChange={(e) =>
                      setCurrentCreative({ ...currentCreative, cta_text: e.target.value })
                    }
                    placeholder="Texto do botão CTA"
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generating
                  ? 'Gerando com IA...'
                  : 'Gerar & Salvar Criativo'}
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                Baixar Arte (.PNG)
              </button>
            </div>
          </div>

          {/* Reels Storyboard or Ad Copy */}
          {currentCreative && (
            <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
              {type === 'video' && currentCreative.reels_scenes.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                    Roteiro Cena a Cena (Reels 15s)
                  </h3>
                  <div className="space-y-2.5">
                    {currentCreative.reels_scenes.map((scene, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-zinc-200">
                            {scene.time_range}
                          </span>
                          <span className="rounded bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                            Texto na tela: "{scene.on_screen_text}"
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400">
                          <strong className="text-zinc-300">Cena:</strong> {scene.visual}
                        </p>
                        <p className="text-xs text-zinc-200">
                          <strong className="text-emerald-400">Locução:</strong> "{scene.narration}"
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Legenda do Anúncio & Hashtags
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copiar Legenda
                      </>
                    )}
                  </button>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-3.5 text-xs leading-relaxed text-zinc-200 whitespace-pre-line">
                  {currentCreative.caption}
                  {'\n\n'}
                  <span className="text-blue-400">
                    {currentCreative.hashtags.join(' ')}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Live Visual Canvas Preview */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-800/90 bg-[#111114] p-6 lg:col-span-6">
          <div className="mb-3 flex w-full items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Preview Visual ({format === 'stories_reels' ? '1080×1920 Stories/Reels' : '1080×1080 Feed'})
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              Renderizado com o Brand Kit de {selectedClient?.name}
            </span>
          </div>

          <div className="flex w-full items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-[#09090b] p-4">
            <canvas
              ref={canvasRef}
              className={`rounded-lg border border-zinc-800 shadow-2xl ${
                format === 'stories_reels'
                  ? 'max-h-[440px] w-auto'
                  : 'max-h-[380px] w-auto'
              }`}
            />
          </div>

          {history.length > 0 && (
            <div className="mt-4 w-full border-t border-zinc-800 pt-3">
              <p className="text-[11px] text-zinc-500">
                {history.length} criativo(s) salvo(s) no histórico de {selectedClient?.name}.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
