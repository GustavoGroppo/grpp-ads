import {
  Check,
  CheckCircle2,
  CircleDashed,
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
  API_BASE_URL,
  configureSupabaseRuntime,
  getActiveSupabaseUrl,
  getIsSupabaseConfigured,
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
    google_places_configured: boolean
    pexels_configured?: boolean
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

  // Campos de conexão direta no app
  const [supabaseUrl, setSupabaseUrl] = useState('')
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('')
  const [supabaseServiceKey, setSupabaseServiceKey] = useState('')
  const [geminiApiKey, setGeminiApiKey] = useState('')
  const [pexelsApiKey, setPexelsApiKey] = useState('')
  const [placesApiKey, setPlacesApiKey] = useState('')
  const [agencyName, setAgencyName] = useState('')

  const [savingEnv, setSavingEnv] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState('')
  const [saveWarning, setSaveWarning] = useState('')
  const [needsSchemaSql, setNeedsSchemaSql] = useState(false)
  const [copiedSql, setCopiedSql] = useState(false)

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
    } catch {
      setBackendOnline(false)
    } finally {
      setChecking(false)
    }
  }, [])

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
  }, [open])

  if (!open) return null

  const supabaseReady =
    getIsSupabaseConfigured() || Boolean(config?.services.supabase_configured)
  const geminiReady = Boolean(config?.services.gemini_configured)
  const placesReady = Boolean(config?.services.google_places_configured)
  const pexelsReady = Boolean(config?.services.pexels_configured)
  const serviceRoleReady = Boolean(config?.services.supabase_service_role_configured)

  const handleConnectDirect = async (e: FormEvent) => {
    e.preventDefault()
    setSavingEnv(true)
    setSaveFeedback('')
    setSaveWarning('')
    setNeedsSchemaSql(false)

    // 1. Conecta Supabase direto no runtime do navegador / Electron (mesmo antes de falar com backend)
    let connectedRuntimeNow = false
    if (supabaseUrl.trim() && supabaseAnonKey.trim()) {
      connectedRuntimeNow = configureSupabaseRuntime(supabaseUrl, supabaseAnonKey)
    }

    try {
      // 2. Persiste todas as chaves no .env e ativa imediatamente no backend Python
      const resp = await fetch(`${API_BASE_URL}/api/system/save-env`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supabase_url: supabaseUrl,
          supabase_anon_key: supabaseAnonKey,
          supabase_service_role_key: supabaseServiceKey,
          gemini_api_key: geminiApiKey,
          pexels_api_key: pexelsApiKey,
          google_places_api_key: placesApiKey,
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

      // 3. Testa conexão real e tabelas do Supabase (schema.sql) sem reiniciar o app
      if (connectedRuntimeNow || getIsSupabaseConfigured()) {
        const schemaCheck = await testSupabaseSchema()
        if (schemaCheck.ok) {
          await onConnectionsUpdated?.()
          setSaveFeedback(
            'Chaves conectadas ao vivo! Banco Supabase verificado e chaves de IA/Fotos ativas sem precisar reiniciar o app.',
          )
        } else if (schemaCheck.reason === 'missing_schema') {
          setNeedsSchemaSql(true)
          setSaveWarning(
            'Conectado ao seu projeto Supabase! Falta apenas colar e rodar o schema.sql no SQL Editor do Supabase para criar as tabelas.',
          )
        } else {
          setSaveWarning(
            `Chaves salvas, mas o Supabase retornou: ${schemaCheck.detail || 'verifique URL e Anon Key'}.`,
          )
        }
      } else {
        await onConnectionsUpdated?.()
        setSaveFeedback(
          'Chaves de IA / Fotos conectadas e ativas imediatamente no app!',
        )
      }

      // Limpa campos de segredos já gravados
      setGeminiApiKey('')
      setPexelsApiKey('')
      setPlacesApiKey('')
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
    setSaveWarning('Abra o arquivo schema.sql na pasta grpp-ads e copie seu conteúdo para o SQL Editor do Supabase.')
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
                Conectar Chaves &amp; Integrações Direto no App
              </h2>
              <p className="text-xs text-zinc-400">
                Cole suas chaves aqui e clique em Conectar — tudo passa a funcionar ao vivo na hora, sem mexer em código ou reiniciar.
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
              Atualizar Status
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <Server className="h-3.5 w-3.5 text-zinc-400" />
                {backendOnline ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 text-amber-400" />
                )}
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Motor Python</p>
              <p className="text-[11px] text-zinc-500">
                {backendOnline ? 'Online' : 'Offline'}
              </p>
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
                {supabaseReady ? 'Conectado ao vivo' : 'Salvando Local'}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
                {geminiReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 text-amber-400" />
                )}
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Gemini &amp; Imagen</p>
              <p className="text-[11px] text-zinc-500">
                {geminiReady ? 'Conectado' : 'Chave pendente'}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    placesReady || pexelsReady ? 'text-emerald-400' : 'text-blue-400'
                  }`}
                />
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Fotos &amp; Mapas</p>
              <p className="text-[11px] text-zinc-500">
                {pexelsReady ? 'Pexels Ativo' : placesReady ? 'Places Ativo' : 'OSM Grátis Ativo'}
              </p>
            </div>
          </div>

          {/* Direct Connection Form */}
          <form
            onSubmit={handleConnectDirect}
            className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Conexão Instantânea (Salva e Ativa na Hora)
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

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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
                  Supabase Anon Public Key {supabaseReady && <span className="text-emerald-400">✓ Já conectada</span>}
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
                  Supabase Service Role Key {serviceRoleReady && <span className="text-emerald-400">✓ Já conectada</span>}
                </label>
                <input
                  type="password"
                  value={supabaseServiceKey}
                  onChange={(e) => setSupabaseServiceKey(e.target.value)}
                  placeholder={serviceRoleReady ? '•••••••• (deixe vazio p/ manter)' : 'Opcional (para rotas backend)'}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-zinc-300">
                    Google Gemini API Key {geminiReady && <span className="text-emerald-400">✓ Já conectada</span>}
                  </label>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                  >
                    Gerar Grátis <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder={geminiReady ? '•••••••• (deixe vazio p/ manter)' : 'AIzaSy... (IA + Fotos Studio)'}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-zinc-300">
                    Pexels API Key (Fotos Reais Studio) {pexelsReady && <span className="text-emerald-400">✓ Já conectada</span>}
                  </label>
                  <a
                    href="https://www.pexels.com/api/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                  >
                    Pegar Grátis <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
                <input
                  type="password"
                  value={pexelsApiKey}
                  onChange={(e) => setPexelsApiKey(e.target.value)}
                  placeholder={pexelsReady ? '•••••••• (deixe vazio p/ manter)' : 'Opcional (banco de fotos HD grátis)'}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                  Google Places API Key {placesReady && <span className="text-emerald-400">✓ Já conectada</span>}
                </label>
                <input
                  type="password"
                  value={placesApiKey}
                  onChange={(e) => setPlacesApiKey(e.target.value)}
                  placeholder={placesReady ? '•••••••• (deixe vazio p/ manter)' : 'Opcional (OSM já busca de graça)'}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                  Nome da Sua Agência (nos PDFs)
                </label>
                <input
                  type="text"
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                  placeholder="Ex: Groppo Digital"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                />
              </div>

              <div className="flex sm:col-span-2 sm:justify-end">
                <button
                  type="submit"
                  disabled={savingEnv}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingEnv ? 'Conectando...' : 'Conectar & Salvar Agora'}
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
