'use client'

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ProgressBar } from '@/components/shared'
import { ChevronDown, ChevronUp, Diamond, Calendar } from 'lucide-react'

// ============================================================================
// Types
// ============================================================================
interface GanttActivity {
  activityId: number
  activityCode: string
  activityName: string
  activityType: string
  isMilestone: boolean
  sequenceNo: number
  level: number
  parentActivityId: number | null
  plannedStartDate: string | null
  plannedEndDate: string | null
  durationDays: number | null
  progressPercent: number
  weight: number | null
  status: { code: string; name: string } | null
  monthlyTiming: { month: number; fiscalYearId: number; planned: number; actual: number }[]
}

interface GanttDependency {
  id: number
  from: number
  to: number
  type: string
  lagDays: number | null
  fromName: string
  toName: string
}

interface GanttData {
  programId: number
  programName: string
  plannedStartDate: string | null
  plannedEndDate: string | null
  activities: GanttActivity[]
  dependencies: GanttDependency[]
  today: string
  baseline: { date: string; plannedPercent: number }[]
}

interface ProgramItem {
  programId: number
  programCode: string
  programName: string
}

type ZoomLevel = 'month' | 'week' | 'day'

const ROW_HEIGHT = 36
const LEFT_PANEL_WIDTH = 320
const MONTH_LABEL_HEIGHT = 32

const PERSIAN_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
]

// ============================================================================
// Color Utilities
// ============================================================================
function getActivityColor(status: { code: string; name: string } | null, progress: number): string {
  if (!status) return '#9ca3af'
  const code = status.code.toUpperCase()
  if (code === 'COMPLETED' || progress >= 100) return '#10b981'
  if (code === 'DELAYED') return '#ef4444'
  if (code === 'IN_PROGRESS') return '#0ea5e9'
  if (code === 'HOLD') return '#f59e0b'
  return '#9ca3af'
}

function getActivityBgColor(status: { code: string; name: string } | null, progress: number): string {
  if (!status) return '#e5e7eb'
  const code = status.code.toUpperCase()
  if (code === 'COMPLETED' || progress >= 100) return '#d1fae5'
  if (code === 'DELAYED') return '#fee2e2'
  if (code === 'IN_PROGRESS') return '#e0f2fe'
  if (code === 'HOLD') return '#fef3c7'
  return '#e5e7eb'
}

// ============================================================================
// Date Utilities
// ============================================================================
function daysBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

function formatMonthLabel(date: Date): string {
  return PERSIAN_MONTHS[date.getMonth()] || ''
}

function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr)
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
}

// ============================================================================
// Gantt Chart View
// ============================================================================
export default function GanttView() {
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(null)
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>('month')
  const [collapsedPhases, setCollapsedPhases] = useState<Set<number>>(new Set())
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // ---- Fetch Programs ----
  const { data: programsData, isLoading: programsLoading } = useQuery({
    queryKey: ['programs-gantt-list'],
    queryFn: () => fetch('/api/programs?limit=100').then(r => r.json()),
  })

  const programs: ProgramItem[] = programsData?.items ?? []

  // Auto-select first program
  useEffect(() => {
    if (!selectedProgramId && programs.length > 0) {
      setSelectedProgramId(programs[0].programId)
    }
  }, [programs, selectedProgramId])

  // ---- Fetch Gantt Data ----
  const { data: ganttData, isLoading: ganttLoading, error: ganttError } = useQuery({
    queryKey: ['gantt', selectedProgramId],
    queryFn: () => fetch(`/api/programs/${selectedProgramId}/gantt`).then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری داده‌های گانت')
      return r.json()
    }),
    enabled: !!selectedProgramId,
  })

  const data = ganttData as GanttData | undefined

  // ---- Compute visible activities (respecting collapsed phases) ----
  const visibleActivities = useMemo(() => {
    if (!data?.activities) return []
    const collapsed = collapsedPhases
    const result: GanttActivity[] = []
    const acts = data.activities

    const childrenMap = new Map<number | null, GanttActivity[]>()
    for (const a of acts) {
      const parent = a.parentActivityId
      if (!childrenMap.has(parent)) childrenMap.set(parent, [])
      childrenMap.get(parent)!.push(a)
    }

    const walk = (parentId: number | null) => {
      const children = childrenMap.get(parentId) ?? []
      children.sort((a, b) => a.sequenceNo - b.sequenceNo)
      for (const child of children) {
        result.push(child)
        if (!collapsed.has(child.activityId)) {
          walk(child.activityId)
        }
      }
    }
    walk(null)
    return result
  }, [data?.activities, collapsedPhases])

  // ---- Date range & scaling ----
  const { dateStart, dateEnd, pixelsPerDay, chartWidth } = useMemo(() => {
    if (!data?.activities || data.activities.length === 0) {
      const now = new Date()
      return { dateStart: now, dateEnd: addDays(now, 30), pixelsPerDay: 30, chartWidth: 900 }
    }

    let minTime = Infinity
    let maxTime = -Infinity

    for (const a of data.activities) {
      if (a.plannedStartDate) {
        const t = new Date(a.plannedStartDate).getTime()
        if (t < minTime) minTime = t
      }
      if (a.plannedEndDate) {
        const t = new Date(a.plannedEndDate).getTime()
        if (t > maxTime) maxTime = t
      }
    }

    if (minTime === Infinity) minTime = Date.now()
    if (maxTime === -Infinity) maxTime = Date.now() + 30 * 24 * 60 * 60 * 1000

    const start = new Date(minTime)
    start.setDate(start.getDate() - 7)
    const end = new Date(maxTime)
    end.setDate(end.getDate() + 7)

    const days = daysBetween(start, end)
    const ppd = zoomLevel === 'day' ? 40 : zoomLevel === 'week' ? 18 : 8
    return {
      dateStart: start,
      dateEnd: end,
      pixelsPerDay: ppd,
      chartWidth: Math.max(days * ppd, 600),
    }
  }, [data?.activities, zoomLevel])

  // ---- Date to X position ----
  const dateToX = useCallback((date: Date): number => {
    return daysBetween(dateStart, date) * pixelsPerDay
  }, [dateStart, pixelsPerDay])

  // ---- Month markers ----
  const monthMarkers = useMemo(() => {
    const markers: { x: number; label: string; year: number }[] = []
    const d = new Date(dateStart)
    d.setDate(1)
    while (d <= dateEnd) {
      markers.push({
        x: dateToX(d),
        label: formatMonthLabel(d),
        year: d.getFullYear(),
      })
      d.setMonth(d.getMonth() + 1)
    }
    return markers
  }, [dateStart, dateEnd, dateToX])

  // ---- Today X ----
  const todayX = useMemo(() => dateToX(new Date()), [dateToX])

  // ---- Scroll to today ----
  const scrollToToday = useCallback(() => {
    if (scrollContainerRef.current) {
      const container = scrollContainerRef.current
      const scrollX = todayX - container.clientWidth / 2
      container.scrollTo({ left: Math.max(0, scrollX), behavior: 'smooth' })
    }
  }, [todayX])

  // ---- Toggle collapse ----
  const toggleCollapse = useCallback((activityId: number) => {
    setCollapsedPhases(prev => {
      const next = new Set(prev)
      if (next.has(activityId)) next.delete(activityId)
      else next.add(activityId)
      return next
    })
  }, [])

  // ---- Activity row index map for dependencies ----
  const activityIndexMap = useMemo(() => {
    const map = new Map<number, number>()
    visibleActivities.forEach((a, i) => map.set(a.activityId, i))
    return map
  }, [visibleActivities])

  // ---- Loading State ----
  if (programsLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="flex items-center gap-3 text-muted-foreground">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      </div>
    )
  }

  if (ganttError) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center">
          <p className="text-red-500 text-lg mb-2">خطا در بارگذاری داده‌ها</p>
          <p className="text-muted-foreground text-sm">{(ganttError as Error).message}</p>
        </div>
      </div>
    )
  }

  const totalHeight = visibleActivities.length * ROW_HEIGHT + MONTH_LABEL_HEIGHT

  return (
    <div className="flex flex-col h-full" dir="rtl">
      {/* ===== Top Bar ===== */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card flex-wrap">
        {/* Program Selector */}
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">برنامه:</span>
          <Select
            value={selectedProgramId?.toString() ?? ''}
            onValueChange={(val: string) => setSelectedProgramId(Number(val))}
          >
            <SelectTrigger className="w-[280px]">
              <SelectValue placeholder="انتخاب برنامه..." />
            </SelectTrigger>
            <SelectContent>
              {programs.map(p => (
                <SelectItem key={p.programId} value={p.programId.toString()}>
                  {p.programName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Zoom Level */}
        <div className="flex items-center gap-1 border-r border-border pr-3 mr-1">
          <span className="text-sm font-medium text-muted-foreground ml-2">زوم:</span>
          <Button
            variant={zoomLevel === 'month' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setZoomLevel('month')}
          >
            ماه
          </Button>
          <Button
            variant={zoomLevel === 'week' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setZoomLevel('week')}
          >
            هفته
          </Button>
          <Button
            variant={zoomLevel === 'day' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setZoomLevel('day')}
          >
            روز
          </Button>
        </div>

        {/* Today Button */}
        <Button variant="outline" size="sm" onClick={scrollToToday} className="gap-1.5">
          <Calendar className="w-4 h-4" />
          امروز
        </Button>

        {/* Program Info */}
        {data && (
          <div className="flex items-center gap-2 mr-auto">
            <Badge variant="outline">{data.activities.length} فعالیت</Badge>
            <Badge variant="outline">{data.dependencies.length} وابستگی</Badge>
          </div>
        )}
      </div>

      {/* ===== Gantt Chart Body ===== */}
      {ganttLoading ? (
        <div className="flex items-center justify-center flex-1">
          <div className="flex items-center gap-3 text-muted-foreground">
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span>در حال بارگذاری گانت...</span>
          </div>
        </div>
      ) : !data || visibleActivities.length === 0 ? (
        <div className="flex items-center justify-center flex-1 text-muted-foreground">
          {selectedProgramId ? 'فعالیتی برای نمایش وجود ندارد' : 'لطفاً یک برنامه انتخاب کنید'}
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* ===== Left Panel: Activity Tree ===== */}
          <div
            className="border-l border-border bg-card shrink-0"
            style={{ width: LEFT_PANEL_WIDTH }}
          >
            {/* Header */}
            <div
              className="flex items-center px-3 text-xs font-medium text-muted-foreground border-b border-border bg-muted/50"
              style={{ height: MONTH_LABEL_HEIGHT }}
            >
              <span className="flex-1">نام فعالیت</span>
              <span className="w-12 text-center">وزن</span>
              <span className="w-14 text-center">پیشرفت</span>
            </div>

            {/* Rows */}
            <ScrollArea className="flex-1" style={{ height: totalHeight - MONTH_LABEL_HEIGHT }}>
              {visibleActivities.map((activity) => {
                const hasChildren = data.activities.some(
                  a => a.parentActivityId === activity.activityId
                )
                const isCollapsed = collapsedPhases.has(activity.activityId)

                return (
                  <div
                    key={activity.activityId}
                    className="flex items-center px-2 border-b border-border/50 hover:bg-accent/50 transition-colors"
                    style={{
                      height: ROW_HEIGHT,
                      paddingRight: `${activity.level * 20 + 8}px`,
                    }}
                  >
                    {/* Collapse toggle */}
                    {hasChildren ? (
                      <button
                        onClick={() => toggleCollapse(activity.activityId)}
                        className="shrink-0 ml-1 text-muted-foreground hover:text-foreground"
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronUp className="w-3.5 h-3.5" />
                        )}
                      </button>
                    ) : (
                      <span className="w-3.5 shrink-0" />
                    )}

                    {/* Milestone diamond */}
                    {activity.isMilestone && (
                      <Diamond className="w-3.5 h-3.5 shrink-0 text-amber-500 ml-1" />
                    )}

                    {/* Name */}
                    <span
                      className={`flex-1 text-sm truncate ${
                        hasChildren ? 'font-bold' : ''
                      } ${activity.isMilestone ? 'text-amber-600' : ''}`}
                    >
                      {activity.activityName}
                    </span>

                    {/* Weight */}
                    <span className="w-12 text-center text-xs text-muted-foreground tabular-nums">
                      {activity.weight ?? '-'}
                    </span>

                    {/* Progress */}
                    <div className="w-14">
                      <ProgressBar value={activity.progressPercent} showLabel size="sm" />
                    </div>
                  </div>
                )
              })}
            </ScrollArea>
          </div>

          {/* ===== Right Panel: Timeline ===== */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-auto"
          >
            <div style={{ width: chartWidth, minHeight: totalHeight }}>
              <svg
                width={chartWidth}
                height={totalHeight}
                className="select-none"
              >
                {/* Month label background */}
                <rect
                  x={0}
                  y={0}
                  width={chartWidth}
                  height={MONTH_LABEL_HEIGHT}
                  fill="hsl(var(--muted))"
                  opacity={0.5}
                />

                {/* Month grid lines and labels */}
                {monthMarkers.map((m, i) => (
                  <g key={`month-${i}`}>
                    <line
                      x1={m.x}
                      y1={0}
                      x2={m.x}
                      y2={totalHeight}
                      stroke="hsl(var(--border))"
                      strokeWidth={0.5}
                      strokeDasharray="4 4"
                    />
                    <text
                      x={m.x + 6}
                      y={20}
                      className="text-[11px] fill-muted-foreground font-medium"
                      fontFamily="inherit"
                    >
                      {m.label} {m.year}
                    </text>
                  </g>
                ))}

                {/* Row backgrounds (alternating) */}
                {visibleActivities.map((_, idx) => (
                  <rect
                    key={`rowbg-${idx}`}
                    x={0}
                    y={MONTH_LABEL_HEIGHT + idx * ROW_HEIGHT}
                    width={chartWidth}
                    height={ROW_HEIGHT}
                    fill={idx % 2 === 0 ? 'transparent' : 'hsl(var(--muted))'}
                    opacity={idx % 2 === 0 ? 0 : 0.3}
                  />
                ))}

                {/* Activity Bars */}
                {visibleActivities.map((activity, idx) => {
                  const y = MONTH_LABEL_HEIGHT + idx * ROW_HEIGHT
                  const barY = y + 8
                  const barHeight = ROW_HEIGHT - 16

                  // Milestone: draw diamond
                  if (activity.isMilestone) {
                    const date = activity.plannedEndDate
                      ? new Date(activity.plannedEndDate)
                      : activity.plannedStartDate
                        ? new Date(activity.plannedStartDate)
                        : null
                    if (!date) return null
                    const cx = dateToX(date)
                    const cy = y + ROW_HEIGHT / 2
                    const size = 8
                    const color = getActivityColor(activity.status, activity.progressPercent)

                    return (
                      <g key={`act-${activity.activityId}`}>
                        <polygon
                          points={`${cx},${cy - size} ${cx + size},${cy} ${cx},${cy + size} ${cx - size},${cy}`}
                          fill={color}
                          stroke={color}
                          strokeWidth={1}
                        />
                        <title>{`${activity.activityName} - ${activity.progressPercent}%`}</title>
                      </g>
                    )
                  }

                  // Regular activity bar
                  const startDate = activity.plannedStartDate ? new Date(activity.plannedStartDate) : null
                  const endDate = activity.plannedEndDate ? new Date(activity.plannedEndDate) : null
                  if (!startDate || !endDate) return null

                  const x1 = dateToX(startDate)
                  const x2 = dateToX(endDate)
                  const barWidth = Math.max(x2 - x1, 4)
                  const progressWidth = barWidth * (activity.progressPercent / 100)
                  const bgColor = getActivityBgColor(activity.status, activity.progressPercent)
                  const fillColor = getActivityColor(activity.status, activity.progressPercent)

                  return (
                    <g key={`act-${activity.activityId}`}>
                      {/* Background bar */}
                      <rect
                        x={x1}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx={4}
                        fill={bgColor}
                        stroke={fillColor}
                        strokeWidth={1}
                        opacity={0.8}
                      />
                      {/* Progress fill */}
                      {activity.progressPercent > 0 && (
                        <rect
                          x={x1}
                          y={barY}
                          width={progressWidth}
                          height={barHeight}
                          rx={4}
                          fill={fillColor}
                          opacity={0.6}
                        />
                      )}
                      {/* Label */}
                      <text
                        x={x1 + 6}
                        y={barY + barHeight / 2 + 4}
                        className="text-[10px] fill-foreground"
                        fontFamily="inherit"
                      >
                        {Math.round(activity.progressPercent)}%
                      </text>
                      <title>
                        {`${activity.activityName}\n${formatDateShort(activity.plannedStartDate!)} → ${formatDateShort(activity.plannedEndDate!)}\nپیشرفت: ${Math.round(activity.progressPercent)}%`}
                      </title>
                    </g>
                  )
                })}

                {/* Dependencies (arrows) */}
                {data.dependencies.map((dep) => {
                  const fromIdx = activityIndexMap.get(dep.from)
                  const toIdx = activityIndexMap.get(dep.to)
                  if (fromIdx === undefined || toIdx === undefined) return null

                  const fromAct = visibleActivities[fromIdx]
                  const toAct = visibleActivities[toIdx]
                  if (!fromAct || !toAct) return null

                  const fromEnd = fromAct.plannedEndDate ? new Date(fromAct.plannedEndDate) : null
                  const toStart = toAct.plannedStartDate ? new Date(toAct.plannedStartDate) : null
                  if (!fromEnd || !toStart) return null

                  const x1 = dateToX(fromEnd)
                  const y1 = MONTH_LABEL_HEIGHT + fromIdx * ROW_HEIGHT + ROW_HEIGHT / 2
                  const x2 = dateToX(toStart)
                  const y2 = MONTH_LABEL_HEIGHT + toIdx * ROW_HEIGHT + ROW_HEIGHT / 2

                  return (
                    <g key={`dep-${dep.id}`}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#6b7280"
                        strokeWidth={1}
                        strokeDasharray="3 2"
                      />
                      <polygon
                        points={`${x2},${y2} ${x2 - 5},${y2 - 3} ${x2 - 5},${y2 + 3}`}
                        fill="#6b7280"
                      />
                    </g>
                  )
                })}

                {/* Today Line */}
                {todayX > 0 && todayX < chartWidth && (
                  <g>
                    <line
                      x1={todayX}
                      y1={MONTH_LABEL_HEIGHT}
                      x2={todayX}
                      y2={totalHeight}
                      stroke="#ef4444"
                      strokeWidth={1.5}
                      strokeDasharray="6 3"
                    />
                    <rect
                      x={todayX - 20}
                      y={2}
                      width={40}
                      height={16}
                      rx={3}
                      fill="#ef4444"
                    />
                    <text
                      x={todayX}
                      y={13}
                      textAnchor="middle"
                      className="text-[9px] fill-white font-medium"
                      fontFamily="inherit"
                    >
                      امروز
                    </text>
                  </g>
                )}
              </svg>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
