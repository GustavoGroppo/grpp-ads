import {
  Check,
  CheckCircle2,
  CircleDashed,
  Copy,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  MapPin,
  RefreshCw,
  Save,
  Server,
  Sparkles,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { API_BASE_URL, isSupabaseConfigured } from '../../lib/supabase'
import type { SystemHealthStatus } from '../../types/agency'

interface ConnectionsModalProps {
  open: boolean
  onClose: () => void
}

export function ConnectionsModal({ open, onClose }: ConnectionsModalProps) {
  const [health, setHealth] = useState<SystemHealthStatus | null>(null)
  const [backendOnline, setBackendOnline] = useState(false)
  const [checking, setChecking] = useState(false)
  const [copiedEnv, setCopiedEnv] = useState(false)

  // Campos interativos para gerar/salvar o .env direto pelo app
  const [supabaseUrl, setSupabaseUrl] = useState('')
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('')
  const [supabaseServiceKey, setSupabaseServiceKey] = useState('')
  const [geminiApiKey, setGeminiApiKey] = useState('')
  const [pexelsApiKey, setPexelsApiKey] = useState('')
  const [placesApiKey, setPlacesApiKey] = useState('')
  const [agencyName, setAgencyName] = useState('Agency OS')

  const [savingEnv, setSavingEnv] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState('')
  const [saveError, setSaveError] = useState('')

  const generatedEnvText = useMemo(() => {
    const sUrl = supabaseUrl.trim() || 'https://seu-projeto.supabase.co'
    const sAnon = supabaseAnonKey.trim() || 'sua-anon-key-aqui'
    const sSrv = supabaseServiceKey.trim() || 'sua-service-role-key-aqui'
    const gKey = geminiApiKey.trim()
    const pKey = pexelsApiKey.trim()
    const gpKey = placesApiKey.trim()
    const aName = agencyName.trim() || 'Agency OS'

    return `# Arquivo .env do Agency OS (salve na raiz grpp-ads\\.env)

# 1. Supabase (PostgreSQL + Storage)
VITE_SUPABASE_URL=${sUrl}
VITE_SUPABASE_ANON_KEY=${sAnon}
SUPABASE_URL=${sUrl}
SUPABASE_SERVICE_ROLE_KEY=${sSrv}
SUPABASE_STORAGE_BUCKET=agency-assets

# 2. Backend & Frontend Local
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
FRONTEND_URL=http://localhost:5173
VITE_API_BASE_URL=http://localhost:8000

# 3. Inteligência Artificial + Fotos Studio
GEMINI_API_KEY=${gKey}
GEMINI_MODEL=gemini-2.5-flash
GEMINI_IMAGE_MODEL=imagen-3.0-generate-002
PEXELS_API_KEY=${pKey}

# 4. Google Places API (Opcional)
GOOGLE_PLACES_API_KEY=${gpKey}

# 5. Marca da Agência
AGENCY_NAME=${aName}
`
  }, [
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceKey,
    geminiApiKey,
    pexelsApiKey,
    placesApiKey,
    agencyName,
  ])

  const checkConnections = useCallback(async () => {
    setChecking(true)
    try {
      const resp = await fetch(`${API_BASE_URL}/health`, {
        signal: AbortSignal.timeout(4000),
      })
      if (resp.ok) {
        const data = (await resp.json()) as SystemHealthStatus
        setHealth(data)
        setBackendOnline(true)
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
    fetch(`${API_BASE_URL}/health`, {
      signal: AbortSignal.timeout(4000),
    })
      .then(async (resp) => {
        if (!active) return
        if (resp.ok) {
          const data = (await resp.json()) as SystemHealthStatus
          if (!active) return
          setHealth(data)
          setBackendOnline(true)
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
    isSupabaseConfigured &&
    Boolean(health?.services.supabase_configured ?? isSupabaseConfigured)
  const geminiReady = Boolean(health?.services.gemini_configured)
  const placesReady = Boolean(health?.services.google_places_configured)
  const pexelsReady = Boolean(health?.services.pexels_configured)

  const handleSaveEnvToDisk = async (e: FormEvent) => {
    e.preventDefault()
    setSavingEnv(true)
    setSaveFeedback('')
    setSaveError('')
    try {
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
      if (!resp.ok) {
        throw new Error(`Erro HTTP ${resp.status}`)
      }
      const data = (await resp.json()) as {
        ok: boolean
        env_path: string
        needs_rebuild: boolean
      }
      await checkConnections()
      setSaveFeedback(
        data.needs_rebuild
          ? `Arquivo .env salvo em "${data.env_path}"! Chaves de IA/Fotos já ativas. Como você configurou o Supabase, feche a janela e execute .\\start.bat uma vez para ativar o banco na nuvem.`
          : `Arquivo .env salvo com sucesso em "${data.env_path}" e chaves aplicadas imediatamente.`,
      )
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? `${err.message}. Você também pode usar "Baixar .env" ou "Copiar .env" abaixo e salvar manualmente na pasta grpp-ads\\.`
          : 'Não foi possível salvar via backend.',
      )
    } finally {
      setSavingEnv(false)
    }
  }

  const handleCopyEnv = async () => {
    await navigator.clipboard.writeText(generatedEnvText)
    setCopiedEnv(true)
    setTimeout(() => setCopiedEnv(false), 2000)
  }

  const handleDownloadEnv = () => {
    const blob = new Blob([generatedEnvText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = '.env'
    link.click()
    URL.revokeObjectURL(url)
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
                Gerador de .env &amp; Central de Conexões
              </h2>
              <p className="text-xs text-zinc-400">
                Cole suas chaves nos campos abaixo para gerar e salvar automaticamente o arquivo{' '}
                <code className="font-mono text-zinc-200">.env</code> na raiz do projeto.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={checkConnections}
              disabled={checking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
            >
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              Verificar Status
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
                {backendOnline ? 'Online (Porta 8000)' : 'Offline'}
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
                {supabaseReady ? 'Conectado' : 'Salvando Local'}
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
                {geminiReady ? 'API Ativa' : 'Chave Pendente'}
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
              <p className="mt-2 text-xs font-medium text-zinc-200">Mapas &amp; Fotos</p>
              <p className="text-[11px] text-zinc-500">
                {pexelsReady ? 'Pexels Ativo' : placesReady ? 'Places Ativo' : 'OSM Grátis Ativo'}
              </p>
            </div>
          </div>

          {/* Interactive .env Generator Form */}
          <form
            onSubmit={handleSaveEnvToDisk}
            className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Preencher &amp; Gerar Arquivo .env Direto Aqui
              </h3>
              <span className="text-[11px] text-zinc-500">
                Campos em branco mantêm os valores já salvos anteriormente
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-zinc-300">
                    Supabase Project URL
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
                  Supabase Anon Public Key
                </label>
                <input
                  type="password"
                  value={supabaseAnonKey}
                  onChange={(e) => setSupabaseAnonKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                  Supabase Service Role Key
                </label>
                <input
                  type="password"
                  value={supabaseServiceKey}
                  onChange={(e) => setSupabaseServiceKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-zinc-300">
                    Google Gemini API Key (IA + Fotos Studio)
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
                  placeholder="AIzaSy..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-zinc-300">
                    Pexels API Key (Opcional — Fotos Reais Studio)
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
                  placeholder="Opcional: chave Pexels"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                  Google Places API Key (Opcional — Mapas)
                </label>
                <input
                  type="password"
                  value={placesApiKey}
                  onChange={(e) => setPlacesApiKey(e.target.value)}
                  placeholder="Opcional (OSM já funciona sem chave)"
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

              <div className="flex flex-wrap gap-2 sm:col-span-2 sm:justify-end">
                <button
                  type="button"
                  onClick={handleCopyEnv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                >
                  {copiedEnv ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar .env
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadEnv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                >
                  <Download className="h-3.5 w-3.5 text-blue-400" />
                  Baixar .env
                </button>

                <button
                  type="submit"
                  disabled={savingEnv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingEnv ? 'Salvando...' : 'Gerar e Salvar .env na Raiz'}
                </button>
              </div>
            </div>

            {saveFeedback && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                {saveFeedback}
              </div>
            )}
            {saveError && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
                {saveError}
              </div>
            )}
          </form>

          {/* Compact Reference Guide */}
          <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2">
            <span className="block text-xs font-semibold text-zinc-100">
              Lembrete do Banco de Dados (Supabase — rodar apenas 1 vez)
            </span>
            <p className="text-xs text-zinc-400">
              No painel do Supabase, abra <strong className="text-zinc-200">SQL Editor → New query</strong>, cole o conteúdo do arquivo{' '}
              <code className="font-mono text-zinc-200">schema.sql</code> da raiz do projeto e clique em <strong className="text-zinc-200">Run</strong> antes de salvar seu primeiro cliente na nuvem.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
