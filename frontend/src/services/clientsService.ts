import { INITIAL_MOCK_CLIENTS } from '../data/mockData'
import { STORAGE_BUCKET, isSupabaseConfigured, supabase } from '../lib/supabase'
import type { Client, ClientInput } from '../types/agency'

const STORAGE_KEY = 'agency_os_clients_v1'

function readLocalClients(): Client[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_MOCK_CLIENTS))
      return INITIAL_MOCK_CLIENTS
    }
    const parsed = JSON.parse(raw) as Client[]
    return Array.isArray(parsed) ? parsed : INITIAL_MOCK_CLIENTS
  } catch {
    return INITIAL_MOCK_CLIENTS
  }
}

function writeLocalClients(clients: Client[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clients))
}

function normalizeClientRow(row: Record<string, unknown>): Client {
  const colors = (row.brand_colors as Record<string, string> | null) ?? {}
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    niche: String(row.niche ?? ''),
    monthly_fee: Number(row.monthly_fee ?? 0),
    billing_day: Number(row.billing_day ?? 10),
    status: (row.status as Client['status']) ?? 'ativo',
    website_url: String(row.website_url ?? ''),
    google_ads_id: String(row.google_ads_id ?? ''),
    ga4_property_id: String(row.ga4_property_id ?? ''),
    meta_ads_id: String(row.meta_ads_id ?? ''),
    brand_colors: {
      primary: colors.primary || '#3b82f6',
      secondary: colors.secondary || '#18181b',
      accent: colors.accent || '#f4f4f5',
    },
    tone_of_voice: String(row.tone_of_voice ?? ''),
    logo_url: String(row.logo_url ?? ''),
    notes: String(row.notes ?? ''),
    created_at: String(row.created_at ?? new Date().toISOString()),
  }
}

export const clientsService = {
  async list(): Promise<Client[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []).map((row) => normalizeClientRow(row as Record<string, unknown>))
    }
    return readLocalClients()
  },

  async create(input: ClientInput): Promise<Client> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clients')
        .insert([input])
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      return normalizeClientRow(data as Record<string, unknown>)
    }

    const clients = readLocalClients()
    const created: Client = {
      ...input,
      id: `cli-${crypto.randomUUID().slice(0, 8)}`,
      created_at: new Date().toISOString(),
    }
    const next = [created, ...clients]
    writeLocalClients(next)
    return created
  },

  async update(id: string, patch: Partial<ClientInput>): Promise<Client> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clients')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      return normalizeClientRow(data as Record<string, unknown>)
    }

    const clients = readLocalClients()
    let updated: Client | null = null
    const next = clients.map((item) => {
      if (item.id !== id) return item
      updated = {
        ...item,
        ...patch,
        brand_colors: patch.brand_colors ? { ...patch.brand_colors } : item.brand_colors,
      }
      return updated
    })
    if (!updated) throw new Error('Cliente não encontrado.')
    writeLocalClients(next)
    return updated
  },

  async remove(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('clients').delete().eq('id', id)
      if (error) throw new Error(error.message)
      return
    }

    const clients = readLocalClients()
    writeLocalClients(clients.filter((item) => item.id !== id))
  },

  async uploadLogo(file: File): Promise<string> {
    if (isSupabaseConfigured && supabase) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
      const path = `logos/${crypto.randomUUID()}.${ext}`
      const { error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(path, file, { upsert: true })
      if (error) throw new Error(error.message)
      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path)
      return data.publicUrl
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(new Error('Falha ao ler arquivo de logo.'))
      reader.readAsDataURL(file)
    })
  },
}
