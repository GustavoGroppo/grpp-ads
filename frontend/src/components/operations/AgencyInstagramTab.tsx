import {
  Camera,
  Check,
  Copy,
  Download,
  Film,
  Layers,
  Share2,
  Sparkles,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { creativesService } from '../../services/creativesService'
import type { Client, ImageProvider } from '../../types/agency'

interface AgencyInstagramTabProps {
  clients: Client[]
}

type AgencyPostCategory =
  | 'carousel_errors'
  | 'case_before_after'
  | 'reels_hook'
  | 'gbp_checklist'
  | 'authority_solo'
  | 'direct_offer'

interface AgencySlide {
  slideNumber: number
  tag: string
  headline: string
  body: string
}

interface GeneratedAgencyPost {
  category: AgencyPostCategory
  format: 'portrait_4_5' | 'feed' | 'reels_script'
  slides: AgencySlide[]
  reelsScript: Array<{ time: string; action: string; speech: string }>
  caption: string
  ctaDirect: string
  hashtags: string[]
  imagePrompt: string
}

const POST_CATEGORIES: Array<{
  id: AgencyPostCategory
  label: string
  desc: string
  defaultFormat: 'portrait_4_5' | 'feed' | 'reels_script'
}> = [
  {
    id: 'carousel_errors',
    label: 'Carrossel 5 Slides (Erros)',
    desc: 'Educa o empresário local e gera salvamentos + Directs',
    defaultFormat: 'portrait_4_5',
  },
  {
    id: 'case_before_after',
    label: 'Antes vs Depois (LP)',
    desc: 'Mostra transformação de site amador em página que vende',
    defaultFormat: 'portrait_4_5',
  },
  {
    id: 'reels_hook',
    label: 'Roteiro de Reels Viral',
    desc: 'Gancho 3s + Prova + CTA para Direct sem enrolação',
    defaultFormat: 'reels_script',
  },
  {
    id: 'gbp_checklist',
    label: 'Checklist Google Maps',
    desc: 'Conteúdo prático p/ negócios locais salvarem e compartilharem',
    defaultFormat: 'portrait_4_5',
  },
  {
    id: 'authority_solo',
    label: 'Autoridade & Estratégia',
    desc: 'Posicionamento profissional de tráfego + conversão',
    defaultFormat: 'feed',
  },
  {
    id: 'direct_offer',
    label: 'Oferta Análise Gratuita',
    desc: 'Chamada direta para empresas mandarem Direct agora',
    defaultFormat: 'portrait_4_5',
  },
]

function buildAgencyPostContent(params: {
  category: AgencyPostCategory
  agencyName: string
  igHandle: string
  targetNiche: string
  caseClient?: Client | null
}): GeneratedAgencyPost {
  const niche = params.targetNiche.trim() || 'negócios locais'
  const handle = params.igHandle.trim() || '@suaagencia'
  const caseName = params.caseClient?.name || 'um cliente local'

  if (params.category === 'carousel_errors') {
    return {
      category: 'carousel_errors',
      format: 'portrait_4_5',
      slides: [
        {
          slideNumber: 1,
          tag: 'CAPA · ARRASTA PRO LADO →',
          headline: `5 erros que fazem seu ${niche} perder clientes no Google todos os dias`,
          body: 'Se você anuncia ou tem site mas o WhatsApp não toca, o problema quase nunca é falta de demanda.',
        },
        {
          slideNumber: 2,
          tag: 'ERRO 01 · VELOCIDADE & CELULAR',
          headline: 'Site lento no 4G espanta 60% dos interessados',
          body: 'Mais de 82% das buscas locais acontecem pelo celular. Se a página demora mais de 3 segundos, o cliente volta e clica no concorrente.',
        },
        {
          slideNumber: 3,
          tag: 'ERRO 02 · LINK DA BIO OU WHATSAPP ESCONDIDO',
          headline: 'Fazer o cliente procurar onde falar com você',
          body: 'Uma Landing Page estratégica coloca oferta clara + botão de WhatsApp flutuante logo nos primeiros segundos de tela.',
        },
        {
          slideNumber: 4,
          tag: 'ERRO 03 · SEM RASTREAMENTO (GA4 & PIXEL)',
          headline: 'Anunciar no escuro sem saber o Custo por Lead',
          body: 'Sem Google Tag, GA4 e Pixel instalados na página, o algoritmo não aprende quem realmente chama no WhatsApp.',
        },
        {
          slideNumber: 5,
          tag: 'COMO RESOLVER AGORA',
          headline: `Quer um diagnóstico rápido do seu ${niche}?`,
          body: `Me manda "SITE" no Direct (${handle}) que gravo uma análise de 2 minutos mostrando onde estão vazando contatos.`,
        },
      ],
      reelsScript: [],
      ctaDirect: 'Comente "ANALISE" ou mande "SITE" no Direct',
      caption:
        `A maioria dos donos de ${niche} acha que precisa gastar mais em anúncios para vender mais.\n\n` +
        `Na prática, quando ajustamos 3 pilares simples — Página rápida com WhatsApp na dobra, Google Meu Negócio completo e palavras certas no Google Ads — o número de orçamentos dobra com a mesma verba.\n\n` +
        `👉 Salve este carrossel para revisar sua empresa hoje e me mande "SITE" no Direct (${handle}) se quiser que eu analise a sua presença digital gratuitamente.`,
      hashtags: [
        '#marketingdigital',
        '#googleads',
        '#landingpage',
        '#trafegopago',
        '#negocioslocais',
        '#googlemeunegocio',
      ],
      imagePrompt:
        'Clean dark minimalist modern design workspace laptop showing analytics dashboard glow, studio moody lighting, deep navy and cobalt blue accents, editorial photography, no text',
    }
  }

  if (params.category === 'case_before_after') {
    return {
      category: 'case_before_after',
      format: 'portrait_4_5',
      slides: [
        {
          slideNumber: 1,
          tag: 'ESTUDO DE CASO · ANTES & DEPOIS',
          headline: `Como transformamos a presença digital de ${caseName} para gerar leads diários`,
          body: `Estrutura completa para ${niche}: Site CRO + WhatsApp Rastreável + Google Ads.`,
        },
        {
          slideNumber: 2,
          tag: 'ANTES · O QUE TRAVAVA AS VENDAS',
          headline: 'Sem página focada e sem medição de contatos',
          body: 'Visitantes caíam em links genéricos, sem prova social visível e sem Google Tag / Pixel medindo quantas pessoas clicavam no WhatsApp.',
        },
        {
          slideNumber: 3,
          tag: 'DEPOIS · O NOVO ECOSSISTEMA',
          headline: 'Landing Page 2s Mobile + Domínio Próprio + Tags 10/10',
          body: 'Copy direta para a dor do cliente, avaliações 5 estrelas destacadas, botão flutuante inteligente e anúncios na Rede de Pesquisa.',
        },
        {
          slideNumber: 4,
          tag: 'SEU NEGÓCIO PODE SER O PRÓXIMO',
          headline: 'Construímos toda a estrutura em até 3 semanas',
          body: `Chame no Direct (${handle}) com o nome da sua empresa para ver exemplos reais de sites ativos.`,
        },
      ],
      reelsScript: [],
      ctaDirect: 'Mande "PROJETO" no Direct para ver sites ativos',
      caption:
        `Visual bonito sem estratégia vira cartão de visita parado.\n\n` +
        `Nesse projeto para ${caseName} (${niche}), conectamos:\n` +
        `✅ Landing Page rápida no celular (abertura < 2s)\n` +
        `✅ Domínio e infraestrutura Hostinger no nome do cliente\n` +
        `✅ Rastreamento GA4 + Meta Pixel + Conversão de WhatsApp\n` +
        `✅ Campanhas de pesquisa para clientes prontos para fechar.\n\n` +
        `📩 Quer ver como ficaria uma página profissional para a sua empresa? Me mande "PROJETO" no Direct.`,
      hashtags: [
        '#landingpage',
        '#webdesign',
        '#cro',
        '#googleads',
        '#clienteslocais',
        '#estrategiadigital',
      ],
      imagePrompt:
        'Modern luxury minimalist office desk with sleek monitor displaying clean dark UI website layout, soft blue rim lighting, architectural concrete background, photorealistic, no text',
    }
  }

  if (params.category === 'reels_hook') {
    return {
      category: 'reels_hook',
      format: 'reels_script',
      slides: [
        {
          slideNumber: 1,
          tag: 'CAPA REELS · 9:16',
          headline: `Pare de mandar cliques do Google para um Instagram ou site lento (${niche})`,
          body: 'Roteiro pronto de 30s para captar clientes locais pelo Direct.',
        },
      ],
      reelsScript: [
        {
          time: '00s - 03s (GANCHO)',
          action: 'Olhe firme pra câmera ou mostre a tela do celular abrindo um site pesado vs uma Landing Page instantânea.',
          speech: `"Se você tem ${niche} e já tentou impulsionar post mas só recebeu curioso perguntando preço, olha o motivo aqui."`,
        },
        {
          time: '03s - 15s (PROBLEMA + PROVA)',
          action: 'Mostre 3 tópicos na tela: Google Pesquisa -> Página Rápida -> WhatsApp.',
          speech:
            '"No Instagram a pessoa tá distraída. No Google Ads, quem digita o nome do seu serviço JÁ QUER COMPRAR hoje. Mas quando ela clica e cai num site lento ou sem botão direto pro WhatsApp, você paga pelo clique e perde o cliente."',
        },
        {
          time: '15s - 25s (SOLUÇÃO)',
          action: 'Mostre exemplo de site feito por você no navegador (portfólio real).',
          speech:
            `"Aqui na ${params.agencyName}, a gente constrói a página profissional no seu domínio, instala o rastreamento e coloca sua empresa no topo do Google da sua cidade."`,
        },
        {
          time: '25s - 32s (CTA DIRECT)',
          action: 'Aponte pra legenda / dedo na tela escrevendo "SITE".',
          speech:
            `"Quer que eu dê uma olhada gratuita no seu site e no seu Google Maps hoje? Me manda 'SITE' no Direct agora."`,
        },
      ],
      ctaDirect: 'Escreva "SITE" nos comentários ou Direct',
      caption:
        `Roteiro direto ao ponto: por que Google Ads + Landing Page certa muda o jogo de qualquer ${niche}.\n\n` +
        `Quem está no Google já tem intenção de compra — você só precisa da página certa para converter esse clique em conversa no WhatsApp.\n\n` +
        `👇 Mande "SITE" no Direct (${handle}) para receber uma avaliação gratuita da sua presença no Google.`,
      hashtags: [
        '#reelsnegocios',
        '#trafegopago',
        '#googleads',
        '#vendaswhatsapp',
        '#marketinglocal',
      ],
      imagePrompt:
        'Filmmaker smartphone gimbal minimalist creator setup in dark clean studio lighting, shallow depth of field, commercial blue tones, no text',
    }
  }

  if (params.category === 'gbp_checklist') {
    return {
      category: 'gbp_checklist',
      format: 'portrait_4_5',
      slides: [
        {
          slideNumber: 1,
          tag: 'CHECKLIST PRÁTICO · GOOGLE MAPS',
          headline: `Checklist: seu ${niche} aparece no Top 3 do Google Maps da sua cidade?`,
          body: 'Confira esses 4 pontos simples que trazem ligações e rotas sem pagar por clique.',
        },
        {
          slideNumber: 2,
          tag: 'PASSO 01 & 02',
          headline: 'Categorias corretas + Link direto para Landing Page com WhatsApp',
          body: 'Muitas empresas perdem posição por usar categoria genérica ou deixar o perfil sem site profissional conectado.',
        },
        {
          slideNumber: 3,
          tag: 'PASSO 03 & 04',
          headline: 'Fotos reais recentes + Meta constante de avaliações 5 estrelas',
          body: 'Perfis atualizados semanalmente e com resposta às avaliações recebem até 2,7x mais confiança e pedidos de rota.',
        },
        {
          slideNumber: 4,
          tag: 'BÔNUS EXCLUSIVO',
          headline: 'Quer nosso Checklist Completo + QR Code de Avaliações?',
          body: `Me mande "MAPA" no Direct (${handle}) e receba gratuitamente.`,
        },
      ],
      reelsScript: [],
      ctaDirect: 'Comente ou mande "MAPA" no Direct',
      caption:
        `Você sabia que muita gente pesquisa "[seu serviço] perto de mim" todo dia na sua cidade?\n\n` +
        `Estar mal configurado no Google Meu Negócio significa entregar esses clientes de graça para o concorrente do lado.\n\n` +
        `📌 Salve este post e confira os 4 itens hoje mesmo. Quer uma auditoria rápida do seu perfil e do seu site? Mande "MAPA" no Direct.`,
      hashtags: [
        '#googlemeunegocio',
        '#seolocal',
        '#googlemaps',
        '#empresaslocais',
        '#marketingestrategico',
      ],
      imagePrompt:
        'Minimalist sleek smartphone held in hand displaying modern clean map and local storefront mood lighting, blurred urban bokeh background, no text',
    }
  }

  if (params.category === 'authority_solo') {
    return {
      category: 'authority_solo',
      format: 'feed',
      slides: [
        {
          slideNumber: 1,
          tag: `${params.agencyName.toUpperCase()} · POSICIONAMENTO`,
          headline: 'Não vendemos cliques. Estruturamos máquinas previsíveis de leads no WhatsApp.',
          body: `Landing Pages rápidas + Google Ads 10/10 + Dados reais em GA4 para ${niche}.`,
        },
      ],
      reelsScript: [],
      ctaDirect: 'Link da bio ou Direct para consultoria de diagnóstico',
      caption:
        `Qualquer pessoa aperta o botão de "Impulsionar". Poucas empresas estruturam o caminho completo que transforma um estranho em cliente pagante:\n\n` +
        `1️⃣ Anúncio exibido para quem já tem intenção de compra no Google\n` +
        `2️⃣ Página ultrarrápida desenhada para passar confiança e levar ao WhatsApp\n` +
        `3️⃣ Rastreamento real (GA4 + Pixel) + Relatório transparente que você entende de verdade.\n\n` +
        `Se você quer profissionalizar a captação da sua empresa em ${niche}, me chame no Direct (${handle}).`,
      hashtags: [
        '#gestaodetrafego',
        '#landingpages',
        '#consultoriadigital',
        '#marketingdeperformance',
      ],
      imagePrompt:
        'Abstract architectural dark charcoal and emerald glass light geometric composition, luxury modern tech agency aesthetic, moody lighting, no text',
    }
  }

  // direct_offer
  return {
    category: 'direct_offer',
    format: 'portrait_4_5',
    slides: [
      {
        slideNumber: 1,
        tag: 'VAGAS LIMITADAS · DIAGNÓSTICO GRATUITO',
        headline: `Empresário(a) de ${niche}: quer ver como seria o novo site profissional da sua empresa?`,
        body: 'Analisamos seu site atual (ou falta dele) + presença no Google e mostramos um plano claro passo a passo.',
      },
      {
        slideNumber: 2,
        tag: 'O QUE VOCÊ RECEBE NA ANÁLISE',
        headline: 'Pontos de melhoria + Portfólio real + Projeto sem compromisso',
        body: `Mande "DIAGNOSTICO" no Direct para ${handle} com o nome da sua empresa e cidade.`,
      },
    ],
    reelsScript: [],
    ctaDirect: 'Envie "DIAGNOSTICO" no Direct agora',
    caption:
      `Abrimos 3 horários essa semana para fazer um Raio-X gratuito de presença digital para empresas de ${niche}.\n\n` +
      `Vou verificar velocidade mobile, botão de WhatsApp, Google Analytics/Pixel, ficha no Google Maps e mostrar sites reais que já criamos para você comparar.\n\n` +
      `📩 Envie "DIAGNOSTICO" agora no Direct (${handle}) que já te respondo hoje.`,
    hashtags: [
      '#criacaodesites',
      '#landingpage',
      '#trafegopago',
      '#negociolocal',
      '#vendermais',
    ],
    imagePrompt:
      'High-end modern minimal glass tablet resting on dark walnut desk with soft warm ambient studio light, luxury agency editorial photography, no text',
  }
}

export function AgencyInstagramTab({ clients }: AgencyInstagramTabProps) {
  const [agencyName, setAgencyName] = useState('Agency OS')
  const [igHandle, setIgHandle] = useState('@suaagencia')
  const [primaryColor, setPrimaryColor] = useState('#3b82f6')
  const [category, setCategory] = useState<AgencyPostCategory>('carousel_errors')
  const [targetNiche, setTargetNiche] = useState('Clínicas & Negócios Locais')
  const [selectedCaseId, setSelectedCaseId] = useState<string>('')
  const [activeSlideIdx, setActiveSlideIdx] = useState(0)

  // Foto IA de fundo opcional
  const [imageProvider, setImageProvider] = useState<ImageProvider>('auto')
  const [bgPhotoUrl, setBgPhotoUrl] = useState('')
  const [photoLoading, setPhotoLoading] = useState(false)
  const [photoNote, setPhotoNote] = useState('')
  const [copiedCaption, setCopiedCaption] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const caseClient = useMemo(
    () => clients.find((c) => c.id === selectedCaseId) ?? null,
    [clients, selectedCaseId],
  )

  const post = useMemo(
    () =>
      buildAgencyPostContent({
        category,
        agencyName,
        igHandle,
        targetNiche,
        caseClient,
      }),
    [category, agencyName, igHandle, targetNiche, caseClient],
  )

  const safeSlideIdx = Math.min(activeSlideIdx, Math.max(0, post.slides.length - 1))
  const currentSlide = post.slides[safeSlideIdx] || post.slides[0]

  // Renderiza Canvas 1080x1350 (4:5) ou 1080x1080 para o Instagram da Agência
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !currentSlide) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let cancelled = false

    async function drawAgencyArt() {
      if (!canvas || !ctx || !currentSlide) return
      const width = 1080
      const height = post.format === 'feed' ? 1080 : 1350
      canvas.width = width
      canvas.height = height

      // Background Dark Luxo + Accent Radial
      ctx.fillStyle = '#09090d'
      ctx.fillRect(0, 0, width, height)

      if (bgPhotoUrl) {
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image()
            el.crossOrigin = 'anonymous'
            el.onload = () => resolve(el)
            el.onerror = reject
            el.src = bgPhotoUrl
          })
          if (!cancelled) {
            const scale = Math.max(width / img.width, height / img.height)
            const dw = img.width * scale
            const dh = img.height * scale
            ctx.save()
            ctx.globalAlpha = 0.42
            ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh)
            ctx.restore()
          }
        } catch {
          // fallback gradient
        }
      }

      if (cancelled) return

      const rad = ctx.createRadialGradient(width * 0.85, height * 0.12, 40, width * 0.85, height * 0.12, 720)
      rad.addColorStop(0, `${primaryColor}55`)
      rad.addColorStop(1, 'rgba(9,9,13,0)')
      ctx.fillStyle = rad
      ctx.fillRect(0, 0, width, height)

      const scrim = ctx.createLinearGradient(0, 0, 0, height)
      scrim.addColorStop(0, 'rgba(9,9,13,0.45)')
      scrim.addColorStop(0.55, 'rgba(9,9,13,0.72)')
      scrim.addColorStop(1, 'rgba(9,9,13,0.95)')
      ctx.fillStyle = scrim
      ctx.fillRect(0, 0, width, height)

      // Border frame sutil
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(42, 42, width - 84, height - 84, 30)
      ctx.stroke()

      // Top Header pill: Agência + Slide Counter
      const padX = 86
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      ctx.beginPath()
      ctx.roundRect(padX, 86, 360, 48, 24)
      ctx.fill()
      ctx.fillStyle = primaryColor
      ctx.beginPath()
      ctx.arc(padX + 26, 110, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#f4f4f5'
      ctx.font = '700 20px "Plus Jakarta Sans", Inter, sans-serif'
      ctx.fillText(agencyName.toUpperCase().slice(0, 22), padX + 48, 117)

      if (post.slides.length > 1) {
        const counterTxt = `${safeSlideIdx + 1} / ${post.slides.length}`
        ctx.fillStyle = '#a1a1aa'
        ctx.font = '600 22px monospace'
        ctx.textAlign = 'right'
        ctx.fillText(counterTxt, width - padX, 118)
        ctx.textAlign = 'left'
      }

      // Tag chip above headline
      ctx.fillStyle = primaryColor
      ctx.font = '700 20px "Plus Jakarta Sans", Inter, sans-serif'
      ctx.fillText(currentSlide.tag.toUpperCase(), padX, height * 0.34)

      // Word wrap helper
      const drawWrapped = (
        text: string,
        x: number,
        startY: number,
        maxWidth: number,
        lineHeight: number,
        font: string,
        color: string,
      ) => {
        ctx.font = font
        ctx.fillStyle = color
        const words = text.split(' ')
        let line = ''
        let y = startY
        for (const w of words) {
          const test = line ? `${line} ${w}` : w
          if (ctx.measureText(test).width > maxWidth && line) {
            ctx.fillText(line, x, y)
            line = w
            y += lineHeight
          } else {
            line = test
          }
        }
        if (line) {
          ctx.fillText(line, x, y)
          y += lineHeight
        }
        return y
      }

      const afterHeadlineY = drawWrapped(
        currentSlide.headline,
        padX,
        height * 0.41,
        width - padX * 2,
        66,
        '800 54px "Plus Jakarta Sans", Inter, sans-serif',
        '#fafafa',
      )

      drawWrapped(
        currentSlide.body,
        padX,
        afterHeadlineY + 26,
        width - padX * 2,
        42,
        '500 29px "Plus Jakarta Sans", Inter, sans-serif',
        '#d4d4d8',
      )

      // Footer bar: Handle + CTA pill
      const footerY = height - 135
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.beginPath()
      ctx.roundRect(padX, footerY - 34, width - padX * 2, 64, 16)
      ctx.fill()

      ctx.fillStyle = '#a1a1aa'
      ctx.font = '600 22px "Plus Jakarta Sans", Inter, sans-serif'
      ctx.fillText(igHandle, padX + 24, footerY + 6)

      ctx.fillStyle = primaryColor
      ctx.font = '700 21px "Plus Jakarta Sans", Inter, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(
        safeSlideIdx < post.slides.length - 1 ? 'Arraste pro lado →' : 'Me chama no Direct ↗',
        width - padX - 24,
        footerY + 6,
      )
      ctx.textAlign = 'left'
    }

    drawAgencyArt()
    return () => {
      cancelled = true
    }
  }, [currentSlide, post.format, post.slides.length, safeSlideIdx, agencyName, igHandle, primaryColor, bgPhotoUrl])

  const handleGenerateBgPhoto = async () => {
    setPhotoLoading(true)
    setPhotoNote('')
    try {
      const res = await creativesService.generatePhoto({
        client_name: agencyName,
        niche: `Agência Digital · ${targetNiche}`,
        topic: currentSlide?.headline || targetNiche,
        visual_prompt: post.imagePrompt,
        primary_color: primaryColor,
        provider: imageProvider,
        style_preset: 'tech',
        lighting: 'Rim Light Neon Marca',
        lens: '35mm Editorial Ambiente',
        color_mood: 'Paleta Elegante da Marca',
        format: post.format === 'feed' ? 'feed' : 'portrait_4_5',
        variations: 1,
        enhance_with_ai: true,
      })
      if (res.data_url) {
        setBgPhotoUrl(res.data_url)
        setPhotoNote(`Fundo gerado com ${res.provider}!`)
      } else {
        setPhotoNote(res.error || 'Nenhuma chave de IA de imagem conectada; usando design minimalista nativo.')
      }
    } finally {
      setPhotoLoading(false)
    }
  }

  const handleDownloadSlidePng = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const url = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = url
    link.download = `agencia-ig-${category}-slide-${safeSlideIdx + 1}.png`
    link.click()
  }

  const handleCopyCaption = async () => {
    const full = `${post.caption}\n\n${post.hashtags.join(' ')}`
    await navigator.clipboard.writeText(full)
    setCopiedCaption(true)
    setTimeout(() => setCopiedCaption(false), 2000)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Agency IG Post Generator Config */}
      <div className="space-y-5 lg:col-span-6">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-pink-300">
              <Share2 className="h-4 w-4 text-pink-400" />
              Gerador de Conteúdo para Atrair Clientes no Instagram da Agência
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Nome da Agência</label>
              <input
                type="text"
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">@ do Instagram</label>
              <input
                type="text"
                value={igHandle}
                onChange={(e) => setIgHandle(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Cor da Marca</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-8 w-12 cursor-pointer rounded border border-zinc-700 bg-zinc-900"
                />
                <span className="font-mono text-xs text-zinc-300">{primaryColor}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Para qual nicho você quer vender neste post?
              </label>
              <input
                type="text"
                value={targetNiche}
                onChange={(e) => setTargetNiche(e.target.value)}
                placeholder="ex: Clínicas Odontológicas, Advocacia, Negócios Locais"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Puxar Cliente Real como Case (opcional)
              </label>
              <select
                value={selectedCaseId}
                onChange={(e) => setSelectedCaseId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              >
                <option value="">Exemplo genérico do nicho</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.niche})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 6 Formatos Prontos para Agência */}
          <div className="space-y-2">
            <label className="block text-[11px] font-medium text-zinc-400">
              Escolha o Formato Estratégico (Atrai Leads no Direct):
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {POST_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id)
                    setActiveSlideIdx(0)
                  }}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${
                    category === cat.id
                      ? 'border-pink-500/50 bg-pink-500/10'
                      : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                  }`}
                >
                  <p className="text-xs font-semibold text-zinc-100">{cat.label}</p>
                  <p className="mt-0.5 text-[10px] text-zinc-400">{cat.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Foto de Fundo IA opcional */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="flex items-center gap-2">
              <Camera className="h-3.5 w-3.5 text-blue-400" />
              <select
                value={imageProvider}
                onChange={(e) => setImageProvider(e.target.value as ImageProvider)}
                className="rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200"
              >
                <option value="auto">Fundo IA Automático</option>
                <option value="cloudflare">Cloudflare Flux (Grátis)</option>
                <option value="pollinations">Pollinations Flux</option>
                <option value="openai">OpenAI GPT Image</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              {bgPhotoUrl && (
                <button
                  type="button"
                  onClick={() => setBgPhotoUrl('')}
                  className="text-[11px] text-zinc-400 hover:text-zinc-200"
                >
                  Remover Foto
                </button>
              )}
              <button
                type="button"
                disabled={photoLoading}
                onClick={handleGenerateBgPhoto}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                {photoLoading ? 'Gerando Foto...' : 'Gerar Foto de Fundo IA'}
              </button>
            </div>
          </div>
          {photoNote && <p className="text-[11px] text-zinc-400">{photoNote}</p>}
        </div>

        {/* Copy + Roteiro + Legenda */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
          {post.reelsScript.length > 0 && (
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Film className="h-3.5 w-3.5" />
                Roteiro Gravável de Reels (30 segundos)
              </span>
              <div className="space-y-2">
                {post.reelsScript.map((scene) => (
                  <div
                    key={scene.time}
                    className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs space-y-1"
                  >
                    <span className="font-mono text-[10px] font-semibold text-amber-400">
                      {scene.time}
                    </span>
                    <p className="text-zinc-400 text-[11px]">Cena: {scene.action}</p>
                    <p className="text-zinc-100 font-medium">Fala: {scene.speech}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Legenda Pronta + Hashtags (CTA Direct)
              </span>
              <button
                type="button"
                onClick={handleCopyCaption}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
              >
                {copiedCaption ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copiada!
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
              {post.caption}
              {'\n\n'}
              <span className="text-blue-400">{post.hashtags.join(' ')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Carousel Slide Switcher & High-Res PNG Export */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-6 lg:col-span-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
            <Layers className="h-3.5 w-3.5 text-pink-400" />
            Arte Pronta p/ Postar ({post.format === 'feed' ? '1080×1080' : '1080×1350 4:5'})
          </div>
          <button
            type="button"
            onClick={handleDownloadSlidePng}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar Slide {safeSlideIdx + 1} (.PNG)
          </button>
        </div>

        {post.slides.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {post.slides.map((sl, idx) => (
              <button
                key={sl.slideNumber}
                type="button"
                onClick={() => setActiveSlideIdx(idx)}
                className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  safeSlideIdx === idx
                    ? 'border-pink-500 bg-pink-500/20 text-pink-200'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Slide {sl.slideNumber}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-center rounded-xl border border-zinc-800 bg-[#09090b] p-4">
          <canvas
            ref={canvasRef}
            className="max-h-[540px] w-auto rounded-lg border border-zinc-800 shadow-2xl"
          />
        </div>
      </div>
    </div>
  )
}
