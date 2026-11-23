import {
  BarChart3,
  FileText,
  Kanban,
  LayoutDashboard,
  Menu,
  Sparkles,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { isSupabaseConfigured } from '../../lib/supabase'
import type { ModuleId } from '../../types/agency'

interface SidebarProps {
  activeModule: ModuleId
  onSelectModule: (moduleId: ModuleId) => void
  clientsCount: number
  prospectsCount: number
}

interface NavItem {
  id: ModuleId
  label: string
  icon: typeof LayoutDashboard
  badge?: string
  count?: number
}

export function Sidebar({
  activeModule,
  onSelectModule,
  clientsCount,
  prospectsCount,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const navItems: NavItem[] = [
    {
      id: 'dashboard_clientes',
      label: 'Dashboard & Clientes',
      icon: LayoutDashboard,
      count: clientsCount,
    },
    {
      id: 'prospeccao',
      label: 'Prospecção',
      icon: Kanban,
      count: prospectsCount,
    },
    {
      id: 'performance',
      label: 'Performance',
      icon: BarChart3,
      badge: 'Fase 2',
    },
    {
      id: 'relatorios',
      label: 'Relatórios',
      icon: FileText,
      badge: 'Fase 2',
    },
    {
      id: 'estudio_criativo',
      label: 'Estúdio Criativo',
      icon: Sparkles,
      badge: 'Fase 3',
    },
  ]

  const handleSelect = (id: ModuleId) => {
    onSelectModule(id)
    setMobileOpen(false)
  }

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
            <p className="mt-0.5 pl-4 text-[11px] text-zinc-500">Operação Interna</p>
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

        <nav className="space-y-1" aria-label="Navegação principal">
          {navItems.map((item) => {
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

                {item.badge && (
                  <span className="ml-2 rounded border border-zinc-800 bg-zinc-900/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="border-t border-zinc-800/80 pt-4 px-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-500">Armazenamento</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isSupabaseConfigured ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {isSupabaseConfigured ? 'Supabase' : 'Mock Local'}
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-800 bg-[#111114]/95 px-4 py-3 backdrop-blur lg:hidden">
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

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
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
