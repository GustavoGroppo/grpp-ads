import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  formatBrFull,
  formatBrShort,
  localIsoDaysAgo,
  parseLocalIsoDate,
  toLocalIsoDate,
} from '../../lib/dateUtils'

export interface DateRangeValue {
  startDate: string
  endDate: string
  allTime: boolean
}

interface DateRangePickerProps {
  startDate: string
  endDate: string
  allTime?: boolean
  allowAllTime?: boolean
  allTimeLabel?: string
  availableDates?: Set<string>
  align?: 'left' | 'right'
  onChange: (range: DateRangeValue) => void
  onSyncRequested?: (range: { startDate: string; endDate: string }) => void
  syncLabel?: string
  syncing?: boolean
}

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const

const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const

const MONTHS_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const

function parseBrInputToIso(br: string, maxIso: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim())
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2015 || year > 2099) {
    return null
  }
  const probe = new Date(year, month - 1, day, 12, 0, 0, 0)
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null
  }
  const iso = toLocalIsoDate(probe)
  if (iso > maxIso) return maxIso
  return iso
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  if (!startIso || !endIso) return 0
  const s = parseLocalIsoDate(startIso)
  const e = parseLocalIsoDate(endIso)
  const ms = e.getTime() - s.getTime()
  return Math.max(1, Math.round(ms / 86_400_000) + 1)
}

function monthStartFromIso(iso: string): { year: number; month: number } {
  const d = iso ? parseLocalIsoDate(iso) : new Date()
  return { year: d.getFullYear(), month: d.getMonth() }
}

function addMonthsYm(ym: { year: number; month: number }, delta: number): { year: number; month: number } {
  const d = new Date(ym.year, ym.month + delta, 1, 12, 0, 0, 0)
  return { year: d.getFullYear(), month: d.getMonth() }
}

function buildPresets(todayIso: string): Array<{
  id: string
  label: string
  startDate: string
  endDate: string
}> {
  const today = parseLocalIsoDate(todayIso)
  const shiftIso = (days: number) => {
    const copy = new Date(today)
    copy.setDate(copy.getDate() - days)
    return toLocalIsoDate(copy)
  }

  const firstOfThisMonth = toLocalIsoDate(new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0, 0))
  const firstOfLastMonth = toLocalIsoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1, 12, 0, 0, 0))
  const lastOfLastMonth = toLocalIsoDate(new Date(today.getFullYear(), today.getMonth(), 0, 12, 0, 0, 0))

  return [
    { id: 'today', label: 'Hoje', startDate: todayIso, endDate: todayIso },
    { id: 'yesterday', label: 'Ontem', startDate: shiftIso(1), endDate: shiftIso(1) },
    { id: '7d', label: 'Últimos 7 dias', startDate: shiftIso(6), endDate: todayIso },
    { id: '14d', label: 'Últimos 14 dias', startDate: shiftIso(13), endDate: todayIso },
    { id: '30d', label: 'Últimos 30 dias', startDate: shiftIso(29), endDate: todayIso },
    { id: '60d', label: 'Últimos 60 dias', startDate: shiftIso(59), endDate: todayIso },
    { id: '90d', label: 'Últimos 90 dias', startDate: shiftIso(89), endDate: todayIso },
    { id: 'this_month', label: 'Este mês', startDate: firstOfThisMonth, endDate: todayIso },
    { id: 'last_month', label: 'Mês passado', startDate: firstOfLastMonth, endDate: lastOfLastMonth },
  ]
}

function getMonthDaysMatrix(year: number, month: number): Array<string | null> {
  const firstDay = new Date(year, month, 1, 12, 0, 0, 0)
  const leadingBlanks = firstDay.getDay()
  const totalDays = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate()
  const cells: Array<string | null> = []
  for (let i = 0; i < leadingBlanks; i++) cells.push(null)
  for (let d = 1; d <= totalDays; d++) {
    cells.push(toLocalIsoDate(new Date(year, month, d, 12, 0, 0, 0)))
  }
  return cells
}

export function DateRangePicker({
  startDate,
  endDate,
  allTime = false,
  allowAllTime = false,
  allTimeLabel = 'Histórico Completo',
  availableDates,
  align = 'right',
  onChange,
  onSyncRequested,
  syncLabel = 'Aplicar & Buscar API',
  syncing = false,
}: DateRangePickerProps) {
  const [todayIso] = useState(() => toLocalIsoDate(new Date()))
  const [open, setOpen] = useState(false)
  const [draftStart, setDraftStart] = useState(startDate)
  const [draftEnd, setDraftEnd] = useState(endDate)
  const [startText, setStartText] = useState(() => formatBrFull(startDate))
  const [endText, setEndText] = useState(() => formatBrFull(endDate))
  const [pickingStage, setPickingStage] = useState<'ready' | 'picking_end'>('ready')
  const [hoverIso, setHoverIso] = useState('')
  const [leftMonth, setLeftMonth] = useState<{ year: number; month: number }>(() =>
    addMonthsYm(monthStartFromIso(endDate || todayIso), -1),
  )

  const containerRef = useRef<HTMLDivElement>(null)

  const presets = useMemo(() => buildPresets(todayIso), [todayIso])

  const activePreset = useMemo(() => {
    if (allTime) return null
    return presets.find((p) => p.startDate === startDate && p.endDate === endDate) ?? null
  }, [allTime, presets, startDate, endDate])

  const draftPreset = useMemo(
    () => presets.find((p) => p.startDate === draftStart && p.endDate === draftEnd) ?? null,
    [presets, draftStart, draftEnd],
  )

  const todayYm = useMemo(() => monthStartFromIso(todayIso), [todayIso])
  const rightMonth = useMemo(() => addMonthsYm(leftMonth, 1), [leftMonth])

  const yearOptions = useMemo(() => {
    const maxY = todayYm.year
    const arr: number[] = []
    for (let y = maxY - 4; y <= maxY; y++) arr.push(y)
    return arr
  }, [todayYm.year])

  const openPopover = () => {
    const safeStart = startDate || localIsoDaysAgo(29)
    const safeEnd = endDate || todayIso
    setDraftStart(safeStart)
    setDraftEnd(safeEnd)
    setStartText(formatBrFull(safeStart))
    setEndText(formatBrFull(safeEnd))
    setPickingStage('ready')
    setHoverIso('')
    const targetEndYm = monthStartFromIso(safeEnd)
    const cappedLeft =
      targetEndYm.year > todayYm.year ||
      (targetEndYm.year === todayYm.year && targetEndYm.month > todayYm.month)
        ? addMonthsYm(todayYm, -1)
        : addMonthsYm(targetEndYm, -1)
    setLeftMonth(cappedLeft)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  const stepPeriod = (direction: -1 | 1) => {
    if (allTime) return
    const s = parseLocalIsoDate(startDate)
    const e = parseLocalIsoDate(endDate)

    // Detect if selected range is an exact whole calendar month (day 1 to last day of month)
    const lastDayOfEndMonth = new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate()
    const isFullMonth =
      s.getFullYear() === e.getFullYear() &&
      s.getMonth() === e.getMonth() &&
      s.getDate() === 1 &&
      e.getDate() === lastDayOfEndMonth

    if (isFullMonth) {
      const targetStart = new Date(s.getFullYear(), s.getMonth() + direction, 1, 12, 0, 0, 0)
      const targetEnd = new Date(s.getFullYear(), s.getMonth() + direction + 1, 0, 12, 0, 0, 0)
      const targetStartIso = toLocalIsoDate(targetStart)
      const targetEndIso = toLocalIsoDate(targetEnd)
      if (targetStartIso > todayIso) return
      onChange({
        startDate: targetStartIso,
        endDate: targetEndIso > todayIso ? todayIso : targetEndIso,
        allTime: false,
      })
      return
    }

    const span = diffDaysInclusive(startDate, endDate)
    const nextS = new Date(s)
    const nextE = new Date(e)
    nextS.setDate(nextS.getDate() + direction * span)
    nextE.setDate(nextE.getDate() + direction * span)
    const nextSIso = toLocalIsoDate(nextS)
    let nextEIso = toLocalIsoDate(nextE)
    if (nextSIso > todayIso) return
    if (nextEIso > todayIso) nextEIso = todayIso
    onChange({ startDate: nextSIso, endDate: nextEIso, allTime: false })
  }

  const canStepRight = !allTime && endDate < todayIso

  const effectiveRange = useMemo(() => {
    if (pickingStage === 'picking_end' && hoverIso) {
      return hoverIso >= draftStart
        ? { start: draftStart, end: hoverIso }
        : { start: hoverIso, end: draftStart }
    }
    return draftEnd >= draftStart
      ? { start: draftStart, end: draftEnd }
      : { start: draftEnd, end: draftStart }
  }, [pickingStage, hoverIso, draftStart, draftEnd])

  const selectedDaysCount = diffDaysInclusive(effectiveRange.start, effectiveRange.end)

  const handleDayClick = (iso: string) => {
    if (iso > todayIso) return
    if (pickingStage === 'ready') {
      setDraftStart(iso)
      setDraftEnd(iso)
      setStartText(formatBrFull(iso))
      setEndText(formatBrFull(iso))
      setPickingStage('picking_end')
      return
    }
    const orderedStart = iso >= draftStart ? draftStart : iso
    const orderedEnd = iso >= draftStart ? iso : draftStart
    setDraftStart(orderedStart)
    setDraftEnd(orderedEnd)
    setStartText(formatBrFull(orderedStart))
    setEndText(formatBrFull(orderedEnd))
    setPickingStage('ready')
    setHoverIso('')
  }

  const handlePresetClick = (preset: { startDate: string; endDate: string }) => {
    onChange({
      startDate: preset.startDate,
      endDate: preset.endDate,
      allTime: false,
    })
    setOpen(false)
  }

  const handleApplyDraft = (andSync = false) => {
    const start = effectiveRange.start
    const end = effectiveRange.end
    onChange({ startDate: start, endDate: end, allTime: false })
    setOpen(false)
    if (andSync && onSyncRequested) {
      onSyncRequested({ startDate: start, endDate: end })
    }
  }

  const handleManualStartChange = (val: string) => {
    setStartText(val)
    const parsed = parseBrInputToIso(val, todayIso)
    if (parsed) {
      setDraftStart(parsed)
      if (parsed > draftEnd) {
        setDraftEnd(parsed)
        setEndText(formatBrFull(parsed))
      }
      setLeftMonth(monthStartFromIso(parsed))
      setPickingStage('ready')
    }
  }

  const handleManualEndChange = (val: string) => {
    setEndText(val)
    const parsed = parseBrInputToIso(val, todayIso)
    if (parsed) {
      if (parsed < draftStart) {
        setDraftStart(parsed)
        setDraftEnd(draftStart)
        setStartText(formatBrFull(parsed))
        setEndText(formatBrFull(draftStart))
      } else {
        setDraftEnd(parsed)
      }
      setLeftMonth(addMonthsYm(monthStartFromIso(parsed), -1))
      setPickingStage('ready')
    }
  }

  const canAdvanceMonth =
    rightMonth.year < todayYm.year ||
    (rightMonth.year === todayYm.year && rightMonth.month < todayYm.month)

  const summaryDays = diffDaysInclusive(startDate, endDate)

  const triggerPrimaryLabel = allTime
    ? allTimeLabel
    : activePreset
      ? activePreset.label
      : startDate === endDate
        ? `Dia ${formatBrFull(startDate)}`
        : `${formatBrShort(startDate)} – ${formatBrShort(endDate)}`

  const triggerSecondaryLabel = allTime
    ? 'Todos os meses'
    : startDate === endDate
      ? activePreset
        ? formatBrFull(startDate)
        : '1 dia'
      : `${formatBrShort(startDate)} – ${formatBrShort(endDate)} · ${summaryDays}d`

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      {/* Segmented Period Stepper + Pill Trigger */}
      <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-950 p-0.5 shadow-sm">
        <button
          type="button"
          onClick={() => stepPeriod(-1)}
          disabled={allTime}
          title="Período anterior"
          className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openPopover())}
          className={`flex items-center gap-2 rounded-lg px-2.5 py-1 text-left transition-colors ${
            open
              ? 'bg-blue-600/15 text-blue-200 ring-1 ring-inset ring-blue-500/40'
              : 'hover:bg-zinc-900 text-zinc-100'
          }`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-blue-400" />
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-zinc-100">{triggerPrimaryLabel}</span>
            {!allTime && activePreset && (
              <span className="hidden font-mono text-[10px] text-zinc-400 sm:inline">
                ({triggerSecondaryLabel})
              </span>
            )}
            {!allTime && !activePreset && startDate !== endDate && (
              <span className="rounded bg-blue-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-blue-300">
                {summaryDays}d
              </span>
            )}
          </div>
          <ChevronDown
            className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${open ? 'rotate-180 text-blue-400' : ''}`}
          />
        </button>

        <button
          type="button"
          onClick={() => stepPeriod(1)}
          disabled={!canStepRight}
          title="Próximo período"
          className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Interactive Visual Popover */}
      {open && (
        <div
          className={`absolute top-full z-50 mt-2 w-[min(95vw,690px)] overflow-hidden rounded-2xl border border-zinc-700/80 bg-[#0d0d11] shadow-2xl shadow-black/80 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Top Instructional Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-zinc-950/90 px-4 py-2.5 text-[11px]">
            <div className="flex items-center gap-2">
              {pickingStage === 'picking_end' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 font-medium text-blue-200">
                  <Sparkles className="h-3 w-3 text-blue-400" />
                  Clique no dia final para fechar o intervalo (ou clique no mesmo dia p/ 1 dia)
                </span>
              ) : (
                <span className="text-zinc-400">
                  Clique no calendário para selecionar <strong className="text-zinc-200">Início → Fim</strong> ou use um atalho ao lado
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-300">
                {selectedDaysCount === 1
                  ? `1 dia (${formatBrFull(effectiveRange.start)})`
                  : `${selectedDaysCount} dias (${formatBrShort(effectiveRange.start)} a ${formatBrShort(effectiveRange.end)})`}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
                title="Fechar calendário"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[172px_1fr]">
            {/* Left Sidebar Presets */}
            <div className="flex flex-row flex-wrap gap-1 border-b border-zinc-800/80 bg-zinc-950/50 p-2.5 md:flex-col md:flex-nowrap md:border-r md:border-b-0">
              <span className="hidden px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 md:block">
                Atalhos (1 clique)
              </span>
              {presets.map((preset) => {
                const isSelected = draftPreset?.id === preset.id && !allTime
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetClick(preset)}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-blue-600/20 text-blue-200 ring-1 ring-inset ring-blue-500/40'
                        : 'text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100'
                    }`}
                  >
                    <span>{preset.label}</span>
                    {isSelected && <Check className="hidden h-3 w-3 text-blue-400 md:inline" />}
                  </button>
                )
              })}

              {allowAllTime && (
                <>
                  <div className="my-1 hidden border-t border-zinc-800/80 md:block" />
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ startDate, endDate, allTime: true })
                      setOpen(false)
                    }}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      allTime
                        ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-inset ring-emerald-500/40'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                    }`}
                  >
                    <span>{allTimeLabel}</span>
                    {allTime && <Check className="hidden h-3 w-3 text-emerald-400 md:inline" />}
                  </button>
                </>
              )}
            </div>

            {/* Right Area: Dual Visual Month Grids */}
            <div className="p-3.5">
              {/* Month & Year Jump Bar */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setLeftMonth((m) => addMonthsYm(m, -1))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/90 text-zinc-300 hover:border-zinc-700 hover:text-white"
                  title="Mês anterior"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <select
                    value={leftMonth.month}
                    onChange={(e) =>
                      setLeftMonth((prev) => ({ ...prev, month: Number(e.target.value) }))
                    }
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
                  >
                    {MONTHS_PT.map((mName, idx) => (
                      <option key={mName} value={idx}>
                        {mName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={leftMonth.year}
                    onChange={(e) =>
                      setLeftMonth((prev) => ({ ...prev, year: Number(e.target.value) }))
                    }
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100 focus:border-blue-500 focus:outline-none"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setLeftMonth(addMonthsYm(todayYm, -1))}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white"
                  >
                    Ir p/ Atual
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => canAdvanceMonth && setLeftMonth((m) => addMonthsYm(m, 1))}
                  disabled={!canAdvanceMonth}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/90 text-zinc-300 hover:border-zinc-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                  title="Próximo mês"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Dual Months */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[leftMonth, rightMonth].map((ym) => {
                  const cells = getMonthDaysMatrix(ym.year, ym.month)
                  return (
                    <div
                      key={`${ym.year}-${ym.month}`}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5"
                    >
                      <div className="mb-2 flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-zinc-100">
                          {MONTHS_PT[ym.month]} {ym.year}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">
                          {MONTHS_SHORT_PT[ym.month]}
                        </span>
                      </div>

                      <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium text-zinc-500">
                        {WEEKDAYS_PT.map((wd) => (
                          <div key={wd} className="py-1">
                            {wd}
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 gap-y-0.5 text-center">
                        {cells.map((iso, idx) => {
                          if (!iso) {
                            return <div key={`blank-${idx}`} className="h-8" />
                          }
                          const dayNum = Number(iso.slice(8, 10))
                          const isFuture = iso > todayIso
                          const isToday = iso === todayIso
                          const isStart = iso === effectiveRange.start
                          const isEnd = iso === effectiveRange.end
                          const isBetween =
                            iso > effectiveRange.start && iso < effectiveRange.end
                          const hasData = availableDates?.has(iso) ?? false
                          const isPreview = pickingStage === 'picking_end' && isBetween

                          let pillClasses =
                            'text-zinc-200 hover:bg-zinc-800 hover:text-white rounded-lg'
                          if (isFuture) {
                            pillClasses = 'text-zinc-600/50 cursor-not-allowed'
                          } else if (isStart && isEnd) {
                            pillClasses =
                              'bg-blue-600 text-white font-semibold rounded-lg shadow-sm'
                          } else if (isStart) {
                            pillClasses =
                              'bg-blue-600 text-white font-semibold rounded-l-lg shadow-sm'
                          } else if (isEnd) {
                            pillClasses =
                              'bg-blue-600 text-white font-semibold rounded-r-lg shadow-sm'
                          } else if (isPreview) {
                            pillClasses = 'bg-blue-500/15 text-blue-200'
                          } else if (isBetween) {
                            pillClasses = 'bg-blue-500/20 text-blue-100 hover:bg-blue-500/35'
                          }

                          return (
                            <button
                              key={iso}
                              type="button"
                              disabled={isFuture}
                              onClick={() => handleDayClick(iso)}
                              onMouseEnter={() => {
                                if (pickingStage === 'picking_end' && !isFuture) {
                                  setHoverIso(iso)
                                }
                              }}
                              className={`relative flex h-8 w-full flex-col items-center justify-center text-[11px] transition-colors ${pillClasses} ${
                                isToday && !isStart && !isEnd
                                  ? 'ring-1 ring-inset ring-zinc-400/70'
                                  : ''
                              }`}
                              title={
                                isFuture
                                  ? 'Data futura'
                                  : hasData
                                    ? `${formatBrFull(iso)} · Dados já sincronizados`
                                    : formatBrFull(iso)
                              }
                            >
                              <span className="leading-none">{dayNum}</span>
                              {hasData && (
                                <span
                                  className={`mt-0.5 h-1 w-1 rounded-full ${
                                    isStart || isEnd ? 'bg-white' : 'bg-emerald-400'
                                  }`}
                                />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Manual PT-BR Date Fields + Horizontal Action Row */}
              <div className="mt-3 space-y-2.5 border-t border-zinc-800/80 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="flex items-center gap-1.5 text-zinc-400">
                      <span>Início:</span>
                      <input
                        type="text"
                        value={startText}
                        onChange={(e) => handleManualStartChange(e.target.value)}
                        placeholder="dd/mm/aaaa"
                        maxLength={10}
                        className="w-[92px] rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-center font-mono text-[11px] text-zinc-100 focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                    <span className="text-zinc-600">→</span>
                    <label className="flex items-center gap-1.5 text-zinc-400">
                      <span>Fim:</span>
                      <input
                        type="text"
                        value={endText}
                        onChange={(e) => handleManualEndChange(e.target.value)}
                        placeholder="dd/mm/aaaa"
                        maxLength={10}
                        className="w-[92px] rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-center font-mono text-[11px] text-zinc-100 focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  </div>

                  {availableDates && availableDates.size > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-[10px] text-emerald-400/90">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Dia já sincronizado
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  {onSyncRequested && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleApplyDraft(true)}
                      className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                      {syncLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleApplyDraft(false)}
                    className="whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Aplicar ({selectedDaysCount}d)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
