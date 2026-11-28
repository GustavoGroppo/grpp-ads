import {
  Camera,
  Check,
  Copy,
  Download,
  Film,
  Globe,
  Image as ImageIcon,
  Megaphone,
  Search,
  Sliders,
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
import { AgencyInstagramTab } from '../operations/AgencyInstagramTab'
import { LandingPageBuilderTab } from '../operations/LandingPageBuilderTab'
import type {
  Client,
  CreativeFormat,
  CreativeItem,
  CreativeType,
  ImageProvider,
  PhotoStylePreset,
  StockPhotoItem,
} from '../../types/agency'

interface CreativeStudioModuleProps {
  clients: Client[]
}

type ArtTemplate =
  | 'editorial'
  | 'magazine'
  | 'glass'
  | 'minimal_top'
  | 'social_proof'
  | 'clean'
type PhotoSourceTab = 'ai' | 'stock' | 'upload'
type ColorGradePreset = 'natural' | 'contrast' | 'moody' | 'bw' | 'warm' | 'bright'

const STYLE_PRESETS: Array<{ id: PhotoStylePreset; label: string; hint: string }> = [
  { id: 'studio', label: 'Estúdio Luxo', hint: 'Fundo escuro & rim light' },
  { id: 'environment', label: 'Clínica / Espaço', hint: 'Arquitetura real moderna' },
  { id: 'specialist', label: 'Especialista', hint: 'Retrato 85mm natural' },
  { id: 'product', label: 'Produto Hero', hint: 'Packshot publicitário' },
  { id: 'macro', label: 'Detalhe Macro', hint: 'Close textura / bokeh' },
  { id: 'lifestyle', label: 'Lifestyle Solar', hint: 'Pessoa feliz em uso' },
  { id: 'tech', label: 'Tech Minimalista', hint: 'Limpo corporativo' },
  { id: 'before_after', label: 'Transformação', hint: 'Visual resultado clean' },
]

const LIGHTING_OPTIONS = [
  'Softbox Comercial Clean',
  'Rembrandt Dramática',
  'Golden Hour Natural',
  'Rim Light Neon Marca',
  'High-Key Minimalista Claro',
]

const LENS_OPTIONS = [
  '85mm f/1.8 Retrato Bokeh',
  '35mm Editorial Ambiente',
  'Macro 100mm Detalhes',
  'Vista Aérea Flat Lay',
  'Ângulo Hero Baixo',
]

const COLOR_MOODS = [
  'Paleta Elegante da Marca',
  'Preto & Branco High-Contrast',
  'Tons Quentes Acolhedores',
  'Frio Tecnológico Clean',
  'Neutro Editorial Luxo',
]

const COLOR_GRADINGS: Array<{
  id: ColorGradePreset
  label: string
  b: number
  c: number
  s: number
}> = [
  { id: 'natural', label: 'Original', b: 100, c: 100, s: 100 },
  { id: 'contrast', label: 'Editorial Pro', b: 98, c: 118, s: 105 },
  { id: 'moody', label: 'Cinema Moody', b: 86, c: 124, s: 82 },
  { id: 'bw', label: 'P&B Luxo', b: 96, c: 128, s: 0 },
  { id: 'warm', label: 'Solar Quente', b: 104, c: 108, s: 118 },
  { id: 'bright', label: 'Clean Bright', b: 112, c: 104, s: 96 },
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
  focalX: number,
  focalY: number,
  cssFilter: string,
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

  const maxShiftX = Math.max(0, drawW - boxW)
  const maxShiftY = Math.max(0, drawH - boxH)
  const offsetX = boxX - maxShiftX * (focalX / 100)
  const offsetY = boxY - maxShiftY * (focalY / 100)

  ctx.save()
  ctx.beginPath()
  ctx.rect(boxX, boxY, boxW, boxH)
  ctx.clip()
  ctx.filter = cssFilter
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
  const [studioMode, setStudioMode] = useState<'creatives' | 'landing_page' | 'agency_instagram'>('creatives')
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? '',
  )
  const [type, setType] = useState<CreativeType>('image')
  const [format, setFormat] = useState<CreativeFormat>('portrait_4_5')
  const [template, setTemplate] = useState<ArtTemplate>('editorial')
  const [objective, setObjective] = useState('Captação de Leads no WhatsApp')
  const [customTopic, setCustomTopic] = useState('')
  const [currentCreative, setCurrentCreative] = useState<CreativeItem | null>(
    null,
  )
  const [history, setHistory] = useState<CreativeItem[]>([])
  const [generating, setGenerating] = useState(false)
  const [copiedCaption, setCopiedCaption] = useState(false)

  // Estúdio Fotográfico Multi-Engine
  const [photoSourceTab, setPhotoSourceTab] = useState<PhotoSourceTab>('ai')
  const [imageProvider, setImageProvider] = useState<ImageProvider>('auto')
  const [photoStyle, setPhotoStyle] = useState<PhotoStylePreset>('studio')
  const [lighting, setLighting] = useState(LIGHTING_OPTIONS[0])
  const [lens, setLens] = useState(LENS_OPTIONS[0])
  const [colorMood, setColorMood] = useState(COLOR_MOODS[0])
  const [variationsCount, setVariationsCount] = useState(1)
  const [enhancePromptWithAi, setEnhancePromptWithAi] = useState(true)
  const [visualPrompt, setVisualPrompt] = useState('')

  const [bgPhotoDataUrl, setBgPhotoDataUrl] = useState<string>('')
  const [bgPhotoLabel, setBgPhotoLabel] = useState<string>('')
  const [sessionPhotos, setSessionPhotos] = useState<
    Array<{ url: string; label: string }>
  >([])
  const [photoLoading, setPhotoLoading] = useState(false)
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string>('')

  // Stock photo browser
  const [stockQuery, setStockQuery] = useState('')
  const [stockResults, setStockResults] = useState<StockPhotoItem[]>([])
  const [stockSearching, setStockSearching] = useState(false)

  // Pós-produção fotográfica & tipográfica no Canvas
  const [gradingPreset, setGradingPreset] = useState<ColorGradePreset>('natural')
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [saturation, setSaturation] = useState(100)
  const [photoZoom, setPhotoZoom] = useState(1.04)
  const [photoFocalX, setPhotoFocalX] = useState(50)
  const [photoFocalY, setPhotoFocalY] = useState(35)
  const [scrimIntensity, setScrimIntensity] = useState(74)
  const [trustBadge, setTrustBadge] = useState('★★★★★ 4.9 · Especialista Verificado')
  const [showLogoAndSite, setShowLogoAndSite] = useState(true)
  const [logoDataUrl, setLogoDataUrl] = useState<string>('')

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  )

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

  // Renderizador Canvas Studio Pro (1080x1080 | 1080x1350 | 1080x1920)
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
        // segue com fonte carregada
      }

      const [bgImg, brandLogoImg] = await Promise.all([
        bgPhotoDataUrl
          ? loadHtmlImage(bgPhotoDataUrl).catch(() => null)
          : Promise.resolve(null),
        showLogoAndSite && logoDataUrl
          ? loadHtmlImage(logoDataUrl).catch(() => null)
          : Promise.resolve(null),
      ])

      if (cancelled) return

      const width = 1080
      const height =
        format === 'stories_reels' ? 1920 : format === 'portrait_4_5' ? 1350 : 1080
      canvas.width = width
      canvas.height = height

      const primary = selectedClient.brand_colors.primary || '#3b82f6'
      const secondary = selectedClient.brand_colors.secondary || '#09090b'
      const darkBase = '#09090b'
      const isStories = format === 'stories_reels'
      const isPortrait = format === 'portrait_4_5'
      const alphaStrong = Math.min(0.98, Math.max(0.25, scrimIntensity / 100))
      const cssFilter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`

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

        ctx.strokeStyle = 'rgba(255,255,255,0.035)'
        ctx.lineWidth = 1
        for (let gx = 120; gx < width; gx += 120) {
          ctx.beginPath()
          ctx.moveTo(gx, 0)
          ctx.lineTo(gx, height)
          ctx.stroke()
        }
      }

      if (template === 'magazine') {
        const photoZoneH = Math.round(
          height * (isStories ? 0.56 : isPortrait ? 0.58 : 0.56),
        )
        if (bgImg) {
          drawCoverImage(
            ctx,
            bgImg,
            0,
            0,
            width,
            photoZoneH,
            photoZoom,
            photoFocalX,
            photoFocalY,
            cssFilter,
          )
          const seamGrad = ctx.createLinearGradient(0, photoZoneH - 210, 0, photoZoneH)
          seamGrad.addColorStop(0, 'rgba(9,9,11,0)')
          seamGrad.addColorStop(1, darkBase)
          ctx.fillStyle = seamGrad
          ctx.fillRect(0, photoZoneH - 210, width, 210)
        } else {
          drawNoPhotoAtelierBackdrop()
        }

        ctx.fillStyle = darkBase
        ctx.fillRect(0, photoZoneH, width, height - photoZoneH)
        ctx.fillStyle = primary
        ctx.fillRect(76, photoZoneH, 110, 4)
      } else {
        if (bgImg) {
          drawCoverImage(
            ctx,
            bgImg,
            0,
            0,
            width,
            height,
            photoZoom,
            photoFocalX,
            photoFocalY,
            cssFilter,
          )
        } else {
          drawNoPhotoAtelierBackdrop()
        }

        if (template === 'minimal_top') {
          const topScrimH = Math.round(height * 0.58)
          const topScrim = ctx.createLinearGradient(0, 0, 0, topScrimH)
          topScrim.addColorStop(0, `rgba(9,9,11,${alphaStrong.toFixed(2)})`)
          topScrim.addColorStop(0.55, `rgba(9,9,11,${(alphaStrong * 0.68).toFixed(2)})`)
          topScrim.addColorStop(1, 'rgba(9,9,11,0)')
          ctx.fillStyle = topScrim
          ctx.fillRect(0, 0, width, topScrimH)

          const botFade = ctx.createLinearGradient(0, height - 240, 0, height)
          botFade.addColorStop(0, 'rgba(9,9,11,0)')
          botFade.addColorStop(1, 'rgba(9,9,11,0.85)')
          ctx.fillStyle = botFade
          ctx.fillRect(0, height - 240, width, 240)
        } else if (template === 'editorial' || template === 'social_proof') {
          const topGrad = ctx.createLinearGradient(0, 0, 0, 260)
          topGrad.addColorStop(0, 'rgba(9,9,11,0.68)')
          topGrad.addColorStop(1, 'rgba(9,9,11,0)')
          ctx.fillStyle = topGrad
          ctx.fillRect(0, 0, width, 260)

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

          ctx.strokeStyle = 'rgba(255,255,255,0.18)'
          ctx.lineWidth = 2
          drawRoundedRectPath(ctx, 40, 40, width - 80, height - 80, 28)
          ctx.stroke()
        }
      }

      if (template === 'clean') {
        if (showLogoAndSite) {
          ctx.save()
          if (brandLogoImg) {
            const targetH = 56
            const targetW = Math.min(
              220,
              (brandLogoImg.width / Math.max(1, brandLogoImg.height)) * targetH,
            )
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

      // Cabeçalho da marca
      const padX = 76
      const topY = isStories ? 96 : 64

      if (showLogoAndSite) {
        if (brandLogoImg) {
          const logoH = 56
          const logoW = Math.min(
            220,
            (brandLogoImg.width / Math.max(1, brandLogoImg.height)) * logoH,
          )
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

      // Tag superior direita
      if (selectedClient.niche.trim() && template !== 'minimal_top') {
        const tagText = selectedClient.niche.trim().toUpperCase().slice(0, 24)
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

      // Copy & Tipografia
      const textMaxW = template === 'glass' ? width - 212 : width - padX * 2
      const contentX = template === 'glass' ? 106 : padX

      const headlineSize = isStories ? 68 : isPortrait ? 62 : 58
      const headlineLineH = isStories ? 80 : isPortrait ? 72 : 68
      const subSize = isStories ? 32 : 28
      const subLineH = isStories ? 44 : 38
      const ctaH = 78

      ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", Inter, sans-serif`
      const headlineLines = wrapTextLines(ctx, currentCreative.headline, textMaxW, 3)

      ctx.font = `400 ${subSize}px Inter, sans-serif`
      const subLines = wrapTextLines(ctx, currentCreative.subheadline, textMaxW, 2)

      const showTrust =
        (template === 'social_proof' || template === 'editorial') &&
        trustBadge.trim().length > 0
      const trustH = showTrust ? 52 : 0
      const footerH = showLogoAndSite && selectedClient.website_url ? 44 : 0

      const totalCopyH =
        trustH +
        headlineLines.length * headlineLineH +
        (subLines.length > 0 ? 18 + subLines.length * subLineH : 0) +
        34 +
        ctaH +
        footerH

      if (template === 'minimal_top') {
        let topCursorY = topY + 128
        ctx.fillStyle = primary
        drawRoundedRectPath(ctx, contentX, topCursorY - 26, 72, 4, 2)
        ctx.fill()

        ctx.save()
        ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", Inter, sans-serif`
        ctx.fillStyle = '#ffffff'
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = 16
        for (const line of headlineLines) {
          ctx.fillText(line, contentX, topCursorY)
          topCursorY += headlineLineH
        }
        ctx.restore()

        if (subLines.length > 0) {
          ctx.font = `400 ${subSize}px Inter, sans-serif`
          ctx.fillStyle = '#e4e4e7'
          for (const sLine of subLines) {
            ctx.fillText(sLine, contentX, topCursorY)
            topCursorY += subLineH
          }
        }

        const botCtaY = height - (isStories ? 180 : 126)
        const ctaText = (currentCreative.cta_text || 'Agendar Agora').slice(0, 32)
        ctx.font = '700 27px "Plus Jakarta Sans", Inter, sans-serif'
        const ctaW = Math.min(textMaxW, Math.max(320, ctx.measureText(ctaText).width + 108))

        ctx.fillStyle = primary
        drawRoundedRectPath(ctx, contentX, botCtaY, ctaW, ctaH, 999)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillText(ctaText, contentX + 38, botCtaY + 48)
        ctx.font = '700 28px Inter, sans-serif'
        ctx.fillText('→', contentX + ctaW - 58, botCtaY + 49)
        return
      }

      const bottomMargin = isStories ? 140 : 68
      const blockStartY = height - bottomMargin - totalCopyH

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

        ctx.fillStyle = primary
        drawRoundedRectPath(ctx, contentX, cardY + 28, 72, 4, 2)
        ctx.fill()
        ctx.restore()
      }

      if (template === 'editorial') {
        ctx.fillStyle = primary
        drawRoundedRectPath(ctx, contentX, blockStartY - 18, 68, 5, 3)
        ctx.fill()
      }

      let cursorY = blockStartY

      // Selo de Prova Social / Oferta
      if (showTrust) {
        const bText = trustBadge.trim().slice(0, 42)
        ctx.font = '600 19px "Plus Jakarta Sans", Inter, sans-serif'
        const bw = Math.min(textMaxW, ctx.measureText(bText).width + 36)
        ctx.fillStyle = 'rgba(24,24,27,0.88)'
        drawRoundedRectPath(ctx, contentX, cursorY, bw, 38, 19)
        ctx.fill()
        ctx.strokeStyle = `${primary}aa`
        ctx.lineWidth = 1.2
        ctx.stroke()
        ctx.fillStyle = '#f4f4f5'
        ctx.fillText(bText, contentX + 18, cursorY + 25)
        cursorY += 54
      }

      cursorY += isStories ? 50 : 44
      ctx.save()
      ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", Inter, sans-serif`
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = 'rgba(0,0,0,0.48)'
      ctx.shadowBlur = 18
      ctx.shadowOffsetY = 4
      for (const line of headlineLines) {
        ctx.fillText(line, contentX, cursorY)
        cursorY += headlineLineH
      }
      ctx.restore()

      if (subLines.length > 0) {
        cursorY += 4
        ctx.font = `400 ${subSize}px Inter, sans-serif`
        ctx.fillStyle = '#d4d4d8'
        for (const sLine of subLines) {
          ctx.fillText(sLine, contentX, cursorY)
          cursorY += subLineH
        }
      }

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
      ctx.font = '700 28px Inter, sans-serif'
      ctx.fillText('→', contentX + ctaW - 58, ctaY + 49)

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
    photoFocalX,
    photoFocalY,
    scrimIntensity,
    brightness,
    contrast,
    saturation,
    trustBadge,
    showLogoAndSite,
  ])

  const applyColorGrading = (preset: ColorGradePreset) => {
    setGradingPreset(preset)
    const found = COLOR_GRADINGS.find((g) => g.id === preset)
    if (!found) return
    setBrightness(found.b)
    setContrast(found.c)
    setSaturation(found.s)
  }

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
    setPhotoStatusMsg(
      variationsCount > 1
        ? `Renderizando ${variationsCount} variações fotográficas de alto nível...`
        : 'Dirigindo e renderizando fotografia editorial por IA...',
    )
    try {
      const resp = await creativesService.generatePhoto({
        client_name: selectedClient.name,
        niche: selectedClient.niche,
        topic: customTopic || selectedClient.niche,
        visual_prompt: visualPrompt,
        primary_color: selectedClient.brand_colors.primary || '#3b82f6',
        provider: imageProvider,
        style_preset: photoStyle,
        lighting,
        lens,
        color_mood: colorMood,
        format,
        variations: variationsCount,
        enhance_with_ai: enhancePromptWithAi,
      })

      const imgs = resp.images && resp.images.length > 0 ? resp.images : resp.data_url ? [resp.data_url] : []
      if (imgs.length > 0) {
        setBgPhotoDataUrl(imgs[0])
        const label = `IA (${resp.provider || imageProvider})`
        setBgPhotoLabel(label)
        setSessionPhotos((prev) => [
          ...imgs.map((url, idx) => ({
            url,
            label: `${resp.provider || 'IA'} #${prev.length + idx + 1}`,
          })),
          ...prev,
        ])
        setVisualPrompt(resp.prompt_used || visualPrompt)
        setPhotoStatusMsg(`${imgs.length} fotografia(s) fotorrealista(s) aplicada(s) no Estúdio.`)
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
        format === 'feed' ? 'square' : 'portrait',
      )
      setStockResults(resp.photos)
      if (resp.photos.length === 0) {
        setPhotoStatusMsg(
          resp.error ||
            'Nenhuma foto encontrada. Tente termos em inglês (ex: dentist, lawyer, aesthetic clinic) ou conecte Pexels/Unsplash em Conexões & .env.',
        )
      }
    } finally {
      setStockSearching(false)
    }
  }

  const handleSelectStockPhoto = async (photo: StockPhotoItem) => {
    setPhotoLoading(true)
    setPhotoStatusMsg('Baixando foto em alta resolução...')
    try {
      const dataUrl = await creativesService.proxyImageAsDataUrl(photo.full_url)
      setBgPhotoDataUrl(dataUrl)
      const label = `${photo.source} · ${photo.photographer}`
      setBgPhotoLabel(label)
      setSessionPhotos((prev) => [{ url: dataUrl, label }, ...prev])
      setPhotoStatusMsg('Fotografia em alta resolução aplicada.')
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
        const label = `Cliente · ${file.name}`
        setBgPhotoDataUrl(reader.result)
        setBgPhotoLabel(label)
        setSessionPhotos((prev) => [{ url: reader.result as string, label }, ...prev])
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

  const renderModeTabs = () => (
    <div className="inline-flex flex-wrap rounded-lg border border-zinc-800 bg-[#111114] p-1">
      <button
        type="button"
        onClick={() => setStudioMode('creatives')}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
          studioMode === 'creatives'
            ? 'bg-zinc-800 text-zinc-100'
            : 'text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <Sparkles className={`h-3.5 w-3.5 ${studioMode === 'creatives' ? 'text-blue-400' : ''}`} />
        Criativos Clientes
      </button>
      <button
        type="button"
        onClick={() => setStudioMode('agency_instagram')}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
          studioMode === 'agency_instagram'
            ? 'bg-zinc-800 text-zinc-100'
            : 'text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <Megaphone className={`h-3.5 w-3.5 ${studioMode === 'agency_instagram' ? 'text-pink-400' : ''}`} />
        Instagram da Agência
      </button>
      <button
        type="button"
        onClick={() => setStudioMode('landing_page')}
        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
          studioMode === 'landing_page'
            ? 'bg-zinc-800 text-zinc-100'
            : 'text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <Globe className={`h-3.5 w-3.5 ${studioMode === 'landing_page' ? 'text-blue-400' : ''}`} />
        Modelo Landing Page
      </button>
    </div>
  )

  if (studioMode === 'agency_instagram') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              Estúdio do Instagram da Agência (Captação de Clientes)
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Crie carrosséis educativos de 5 slides, roteiros de Reels, checklists e posts de Antes/Depois prontos para gerar Directs para a sua agência.
            </p>
          </div>
          {renderModeTabs()}
        </div>

        <AgencyInstagramTab clients={clients} />
      </div>
    )
  }

  if (studioMode === 'landing_page') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              Estúdio Criativo Pro &amp; Modelo de Landing Page
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Gere uma imagem única completa (.PNG) de como ficaria toda a página, Prompt pronto para o Lovable e Explicação comercial para o cliente.
            </p>
          </div>
          {renderModeTabs()}
        </div>

        <LandingPageBuilderTab
          clients={clients}
          selectedClientId={selectedClientId}
          onSelectClientId={setSelectedClientId}
        />
      </div>
    )
  }

  if (clients.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
              Estúdio Criativo Pro (Flux · OpenAI · Imagen)
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Direção de arte publicitária, geração de fotos de estúdio e conteúdo para o Instagram da sua agência.
            </p>
          </div>
          {renderModeTabs()}
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhum cliente cadastrado ainda
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cadastre seu primeiro cliente na aba Dashboard &amp; Clientes para gerar criativos de clientes, ou selecione &quot;Instagram da Agência&quot; ou &quot;Modelo Landing Page&quot; acima.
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
            Estúdio Criativo Pro (Flux · OpenAI · Imagen)
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Direção de arte com câmera, lente, iluminação, Instagram da Agência e modelos de Landing Page em 1 clique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {renderModeTabs()}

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
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Art Direction Engine + Post-Production */}
        <div className="space-y-5 lg:col-span-6">
          {/* Card 1: Fonte Fotográfica Profissional */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Camera className="h-3.5 w-3.5 text-blue-400" />
                1. Direção Fotográfica &amp; Motor de Imagem
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                {(
                  [
                    ['ai', 'Gerar IA Pro'],
                    ['stock', 'Banco HD'],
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
              <div className="space-y-3.5">
                {/* Motor & Variações */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Motor de IA (Qualidade Fotográfica)
                    </label>
                    <select
                      value={imageProvider}
                      onChange={(e) => setImageProvider(e.target.value as ImageProvider)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                    >
                      <option value="auto">Automático (Melhor Chave Conectada)</option>
                      <option value="cloudflare">Cloudflare · Flux 1 Schnell (~170/dia GRÁTIS)</option>
                      <option value="pollinations">Pollinations · Flux (Conta Grátis)</option>
                      <option value="gemini">Google · Imagen 3 (Requer Faturamento Google)</option>
                      <option value="fal">Fal.ai · Flux 1.1 Pro (Pago)</option>
                      <option value="openai">OpenAI · GPT Image 1 (Pago)</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Variações
                    </label>
                    <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                      {[1, 2, 3].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setVariationsCount(n)}
                          className={`rounded py-1 font-mono text-xs font-medium ${
                            variationsCount === n
                              ? 'bg-zinc-800 text-zinc-50'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {n}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 8 Estilos de Direção de Arte */}
                <div>
                  <label className="mb-1.5 block text-[11px] text-zinc-400">
                    Estilo Fotográfico (8 Direções de Arte)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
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
                        <p className="text-[11px] font-semibold truncate">{preset.label}</p>
                        <p className="text-[10px] text-zinc-500 truncate">{preset.hint}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Lente, Iluminação e Tom Cromático */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Iluminação
                    </label>
                    <select
                      value={lighting}
                      onChange={(e) => setLighting(e.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-[11px] text-zinc-100"
                    >
                      {LIGHTING_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Câmera &amp; Lente
                    </label>
                    <select
                      value={lens}
                      onChange={(e) => setLens(e.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-[11px] text-zinc-100"
                    >
                      {LENS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Colorimetria
                    </label>
                    <select
                      value={colorMood}
                      onChange={(e) => setColorMood(e.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-[11px] text-zinc-100"
                    >
                      {COLOR_MOODS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-[11px] text-zinc-400">
                      Cena / Prompt de Direção de Arte
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                      <input
                        type="checkbox"
                        checked={enhancePromptWithAi}
                        onChange={(e) => setEnhancePromptWithAi(e.target.checked)}
                        className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
                      />
                      Refinar prompt c/ Diretor de Arte IA
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={visualPrompt}
                    onChange={(e) => setVisualPrompt(e.target.value)}
                    placeholder="Ex: close de especialista sorrindo em ambiente minimalista de alto padrão..."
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
                  {photoLoading
                    ? 'Renderizando Fotografia Profissional...'
                    : `Gerar ${variationsCount > 1 ? `${variationsCount} Fotos` : 'Foto'} de Alto Nível por IA`}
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
                    placeholder="Buscar tema (ex: dental clinic, architect, aesthetic)"
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={handleSearchStockPhotos}
                    disabled={stockSearching}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {stockSearching ? 'Buscando...' : 'Buscar Fotos HD (Grátis)'}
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
                          {photo.source}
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
                  Suba foto real de alta qualidade (consultório, produto, especialista ou fachada)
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
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleDownloadRawPhoto}
                    className="text-[11px] text-zinc-300 hover:underline"
                  >
                    Baixar Foto Pura (.JPG)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBgPhotoDataUrl('')
                      setBgPhotoLabel('')
                    }}
                    className="text-[11px] text-zinc-500 hover:text-zinc-300"
                  >
                    Remover
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Formatos, 6 Layouts & Pós-Produção */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Peça / Entrega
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
                  Formato Meta Ads
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                  <button
                    type="button"
                    onClick={() => setFormat('feed')}
                    className={`rounded-md py-1.5 text-[11px] font-medium ${
                      format === 'feed'
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    1:1 Feed
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('portrait_4_5')}
                    className={`rounded-md py-1.5 text-[11px] font-medium ${
                      format === 'portrait_4_5'
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    4:5 Retrato
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('stories_reels')}
                    className={`rounded-md py-1.5 text-[11px] font-medium ${
                      format === 'stories_reels'
                        ? 'bg-zinc-800 text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    9:16 Reels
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

            {/* 6 Layouts Publicitários */}
            <div className="space-y-2 border-t border-zinc-800/80 pt-3">
              <span className="block text-xs font-medium text-zinc-300">
                2. Composição Publicitária (6 Layouts)
              </span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {(
                  [
                    ['editorial', 'Editorial Cinema'],
                    ['magazine', 'Revista Split'],
                    ['glass', 'Card Glass Luxo'],
                    ['minimal_top', 'Minimal Topo'],
                    ['social_proof', 'Prova Social 5★'],
                    ['clean', 'Foto Pura (Sem Texto)'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTemplate(id)}
                    className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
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

            {/* Pós-Produção & Color Grading */}
            <div className="space-y-3 border-t border-zinc-800/80 pt-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <Sliders className="h-3.5 w-3.5 text-blue-400" />
                Color Grading &amp; Enquadramento
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {COLOR_GRADINGS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => applyColorGrading(g.id)}
                    className={`rounded border px-2 py-1 text-[10px] font-medium ${
                      gradingPreset === g.id
                        ? 'border-blue-500/50 bg-blue-500/15 text-blue-300'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Zoom</span>
                    <span className="font-mono text-zinc-200">{Math.round(photoZoom * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={1.6}
                    step={0.02}
                    value={photoZoom}
                    onChange={(e) => setPhotoZoom(Number(e.target.value))}
                    className="mt-1 w-full accent-blue-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Foco X</span>
                    <span className="font-mono text-zinc-200">{photoFocalX}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={photoFocalX}
                    onChange={(e) => setPhotoFocalX(Number(e.target.value))}
                    className="mt-1 w-full accent-blue-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Foco Y</span>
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
                    <span>Degradê</span>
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
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Brilho</span>
                    <span className="font-mono text-zinc-200">{brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={75}
                    max={125}
                    step={2}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="mt-1 w-full accent-blue-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Contraste</span>
                    <span className="font-mono text-zinc-200">{contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={140}
                    step={2}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="mt-1 w-full accent-blue-500"
                  />
                </div>
              </div>
            </div>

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
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={currentCreative.subheadline}
                    onChange={(e) =>
                      setCurrentCreative({ ...currentCreative, subheadline: e.target.value })
                    }
                    placeholder="Subtítulo complementar"
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    value={trustBadge}
                    onChange={(e) => setTrustBadge(e.target.value)}
                    placeholder="Selo de prova social / oferta"
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
                  />
                </div>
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
                Incluir logo &amp; domínio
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

          {/* Copy & Roteiro */}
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

        {/* Right: High-Res Studio Canvas + Session Variations Strip */}
        <div className="flex flex-col rounded-xl border border-zinc-800/90 bg-[#111114] p-6 lg:col-span-6 space-y-4">
          <div className="flex w-full items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">
              Preview Final (
              {format === 'stories_reels'
                ? '1080×1920 Stories/Reels'
                : format === 'portrait_4_5'
                  ? '1080×1350 Feed Retrato 4:5'
                  : '1080×1080 Feed Quadrado'}
              )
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
                  : format === 'portrait_4_5'
                    ? 'max-h-[520px] w-auto'
                    : 'max-h-[480px] w-auto'
              }`}
            />
          </div>

          {/* Session Variations Strip */}
          {sessionPhotos.length > 0 && (
            <div className="space-y-2 border-t border-zinc-800/80 pt-3">
              <span className="block text-[11px] font-medium text-zinc-400">
                Variações Geradas na Sessão ({sessionPhotos.length}) — clique para alternar
              </span>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {sessionPhotos.map((item, idx) => (
                  <button
                    key={`${item.label}-${idx}`}
                    type="button"
                    onClick={() => {
                      setBgPhotoDataUrl(item.url)
                      setBgPhotoLabel(item.label)
                    }}
                    className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border transition-all ${
                      bgPhotoDataUrl === item.url
                        ? 'border-blue-500 ring-1 ring-blue-500'
                        : 'border-zinc-800 opacity-75 hover:opacity-100'
                    }`}
                    title={item.label}
                  >
                    <img
                      src={item.url}
                      alt={item.label}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
            <span>
              {bgPhotoDataUrl
                ? 'Renderizado com pós-produção não destrutiva em HD.'
                : 'Conecte OpenAI, Fal.ai (Flux Pro) ou Gemini em Conexões & .env para gerar fotos exclusivas aqui.'}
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
