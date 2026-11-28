import {
  BarChart3,
  Calculator,
  Download,
  FileText,
  Kanban,
  KeyRound,
  LayoutDashboard,
  Menu,
  Megaphone,
  Sparkles,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ModuleId } from '../../types/agency'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface SidebarProps {
  activeModule: ModuleId
  onSelectModule: (moduleId: ModuleId) => void
  clientsCount: number
  prospectsCount: number
  isDesktopApp: boolean
  supabaseConnected: boolean
  onOpenConnections: () => void
}

interface NavItem {
  id: ModuleId
  label: string
  icon: typeof LayoutDashboard
  count?: number
  group: 'vendas' | 'operacao'
}

export function Sidebar({
  activeModule,
  onSelectModule,
  clientsCount,
  prospectsCount,
  isDesktopApp,
  supabaseConnected,
  onOpenConnections,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstallApp = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null)
    }
  }

  const navItems: NavItem[] = [
    {
      id: 'dashboard_clientes',
      label: 'Dashboard & Clientes',
      icon: LayoutDashboard,
      count: clientsCount,
      group: 'vendas',
    },
    {
      id: 'prospeccao',
      label: 'Prospecção & GBP',
      icon: Kanban,
      count: prospectsCount,
      group: 'vendas',
    },
    {
      id: 'propostas_precos',
      label: 'Propostas & Preços',
      icon: Calculator,
      group: 'vendas',
    },
    {
      id: 'central_solo',
      label: 'Central Solo · Rotina',
      icon: Zap,
      group: 'operacao',
    },
    {
      id: 'google_ads',
      label: 'Google Ads 10/10',
      icon: Megaphone,
      group: 'operacao',
    },
    {
      id: 'performance',
      label: 'Performance & Gráficos',
      icon: BarChart3,
      group: 'operacao',
    },
    {
      id: 'relatorios',
      label: 'Relatórios & Monitor',
      icon: FileText,
      group: 'operacao',
    },
    {
      id: 'estudio_criativo',
      label: 'Estúdio Criativo',
      icon: Sparkles,
      group: 'operacao',
    },
  ]

  const handleSelect = (id: ModuleId) => {
    onSelectModule(id)
    setMobileOpen(false)
  }

  const renderGroup = (title: string, group: 'vendas' | 'operacao') => (
    <div className="space-y-1">
      <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
        {title}
      </p>
      {navItems
        .filter((item) => item.group === group)
        .map((item) => {
          const Icon = item.icon
          const isActive = activeModule === item.id
          return (
            <button
              key={item.id}
              id={`nav-${item.id}`}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-zinc-800/90 text-zinc-50'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-blue-400'
                      : 'text-zinc-500 group-hover:text-zinc-300'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>

              {item.count !== undefined && (
                <span
                  className={`ml-2 rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    isActive
                      ? 'bg-zinc-700/80 text-zinc-200'
                      : 'text-zinc-500 group-hover:text-zinc-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          )
        })}
    </div>
  )

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#111114] border-r border-zinc-800/90 px-3 py-5">
      <div>
        <div className="mb-6 flex items-center justify-between px-2.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-blue-500" />
              <span className="text-sm font-semibold tracking-tight text-zinc-50">
                Agency OS
              </span>
            </div>
            <p className="mt-0.5 pl-4 text-[11px] text-zinc-500">
              Operação Solo-Founder
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-5" aria-label="Navegação principal">
          {renderGroup('Vendas & Clientes', 'vendas')}
          {renderGroup('Execução & Entrega', 'operacao')}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-zinc-800/80 pt-4 px-1.5">
        {installPrompt && !isDesktopApp && (
          <button
            type="button"
            onClick={handleInstallApp}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
          >
            <Download className="h-3.5 w-3.5" />
            Instalar Aplicativo
          </button>
        )}

        <button
          type="button"
          onClick={onOpenConnections}
          className="flex w-full items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-2.5 py-2 text-xs transition-colors hover:border-zinc-700 hover:bg-zinc-900"
        >
          <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
            <KeyRound className="h-3.5 w-3.5 text-blue-400" />
            Conexões &amp; .env
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-zinc-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                supabaseConnected ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {supabaseConnected ? 'Conectado' : 'Conectar'}
          </span>
        </button>
      </div>
    </div>
  )

  return (
    <>
      <header
        className={`sticky z-30 flex items-center justify-between border-b border-zinc-800 bg-[#111114]/95 px-4 py-3 backdrop-blur lg:hidden ${
          isDesktopApp ? 'top-[34px]' : 'top-0'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-blue-500" />
          <span className="text-sm font-semibold tracking-tight text-zinc-50">
            Agency OS
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-md border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800"
          aria-label="Abrir menu"
        >
          <Menu className="h-4 w-4" />
        </button>
      </header>

      <aside
        className={`hidden lg:fixed lg:bottom-0 lg:left-0 lg:z-30 lg:block lg:w-60 ${
          isDesktopApp ? 'lg:top-[34px]' : 'lg:top-0'
        }`}
      >
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-64 max-w-[80vw]">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
