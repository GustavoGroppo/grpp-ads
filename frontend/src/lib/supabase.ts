import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

const hasValidUrl =
  supabaseUrl.startsWith('https://') && !supabaseUrl.includes('seu-projeto.supabase.co')
const hasValidKey =
  supabaseAnonKey.length > 20 && !supabaseAnonKey.includes('sua-anon-key-aqui')

export const isSupabaseConfigured = hasValidUrl && hasValidKey

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null

export const STORAGE_BUCKET =
  (import.meta.env.VITE_SUPABASE_STORAGE_BUCKET as string | undefined)?.trim() || 'agency-assets'

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || 'http://localhost:8000'
