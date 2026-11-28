import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const RUNTIME_STORAGE_KEY = 'agency_os_runtime_supabase_v1'

export const STORAGE_BUCKET =
  (import.meta.env.VITE_SUPABASE_STORAGE_BUCKET as string | undefined)?.trim() ||
  'agency-assets'

const rawApiBase =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? ''

export const API_BASE_URL =
  typeof window !== 'undefined' && window.location.port === '8000'
    ? ''
    : rawApiBase

function validateCredentials(url: string, anonKey: string): boolean {
  const cleanUrl = url.trim()
  const cleanKey = anonKey.trim()
  return (
    cleanUrl.startsWith('https://') &&
    !cleanUrl.includes('seu-projeto.supabase.co') &&
    cleanKey.length > 20 &&
    !cleanKey.includes('sua-anon-key-aqui')
  )
}

function readCachedCredentials(): { url: string; anonKey: string } {
  try {
    const raw = localStorage.getItem(RUNTIME_STORAGE_KEY)
    if (!raw) return { url: '', anonKey: '' }
    const parsed = JSON.parse(raw) as { url?: string; anonKey?: string }
    return {
      url: String(parsed.url ?? '').trim(),
      anonKey: String(parsed.anonKey ?? '').trim(),
    }
  } catch {
    return { url: '', anonKey: '' }
  }
}

const envUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const envAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

const cached = readCachedCredentials()
let currentUrl = validateCredentials(envUrl, envAnonKey) ? envUrl : cached.url
let currentAnonKey = validateCredentials(envUrl, envAnonKey)
  ? envAnonKey
  : cached.anonKey

export let isSupabaseConfigured = validateCredentials(currentUrl, currentAnonKey)
export let supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(currentUrl, currentAnonKey)
  : null

export function getSupabase(): SupabaseClient | null {
  return supabase
}

export function getIsSupabaseConfigured(): boolean {
  return isSupabaseConfigured
}

export function getActiveSupabaseUrl(): string {
  return currentUrl
}

export function configureSupabaseRuntime(url: string, anonKey: string): boolean {
  const cleanUrl = url.trim()
  const cleanKey = anonKey.trim()
  if (!validateCredentials(cleanUrl, cleanKey)) {
    return false
  }
  currentUrl = cleanUrl
  currentAnonKey = cleanKey
  supabase = createClient(cleanUrl, cleanKey)
  isSupabaseConfigured = true
  try {
    localStorage.setItem(
      RUNTIME_STORAGE_KEY,
      JSON.stringify({ url: cleanUrl, anonKey: cleanKey }),
    )
  } catch {
    // Ignore storage write errors
  }
  return true
}

export async function syncPublicConfigFromBackend(): Promise<{
  configured: boolean
  supabaseUrl: string
  agencyName: string
}> {
  try {
    const resp = await fetch(`${API_BASE_URL}/api/system/public-config`, {
      signal: AbortSignal.timeout(4000),
    })
    if (!resp.ok) {
      return {
        configured: isSupabaseConfigured,
        supabaseUrl: currentUrl,
        agencyName: 'Agency OS',
      }
    }
    const data = (await resp.json()) as {
      supabase_url?: string
      supabase_anon_key?: string
      agency_name?: string
    }
    const url = (data.supabase_url ?? '').trim()
    const anon = (data.supabase_anon_key ?? '').trim()
    if (validateCredentials(url, anon)) {
      configureSupabaseRuntime(url, anon)
    }
    return {
      configured: isSupabaseConfigured,
      supabaseUrl: currentUrl || url,
      agencyName: data.agency_name || 'Agency OS',
    }
  } catch {
    return {
      configured: isSupabaseConfigured,
      supabaseUrl: currentUrl,
      agencyName: 'Agency OS',
    }
  }
}

export async function testSupabaseSchema(): Promise<{
  ok: boolean
  reason: 'ok' | 'missing_schema' | 'invalid_credentials' | 'not_configured'
  detail?: string
}> {
  const sb = getSupabase()
  if (!sb) {
    return { ok: false, reason: 'not_configured' }
  }
  const { error } = await sb.from('clients').select('id').limit(1)
  if (!error) {
    return { ok: true, reason: 'ok' }
  }
  const msg = `${error.code ?? ''} ${error.message}`.toLowerCase()
  if (
    msg.includes('does not exist') ||
    msg.includes('pgrst205') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  ) {
    return { ok: false, reason: 'missing_schema', detail: error.message }
  }
  return { ok: false, reason: 'invalid_credentials', detail: error.message }
}
