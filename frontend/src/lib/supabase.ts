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

export const AGENCY_SETTINGS_SQL_SNIPPET = `create table if not exists public.agency_settings (
  workspace_key text primary key default 'default',
  config_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on table public.agency_settings to anon, authenticated;
alter table public.agency_settings enable row level security;
drop policy if exists "Agency OS internal full access" on public.agency_settings;
create policy "Agency OS internal full access" on public.agency_settings for all to anon, authenticated using (true) with check (true);`

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const msg = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase()
  return (
    msg.includes('does not exist') ||
    msg.includes('pgrst205') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  )
}

export async function checkCloudSettingsStatus(): Promise<{
  ok: boolean
  hasRemoteConfig: boolean
  remoteKeysCount: number
  updatedAt?: string
  needsTable?: boolean
  error?: string
}> {
  const sb = getSupabase()
  if (!sb) {
    return { ok: false, hasRemoteConfig: false, remoteKeysCount: 0 }
  }
  const { data, error } = await sb
    .from('agency_settings')
    .select('config_json, updated_at')
    .eq('workspace_key', 'default')
    .maybeSingle()

  if (error) {
    return {
      ok: false,
      hasRemoteConfig: false,
      remoteKeysCount: 0,
      needsTable: isMissingTableError(error),
      error: error.message,
    }
  }
  const cfg =
    data?.config_json && typeof data.config_json === 'object'
      ? (data.config_json as Record<string, unknown>)
      : {}
  const count = Object.entries(cfg).filter(
    ([, val]) => typeof val === 'string' && val.trim().length > 0,
  ).length
  return {
    ok: true,
    hasRemoteConfig: count > 0,
    remoteKeysCount: count,
    updatedAt: typeof data?.updated_at === 'string' ? data.updated_at : undefined,
  }
}

export async function pushApiKeysToSupabase(): Promise<{
  ok: boolean
  savedKeys: number
  needsTable?: boolean
  error?: string
}> {
  const sb = getSupabase()
  if (!sb) {
    return { ok: false, savedKeys: 0, error: 'Supabase não conectado.' }
  }
  try {
    const resp = await fetch(`${API_BASE_URL}/api/system/export-sync-payload`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!resp.ok) {
      return { ok: false, savedKeys: 0, error: 'Backend offline ao exportar chaves.' }
    }
    const exported = (await resp.json()) as {
      ok: boolean
      keys_count: number
      payload: Record<string, string>
    }
    const payload = exported.payload || {}
    if (Object.keys(payload).length === 0) {
      return { ok: true, savedKeys: 0 }
    }

    const { error } = await sb.from('agency_settings').upsert(
      [
        {
          workspace_key: 'default',
          config_json: payload,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'workspace_key' },
    )
    if (error) {
      return {
        ok: false,
        savedKeys: 0,
        needsTable: isMissingTableError(error),
        error: error.message,
      }
    }
    return { ok: true, savedKeys: Object.keys(payload).length }
  } catch (err) {
    return {
      ok: false,
      savedKeys: 0,
      error: err instanceof Error ? err.message : 'Erro ao enviar chaves para a nuvem.',
    }
  }
}

export async function pullApiKeysFromSupabase(options?: {
  overwriteLocal?: boolean
}): Promise<{
  ok: boolean
  restoredKeys: number
  keys: string[]
  needsTable?: boolean
  error?: string
}> {
  const sb = getSupabase()
  if (!sb) {
    return { ok: false, restoredKeys: 0, keys: [], error: 'Supabase não conectado.' }
  }
  const overwriteLocal = Boolean(options?.overwriteLocal)
  try {
    const { data, error } = await sb
      .from('agency_settings')
      .select('config_json')
      .eq('workspace_key', 'default')
      .maybeSingle()

    if (error) {
      return {
        ok: false,
        restoredKeys: 0,
        keys: [],
        needsTable: isMissingTableError(error),
        error: error.message,
      }
    }

    const remoteCfg =
      data?.config_json && typeof data.config_json === 'object'
        ? (data.config_json as Record<string, string>)
        : {}

    const remoteEntries = Object.entries(remoteCfg).filter(
      ([, v]) => typeof v === 'string' && v.trim().length > 0,
    )
    if (remoteEntries.length === 0) {
      return { ok: true, restoredKeys: 0, keys: [] }
    }

    let localPayload: Record<string, string> = {}
    try {
      const localResp = await fetch(`${API_BASE_URL}/api/system/export-sync-payload`, {
        signal: AbortSignal.timeout(4000),
      })
      if (localResp.ok) {
        const parsed = (await localResp.json()) as { payload?: Record<string, string> }
        localPayload = parsed.payload ?? {}
      }
    } catch {
      return { ok: false, restoredKeys: 0, keys: [], error: 'Backend local offline.' }
    }

    const toApply: Record<string, string> = {}
    for (const [k, v] of remoteEntries) {
      if (overwriteLocal || !localPayload[k]) {
        toApply[k] = v
      }
    }

    const restoredKeysList = Object.keys(toApply)
    if (restoredKeysList.length === 0) {
      return { ok: true, restoredKeys: 0, keys: [] }
    }

    const saveResp = await fetch(`${API_BASE_URL}/api/system/save-env`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toApply),
      signal: AbortSignal.timeout(8000),
    })
    if (!saveResp.ok) {
      return {
        ok: false,
        restoredKeys: 0,
        keys: [],
        error: `Falha ao aplicar chaves restauradas (HTTP ${saveResp.status}).`,
      }
    }
    await syncPublicConfigFromBackend()
    return {
      ok: true,
      restoredKeys: restoredKeysList.length,
      keys: restoredKeysList,
    }
  } catch (err) {
    return {
      ok: false,
      restoredKeys: 0,
      keys: [],
      error: err instanceof Error ? err.message : 'Erro ao restaurar chaves da nuvem.',
    }
  }
}
