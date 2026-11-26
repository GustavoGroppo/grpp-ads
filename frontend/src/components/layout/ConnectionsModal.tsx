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
  Server,
  Sparkles,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { API_BASE_URL, isSupabaseConfigured } from '../../lib/supabase'
import type { SystemHealthStatus } from '../../types/agency'

interface ConnectionsModalProps {
  open: boolean
  onClose: () => void
}

const ENV_TEMPLATE = `# Cole este arquivo como .env na raiz da pasta grpp-ads\\

# 1. Supabase (PostgreSQL + Storage)
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key-aqui
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sua-service-role-key-aqui
SUPABASE_STORAGE_BUCKET=agency-assets

# 2. Inteligência Artificial & Fotos IA (Google Gemini + Imagen - AI Studio)
GEMINI_API_KEY=sua-gemini-api-key-aqui
GEMINI_MODEL=gemini-2.5-flash
GEMINI_IMAGE_MODEL=imagen-3.0-generate-002

# 3. Banco de Fotos Studio Pexels (Opcional gratuito p/ Estúdio Criativo)
PEXELS_API_KEY=

# 4. Google Places API (Opcional - OpenStreetMap já funciona sem chave)
GOOGLE_PLACES_API_KEY=

# 5. Identidade da Sua Agência (para Propostas e Relatórios PDF)
AGENCY_NAME=Sua Agência
`

export function ConnectionsModal({ open, onClose }: ConnectionsModalProps) {
  const [health, setHealth] = useState<SystemHealthStatus | null>(null)
  const [backendOnline, setBackendOnline] = useState(false)
  const [checking, setChecking] = useState(false)
  const [copiedEnv, setCopiedEnv] = useState(false)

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
    isSupabaseConfigured && Boolean(health?.services.supabase_configured ?? isSupabaseConfigured)
  const geminiReady = Boolean(health?.services.gemini_configured)
  const placesReady = Boolean(health?.services.google_places_configured)

  const handleCopyEnv = async () => {
    await navigator.clipboard.writeText(ENV_TEMPLATE)
    setCopiedEnv(true)
    setTimeout(() => setCopiedEnv(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#0d0d10] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Central de Conexões &amp; Configuração Inicial
              </h2>
              <p className="text-xs text-zinc-400">
                Conecte seu banco e chaves de API no arquivo <code className="font-mono text-zinc-200">.env</code> na raiz do projeto para operar 100% em produção.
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
              <p className="mt-2 text-xs font-medium text-zinc-200">Gemini IA</p>
              <p className="text-[11px] text-zinc-500">
                {geminiReady ? 'API Ativa' : 'Chave Pendente'}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3">
              <div className="flex items-center justify-between">
                <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    placesReady ? 'text-emerald-400' : 'text-blue-400'
                  }`}
                />
              </div>
              <p className="mt-2 text-xs font-medium text-zinc-200">Busca Empresas</p>
              <p className="text-[11px] text-zinc-500">
                {placesReady ? 'Google Places API' : 'OpenStreetMap Grátis'}
              </p>
            </div>
          </div>

          {/* Step-by-Step Instructions */}
          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-100">
                  1. Banco de Dados &amp; Arquivos (Supabase — Plano Gratuito)
                </span>
                <a
                  href="https://supabase.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline"
                >
                  Abrir Supabase
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <ol className="list-decimal space-y-1 pl-4 text-xs text-zinc-400">
                <li>Crie um projeto no Supabase e abra o menu <strong className="text-zinc-200">SQL Editor</strong>.</li>
                <li>Cole o conteúdo do arquivo <code className="font-mono text-zinc-200">schema.sql</code> da raiz do projeto e clique em <strong className="text-zinc-200">Run</strong> (isso cria todas as tabelas e o bucket de logos/PDFs).</li>
                <li>Vá em <strong className="text-zinc-200">Project Settings → API</strong> e copie <code className="font-mono text-zinc-200">Project URL</code>, <code className="font-mono text-zinc-200">anon public</code> e <code className="font-mono text-zinc-200">service_role</code>.</li>
              </ol>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-100">
                  2. Inteligência Artificial + Fotografia IA (Google Gemini &amp; Imagen)
                </span>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline"
                >
                  Gerar Chave Grátis
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-xs text-zinc-400">
                Crie sua API Key gratuita no Google AI Studio e preencha <code className="font-mono text-zinc-200">GEMINI_API_KEY</code> no <code className="font-mono text-zinc-200">.env</code>. Isso libera fotos publicitárias por IA no Estúdio Criativo, títulos 10/10 pelo site, pitch e análises executivas.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-100">
                  3. Banco de Fotos Studio em Alta Resolução (Pexels — Gratuito, Opcional)
                </span>
                <a
                  href="https://www.pexels.com/api/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline"
                >
                  API Pexels Grátis
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-xs text-zinc-400">
                Para buscar fotos comerciais de estúdio no Estúdio Criativo com máxima qualidade, gere uma chave gratuita da API Pexels e preencha <code className="font-mono text-zinc-200">PEXELS_API_KEY</code> (você também pode subir fotos reais do seu computador a qualquer momento).
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-100">
                  4. Prospecção Local (OpenStreetMap já ativo · Google Places opcional)
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                O radar já busca empresas reais via <strong className="text-zinc-200">OpenStreetMap</strong> gratuitamente sem chave. Se quiser puxar também notas (estrelas) e telefones diretos do Google Maps, ative a Places API (New) no Google Cloud e preencha <code className="font-mono text-zinc-200">GOOGLE_PLACES_API_KEY</code>.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-100">
                  5. Criar arquivo único <code className="font-mono text-blue-400">.env</code> na raiz (<code className="font-mono">grpp-ads\.env</code>)
                </span>
                <button
                  type="button"
                  onClick={handleCopyEnv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                >
                  {copiedEnv ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Modelo .env Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar Modelo .env
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-40 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-300">
                {ENV_TEMPLATE}
              </pre>
              <p className="text-[11px] text-zinc-500">
                Após salvar o arquivo <code className="font-mono text-zinc-300">.env</code>, feche o app e execute <code className="font-mono text-zinc-300">.\start.bat</code> novamente para aplicar as novas conexões no build.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
