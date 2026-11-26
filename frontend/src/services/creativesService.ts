import { API_BASE_URL, isSupabaseConfigured, supabase } from '../lib/supabase'
import type {
  Client,
  CreativeFormat,
  CreativeItem,
  CreativeType,
  ReelsScene,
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

  let headline = `Excelência em ${topic} com agendamento imediato`
  let subheadline = `${client.name} · Tecnologia, precisão e atendimento próximo.`
  let ctaText = 'Chamar no WhatsApp Agora'
  let scenes: ReelsScene[] = []

  if (params.type === 'video') {
    headline = `3 motivos para não adiar seu atendimento de ${topic.toLowerCase()}`
    subheadline = `Conheça o padrão ${client.name} e agende pelo WhatsApp.`
    ctaText = 'Toque em Saiba Mais ↓'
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
        signal: AbortSignal.timeout(8000),
      })

      if (response.ok) {
        const data = (await response.json()) as {
          headline: string
          subheadline: string
          cta_text: string
          caption: string
          hashtags: string[]
          prompt_used: string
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

    if (isSupabaseConfigured && supabase) {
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
}
