import {
  Camera,
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Search,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { cleanDomain } from '../../lib/formatters'
import {
  buildLocalCreativeConcept,
  creativesService,
} from '../../services/creativesService'
import type {
  Client,
  CreativeFormat,
  CreativeItem,
  CreativeType,
  PhotoStylePreset,
  StockPhotoItem,
} from '../../types/agency'

interface CreativeStudioModuleProps {
  clients: Client[]
}

type ArtTemplate = 'editorial' | 'magazine' | 'glass' | 'clean'
type PhotoSourceTab = 'ai' | 'stock' | 'upload'

const STYLE_PRESETS: Array<{ id: PhotoStylePreset; label: string; hint: string }> = [
  { id: 'studio', label: 'Estúdio Luxo', hint: 'Fundo escuro e luz de recorte' },
  { id: 'environment', label: 'Ambiente Real', hint: 'Consultório / espaço moderno' },
  { id: 'specialist', label: 'Especialista', hint: 'Retrato editorial humanizado' },
  { id: 'macro', label: 'Detalhe Macro', hint: 'Foco cinematográfico bokeh' },
]

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Falha ao decodificar imagem'))
    img.src = src
  })
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  zoom: number,
  focalY: number,
) {
  const imgRatio = img.width / Math.max(1, img.height)
  const boxRatio = boxW / Math.max(1, boxH)
  let drawW = boxW
  let drawH = boxH

  if (imgRatio > boxRatio) {
    drawH = boxH * zoom
    drawW = drawH * imgRatio
  } else {
    drawW = boxW * zoom
    drawH = drawW / imgRatio
  }

  const offsetX = boxX + (boxW - drawW) / 2
  const maxShiftY = Math.max(0, drawH - boxH)
  const offsetY = boxY - maxShiftY * (focalY / 100)

  ctx.save()
  ctx.beginPath()
  ctx.rect(boxX, boxY, boxW, boxH)
  ctx.clip()
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH)
  ctx.restore()
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current)
      current = word
      if (lines.length === maxLines) break
    } else {
      current = candidate
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current)
  }
  return lines
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export function CreativeStudioModule({ clients }: CreativeStudioModuleProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? '',
  )
  const [type, setType] = useState<CreativeType>('image')
  const [format, setFormat] = useState<CreativeFormat>('feed')
  const [template, setTemplate] = useState<ArtTemplate>('editorial')
  const [objective, setObjective] = useState('Captação de Leads no WhatsApp')
  const [customTopic, setCustomTopic] = useState('')
  const [currentCreative, setCurrentCreative] = useState<CreativeItem | null>(
    null,
  )
  const [history, setHistory] = useState<CreativeItem[]>([])
  const [generating, setGenerating] = useState(false)
  const [copiedCaption, setCopiedCaption] = useState(false)

  // Estúdio Fotográfico Profissional
  const [photoSourceTab, setPhotoSourceTab] = useState<PhotoSourceTab>('ai')
  const [photoStyle, setPhotoStyle] = useState<PhotoStylePreset>('studio')
  const [visualPrompt, setVisualPrompt] = useState('')
  const [bgPhotoDataUrl, setBgPhotoDataUrl] = useState<string>('')
  const [bgPhotoLabel, setBgPhotoLabel] = useState<string>('')
  const [photoLoading, setPhotoLoading] = useState(false)
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string>('')

  // Stock photo search
  const [stockQuery, setStockQuery] = useState('')
  const [stockResults, setStockResults] = useState<StockPhotoItem[]>([])
  const [stockSearching, setStockSearching] = useState(false)

  // Fine visual studio controls
  const [photoZoom, setPhotoZoom] = useState(1.04)
  const [photoFocalY, setPhotoFocalY] = useState(35)
  const [scrimIntensity, setScrimIntensity] = useState(72)
  const [showLogoAndSite, setShowLogoAndSite] = useState(true)
  const [logoDataUrl, setLogoDataUrl] = useState<string>('')

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  )

  // Carrega histórico + rascunho de texto + logo proxied do cliente
  useEffect(() => {
    if (!selectedClient) return
    let active = true

    creativesService.listByClient(selectedClient.id).then((saved) => {
      if (!active) return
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
      setVisualPrompt((prev) => prev || draft.visual_prompt || '')
      setStockQuery((prev) => prev || selectedClient.niche || '')
    })

    if (selectedClient.logo_url) {
      creativesService
        .proxyImageAsDataUrl(selectedClient.logo_url)
        .then((dataUrl) => {
          if (active) setLogoDataUrl(dataUrl)
        })
        .catch(() => {
          if (active) setLogoDataUrl('')
        })
    } else {
      Promise.resolve().then(() => {
        if (active) setLogoDataUrl('')
      })
    }

    return () => {
      active = false
    }
  }, [selectedClient, type, format, objective, customTopic])

  // Renderizador Canvas Studio Pro 1080x1080 / 1080x1920
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !selectedClient || !currentCreative) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let cancelled = false

    async function drawArt() {
      if (!canvas || !ctx || !selectedClient || !currentCreative) return
      try {
        await document.fonts.ready
      } catch {
        // segue com fonte disponível
      }

      const [bgImg, brandLogoImg] = await Promise.all([
        bgPhotoDataUrl ? loadHtmlImage(bgPhotoDataUrl).catch(() => null) : Promise.resolve(null),
        showLogoAndSite && logoDataUrl
          ? loadHtmlImage(logoDataUrl).catch(() => null)
          : Promise.resolve(null),
      ])

      if (cancelled) return

      const width = 1080
      const height = format === 'stories_reels' ? 1920 : 1080
      canvas.width = width
      canvas.height = height

      const primary = selectedClient.brand_colors.primary || '#3b82f6'
      const secondary = selectedClient.brand_colors.secondary || '#09090b'
      const darkBase = '#09090b'
      const isStories = format === 'stories_reels'
      const alphaStrong = Math.min(0.98, Math.max(0.25, scrimIntensity / 100))

      // 1. Fundo base estúdio
      ctx.fillStyle = darkBase
      ctx.fillRect(0, 0, width, height)

      const drawNoPhotoAtelierBackdrop = () => {
        const bgGrad = ctx.createLinearGradient(0, 0, width, height)
        bgGrad.addColorStop(0, secondary)
        bgGrad.addColorStop(1, '#070709')
        ctx.fillStyle = bgGrad
        ctx.fillRect(0, 0, width, height)

        const spot = ctx.createRadialGradient(
          width * 0.72,
          height * 0.24,
          40,
          width * 0.72,
          height * 0.24,
          width * 0.85,
        )
        spot.addColorStop(0, `${primary}44`)
        spot.addColorStop(0.55, `${primary}14`)
        spot.addColorStop(1, 'rgba(9,9,11,0)')
        ctx.fillStyle = spot
        ctx.fillRect(0, 0, width, height)

        // Linhas arquitetônicas discretas quando ainda sem foto selecionada
        ctx.strokeStyle = 'rgba(255,255,255,0.04)'
        ctx.lineWidth = 1
        for (let gx = 120; gx < width; gx += 120) {
          ctx.beginPath()
          ctx.moveTo(gx, 0)
          ctx.lineTo(gx, height)
          ctx.stroke()
        }
      }

      // 2. Composição da Fotografia
      if (template === 'magazine') {
        const photoZoneH = Math.round(height * (isStories ? 0.54 : 0.58))
        if (bgImg) {
          drawCoverImage(ctx, bgImg, 0, 0, width, photoZoneH, photoZoom, photoFocalY)
          const seamGrad = ctx.createLinearGradient(0, photoZoneH - 190, 0, photoZoneH)
          seamGrad.addColorStop(0, 'rgba(9,9,11,0)')
          seamGrad.addColorStop(1, darkBase)
          ctx.fillStyle = seamGrad
          ctx.fillRect(0, photoZoneH - 190, width, 190)
        } else {
          drawNoPhotoAtelierBackdrop()
        }

        // Bloco editorial inferior sólido + linha de acento da marca
        ctx.fillStyle = darkBase
        ctx.fillRect(0, photoZoneH, width, height - photoZoneH)
        ctx.fillStyle = primary
        ctx.fillRect(76, photoZoneH, 120, 4)
      } else {
        if (bgImg) {
          drawCoverImage(ctx, bgImg, 0, 0, width, height, photoZoom, photoFocalY)
        } else {
          drawNoPhotoAtelierBackdrop()
        }

        if (template === 'editorial') {
          // Top subtle vignette para logo respirar
          const topGrad = ctx.createLinearGradient(0, 0, 0, 260)
          topGrad.addColorStop(0, 'rgba(9,9,11,0.68)')
          topGrad.addColorStop(1, 'rgba(9,9,11,0)')
          ctx.fillStyle = topGrad
          ctx.fillRect(0, 0, width, 260)

          // Degradê cinematográfico inferior para alto contraste da tipografia
          const bottomStart = isStories ? height * 0.42 : height * 0.34
          const botGrad = ctx.createLinearGradient(0, bottomStart, 0, height)
          botGrad.addColorStop(0, 'rgba(9,9,11,0)')
          botGrad.addColorStop(0.42, `rgba(9,9,11,${(alphaStrong * 0.72).toFixed(2)})`)
          botGrad.addColorStop(1, `rgba(9,9,11,${alphaStrong.toFixed(2)})`)
          ctx.fillStyle = botGrad
          ctx.fillRect(0, bottomStart, width, height - bottomStart)
        } else if (template === 'glass') {
          const vignette = ctx.createRadialGradient(
            width / 2,
            height / 2,
            width * 0.25,
            width / 2,
            height / 2,
            width * 0.85,
          )
          vignette.addColorStop(0, 'rgba(9,9,11,0.05)')
          vignette.addColorStop(1, `rgba(9,9,11,${(alphaStrong * 0.65).toFixed(2)})`)
          ctx.fillStyle = vignette
          ctx.fillRect(0, 0, width, height)

          // Moldura hairline de luxo
          ctx.strokeStyle = 'rgba(255,255,255,0.18)'
          ctx.lineWidth = 2
          drawRoundedRectPath(ctx, 40, 40, width - 80, height - 80, 28)
          ctx.stroke()
        }
      }

      // Se modo "clean" (Foto Pura), desenha apenas marca d'água opcional da logo e encerra
      if (template === 'clean') {
        if (showLogoAndSite) {
          ctx.save()
          if (brandLogoImg) {
            const targetH = 56
            const targetW = Math.min(220, (brandLogoImg.width / Math.max(1, brandLogoImg.height)) * targetH)
            ctx.fillStyle = 'rgba(9,9,11,0.58)'
            drawRoundedRectPath(ctx, 56, 56, targetW + 32, targetH + 24, 16)
            ctx.fill()
            ctx.drawImage(brandLogoImg, 72, 68, targetW, targetH)
          } else {
            ctx.fillStyle = 'rgba(9,9,11,0.62)'
            drawRoundedRectPath(ctx, 56, 56, 280, 52, 26)
            ctx.fill()
            ctx.strokeStyle = 'rgba(255,255,255,0.16)'
            ctx.lineWidth = 1.5
            ctx.stroke()
            ctx.fillStyle = '#fafafa'
            ctx.font = '700 20px "Plus Jakarta Sans", Inter, sans-serif'
            ctx.fillText(selectedClient.name.toUpperCase().slice(0, 20), 82, 89)
          }
          ctx.restore()
        }
        return
      }

      // 3. Cabeçalho da Marca (Logo real ou monograma clean + pill de especialidade)
      const padX = 76
      const topY = isStories ? 96 : 64

      if (showLogoAndSite) {
        if (brandLogoImg) {
          const logoH = 56
          const logoW = Math.min(220, (brandLogoImg.width / Math.max(1, brandLogoImg.height)) * logoH)
          ctx.fillStyle = 'rgba(9,9,11,0.65)'
          drawRoundedRectPath(ctx, padX, topY, logoW + 28, logoH + 20, 14)
          ctx.fill()
          ctx.strokeStyle = 'rgba(255,255,255,0.14)'
          ctx.lineWidth = 1.5
          ctx.stroke()
          ctx.drawImage(brandLogoImg, padX + 14, topY + 10, logoW, logoH)
        } else {
          const pillLabel = selectedClient.name.toUpperCase().slice(0, 24)
          ctx.font = '700 21px "Plus Jakarta Sans", Inter, sans-serif'
          const measured = ctx.measureText(pillLabel).width
          const pillW = Math.min(width - padX * 2, measured + 64)
          ctx.fillStyle = 'rgba(9,9,11,0.68)'
          drawRoundedRectPath(ctx, padX, topY, pillW, 52, 26)
          ctx.fill()
          ctx.strokeStyle = 'rgba(255,255,255,0.16)'
          ctx.lineWidth = 1.5
          ctx.stroke()

          ctx.fillStyle = primary
          ctx.beginPath()
          ctx.arc(padX + 26, topY + 26, 6, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = '#fafafa'
          ctx.fillText(pillLabel, padX + 44, topY + 33)
        }
      }

      // Tag discreta superior direita
      if (selectedClient.niche.trim()) {
        const tagText = selectedClient.niche.trim().toUpperCase().slice(0, 26)
        ctx.font = '600 18px "Plus Jakarta Sans", Inter, sans-serif'
        const tw = ctx.measureText(tagText).width + 36
        const tx = width - padX - tw
        ctx.fillStyle = 'rgba(9,9,11,0.58)'
        drawRoundedRectPath(ctx, tx, topY + 4, tw, 44, 22)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.16)'
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.fillStyle = '#e4e4e7'
        ctx.fillText(tagText, tx + 18, topY + 32)
      }

      // 4. Bloco de Copy Publicitária + CTA + Rodapé
      const textMaxW = template === 'glass' ? width - 212 : width - padX * 2
      const contentX = template === 'glass' ? 106 : padX

      ctx.font = `800 ${isStories ? 68 : 58}px "Plus Jakarta Sans", Inter, sans-serif`
      const headlineLines = wrapTextLines(ctx, currentCreative.headline, textMaxW, 3)

      ctx.font = `400 ${isStories ? 32 : 28}px Inter, sans-serif`
      const subLines = wrapTextLines(ctx, currentCreative.subheadline, textMaxW, 2)

      const headlineLineH = isStories ? 80 : 68
      const subLineH = isStories ? 44 : 38
      const ctaH = 78
      const footerH = showLogoAndSite && selectedClient.website_url ? 44 : 0
      const totalCopyH =
        headlineLines.length * headlineLineH +
        (subLines.length > 0 ? 18 + subLines.length * subLineH : 0) +
        34 +
        ctaH +
        footerH

      const bottomMargin = isStories ? 140 : 68
      let blockStartY = height - bottomMargin - totalCopyH

      if (template === 'glass') {
        const cardPadY = 44
        const cardX = 64
        const cardY = blockStartY - cardPadY
        const cardW = width - 128
        const cardH = totalCopyH + cardPadY * 1.8

        ctx.save()
        ctx.fillStyle = `rgba(9,9,11,${Math.min(0.92, alphaStrong).toFixed(2)})`
        drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 32)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'
        ctx.lineWidth = 1.5
        ctx.stroke()

        // Acento superior dentro do card glass
        ctx.fillStyle = primary
        drawRoundedRectPath(ctx, contentX, cardY + 28, 72, 4, 2)
        ctx.fill()
        ctx.restore()
      }

      if (template === 'editorial') {
        ctx.fillStyle = primary
        drawRoundedRectPath(ctx, contentX, blockStartY - 22, 68, 5, 3)
        ctx.fill()
      }

      // Headline com sombra suave editorial
      let cursorY = blockStartY + (isStories ? 56 : 48)
      ctx.save()
      ctx.font = `800 ${isStories ? 68 : 58}px "Plus Jakarta Sans", Inter, sans-serif`
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = 'rgba(0,0,0,0.48)'
      ctx.shadowBlur = 18
      ctx.shadowOffsetY = 4
      for (const line of headlineLines) {
        ctx.fillText(line, contentX, cursorY)
        cursorY += headlineLineH
      }
      ctx.restore()

      // Subheadline
      if (subLines.length > 0) {
        cursorY += 4
        ctx.font = `400 ${isStories ? 32 : 28}px Inter, sans-serif`
        ctx.fillStyle = '#d4d4d8'
        for (const sLine of subLines) {
          ctx.fillText(sLine, contentX, cursorY)
          cursorY += subLineH
        }
      }

      // Botão CTA moderno
      const ctaY = cursorY + 24
      const ctaText = (currentCreative.cta_text || 'Agendar Agora').slice(0, 32)
      ctx.font = '700 27px "Plus Jakarta Sans", Inter, sans-serif'
      const ctaTextW = ctx.measureText(ctaText).width
      const ctaW = Math.min(textMaxW, Math.max(320, ctaTextW + 108))

      ctx.save()
      ctx.fillStyle = primary
      ctx.shadowColor = `${primary}55`
      ctx.shadowBlur = 24
      ctx.shadowOffsetY = 6
      drawRoundedRectPath(ctx, contentX, ctaY, ctaW, ctaH, 999)
      ctx.fill()
      ctx.restore()

      ctx.fillStyle = '#ffffff'
      ctx.font = '700 27px "Plus Jakarta Sans", Inter, sans-serif'
      ctx.fillText(ctaText, contentX + 38, ctaY + 48)

      // Seta minimalista no botão CTA
      ctx.font = '700 28px Inter, sans-serif'
      ctx.fillText('→', contentX + ctaW - 58, ctaY + 49)

      // Domínio do site no rodapé
      if (showLogoAndSite && selectedClient.website_url) {
        ctx.font = '500 20px "JetBrains Mono", monospace'
        ctx.fillStyle = '#a1a1aa'
        ctx.fillText(
          cleanDomain(selectedClient.website_url),
          contentX,
          ctaY + ctaH + 40,
        )
      }
    }

    void drawArt()
    return () => {
      cancelled = true
    }
  }, [
    selectedClient,
    currentCreative,
    format,
    template,
    bgPhotoDataUrl,
    logoDataUrl,
    photoZoom,
    photoFocalY,
    scrimIntensity,
    showLogoAndSite,
  ])

  const handleGenerateCopy = async () => {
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
      if (created.visual_prompt) {
        setVisualPrompt(created.visual_prompt)
      }
      setHistory((prev) => [created, ...prev])
    } finally {
      setGenerating(false)
    }
  }

  const handleGenerateAiPhoto = async () => {
    if (!selectedClient) return
    setPhotoLoading(true)
    setPhotoStatusMsg('Dirigindo e renderizando fotografia de estúdio por IA...')
    try {
      const resp = await creativesService.generatePhoto({
        client_name: selectedClient.name,
        niche: selectedClient.niche,
        topic: customTopic || selectedClient.niche,
        visual_prompt: visualPrompt,
        style_preset: photoStyle,
        format,
      })
      if (resp.data_url) {
        setBgPhotoDataUrl(resp.data_url)
        setBgPhotoLabel(`Foto IA (${resp.provider || 'Gemini Imagen'})`)
        setPhotoStatusMsg('Foto fotorrealista aplicada na arte.')
      } else {
        setPhotoStatusMsg(resp.error || 'Não foi possível gerar a foto por IA.')
      }
    } finally {
      setPhotoLoading(false)
    }
  }

  const handleSearchStockPhotos = async () => {
    const q = stockQuery.trim() || selectedClient?.niche || 'modern studio business'
    setStockSearching(true)
    setPhotoStatusMsg('')
    try {
      const resp = await creativesService.searchStockPhotos(
        q,
        format === 'stories_reels' ? 'portrait' : 'square',
      )
      setStockResults(resp.photos)
      if (resp.photos.length === 0) {
        setPhotoStatusMsg(
          resp.error ||
            'Nenhuma foto encontrada para esse termo. Tente termos em inglês (ex: dentist, lawyer, fitness) ou adicione PEXELS_API_KEY no .env.',
        )
      }
    } finally {
      setStockSearching(false)
    }
  }

  const handleSelectStockPhoto = async (photo: StockPhotoItem) => {
    setPhotoLoading(true)
    setPhotoStatusMsg('Carregando imagem em alta resolução...')
    try {
      const dataUrl = await creativesService.proxyImageAsDataUrl(photo.full_url)
      setBgPhotoDataUrl(dataUrl)
      setBgPhotoLabel(`${photo.source} · ${photo.photographer}`)
      setPhotoStatusMsg('Foto em alta resolução aplicada.')
    } catch (err) {
      setPhotoStatusMsg(
        err instanceof Error ? err.message : 'Erro ao aplicar foto selecionada.',
      )
    } finally {
      setPhotoLoading(false)
    }
  }

  const handleUploadClientPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBgPhotoDataUrl(reader.result)
        setBgPhotoLabel(`Foto do Cliente (${file.name})`)
        setPhotoStatusMsg('Foto real do cliente aplicada com sucesso.')
      }
    }
    reader.readAsDataURL(file)
  }

  const handleDownloadPng = () => {
    const canvas = canvasRef.current
    if (!canvas || !selectedClient) return
    const url = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    const slug = selectedClient.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    link.href = url
    link.download = `criativo-${template}-${format}-${slug}.png`
    link.click()
  }

  const handleDownloadRawPhoto = () => {
    if (!bgPhotoDataUrl || !selectedClient) return
    const link = document.createElement('a')
    const slug = selectedClient.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    link.href = bgPhotoDataUrl
    link.download = `foto-estudio-${slug}.jpg`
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
            Estúdio Criativo &amp; Fotografia IA
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Gera fotos publicitárias por IA, busca imagens de estúdio em alta resolução ou aplica fotos reais do cliente com layout de agência e logo.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhum cliente cadastrado ainda
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cadastre um cliente com Brand Kit na aba Dashboard &amp; Clientes para criar peças profissionais com a logo e paleta dele.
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
            Estúdio Criativo &amp; Fotografia IA
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Combine fotos fotorrealistas (Gemini Imagen, Pexels ou foto real do cliente) com tipografia editorial e logo em alta resolução.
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

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Photo Studio Engine + Copy Controls */}
        <div className="space-y-5 lg:col-span-6">
          {/* Card 1: Fonte Fotográfica Profissional */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Camera className="h-3.5 w-3.5 text-blue-400" />
                1. Fotografia de Fundo (Qualidade Studio)
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                {(
                  [
                    ['ai', 'Gerar c/ IA'],
                    ['stock', 'Banco Pro'],
                    ['upload', 'Foto Cliente'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPhotoSourceTab(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      photoSourceTab === id
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {photoSourceTab === 'ai' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPhotoStyle(preset.id)}
                      className={`rounded-lg border p-2 text-left transition-colors ${
                        photoStyle === preset.id
                          ? 'border-blue-500/50 bg-blue-500/10 text-zinc-100'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <p className="text-[11px] font-semibold">{preset.label}</p>
                      <p className="text-[10px] text-zinc-500">{preset.hint}</p>
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Direção de Arte / Cena da Foto (IA evita textos distorcidos automaticamente)
                  </label>
                  <textarea
                    rows={2}
                    value={visualPrompt}
                    onChange={(e) => setVisualPrompt(e.target.value)}
                    placeholder="Descreva a cena fotográfica ideal para o anúncio..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleGenerateAiPhoto}
                  disabled={photoLoading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {photoLoading ? 'Gerando Fotografia IA...' : 'Gerar Foto Profissional por IA'}
                </button>
              </div>
            )}

            {photoSourceTab === 'stock' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={stockQuery}
                    onChange={(e) => setStockQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleSearchStockPhotos()
                      }
                    }}
                    placeholder="Buscar tema (ex: dentist, clinic, law office, coffee)"
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={handleSearchStockPhotos}
                    disabled={stockSearching}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {stockSearching ? 'Buscando...' : 'Buscar'}
                  </button>
                </div>

                {stockResults.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                    {stockResults.map((photo) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => void handleSelectStockPhoto(photo)}
                        className="group relative aspect-square overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 hover:border-blue-500"
                      >
                        <img
                          src={photo.thumb_url}
                          alt={photo.title}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-black/75 px-1.5 py-0.5 text-[10px] text-zinc-200">
                          {photo.photographer}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {photoSourceTab === 'upload' && (
              <div className="rounded-lg border border-dashed border-zinc-700 bg-zinc-900/40 p-5 text-center space-y-2.5">
                <p className="text-xs text-zinc-300">
                  Suba uma foto real do consultório, produto, especialista ou fachada do cliente
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadClientPhoto}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                >
                  <Upload className="h-3.5 w-3.5 text-blue-400" />
                  Escolher Foto do Computador
                </button>
              </div>
            )}

            {photoStatusMsg && (
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-2 text-[11px] text-zinc-300">
                {photoStatusMsg}
              </div>
            )}

            {bgPhotoDataUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
                <span className="text-[11px] text-emerald-400">
                  ✓ {bgPhotoLabel || 'Fotografia ativa no Canvas'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadRawPhoto}
                    className="text-[11px] text-zinc-300 hover:underline"
                  >
                    Baixar Foto Limpa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBgPhotoDataUrl('')
                      setBgPhotoLabel('')
                    }}
                    className="text-[11px] text-zinc-500 hover:text-zinc-300"
                  >
                    Remover Foto
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Estratégia, Layout & Tipografia */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Peça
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
                    Arte Foto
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
                    Stories (9:16)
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
                    Autoridade &amp; Prova Social
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Tema / Oferta Específica
                </label>
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder={`Ex: ${selectedClient?.niche || 'Oferta principal'}`}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
            </div>

            {/* 4 Templates Publicitários */}
            <div className="space-y-2 border-t border-zinc-800/80 pt-3">
              <span className="block text-xs font-medium text-zinc-300">
                Composição Editorial
              </span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    ['editorial', 'Editorial Cinema'],
                    ['magazine', 'Revista Split'],
                    ['glass', 'Card Glass Luxo'],
                    ['clean', 'Foto Pura (Sem Texto)'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTemplate(id)}
                    className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      template === id
                        ? 'border-blue-500/50 bg-blue-500/15 text-blue-300'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Ajustes Finos de Foto & Contraste */}
            <div className="grid grid-cols-1 gap-3 border-t border-zinc-800/80 pt-3 sm:grid-cols-3">
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Zoom Foto</span>
                  <span className="font-mono text-zinc-200">{Math.round(photoZoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={1.5}
                  step={0.02}
                  value={photoZoom}
                  onChange={(e) => setPhotoZoom(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-500"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Enquadramento Vertical</span>
                  <span className="font-mono text-zinc-200">{photoFocalY}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={photoFocalY}
                  onChange={(e) => setPhotoFocalY(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-500"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Contraste Escuro</span>
                  <span className="font-mono text-zinc-200">{scrimIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={95}
                  step={5}
                  value={scrimIntensity}
                  onChange={(e) => setScrimIntensity(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-500"
                />
              </div>
            </div>

            {/* Edição ao Vivo de Headline, Subheadline e CTA */}
            {currentCreative && template !== 'clean' && (
              <div className="space-y-2 border-t border-zinc-800/80 pt-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={currentCreative.headline}
                    onChange={(e) =>
                      setCurrentCreative({ ...currentCreative, headline: e.target.value })
                    }
                    placeholder="Título principal"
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
                <input
                  type="text"
                  value={currentCreative.subheadline}
                  onChange={(e) =>
                    setCurrentCreative({ ...currentCreative, subheadline: e.target.value })
                  }
                  placeholder="Subtítulo complementar"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={showLogoAndSite}
                  onChange={(e) => setShowLogoAndSite(e.target.checked)}
                  className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
                />
                Incluir logo &amp; domínio na arte
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateCopy}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                  {generating ? 'Gerando...' : 'Gerar Copy + Roteiro IA'}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar Arte (.PNG)
                </button>
              </div>
            </div>
          </div>

          {/* Copy / Roteiro Reels */}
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
                            Texto: &ldquo;{scene.on_screen_text}&rdquo;
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400">
                          <strong className="text-zinc-300">Cena:</strong> {scene.visual}
                        </p>
                        <p className="text-xs text-zinc-200">
                          <strong className="text-emerald-400">Locução:</strong> &ldquo;{scene.narration}&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Legenda do Anúncio &amp; Hashtags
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

        {/* Right: Live High-Resolution Studio Canvas Preview */}
        <div className="flex flex-col rounded-xl border border-zinc-800/90 bg-[#111114] p-6 lg:col-span-6">
          <div className="mb-3 flex w-full items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">
              Preview Final ({format === 'stories_reels' ? '1080×1920 Stories/Reels' : '1080×1080 Feed'})
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              {selectedClient?.logo_url ? 'Logo conectada' : selectedClient?.name}
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-[#09090b] p-4">
            <canvas
              ref={canvasRef}
              className={`rounded-lg border border-zinc-800 shadow-2xl ${
                format === 'stories_reels'
                  ? 'max-h-[560px] w-auto'
                  : 'max-h-[480px] w-auto'
              }`}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
            <span>
              {bgPhotoDataUrl
                ? 'Renderizado sobre fotografia HD sem perdas.'
                : 'Dica: Gere uma foto por IA, busque no Banco Pro ou envie uma foto real do cliente ao lado.'}
            </span>
            {history.length > 0 && (
              <span className="font-mono text-zinc-400">
                {history.length} salvo(s)
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
