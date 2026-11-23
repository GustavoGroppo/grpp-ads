import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Prospect, ProspectStage } from '../../types/agency'
import { ProspectCard } from './ProspectCard'

interface KanbanColumnProps {
  id: ProspectStage
  label: string
  dotColor: string
  prospects: Prospect[]
  isActiveDropTarget: boolean
  onSelectProspect: (prospect: Prospect) => void
}

export function KanbanColumn({
  id,
  label,
  dotColor,
  prospects,
  isActiveDropTarget,
  onSelectProspect,
}: KanbanColumnProps) {
  const { setNodeRef } = useDroppable({
    id,
    data: {
      type: 'column',
      stage: id,
    },
  })

  return (
    <div
      className={`flex w-72 shrink-0 flex-col rounded-xl border transition-colors ${
        isActiveDropTarget
          ? 'border-blue-500/40 bg-[#14161d]'
          : 'border-zinc-800/80 bg-[#111114]'
      }`}
    >
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-3.5 py-3">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${dotColor}`} />
          <h3 className="text-xs font-semibold text-zinc-200">{label}</h3>
        </div>
        <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
          {prospects.length}
        </span>
      </div>

      <div
        ref={setNodeRef}
        className="flex min-h-[380px] flex-1 flex-col gap-2.5 p-2.5"
      >
        <SortableContext
          items={prospects.map((p) => p.id)}
          strategy={verticalListSortingStrategy}
        >
          {prospects.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-zinc-800/70 p-4 text-center text-[11px] text-zinc-600">
              Arraste um lead para cá
            </div>
          ) : (
            prospects.map((prospect) => (
              <ProspectCard
                key={prospect.id}
                prospect={prospect}
                onClick={onSelectProspect}
              />
            ))
          )}
        </SortableContext>
      </div>
    </div>
  )
}
