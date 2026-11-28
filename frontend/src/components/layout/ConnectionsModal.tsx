import {
  Camera,
  Check,
  CheckCircle2,
  CircleDashed,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  KeyRound,
  MapPin,
  RefreshCw,
  Save,
  Server,
  Sparkles,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  AGENCY_SETTINGS_SQL_SNIPPET,
  API_BASE_URL,
  checkCloudSettingsStatus,
  configureSupabaseRuntime,
  getActiveSupabaseUrl,
  getIsSupabaseConfigured,
  pullApiKeysFromSupabase,
  pushApiKeysToSupabase,
  testSupabaseSchema,
} from '../../lib/supabase'

interface ConnectionsModalProps {
  open: boolean
  onClose: () => void
  onConnectionsUpdated?: () => Promise<void>
}

interface PublicConfigPayload {
  supabase_url: string
  supabase_anon_key: string
  agency_name: string
  services: {
    supabase_configured: boolean
    supabase_service_role_configured?: boolean
    gemini_configured: boolean
    openai_configured?: boolean
    fal_configured?: boolean
    cloudflare_configured?: boolean
    pollinations_configured?: boolean
    google_places_configured: boolean
    pixabay_configured?: boolean
    pexels_configured?: boolean
    unsplash_configured?: boolean
    google_ads_configured?: boolean
    ga4_configured?: boolean
  }
}

export function ConnectionsModal({
  open,
  onClose,
  onConnectionsUpdated,
}: ConnectionsModalProps) {
  const [config, setConfig] = useState<PublicConfigPayload | null>(null)
  const [backendOnline, setBackendOnline] = useState(false)
  const [checking, setChecking] = useState(false)

  // Banco + Identidade
  const [supabaseUrl, setSupabaseUrl] = useState('')
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('')
  const [supabaseServiceKey, setSupabaseServiceKey] = useState('')
  const [agencyName, setAgencyName] = useState('')

  // Motores Gratuitos (Sem Cartão) & Bancos de Fotos
  const [geminiApiKey, setGeminiApiKey] = useState('')
  const [cloudflareAccountId, setCloudflareAccountId] = useState('')
  const [cloudflareApiToken, setCloudflareApiToken] = useState('')
  const [pollinationsKey, setPollinationsKey] = useState('')
  const [pixabayApiKey, setPixabayApiKey] = useState('')
  const [pexelsApiKey, setPexelsApiKey] = useState('')

  // Motores Pagos / Opcionais
  const [openaiApiKey, setOpenaiApiKey] = useState('')
  const [falApiKey, setFalApiKey] = useState('')
  const [unsplashKey, setUnsplashKey] = useState('')
  const [placesApiKey, setPlacesApiKey] = useState('')

  // Google Ads API & GA4 Data API (Sincronização Automática)
  const [googleAdsDevToken, setGoogleAdsDevToken] = useState('')
  const [googleAdsClientId, setGoogleAdsClientId] = useState('')
  const [googleAdsClientSecret, setGoogleAdsClientSecret] = useState('')
  const [googleAdsRefreshToken, setGoogleAdsRefreshToken] = useState('')
  const [googleAdsMccId, setGoogleAdsMccId] = useState('')
  const [ga4JsonInput, setGa4JsonInput] = useState('')

  const [savingEnv, setSavingEnv] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState('')
  const [saveWarning, setSaveWarning] = useState('')
  const [needsSchemaSql, setNeedsSchemaSql] = useState(false)
  const [needsVaultTable, setNeedsVaultTable] = useState(false)
  const [copiedSql, setCopiedSql] = useState(false)
  const [copiedVaultSql, setCopiedVaultSql] = useState(false)
  const [autoCloudSync, setAutoCloudSync] = useState(true)
  const [cloudKeysCount, setCloudKeysCount] = useState<number | null>(null)
  const [cloudUpdatedAt, setCloudUpdatedAt] = useState<string>('')
  const [cloudSyncing, setCloudSyncing] = useState(false)

  const refreshCloudStatus = useCallback(async () => {
    if (!getIsSupabaseConfigured()) {
      setCloudKeysCount(null)
      setCloudUpdatedAt('')
      return
    }
    const status = await checkCloudSettingsStatus()
    if (status.needsTable) {
      setNeedsVaultTable(true)
      setCloudKeysCount(null)
    } else if (status.ok) {
      setNeedsVaultTable(false)
      setCloudKeysCount(status.remoteKeysCount)
      setCloudUpdatedAt(status.updatedAt ?? '')
    }
  }, [])

  const refreshStatus = useCallback(async () => {
    setChecking(true)
    try {
      const resp = await fetch(`${API_BASE_URL}/api/system/public-config`, {
        signal: AbortSignal.timeout(4000),
      })
      if (resp.ok) {
        const data = (await resp.json()) as PublicConfigPayload
        setConfig(data)
        setBackendOnline(true)
        if (data.supabase_url) {
          setSupabaseUrl((prev) => prev || data.supabase_url)
        }
        if (data.agency_name) {
          setAgencyName((prev) => prev || data.agency_name)
        }
      } else {
        setBackendOnline(false)
      }
      await refreshCloudStatus()
    } catch {
      setBackendOnline(false)
    } finally {
      setChecking(false)
    }
  }, [refreshCloudStatus])

  useEffect(() => {
    if (!open) return
    let active = true
    fetch(`${API_BASE_URL}/api/system/public-config`, {
      signal: AbortSignal.timeout(4000),
    })
      .then(async (resp) => {
        if (!active) return
        if (resp.ok) {
          const data = (await resp.json()) as PublicConfigPayload
          if (!active) return
          setConfig(data)
          setBackendOnline(true)
          const activeUrl = data.supabase_url || getActiveSupabaseUrl()
          if (activeUrl) {
            setSupabaseUrl((prev) => prev || activeUrl)
          }
          if (data.agency_name) {
            setAgencyName((prev) => prev || data.agency_name)
          }
          await refreshCloudStatus()
        } else {
          setBackendOnline(false)
        }
      })
      .catch(() => {
        if (active) setBackendOnline(false)
      })
    return () => {
      active = false
    }
  }, [open, refreshCloudStatus])

  if (!open) return null

  const supabaseReady =
    getIsSupabaseConfigured() || Boolean(config?.services.supabase_configured)
  const geminiReady = Boolean(config?.services.gemini_configured)
  const cloudflareReady = Boolean(config?.services.cloudflare_configured)
  const pollinationsReady = Boolean(config?.services.pollinations_configured)
  const openaiReady = Boolean(config?.services.openai_configured)
  const falReady = Boolean(config?.services.fal_configured)
  const pixabayReady = Boolean(config?.services.pixabay_configured)
  const pexelsReady = Boolean(config?.services.pexels_configured)
  const unsplashReady = Boolean(config?.services.unsplash_configured)
  const placesReady = Boolean(config?.services.google_places_configured)
  const serviceRoleReady = Boolean(config?.services.supabase_service_role_configured)
  const googleAdsReady = Boolean(config?.services.google_ads_configured)
  const ga4Ready = Boolean(config?.services.ga4_configured)

  const aiImageEnginesCount =
    (cloudflareReady ? 1 : 0) +
    (pollinationsReady ? 1 : 0) +
    (geminiReady ? 1 : 0) +
    (openaiReady ? 1 : 0) +
    (falReady ? 1 : 0)

  const handleConnectDirect = async (e: FormEvent) => {
    e.preventDefault()
    setSavingEnv(true)
    setSaveFeedback('')
    setSaveWarning('')
    setNeedsSchemaSql(false)

    let connectedRuntimeNow = false
    if (supabaseUrl.trim() && supabaseAnonKey.trim()) {
      connectedRuntimeNow = configureSupabaseRuntime(supabaseUrl, supabaseAnonKey)
    }

    try {
      const resp = await fetch(`${API_BASE_URL}/api/system/save-env`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supabase_url: supabaseUrl,
          supabase_anon_key: supabaseAnonKey,
          supabase_service_role_key: supabaseServiceKey,
          gemini_api_key: geminiApiKey,
          cloudflare_account_id: cloudflareAccountId,
          cloudflare_api_token: cloudflareApiToken,
          pollinations_api_key: pollinationsKey,
          pixabay_api_key: pixabayApiKey,
          pexels_api_key: pexelsApiKey,
          openai_api_key: openaiApiKey,
          fal_api_key: falApiKey,
          unsplash_access_key: unsplashKey,
          google_places_api_key: placesApiKey,
          google_ads_developer_token: googleAdsDevToken,
          google_ads_client_id: googleAdsClientId,
          google_ads_client_secret: googleAdsClientSecret,
          google_ads_refresh_token: googleAdsRefreshToken,
          google_ads_mcc_customer_id: googleAdsMccId,
          ga4_credentials_json_path: ga4JsonInput,
          agency_name: agencyName,
        }),
        signal: AbortSignal.timeout(8000),
      })

      if (resp.ok) {
        const saved = (await resp.json()) as {
          supabase_url?: string
          supabase_anon_key?: string
          agency_name?: string
          services: PublicConfigPayload['services']
        }
        if (saved.supabase_url && saved.supabase_anon_key) {
          connectedRuntimeNow = configureSupabaseRuntime(
            saved.supabase_url,
            saved.supabase_anon_key,
          )
        }
        setConfig({
          supabase_url: saved.supabase_url ?? '',
          supabase_anon_key: saved.supabase_anon_key ?? '',
          agency_name: saved.agency_name ?? 'Agency OS',
          services: saved.services,
        })
      }

      if (connectedRuntimeNow || getIsSupabaseConfigured()) {
        const schemaCheck = await testSupabaseSchema()
        if (schemaCheck.ok) {
          let vaultMsg = ''
          if (autoCloudSync) {
            // 1) Se faltarem chaves neste PC mas já existirem na nuvem, baixa automaticamente
            const pulled = await pullApiKeysFromSupabase({ overwriteLocal: false })
            // 2) Envia todas as chaves atuais deste PC para manter o cofre na nuvem atualizado
            const pushed = await pushApiKeysToSupabase()
            if (pushed.needsTable || pulled.needsTable) {
              setNeedsVaultTable(true)
              vaultMsg =
                ' (Para salvar as chaves na nuvem, clique em "Copiar SQL do Cofre" no bloco 3 e execute no Supabase).'
            } else if (pushed.ok) {
              setNeedsVaultTable(false)
              setCloudKeysCount(pushed.savedKeys)
              vaultMsg =
                pulled.restoredKeys > 0
                  ? ` · ${pulled.restoredKeys} chave(s) restaurada(s) da nuvem e ${pushed.savedKeys} sincronizada(s) no Supabase!`
                  : ` · ${pushed.savedKeys} chave(s) salva(s) na nuvem do Supabase!`
            }
          }
          await onConnectionsUpdated?.()
          await refreshStatus()
          setSaveFeedback(
            `Tudo conectado ao vivo! Banco Supabase verificado e APIs ativas.${vaultMsg}`,
          )
        } else if (schemaCheck.reason === 'missing_schema') {
          setNeedsSchemaSql(true)
          setSaveWarning(
            'Conectado ao seu Supabase! Agora clique em "Copiar SQL agora" e rode no SQL Editor do Supabase para criar as tabelas.',
          )
        } else {
          setSaveWarning(
            `Chaves salvas, mas o Supabase retornou: ${schemaCheck.detail || 'verifique URL e Anon Key'}.`,
          )
        }
      } else {
        await onConnectionsUpdated?.()
        setSaveFeedback('Chaves de IA / Fotos conectadas e ativas imediatamente no app!')
      }

      setGeminiApiKey('')
      setCloudflareAccountId('')
      setCloudflareApiToken('')
      setPollinationsKey('')
      setPixabayApiKey('')
      setPexelsApiKey('')
      setOpenaiApiKey('')
      setFalApiKey('')
      setUnsplashKey('')
      setPlacesApiKey('')
      setGoogleAdsDevToken('')
      setGoogleAdsClientId('')
      setGoogleAdsClientSecret('')
      setGoogleAdsRefreshToken('')
      setGoogleAdsMccId('')
      setGa4JsonInput('')
      setSupabaseServiceKey('')
      setSupabaseAnonKey('')
    } catch {
      if (connectedRuntimeNow) {
        await onConnectionsUpdated?.()
        setSaveFeedback('Supabase conectado diretamente nesta sessão do aplicativo.')
      } else {
        setSaveWarning(
          'Não foi possível falar com o backend local (porta 8000). Verifique se o app iniciou corretamente.',
        )
      }
    } finally {
      setSavingEnv(false)
    }
  }

  const handleManualPushCloud = async () => {
    setCloudSyncing(true)
    setSaveFeedback('')
    setSaveWarning('')
    try {
      const res = await pushApiKeysToSupabase()
      if (res.needsTable) {
        setNeedsVaultTable(true)
        setSaveWarning(
          'A tabela agency_settings ainda não existe neste Supabase. Clique em "Copiar SQL do Cofre" abaixo e cole no SQL Editor do Supabase.',
        )
      } else if (res.ok) {
        setNeedsVaultTable(false)
        setCloudKeysCount(res.savedKeys)
        setCloudUpdatedAt(new Date().toISOString())
        setSaveFeedback(
          `${res.savedKeys} configuração(ões) de API e GA4 JSON enviadas para a nuvem do Supabase com segurança!`,
        )
      } else {
        setSaveWarning(res.error || 'Não foi possível enviar chaves para o Supabase.')
      }
    } finally {
      setCloudSyncing(false)
    }
  }

  const handleManualPullCloud = async () => {
    setCloudSyncing(true)
    setSaveFeedback('')
    setSaveWarning('')
    try {
      const res = await pullApiKeysFromSupabase({ overwriteLocal: true })
      if (res.needsTable) {
        setNeedsVaultTable(true)
        setSaveWarning(
          'A tabela agency_settings ainda não existe no Supabase. Rode o SQL atualizado primeiro.',
        )
      } else if (res.ok) {
        await refreshStatus()
        await onConnectionsUpdated?.()
        if (res.restoredKeys > 0) {
          setSaveFeedback(
            `${res.restoredKeys} chave(s) restaurada(s) da nuvem para este computador e aplicadas no .env!`,
          )
        } else {
          setSaveWarning('Nenhuma chave salva na nuvem do Supabase encontrada ainda.')
        }
      } else {
        setSaveWarning(res.error || 'Erro ao restaurar chaves do Supabase.')
      }
    } finally {
      setCloudSyncing(false)
    }
  }

  const handleCopyVaultSql = async () => {
    await navigator.clipboard.writeText(AGENCY_SETTINGS_SQL_SNIPPET)
    setCopiedVaultSql(true)
    setTimeout(() => setCopiedVaultSql(false), 2500)
  }

  const handleCopySchemaSql = async () => {
    try {
      const resp = await fetch(`${API_BASE_URL}/api/system/schema`)
      if (resp.ok) {
        const data = (await resp.json()) as { sql: string }
        if (data.sql) {
          await navigator.clipboard.writeText(data.sql)
          setCopiedSql(true)
          setTimeout(() => setCopiedSql(false), 2500)
          return
        }
      }
    } catch {
      // Fallback hint
    }
    setSaveWarning('Abra o arquivo schema.sql na pasta grpp-ads e copie para o SQL Editor do Supabase.')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#0d0d10] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Conectar APIs &amp; Motores de Imagem Direto no App
              </h2>
              <p className="text-xs text-zinc-400">
                Conecte opções 100% GRÁTIS (sem cartão) como Cloudflare Flux, Pollinations, Pixabay, Pexels e Gemini Textos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshStatus}
              disabled={checking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
            >
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Status Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <Server className="h-3.5 w-3.5 text-zinc-400" />
                {backendOnline ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 text-amber-400" />
                )}
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Backend Python</p>
              <p className="text-[11px] text-zinc-500">{backendOnline ? 'Online' : 'Offline'}</p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <Database className="h-3.5 w-3.5 text-zinc-400" />
                {supabaseReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 text-amber-400" />
                )}
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Supabase DB</p>
              <p className="text-[11px] text-zinc-500">
                {supabaseReady ? 'Conectado' : 'Local'}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
                {aiImageEnginesCount > 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 text-amber-400" />
                )}
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">IA Criativa</p>
              <p className="text-[11px] text-zinc-500">
                {aiImageEnginesCount > 0 ? `${aiImageEnginesCount} conectada(s)` : 'Pendente'}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <Camera className="h-3.5 w-3.5 text-zinc-400" />
                {pixabayReady || pexelsReady || unsplashReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 text-blue-400" />
                )}
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Banco Fotos</p>
              <p className="text-[11px] text-zinc-500">
                {pixabayReady && pexelsReady
                  ? 'Pixabay + Pexels'
                  : pixabayReady
                    ? 'Pixabay Ativo'
                    : pexelsReady
                      ? 'Pexels Ativo'
                      : unsplashReady
                        ? 'Unsplash Ativo'
                        : 'Openverse Grátis'}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${placesReady ? 'text-emerald-400' : 'text-blue-400'}`}
                />
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Mapas / Leads</p>
              <p className="text-[11px] text-zinc-500">
                {placesReady ? 'Google Places' : 'OSM Grátis'}
              </p>
            </div>
          </div>

          <form onSubmit={handleConnectDirect} className="space-y-4">
            {/* Grupo 1: 100% GRÁTIS (Sem Cartão de Crédito) */}
            <div className="rounded-xl border border-emerald-500/25 bg-[#111114] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  1. Motores &amp; Fotos 100% Gratuitos (Sem Cartão de Crédito)
                </h3>
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  Recomendado p/ começar sem custos
                </span>
              </div>

              {/* Cloudflare Workers AI (~170/dia grátis!) */}
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      Cloudflare Workers AI · Flux 1 Schnell
                    </span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      ~170 fotos IA/dia GRÁTIS
                    </span>
                    {cloudflareReady && (
                      <span className="text-[11px] font-medium text-emerald-400">✓ Conectada</span>
                    )}
                  </div>
                  <a
                    href="https://dash.cloudflare.com/sign-up"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                  >
                    Criar conta grátis (Workers AI &rarr; Use REST API) <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={cloudflareAccountId}
                    onChange={(e) => setCloudflareAccountId(e.target.value)}
                    placeholder={cloudflareReady ? '•••••••• (Account ID salvo)' : 'Cloudflare Account ID'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="password"
                    value={cloudflareApiToken}
                    onChange={(e) => setCloudflareApiToken(e.target.value)}
                    placeholder={cloudflareReady ? '•••••••• (Token salvo)' : 'Workers AI API Token (Bearer)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-300">
                      Pollinations.ai · Flux (Alternativa Grátis){' '}
                      {pollinationsReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://enter.pollinations.ai"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                    >
                      Chave Grátis <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                  <input
                    type="password"
                    value={pollinationsKey}
                    onChange={(e) => setPollinationsKey(e.target.value)}
                    placeholder={pollinationsReady ? '•••••••• (deixe vazio p/ manter)' : 'sk_... (login Google/GitHub sem cartão)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-300">
                      Google Gemini (Copy &amp; Direção Grátis){' '}
                      {geminiReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                    >
                      Gerar no AI Studio <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                  <input
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    placeholder={geminiReady ? '•••••••• (deixe vazio p/ manter)' : 'AIzaSy... (Headlines, Ads & Roteiros)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-300">
                      Pixabay (+4M Fotos HD · Substitui Unsplash){' '}
                      {pixabayReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://pixabay.com/api/docs/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-emerald-400 hover:underline"
                    >
                      Grátis + Fácil <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                  <input
                    type="password"
                    value={pixabayApiKey}
                    onChange={(e) => setPixabayApiKey(e.target.value)}
                    placeholder={pixabayReady ? '•••••••• (salva)' : 'Crie conta grátis e copie na página API'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-300">
                      Pexels (+3M Fotos Studio HD){' '}
                      {pexelsReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://www.pexels.com/api/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-emerald-400 hover:underline"
                    >
                      Grátis <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                  <input
                    type="password"
                    value={pexelsApiKey}
                    onChange={(e) => setPexelsApiKey(e.target.value)}
                    placeholder={pexelsReady ? '•••••••• (salva)' : 'Pexels API Key gratuita'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Grupo 1B: Opcionais / Pagos */}
            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  2. Motores Pagos &amp; Unsplash (Totalmente Opcionais)
                </h3>
                <span className="text-[11px] text-zinc-500">
                  Não precisa preencher para usar o estúdio gratuitamente
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] text-zinc-400">
                      OpenAI GPT Image 1 {openaiReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://platform.openai.com/api-keys"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-zinc-500 hover:text-blue-400"
                    >
                      Pago ↗
                    </a>
                  </div>
                  <input
                    type="password"
                    value={openaiApiKey}
                    onChange={(e) => setOpenaiApiKey(e.target.value)}
                    placeholder={openaiReady ? '••••••••' : 'sk-proj-... (opcional)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] text-zinc-400">
                      Fal.ai Flux Pro {falReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://fal.ai/dashboard/keys"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-zinc-500 hover:text-blue-400"
                    >
                      Pago ↗
                    </a>
                  </div>
                  <input
                    type="password"
                    value={falApiKey}
                    onChange={(e) => setFalApiKey(e.target.value)}
                    placeholder={falReady ? '••••••••' : 'key_id:secret (opcional)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] text-zinc-400">
                      Unsplash {unsplashReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://unsplash.com/developers"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-zinc-500 hover:text-blue-400"
                    >
                      Opcional ↗
                    </a>
                  </div>
                  <input
                    type="password"
                    value={unsplashKey}
                    onChange={(e) => setUnsplashKey(e.target.value)}
                    placeholder={unsplashReady ? '••••••••' : 'Opcional (use Pixabay)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Grupo 3: Supabase + Google Places + Marca */}
            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  3. Banco em Nuvem (Supabase Grátis) &amp; Prospecção
                </h3>
                <button
                  type="button"
                  onClick={handleCopySchemaSql}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  {copiedSql ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      SQL Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-blue-400" />
                      Copiar schema.sql p/ Supabase
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-300">
                      Supabase Project URL {supabaseReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <a
                      href="https://supabase.com/dashboard"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                    >
                      Abrir Supabase <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                  <input
                    type="text"
                    value={supabaseUrl}
                    onChange={(e) => setSupabaseUrl(e.target.value)}
                    placeholder="https://xyzcompany.supabase.co"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                    Supabase Anon Public Key {supabaseReady && <span className="text-emerald-400">✓</span>}
                  </label>
                  <input
                    type="password"
                    value={supabaseAnonKey}
                    onChange={(e) => setSupabaseAnonKey(e.target.value)}
                    placeholder={supabaseReady ? '•••••••• (deixe vazio p/ manter)' : 'eyJhbGciOiJIUzI1NiIs...'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                    Supabase Service Role Key {serviceRoleReady && <span className="text-emerald-400">✓</span>}
                  </label>
                  <input
                    type="password"
                    value={supabaseServiceKey}
                    onChange={(e) => setSupabaseServiceKey(e.target.value)}
                    placeholder={serviceRoleReady ? '•••••••• (deixe vazio p/ manter)' : 'Opcional (rotas backend)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                      Google Places {placesReady && <span className="text-emerald-400">✓</span>}
                    </label>
                    <input
                      type="password"
                      value={placesApiKey}
                      onChange={(e) => setPlacesApiKey(e.target.value)}
                      placeholder={placesReady ? '•••• (salvo)' : 'Opcional (OSM grátis)'}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                      Nome da Agência
                    </label>
                    <input
                      type="text"
                      value={agencyName}
                      onChange={(e) => setAgencyName(e.target.value)}
                      placeholder="Agency OS"
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              </div>

              {/* Cofre na Nuvem: Sincronizar Chaves de API entre Computadores */}
              <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cloud className="h-3.5 w-3.5 text-blue-400" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-200">
                      Cofre na Nuvem (Usar em Outro Computador sem Reconfigurar)
                    </span>
                  </div>
                  {cloudKeysCount !== null && (
                    <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[10px] text-blue-300">
                      {cloudKeysCount} chave(s) na nuvem
                      {cloudUpdatedAt
                        ? ` · ${new Date(cloudUpdatedAt).toLocaleDateString('pt-BR')}`
                        : ''}
                    </span>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed text-zinc-400">
                  Salva todas as suas chaves (Google Ads OAuth, Service Account GA4, Gemini, Cloudflare, Pixabay, Pexels e Places) na tabela{' '}
                  <code className="text-zinc-200">agency_settings</code> do seu Supabase. Em um novo PC, basta conectar o Supabase para restaurar tudo automaticamente.
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-zinc-300">
                    <input
                      type="checkbox"
                      checked={autoCloudSync}
                      onChange={(e) => setAutoCloudSync(e.target.checked)}
                      className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
                    />
                    Sincronizar automaticamente com o Supabase ao salvar
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    {needsVaultTable && (
                      <button
                        type="button"
                        onClick={handleCopyVaultSql}
                        className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                      >
                        {copiedVaultSql ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            SQL do Cofre Copiado!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copiar SQL do Cofre (1x no Supabase)
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!supabaseReady || cloudSyncing}
                      onClick={handleManualPushCloud}
                      className="inline-flex items-center gap-1 rounded border border-blue-500/35 bg-blue-500/15 px-2.5 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25 disabled:opacity-40"
                    >
                      <CloudUpload className="h-3 w-3" />
                      Enviar Chaves p/ Nuvem
                    </button>

                    <button
                      type="button"
                      disabled={!supabaseReady || cloudSyncing}
                      onClick={handleManualPullCloud}
                      className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      <CloudDownload className="h-3 w-3" />
                      Restaurar Chaves da Nuvem
                    </button>
                  </div>
                </div>
              </div>

              {/* Bloco 4: Google Ads API & GA4 Data API */}
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                    4. Google Ads API &amp; GA4 Data API (Puxar Métricas Automático)
                  </p>
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className={googleAdsReady ? 'text-emerald-400' : 'text-zinc-500'}>
                      Google Ads {googleAdsReady ? '✓ Ativo' : '○ Pendente'}
                    </span>
                    <span className={ga4Ready ? 'text-emerald-400' : 'text-zinc-500'}>
                      GA4 {ga4Ready ? '✓ Ativo' : '○ Pendente'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type="password"
                    value={googleAdsDevToken}
                    onChange={(e) => setGoogleAdsDevToken(e.target.value)}
                    placeholder={googleAdsReady ? 'Dev Token ••••' : 'Developer Token (Opcional)'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={googleAdsMccId}
                    onChange={(e) => setGoogleAdsMccId(e.target.value)}
                    placeholder="MCC Customer ID (ex: 123-456-7890)"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={googleAdsClientId}
                    onChange={(e) => setGoogleAdsClientId(e.target.value)}
                    placeholder={googleAdsReady ? 'Client ID ••••' : 'OAuth Client ID'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="password"
                    value={googleAdsClientSecret}
                    onChange={(e) => setGoogleAdsClientSecret(e.target.value)}
                    placeholder={googleAdsReady ? 'Client Secret ••••' : 'OAuth Client Secret'}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="password"
                    value={googleAdsRefreshToken}
                    onChange={(e) => setGoogleAdsRefreshToken(e.target.value)}
                    placeholder={googleAdsReady ? 'Refresh Token ••••' : 'OAuth Refresh Token'}
                    className="sm:col-span-2 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    GA4 Service Account (cole o conteúdo completo do arquivo <code className="text-zinc-300">.json</code> ou o caminho dele no PC)
                  </label>
                  <textarea
                    rows={2}
                    value={ga4JsonInput}
                    onChange={(e) => setGa4JsonInput(e.target.value)}
                    placeholder={
                      ga4Ready
                        ? 'Service Account GA4 já salva ✓ (cole outro JSON apenas se quiser substituir)'
                        : '{"type": "service_account", "project_id": "...", "private_key": "..."} ou C:\\caminho\\ga4.json'
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingEnv}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingEnv ? 'Conectando...' : 'Conectar & Salvar Tudo Agora'}
                </button>
              </div>
            </div>

            {saveFeedback && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                {saveFeedback}
              </div>
            )}

            {saveWarning && (
              <div className="flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between">
                <span>{saveWarning}</span>
                {needsSchemaSql && (
                  <button
                    type="button"
                    onClick={handleCopySchemaSql}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded bg-amber-500 px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <Copy className="h-3 w-3" />
                    Copiar SQL agora
                  </button>
                )}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
