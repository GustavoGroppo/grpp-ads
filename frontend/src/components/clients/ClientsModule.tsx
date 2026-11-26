import { ExternalLink, KeyRound, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts'
import {
  cleanDomain,
  formatBRL,
  getInitials,
  getUpcomingBillings,
  normalizeUrl,
} from '../../lib/formatters'
import type { Client, ClientInput, ClientStatus, ModuleId } from '../../types/agency'
import { ClientDetailDrawer } from './ClientDetailDrawer'
import { ClientFormModal } from './ClientFormModal'

interface ClientsModuleProps {
  clients: Client[]
  selectedClientId: string | null
  onSelectClientId: (id: string | null) => void
  onCreateClient: (input: ClientInput) => Promise<void>
  onUpdateClient: (id: string, patch: Partial<ClientInput>) => Promise<void>
  onDeleteClient: (id: string) => Promise<void>
  onNavigateModule: (moduleId: ModuleId) => void
  onOpenConnections?: () => void
}

export function ClientsModule({
  clients,
  selectedClientId,
  onSelectClientId,
  onCreateClient,
  onUpdateClient,
  onDeleteClient,
  onNavigateModule,
  onOpenConnections,
}: ClientsModuleProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'todos' | ClientStatus>('todos')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingClient, setEditingClient] = useState<Client | null>(null)

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  )

  const stats = useMemo(() => {
    const active = clients.filter((c) => c.status === 'ativo')
    const paused = clients.filter((c) => c.status === 'pausado')
    const mrr = active.reduce((sum, c) => sum + Number(c.monthly_fee || 0), 0)
    const arr = mrr * 12
    const avgTicket = active.length > 0 ? mrr / active.length : 0
    const upcoming = getUpcomingBillings(clients, 3)

    const mrrTrend =
      mrr > 0
        ? [
            { m: 'M-5', mrr },
            { m: 'M-4', mrr },
            { m: 'M-3', mrr },
            { m: 'M-2', mrr },
            { m: 'M-1', mrr },
            { m: 'Atual', mrr },
          ]
        : [
            { m: 'Atual', mrr: 0 },
          ]

    return {
      mrr,
      arr,
      avgTicket,
      activeCount: active.length,
      pausedCount: paused.length,
      totalCount: clients.length,
      upcoming,
      mrrTrend,
    }
  }, [clients])

  const filteredClients = useMemo(() => {
    const term = search.trim().toLowerCase()
    return clients.filter((client) => {
      if (statusFilter !== 'todos' && client.status !== statusFilter) return false
      if (!term) return true
      return (
        client.name.toLowerCase().includes(term) ||
        client.niche.toLowerCase().includes(term)
      )
    })
  }, [clients, search, statusFilter])

  const handleOpenCreate = () => {
    setEditingClient(null)
    setModalOpen(true)
  }

  const handleOpenEdit = (client: Client) => {
    setEditingClient(client)
    setModalOpen(true)
  }

  const handleSubmitForm = async (input: ClientInput, clientId?: string) => {
    if (clientId) {
      await onUpdateClient(clientId, input)
    } else {
      await onCreateClient(input)
    }
  }

  const statusConfig: Record<ClientStatus, { label: string; dot: string; text: string }> = {
    ativo: { label: 'Ativo', dot: 'bg-emerald-400', text: 'text-emerald-300' },
    pausado: { label: 'Pausado', dot: 'bg-amber-400', text: 'text-amber-300' },
    cancelado: { label: 'Cancelado', dot: 'bg-zinc-500', text: 'text-zinc-400' },
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Dashboard & Controle de Clientes
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Faturamento recorrente (MRR/ARR), vencimentos e onboarding por cliente.
          </p>
        </div>

        <button
          id="btn-new-client"
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          Novo Cliente
        </button>
      </div>

      {/* Executive KPI + Mini MRR Chart Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">MRR Ativo</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-zinc-50 tabular-nums">
            {formatBRL(stats.mrr)}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500">
            ARR Projetado:{' '}
            <span className="font-mono text-zinc-300 tabular-nums">
              {formatBRL(stats.arr)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <span className="text-xs font-medium text-zinc-400">Base de Clientes</span>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-zinc-50 tabular-nums">
            {stats.activeCount} ativos
          </p>
          <p className="mt-1.5 text-xs text-zinc-500">
            Ticket médio:{' '}
            <span className="font-mono text-zinc-300 tabular-nums">
              {formatBRL(stats.avgTicket)}
            </span>{' '}
            · {stats.pausedCount} pausado
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <span className="text-xs font-medium text-zinc-400">
            Próximas Cobranças
          </span>
          <div className="mt-2.5 space-y-1.5">
            {stats.upcoming.length === 0 ? (
              <p className="text-xs text-zinc-500">Nenhum cliente ativo.</p>
            ) : (
              stats.upcoming.map(({ client, daysUntil }) => (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => onSelectClientId(client.id)}
                  className="flex w-full items-center justify-between rounded px-1 py-0.5 text-left text-xs transition-colors hover:bg-zinc-800/60"
                >
                  <span className="truncate font-medium text-zinc-200">
                    {client.name}
                  </span>
                  <span
                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      daysUntil <= 3
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'text-zinc-400'
                    }`}
                  >
                    Dia {String(client.billing_day).padStart(2, '0')} ·{' '}
                    {daysUntil === 0 ? 'Hoje' : `${daysUntil}d`}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Crescimento MRR (6m)
            </span>
            <span className="font-mono text-[11px] text-blue-400">
              {formatBRL(stats.mrr)}
            </span>
          </div>
          <div className="mt-2 h-16 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.mrrTrend}>
                <defs>
                  <linearGradient id="mrrMini" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="m" hide />
                <Tooltip
                  formatter={(v) => formatBRL(Number(v))}
                  contentStyle={{
                    backgroundColor: '#18181b',
                    borderColor: '#27272a',
                    borderRadius: '6px',
                    fontSize: '11px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="mrr"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#mrrMini)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente ou nicho..."
            className="w-full rounded-lg border border-zinc-800 bg-[#111114] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#111114] p-1">
          {(
            [
              ['todos', 'Todos'],
              ['ativo', 'Ativos'],
              ['pausado', 'Pausados'],
              ['cancelado', 'Cancelados'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                statusFilter === value
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Clients Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
        {filteredClients.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-medium text-zinc-200">
              {clients.length === 0
                ? 'Nenhum cliente cadastrado ainda'
                : 'Nenhum cliente encontrado neste filtro'}
            </p>
            <p className="mx-auto max-w-md text-xs text-zinc-500">
              {clients.length === 0
                ? 'Conecte suas chaves no arquivo .env (Supabase e Gemini IA) e cadastre seu primeiro cliente para acompanhar MRR, checklist e relatórios.'
                : 'Ajuste os filtros ou a busca acima.'}
            </p>
            {clients.length === 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {onOpenConnections && (
                  <button
                    type="button"
                    onClick={onOpenConnections}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-blue-400" />
                    Passo a Passo de Conexões
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Cadastrar 1º Cliente
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-800/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-4 py-3">Nicho</th>
                  <th className="px-4 py-3">Mensalidade</th>
                  <th className="px-4 py-3">Cobrança</th>
                  <th className="px-4 py-3">Integrações</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filteredClients.map((client) => {
                  const status = statusConfig[client.status]
                  return (
                    <tr
                      key={client.id}
                      onClick={() => onSelectClientId(client.id)}
                      className="cursor-pointer transition-colors hover:bg-zinc-900/70"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {client.logo_url ? (
                            <img
                              src={client.logo_url}
                              alt={client.name}
                              className="h-8 w-8 rounded-md border border-zinc-800 object-cover"
                            />
                          ) : (
                            <div
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 text-[11px] font-semibold text-zinc-100"
                              style={{
                                backgroundColor: `${client.brand_colors.primary}20`,
                              }}
                            >
                              {getInitials(client.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-100">
                              {client.name}
                            </p>
                            {client.website_url && (
                              <a
                                href={normalizeUrl(client.website_url)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-blue-400"
                              >
                                {cleanDomain(client.website_url)}
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-zinc-300">
                        {client.niche || '—'}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs font-medium text-zinc-100 tabular-nums">
                        {formatBRL(client.monthly_fee)}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs text-zinc-400 tabular-nums">
                        Dia {String(client.billing_day).padStart(2, '0')}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              client.google_ads_id
                                ? 'bg-zinc-800 text-zinc-200'
                                : 'bg-zinc-900 text-zinc-600'
                            }`}
                          >
                            Ads
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              client.ga4_property_id
                                ? 'bg-zinc-800 text-zinc-200'
                                : 'bg-zinc-900 text-zinc-600'
                            }`}
                          >
                            GA4
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              client.meta_ads_id
                                ? 'bg-zinc-800 text-zinc-200'
                                : 'bg-zinc-900 text-zinc-600'
                            }`}
                          >
                            Meta
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${status.text}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals & Drawers */}
      <ClientDetailDrawer
        client={selectedClient}
        onClose={() => onSelectClientId(null)}
        onEdit={handleOpenEdit}
        onQuickUpdate={onUpdateClient}
        onDelete={onDeleteClient}
        onNavigateModule={onNavigateModule}
      />

      {modalOpen && (
        <ClientFormModal
          key={editingClient?.id ?? 'new-client'}
          editingClient={editingClient}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSubmitForm}
        />
      )}
    </div>
  )
}
