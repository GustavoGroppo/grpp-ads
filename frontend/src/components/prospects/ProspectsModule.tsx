import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { Compass, MapPin, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  PROSPECT_STAGES,
  type Client,
  type ClientInput,
  type Prospect,
  type ProspectInput,
  type ProspectStage,
} from '../../types/agency'
import { GbpAuditorTab } from '../operations/GbpAuditorTab'
import { ConvertClientModal } from './ConvertClientModal'
import { KanbanColumn } from './KanbanColumn'
import { LeadDetailDrawer } from './LeadDetailDrawer'
import { LeadFormModal } from './LeadFormModal'
import { PlacesSearchModal } from './PlacesSearchModal'
import { ProspectCard } from './ProspectCard'

interface ProspectsModuleProps {
  clients: Client[]
  prospects: Prospect[]
  onCreateProspect: (input: ProspectInput) => Promise<void>
  onUpdateProspect: (id: string, patch: Partial<ProspectInput>) => Promise<void>
  onDeleteProspect: (id: string) => Promise<void>
  onConvertToClient: (prospect: Prospect, clientInput: ClientInput) => Promise<void>
  onOpenConvertedClient: (clientId: string) => void
}

const VALID_STAGE_IDS = new Set<string>(PROSPECT_STAGES.map((s) => s.id))

export function ProspectsModule({
  clients,
  prospects,
  onCreateProspect,
  onUpdateProspect,
  onDeleteProspect,
  onConvertToClient,
  onOpenConvertedClient,
}: ProspectsModuleProps) {
  const [subTab, setSubTab] = useState<'kanban' | 'gbp'>('kanban')
  const [search, setSearch] = useState('')
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [overStage, setOverStage] = useState<ProspectStage | null>(null)
  const [selectedProspectId, setSelectedProspectId] = useState<string | null>(null)
  const [leadModalOpen, setLeadModalOpen] = useState(false)
  const [placesModalOpen, setPlacesModalOpen] = useState(false)
  const [convertTarget, setConvertTarget] = useState<Prospect | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const filteredProspects = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return prospects
    return prospects.filter(
      (p) =>
        p.company_name.toLowerCase().includes(term) ||
        p.niche.toLowerCase().includes(term) ||
        p.city.toLowerCase().includes(term),
    )
  }, [prospects, search])

  const prospectsByStage = useMemo(() => {
    const grouped: Record<ProspectStage, Prospect[]> = {
      novo: [],
      contato_feito: [],
      reuniao: [],
      proposta: [],
      fechado: [],
      perdido: [],
    }
    for (const p of filteredProspects) {
      grouped[p.stage]?.push(p)
    }
    return grouped
  }, [filteredProspects])

  const activeDragProspect = useMemo(
    () => prospects.find((p) => p.id === activeDragId) ?? null,
    [prospects, activeDragId],
  )

  const selectedProspect = useMemo(
    () => prospects.find((p) => p.id === selectedProspectId) ?? null,
    [prospects, selectedProspectId],
  )

  const existingNames = useMemo(
    () => new Set(prospects.map((p) => p.company_name.toLowerCase())),
    [prospects],
  )

  const resolveStageFromOver = (overId: string): ProspectStage | null => {
    if (VALID_STAGE_IDS.has(overId)) {
      return overId as ProspectStage
    }
    const targetProspect = prospects.find((p) => p.id === overId)
    return targetProspect ? targetProspect.stage : null
  }

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id))
  }

  const handleDragOver = (event: DragOverEvent) => {
    if (!event.over) {
      setOverStage(null)
      return
    }
    setOverStage(resolveStageFromOver(String(event.over.id)))
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveDragId(null)
    setOverStage(null)

    if (!over) return

    const draggedId = String(active.id)
    const draggedProspect = prospects.find((p) => p.id === draggedId)
    if (!draggedProspect) return

    const targetStage = resolveStageFromOver(String(over.id))
    if (!targetStage || targetStage === draggedProspect.stage) return

    await onUpdateProspect(draggedId, { stage: targetStage })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Prospecção, Webscraping & Google Meu Negócio
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Encontre empresas sem site, gere sites vitrine, audite o Perfil Google e converta leads em clientes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#111114] p-1">
            <button
              type="button"
              onClick={() => setSubTab('kanban')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === 'kanban'
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Funil Kanban & Scraper
            </button>
            <button
              type="button"
              onClick={() => setSubTab('gbp')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === 'gbp'
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              Google Meu Negócio & QR 5★
            </button>
          </div>

          {subTab === 'kanban' && (
            <>
              <button
                id="btn-places-search"
                type="button"
                onClick={() => setPlacesModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-900"
              >
                <Compass className="h-4 w-4 text-blue-400" />
                Varredura Webscraping
              </button>
              <button
                id="btn-new-prospect"
                type="button"
                onClick={() => setLeadModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                Novo Lead
              </button>
            </>
          )}
        </div>
      </div>

      {subTab === 'gbp' ? (
        <GbpAuditorTab clients={clients} />
      ) : (
        <>

      {/* Executive Pipeline Funnel Strip */}
      <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Total no Funil
              </p>
              <p className="font-mono text-lg font-semibold text-zinc-100 tabular-nums">
                {prospects.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Em Negociação
              </p>
              <p className="font-mono text-lg font-semibold text-blue-400 tabular-nums">
                {prospectsByStage.reuniao.length + prospectsByStage.proposta.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Fechados
              </p>
              <p className="font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                {prospectsByStage.fechado.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Taxa de Conversão
              </p>
              <p className="font-mono text-lg font-semibold text-zinc-100 tabular-nums">
                {prospects.length > 0
                  ? `${Math.round((prospectsByStage.fechado.length / prospects.length) * 100)}%`
                  : '0%'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {PROSPECT_STAGES.map((stage) => (
              <div
                key={stage.id}
                className="flex items-center gap-1.5 text-[11px] text-zinc-400"
              >
                <span className={`h-2 w-2 rounded-full ${stage.dotColor}`} />
                <span>{stage.label}</span>
                <span className="font-mono font-semibold text-zinc-200 tabular-nums">
                  {prospectsByStage[stage.id].length}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Proportional segmented bar */}
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
          {PROSPECT_STAGES.map((stage) => {
            const count = prospectsByStage[stage.id].length
            const pct =
              filteredProspects.length > 0
                ? (count / filteredProspects.length) * 100
                : 0
            if (pct <= 0) return null
            return (
              <div
                key={stage.id}
                style={{ width: `${pct}%` }}
                title={`${stage.label}: ${count}`}
                className={`${stage.dotColor} transition-all duration-300`}
              />
            )
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por empresa, nicho ou cidade..."
            className="w-full rounded-lg border border-zinc-800 bg-[#111114] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <p className="font-mono text-xs text-zinc-500 tabular-nums">
          {filteredProspects.length} lead{filteredProspects.length === 1 ? '' : 's'} no funil
        </p>
      </div>

      {/* Kanban Board */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {PROSPECT_STAGES.map((stage) => (
            <KanbanColumn
              key={stage.id}
              id={stage.id}
              label={stage.label}
              dotColor={stage.dotColor}
              prospects={prospectsByStage[stage.id]}
              isActiveDropTarget={overStage === stage.id}
              onSelectProspect={(p) => setSelectedProspectId(p.id)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeDragProspect ? (
            <div className="w-72 rotate-1">
              <ProspectCard prospect={activeDragProspect} isDragOverlay />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Drawers & Modals */}
      {selectedProspect && (
        <LeadDetailDrawer
          key={`${selectedProspect.id}-${selectedProspect.stage}-${selectedProspect.converted_client_id ?? 'open'}`}
          prospect={selectedProspect}
          onClose={() => setSelectedProspectId(null)}
          onUpdate={onUpdateProspect}
          onDelete={onDeleteProspect}
          onRequestConvert={(prospect) => setConvertTarget(prospect)}
          onOpenConvertedClient={(clientId) => {
            setSelectedProspectId(null)
            onOpenConvertedClient(clientId)
          }}
        />
      )}

      {leadModalOpen && (
        <LeadFormModal
          onClose={() => setLeadModalOpen(false)}
          onSubmit={onCreateProspect}
        />
      )}

      <PlacesSearchModal
        open={placesModalOpen}
        existingNames={existingNames}
        onClose={() => setPlacesModalOpen(false)}
        onAddProspect={onCreateProspect}
      />

      {convertTarget && (
        <ConvertClientModal
          key={convertTarget.id}
          prospect={convertTarget}
          onClose={() => setConvertTarget(null)}
          onConfirm={async (prospect, clientInput) => {
            await onConvertToClient(prospect, clientInput)
            setSelectedProspectId(null)
          }}
        />
      )}
        </>
      )}
    </div>
  )
}
