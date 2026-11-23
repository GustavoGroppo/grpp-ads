import { INITIAL_MOCK_PROSPECTS } from '../data/mockData'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Client, ClientInput, Prospect, ProspectInput, ProspectStage } from '../types/agency'
import { clientsService } from './clientsService'

const STORAGE_KEY = 'agency_os_prospects_v1'

function readLocalProspects(): Prospect[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_MOCK_PROSPECTS))
      return INITIAL_MOCK_PROSPECTS
    }
    const parsed = JSON.parse(raw) as Prospect[]
    return Array.isArray(parsed) ? parsed : INITIAL_MOCK_PROSPECTS
  } catch {
    return INITIAL_MOCK_PROSPECTS
  }
}

function writeLocalProspects(prospects: Prospect[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prospects))
}

function normalizeProspectRow(row: Record<string, unknown>): Prospect {
  return {
    id: String(row.id),
    company_name: String(row.company_name ?? ''),
    niche: String(row.niche ?? ''),
    city: String(row.city ?? ''),
    phone: String(row.phone ?? ''),
    website_url: String(row.website_url ?? ''),
    google_rating: row.google_rating !== null && row.google_rating !== undefined
      ? Number(row.google_rating)
      : null,
    reviews_count: Number(row.reviews_count ?? 0),
    stage: (row.stage as ProspectStage) ?? 'novo',
    audit_notes: String(row.audit_notes ?? ''),
    converted_client_id: row.converted_client_id ? String(row.converted_client_id) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
  }
}

export const prospectsService = {
  async list(): Promise<Prospect[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('prospects')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []).map((row) => normalizeProspectRow(row as Record<string, unknown>))
    }
    return readLocalProspects()
  },

  async create(input: ProspectInput): Promise<Prospect> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('prospects')
        .insert([input])
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      return normalizeProspectRow(data as Record<string, unknown>)
    }

    const prospects = readLocalProspects()
    const created: Prospect = {
      ...input,
      id: `pros-${crypto.randomUUID().slice(0, 8)}`,
      converted_client_id: null,
      created_at: new Date().toISOString(),
    }
    writeLocalProspects([created, ...prospects])
    return created
  },

  async update(
    id: string,
    patch: Partial<ProspectInput> & { converted_client_id?: string | null },
  ): Promise<Prospect> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('prospects')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      return normalizeProspectRow(data as Record<string, unknown>)
    }

    const prospects = readLocalProspects()
    let updated: Prospect | null = null
    const next = prospects.map((item) => {
      if (item.id !== id) return item
      updated = { ...item, ...patch }
      return updated
    })
    if (!updated) throw new Error('Lead não encontrado.')
    writeLocalProspects(next)
    return updated
  },

  async remove(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('prospects').delete().eq('id', id)
      if (error) throw new Error(error.message)
      return
    }

    const prospects = readLocalProspects()
    writeLocalProspects(prospects.filter((item) => item.id !== id))
  },

  async convertToClient(
    prospect: Prospect,
    clientInput: ClientInput,
  ): Promise<{ client: Client; prospect: Prospect }> {
    const newClient = await clientsService.create(clientInput)
    const updatedProspect = await this.update(prospect.id, {
      stage: 'fechado',
      converted_client_id: newClient.id,
    })
    return { client: newClient, prospect: updatedProspect }
  },
}
