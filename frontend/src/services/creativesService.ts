import { API_BASE_URL, getSupabase } from '../lib/supabase'
import type {
  Client,
  CreativeFormat,
  CreativeItem,
  CreativeType,
  PhotoGenerateResult,
  PhotoStylePreset,
  ReelsScene,
  StockPhotoSearchResult,
} from '../types/agency'

const STORAGE_KEY = 'agency_os_creatives_v2'

function readLocalCreatives(): CreativeItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CreativeItem[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalCreatives(items: CreativeItem[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}

export function buildLocalCreativeConcept(
  client: Client,
  params: {
    type: CreativeType
    format: CreativeFormat
    objective: string
    customTopic: string
  },
): Omit<CreativeItem, 'id' | 'created_at'> {
  const topic =
    params.customTopic.trim() ||
    client.niche.trim() ||
    'Atendimento Especializado'
  const promptUsed = `Cliente: ${client.name} | Nicho: ${client.niche} | Tipo: ${params.type} (${params.format}) | Objetivo: ${params.objective} | Tema: ${topic}`

  let headline = `Padrão superior em ${topic}`
  let subheadline = `${client.name} · Atendimento especializado, tecnologia e foco no seu resultado.`
  let ctaText = 'Agendar Atendimento'
  let scenes: ReelsScene[] = []
  const visualPrompt = `High-end commercial editorial photograph for ${client.niche || 'modern business'} highlighting ${topic}, studio rim lighting, shallow depth of field, clean lower negative space, zero text`

  if (params.type === 'video') {
    headline = `3 motivos para não adiar seu atendimento de ${topic.toLowerCase()}`
    subheadline = `Conheça o padrão ${client.name} e agende pelo WhatsApp.`
    ctaText = 'Chamar no WhatsApp ↓'
    scenes = [
      {
        time_range: '00s - 03s (Gancho Visual)',
        visual:
          'Entrada dinâmica mostrando o ambiente/especialista da empresa com legenda rápida centralizada.',
        narration: `Se você está procurando ${topic.toLowerCase()} com segurança e resultado real, preste atenção nos próximos 10 segundos.`,
        on_screen_text: `Procurando ${topic}?`,
      },
      {
        time_range: '03s - 10s (Autoridade & Prova)',
        visual:
          'Cortes rápidos mostrando os diferenciais do serviço e bastidores do atendimento.',
        narration: `Aqui na ${client.name}, nós combinamos diagnóstico preciso e acompanhamento completo para você ter tranquilidade do início ao fim.`,
        on_screen_text: `Diferencial ${client.name}`,
      },
      {
        time_range: '10s - 15s (Chamada para Ação)',
        visual:
          'Cartela final nas cores do Brand Kit do cliente com botão de WhatsApp em destaque.',
        narration:
          'Toque no botão abaixo agora mesmo e fale direto com a nossa equipe pelo WhatsApp.',
        on_screen_text: 'Agende pelo WhatsApp ↓',
      },
    ]
  }

  const cleanTag = (client.niche || 'negociolocal')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  const clientTag = client.name.toLowerCase().replace(/[^a-z0-9]/g, '')

  const caption =
    `${headline}.\n\n` +
    `Na ${client.name}, cada detalhe é pensado para entregar a melhor experiência em ${client.niche.toLowerCase() || 'nosso segmento'}.\n\n` +
    `👉 ${ctaText} clicando no link da bio ou no botão abaixo.`

  return {
    client_id: client.id,
    type: params.type,
    format: params.format,
    headline,
    subheadline,
    cta_text: ctaText,
    caption,
    hashtags: [`#${cleanTag}`, `#${clientTag}`, '#atendimentopremium'],
    reels_scenes: scenes,
    prompt_used: promptUsed,
    visual_prompt: visualPrompt,
    asset_url: '',
    status: 'aprovado',
  }
}

export const creativesService = {
  async listByClient(clientId: string): Promise<CreativeItem[]> {
    return readLocalCreatives().filter((c) => c.client_id === clientId)
  },

  async generateAndSave(
    client: Client,
    params: {
      type: CreativeType
      format: CreativeFormat
      objective: string
      customTopic: string
    },
  ): Promise<CreativeItem> {
    let draft = buildLocalCreativeConcept(client, params)

    try {
      const response = await fetch(`${API_BASE_URL}/api/creatives/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: client.name,
          niche: client.niche,
          tone_of_voice: client.tone_of_voice,
          primary_color: client.brand_colors.primary,
          secondary_color: client.brand_colors.secondary,
          accent_color: client.brand_colors.accent,
          type: params.type,
          format: params.format,
          objective: params.objective,
          custom_topic: params.customTopic,
        }),
        signal: AbortSignal.timeout(12000),
      })

      if (response.ok) {
        const data = (await response.json()) as {
          headline: string
          subheadline: string
          cta_text: string
          caption: string
          hashtags: string[]
          prompt_used: string
          visual_prompt?: string
          reels_scenes: ReelsScene[]
        }
        draft = {
          ...draft,
          headline: data.headline,
          subheadline: data.subheadline,
          cta_text: data.cta_text,
          caption: data.caption,
          hashtags: data.hashtags,
          prompt_used: data.prompt_used,
          visual_prompt: data.visual_prompt || draft.visual_prompt,
          reels_scenes: data.reels_scenes ?? [],
        }
      }
    } catch {
      // Fallback local imediato
    }

    const created: CreativeItem = {
      ...draft,
      id: `cr-${crypto.randomUUID().slice(0, 8)}`,
      created_at: new Date().toISOString(),
    }

    const supabase = getSupabase()
    if (supabase) {
      await supabase.from('creatives').insert([
        {
          client_id: client.id,
          type: created.type,
          format: created.format,
          prompt_used: created.prompt_used,
          asset_url: created.asset_url,
          status: created.status,
        },
      ])
    }

    const all = readLocalCreatives()
    writeLocalCreatives([created, ...all])
    return created
  },

  async generatePhoto(params: {
    client_name: string
    niche: string
    topic: string
    visual_prompt: string
    primary_color: string
    provider: 'auto' | 'gemini' | 'openai' | 'fal'
    style_preset: PhotoStylePreset
    lighting: string
    lens: string
    color_mood: string
    format: CreativeFormat
    variations: number
    enhance_with_ai: boolean
  }): Promise<PhotoGenerateResult> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/creatives/generate-photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(90000),
      })
      if (!response.ok) {
        return {
          configured: false,
          provider: '',
          data_url: '',
          images: [],
          prompt_used: params.visual_prompt,
          error: `Erro HTTP ${response.status} ao gerar foto.`,
        }
      }
      return (await response.json()) as PhotoGenerateResult
    } catch {
      return {
        configured: false,
        provider: '',
        data_url: '',
        images: [],
        prompt_used: params.visual_prompt,
        error: 'Backend Python offline. Inicie o aplicativo ou servidor backend para gerar fotos por IA.',
      }
    }
  },

  async searchStockPhotos(
    query: string,
    orientation: 'square' | 'portrait',
  ): Promise<StockPhotoSearchResult> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/creatives/stock-photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, orientation }),
        signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      return (await response.json()) as StockPhotoSearchResult
    } catch {
      return {
        source: 'offline',
        query,
        photos: [],
        needs_key: true,
        error: 'Não foi possível conectar ao banco de fotos. Verifique sua conexão ou envie uma foto do computador.',
      }
    }
  },

  async proxyImageAsDataUrl(url: string): Promise<string> {
    if (!url || url.startsWith('data:')) return url
    const response = await fetch(`${API_BASE_URL}/api/creatives/proxy-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) {
      throw new Error('Não foi possível baixar a imagem selecionada.')
    }
    const data = (await response.json()) as { data_url: string }
    return data.data_url
  },
}
