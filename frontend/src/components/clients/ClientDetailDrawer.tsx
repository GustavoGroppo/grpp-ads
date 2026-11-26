import {
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  Pencil,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  cleanDomain,
  formatBRL,
  getInitials,
  normalizeUrl,
} from '../../lib/formatters'
import { clientsService } from '../../services/clientsService'
import {
  operationsService,
  PILLAR_LABELS,
} from '../../services/operationsService'
import type {
  ChecklistTask,
  Client,
  ClientInput,
  ModuleId,
  ServicePillar,
} from '../../types/agency'

interface ClientDetailDrawerProps {
  client: Client | null
  onClose: () => void
  onEdit: (client: Client) => void
  onQuickUpdate: (id: string, patch: Partial<ClientInput>) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onNavigateModule: (moduleId: ModuleId) => void
}

type DrawerTab = 'geral' | 'onboarding' | 'brandkit' | 'historico'

export function ClientDetailDrawer({
  client,
  onClose,
  onEdit,
  onQuickUpdate,
  onDelete,
  onNavigateModule,
}: ClientDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('geral')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [checklist, setChecklist] = useState<ChecklistTask[]>([])

  useEffect(() => {
    if (!client) return
    operationsService.getChecklist(client).then(setChecklist)
  }, [client])

  if (!client) return null

  const handleToggleTask = async (taskKey: string) => {
    const next = await operationsService.toggleChecklistTask(client, taskKey)
    setChecklist(next)
  }

  const handleCopy = async (label: string, value: string) => {
    if (!value) return
    await navigator.clipboard.writeText(value)
    setCopiedKey(label)
    setTimeout(() => setCopiedKey(null), 1500)
  }

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      const url = await clientsService.uploadLogo(file)
      await onQuickUpdate(client.id, { logo_url: url })
    } finally {
      setUploading(false)
    }
  }

  const statusBadge = {
    ativo: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    pausado: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    cancelado: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  }[client.status]

  const statusLabel = {
    ativo: 'Ativo',
    pausado: 'Pausado',
    cancelado: 'Cancelado',
  }[client.status]

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-xs"
        onClick={() => {
          setConfirmDelete(false)
          onClose()
        }}
      />

      <aside className="relative z-50 flex h-full w-full max-w-xl flex-col border-l border-zinc-800 bg-[#111114] shadow-2xl">
        {/* Header */}
        <div className="border-b border-zinc-800 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {client.logo_url ? (
                <img
                  src={client.logo_url}
                  alt={client.name}
                  className="h-11 w-11 rounded-lg border border-zinc-800 bg-zinc-900 object-cover"
                />
              ) : (
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-800 text-xs font-semibold text-zinc-100"
                  style={{ backgroundColor: `${client.brand_colors.primary}22` }}
                >
                  {getInitials(client.name)}
                </div>
              )}

              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-semibold text-zinc-50">
                    {client.name}
                  </h2>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadge}`}
                  >
                    {statusLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {client.niche || 'Sem nicho definido'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onEdit(client)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false)
                  onClose()
                }}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                aria-label="Fechar ficha"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="mt-5 flex flex-wrap gap-1 border-b border-zinc-800/0">
            {(
              [
                ['geral', 'Geral & Integrações'],
                ['onboarding', 'Onboarding (4 Pilares)'],
                ['brandkit', 'Brand Kit'],
                ['historico', 'Histórico'],
              ] as const
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === tabId
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {activeTab === 'geral' && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/50 p-3.5">
                  <span className="text-[11px] text-zinc-500">Mensalidade</span>
                  <p className="mt-1 font-mono text-base font-semibold text-zinc-100 tabular-nums">
                    {formatBRL(client.monthly_fee)}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/50 p-3.5">
                  <span className="text-[11px] text-zinc-500">Vencimento</span>
                  <p className="mt-1 font-mono text-base font-semibold text-zinc-100 tabular-nums">
                    Dia {String(client.billing_day).padStart(2, '0')}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/50 p-3.5">
                  <span className="text-[11px] text-zinc-500">Site</span>
                  {client.website_url ? (
                    <a
                      href={normalizeUrl(client.website_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate text-xs font-medium text-blue-400 hover:text-blue-300"
                    >
                      <span className="truncate">{cleanDomain(client.website_url)}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <p className="mt-1.5 text-xs text-zinc-500">Não informado</p>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                  IDs de Integração
                </h3>
                <div className="divide-y divide-zinc-800/80 rounded-lg border border-zinc-800/90 bg-zinc-900/40">
                  {[
                    { key: 'gads', label: 'Google Ads ID', value: client.google_ads_id },
                    { key: 'ga4', label: 'GA4 Property ID', value: client.ga4_property_id },
                    { key: 'meta', label: 'Meta Ads ID', value: client.meta_ads_id },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between px-4 py-3"
                    >
                      <span className="text-xs text-zinc-400">{item.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-zinc-200">
                          {item.value || '—'}
                        </span>
                        {item.value && (
                          <button
                            type="button"
                            onClick={() => handleCopy(item.key, item.value)}
                            className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                            aria-label={`Copiar ${item.label}`}
                          >
                            {copiedKey === item.key ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                  Notas Operacionais
                </h3>
                <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/40 p-4 text-sm leading-relaxed text-zinc-300">
                  {client.notes || 'Nenhuma observação registrada.'}
                </div>
              </div>
            </>
          )}

          {activeTab === 'brandkit' && (
            <>
              <div className="flex items-center justify-between rounded-lg border border-zinc-800/90 bg-zinc-900/40 p-4">
                <div className="flex items-center gap-3.5">
                  {client.logo_url ? (
                    <img
                      src={client.logo_url}
                      alt={client.name}
                      className="h-14 w-14 rounded-lg border border-zinc-800 bg-zinc-950 object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-14 w-14 items-center justify-center rounded-lg border border-zinc-800 text-sm font-semibold text-zinc-100"
                      style={{ backgroundColor: `${client.brand_colors.primary}26` }}
                    >
                      {getInitials(client.name)}
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-medium text-zinc-100">Logo da Marca</p>
                    <p className="text-xs text-zinc-500">
                      Usada em relatórios PDF e criativos
                    </p>
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Enviando...' : 'Atualizar Logo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                  Paleta de Cores
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      ['Primária', client.brand_colors.primary],
                      ['Secundária', client.brand_colors.secondary],
                      ['Destaque', client.brand_colors.accent],
                    ] as const
                  ).map(([label, hex]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleCopy(label, hex)}
                      className="group flex items-center gap-2.5 rounded-lg border border-zinc-800/90 bg-zinc-900/40 p-3 text-left hover:border-zinc-700"
                    >
                      <span
                        className="h-7 w-7 shrink-0 rounded-md border border-white/10"
                        style={{ backgroundColor: hex }}
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] text-zinc-500">{label}</p>
                        <p className="font-mono text-xs text-zinc-200">
                          {copiedKey === label ? 'Copiado!' : hex}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                  Tom de Voz
                </h3>
                <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/40 p-4 text-sm leading-relaxed text-zinc-300">
                  {client.tone_of_voice || 'Nenhum tom de voz configurado.'}
                </div>
              </div>
            </>
          )}

          {activeTab === 'onboarding' && (
            <div className="space-y-5">
              <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/50 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">
                    Progresso Geral de Implantação (SOP)
                  </span>
                  <span className="font-mono text-blue-400">
                    {checklist.filter((t) => t.completed).length}/{checklist.length} concluídas
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-blue-500 transition-all"
                    style={{
                      width: `${
                        checklist.length > 0
                          ? Math.round(
                              (checklist.filter((t) => t.completed).length /
                                checklist.length) *
                                100,
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {(
                ['landing_page', 'google_ads', 'gbp', 'automation'] as ServicePillar[]
              ).map((pillar) => {
                const items = checklist.filter((t) => t.pillar === pillar)
                if (items.length === 0) return null
                const doneCount = items.filter((t) => t.completed).length
                return (
                  <div
                    key={pillar}
                    className="rounded-lg border border-zinc-800/90 bg-zinc-900/30 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                        {PILLAR_LABELS[pillar]}
                      </h4>
                      <span className="font-mono text-[11px] text-zinc-500">
                        {doneCount}/{items.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {items.map((task) => (
                        <button
                          key={task.task_key}
                          type="button"
                          onClick={() => handleToggleTask(task.task_key)}
                          className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-zinc-800/60"
                        >
                          {task.completed ? (
                            <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          )}
                          <span
                            className={
                              task.completed
                                ? 'text-zinc-500 line-through'
                                : 'text-zinc-200'
                            }
                          >
                            {task.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {activeTab === 'historico' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/40 p-5">
                <p className="text-sm font-medium text-zinc-100">
                  Snapshots de Performance
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Os dados mensais de investimento, cliques, conversões e sessões serão
                  carregados aqui automaticamente após ativar a importação CSV e APIs na
                  Fase 2.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-400">
                    Google Ads: {client.google_ads_id || 'pendente'}
                  </span>
                  <span className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-400">
                    GA4: {client.ga4_property_id || 'pendente'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onNavigateModule('performance')
                  }}
                  className="mt-4 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  Abrir módulo de Performance
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Delete Zone */}
        <div className="flex items-center justify-between border-t border-zinc-800 px-6 py-3.5">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir cliente
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-300">Confirmar exclusão?</span>
              <button
                type="button"
                onClick={async () => {
                  await onDelete(client.id)
                  setConfirmDelete(false)
                  onClose()
                }}
                className="rounded bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-500"
              >
                Sim, excluir
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
              >
                Cancelar
              </button>
            </div>
          )}

          <span className="font-mono text-[11px] text-zinc-600">
            ID: {client.id}
          </span>
        </div>
      </aside>
    </div>
  )
}
