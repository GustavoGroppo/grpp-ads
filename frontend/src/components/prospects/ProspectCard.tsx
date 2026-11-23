import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CheckCircle2, Globe, Phone, Star } from 'lucide-react'
import { cleanDomain, getProspectOpportunities } from '../../lib/formatters'
import type { Prospect } from '../../types/agency'

interface ProspectCardProps {
  prospect: Prospect
  onClick?: (prospect: Prospect) => void
  isDragOverlay?: boolean
}

export function ProspectCard({
  prospect,
  onClick,
  isDragOverlay = false,
}: ProspectCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: prospect.id,
    data: {
      type: 'prospect',
      prospect,
    },
    disabled: isDragOverlay,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const opportunities = getProspectOpportunities(prospect)

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onClick?.(prospect)}
      className={`group cursor-grab rounded-lg border bg-[#16161a] p-3.5 transition-colors active:cursor-grabbing ${
        isDragging
          ? 'border-blue-500/40 opacity-40'
          : isDragOverlay
            ? 'border-blue-500/60 shadow-2xl'
            : 'border-zinc-800/90 hover:border-zinc-700 hover:bg-[#1a1a1f]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-medium leading-snug text-zinc-100">
          {prospect.company_name}
        </h4>
        {prospect.converted_client_id && (
          <span
            title="Convertido em cliente"
            className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400"
          >
            <CheckCircle2 className="h-3 w-3" />
            Cliente
          </span>
        )}
      </div>

      <p className="mt-1 truncate text-xs text-zinc-400">
        {[prospect.niche, prospect.city].filter(Boolean).join(' · ') || 'Lead local'}
      </p>

      {opportunities.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {opportunities.map((flag) => (
            <span
              key={flag}
              className="rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
            >
              {flag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-zinc-800/70 pt-2.5 text-[11px] text-zinc-500">
        <div className="flex items-center gap-2.5">
          {prospect.google_rating !== null && (
            <span className="inline-flex items-center gap-1 font-mono text-zinc-300 tabular-nums">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {prospect.google_rating.toFixed(1)}
              <span className="text-zinc-500">({prospect.reviews_count})</span>
            </span>
          )}
          {prospect.website_url && (
            <span className="inline-flex items-center gap-1 truncate max-w-[110px]">
              <Globe className="h-3 w-3 shrink-0" />
              <span className="truncate">{cleanDomain(prospect.website_url)}</span>
            </span>
          )}
        </div>

        {prospect.phone && (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400">
            <Phone className="h-2.5 w-2.5" />
            {prospect.phone.slice(-9)}
          </span>
        )}
      </div>
    </div>
  )
}
