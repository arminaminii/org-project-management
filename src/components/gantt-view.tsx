'use client'

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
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
import {
  ChevronDown, ChevronUp, Diamond, Calendar, Flame,
  ArrowUpDown, Baseline, GripHorizontal, CheckCircle2,
} from 'lucide-react'
import { useAuthStore } from '@/lib/auth-store'
import { canEdit as canEditRbac } from '@/lib/rbac'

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

interface CPMNode {
  activityId: number
  activityName: string
  durationDays: number
  earliestStart: number
  earliestFinish: number
  latestStart: number
  latestFinish: number
  totalFloat: number
  freeFloat: number
  isCritical: boolean
}

interface CriticalPathData {
  criticalPath: number[]
  nodes: CPMNode[]
  projectDuration: number
}

interface ProgramItem {
  programId: number
  programCode: string
  programName: string
}

type ZoomLevel = 'month' | 'week' | 'day'
type SortField = 'name' | 'startDate' | 'endDate' | 'progress' | 'weight'
type SortDirection = 'asc' | 'desc'

const ROW_HEIGHT = 36
const LEFT_PANEL_WIDTH = 320
const MONTH_LABEL_HEIGHT = 32

const PERSIAN_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
]

const SORT_LABELS: Record<SortField, string> = {
  name: 'نام',
  startDate: 'شروع',
  endDate: 'پایان',
  progress: 'پیشرفت',
  weight: 'وزن',
}

// ============================================================================
// Color Utilities
// ============================================================================
function getActivityColor(status: { code: string; name: string } | null, progress: number): string {
  if (!status) return '#9ca3af'
  const code = status.code.toUpperCase()
  if (code === 'COMPLETED_PROG' || code === 'COMPLETED_ACT' || progress >= 100) return '#10b981'
  if (code === 'DELAYED_PROG' || code === 'DELAYED_ACT') return '#ef4444'
  if (code === 'IN_PROGRESS_PROG' || code === 'IN_PROGRESS_ACT') return '#0ea5e9'
  if (code === 'HOLD' || code === 'ON_HOLD_PROG' || code === 'ON_HOLD_ACT') return '#f59e0b'
  return '#9ca3af'
}

function getActivityBgColor(status: { code: string; name: string } | null, progress: number): string {
  if (!status) return '#e5e7eb'
  const code = status.code.toUpperCase()
  if (code === 'COMPLETED_PROG' || code === 'COMPLETED_ACT' || progress >= 100) return '#d1fae5'
  if (code === 'DELAYED_PROG' || code === 'DELAYED_ACT') return '#fee2e2'
  if (code === 'IN_PROGRESS_PROG' || code === 'IN_PROGRESS_ACT') return '#e0f2fe'
  if (code === 'HOLD' || code === 'ON_HOLD_PROG' || code === 'ON_HOLD_ACT') return '#fef3c7'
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

function formatDateISO(date: Date): string {
  return date.toISOString().slice(0, 10)
}

// ============================================================================
// Sort Utility
// ============================================================================
function sortActivities(activities: GanttActivity[], field: SortField, direction: SortDirection): GanttActivity[] {
  const sorted = [...activities]
  sorted.sort((a, b) => {
    let cmp = 0
    switch (field) {
      case 'name':
        cmp = a.activityName.localeCompare(b.activityName, 'fa')
        break
      case 'startDate': {
        const aDate = a.plannedStartDate ? new Date(a.plannedStartDate).getTime() : 0
        const bDate = b.plannedStartDate ? new Date(b.plannedStartDate).getTime() : 0
        cmp = aDate - bDate
        break
      }
      case 'endDate': {
        const aDate = a.plannedEndDate ? new Date(a.plannedEndDate).getTime() : 0
        const bDate = b.plannedEndDate ? new Date(b.plannedEndDate).getTime() : 0
        cmp = aDate - bDate
        break
      }
      case 'progress':
        cmp = a.progressPercent - b.progressPercent
        break
      case 'weight':
        cmp = (a.weight ?? 0) - (b.weight ?? 0)
        break
    }
    return direction === 'asc' ? cmp : -cmp
  })
  return sorted
}

// ============================================================================
// Drag State
// ============================================================================
interface DragState {
  activityId: number
  startX: number
  originalStartDate: Date
  originalEndDate: Date
  durationMs: number
  currentStartDate: Date
  currentEndDate: Date
}

// ============================================================================
// Gantt Chart View
// ============================================================================
export default function GanttView() {
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(null)
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>('month')
  const [collapsedPhases, setCollapsedPhases] = useState<Set<number>>(new Set())
  const [showCriticalPath, setShowCriticalPath] = useState(false)
  const [showBaseline, setShowBaseline] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()

  // Sort state
  const [sortField, setSortField] = useState<SortField | null>(null)
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')

  // Drag & Drop state
  const [dragState, setDragState] = useState<DragState | null>(null)
  const [dragTooltip, setDragTooltip] = useState<{ x: number; y: number; text: string } | null>(null)
  const [updateConfirm, setUpdateConfirm] = useState<Map<number, number>>(new Map())
  const svgRef = useRef<SVGSVGElement>(null)

  // Permission check
  const { user } = useAuthStore()
  const userCanEdit = canEditRbac((user?.role as any) ?? 'VIEWER')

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

  // ---- Fetch Critical Path Data ----
  const { data: criticalPathData } = useQuery({
    queryKey: ['critical-path', selectedProgramId],
    queryFn: () => fetch(`/api/programs/${selectedProgramId}/critical-path`).then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری مسیر بحرانی')
      return r.json()
    }),
    enabled: !!selectedProgramId && showCriticalPath,
  })

  const cpData = criticalPathData as CriticalPathData | undefined
  const criticalPathSet = useMemo(() => {
    if (!cpData?.criticalPath) return new Set<number>()
    return new Set(cpData.criticalPath)
  }, [cpData?.criticalPath])
  const cpmNodeMap = useMemo(() => {
    if (!cpData?.nodes) return new Map<number, CPMNode>()
    const map = new Map<number, CPMNode>()
    for (const node of cpData.nodes) {
      map.set(node.activityId, node)
    }
    return map
  }, [cpData?.nodes])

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

  // ---- Sorted activities (display order only, does not modify data) ----
  const sortedActivities = useMemo(() => {
    if (!sortField) return visibleActivities
    return sortActivities(visibleActivities, sortField, sortDirection)
  }, [visibleActivities, sortField, sortDirection])

  // ---- Baseline data: use the program's first progress_history or planned dates ----
  const baselineMap = useMemo(() => {
    if (!data?.baseline || data.baseline.length === 0 || !showBaseline) return new Map<number, { start: Date; end: Date }>()
    // The baseline from API is S-curve data; we use the program planned dates as baseline per activity
    // For individual activity baselines, we use their own planned dates (initial plan)
    const map = new Map<number, { start: Date; end: Date }>()
    for (const act of data.activities) {
      if (act.plannedStartDate && act.plannedEndDate) {
        map.set(act.activityId, {
          start: new Date(act.plannedStartDate),
          end: new Date(act.plannedEndDate),
        })
      }
    }
    return map
  }, [data?.activities, data?.baseline, showBaseline])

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
      // Also consider baseline dates
      if (showBaseline && baselineMap.has(a.activityId)) {
        const bl = baselineMap.get(a.activityId)!
        if (bl.start.getTime() < minTime) minTime = bl.start.getTime()
        if (bl.end.getTime() > maxTime) maxTime = bl.end.getTime()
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
  }, [data?.activities, zoomLevel, showBaseline, baselineMap])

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
    sortedActivities.forEach((a, i) => map.set(a.activityId, i))
    return map
  }, [sortedActivities])

  // ---- Sort toggle ----
  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      if (sortDirection === 'asc') {
        setSortDirection('desc')
      } else {
        // Third click: remove sort
        setSortField(null)
        setSortDirection('asc')
      }
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }, [sortField, sortDirection])

  // ---- Drag & Drop handlers ----
  const handleDragStart = useCallback((
    e: React.MouseEvent,
    activity: GanttActivity
  ) => {
    if (!userCanEdit) return
    // Prevent dragging milestones — they are fixed points
    if (activity.isMilestone) return
    if (!activity.plannedStartDate || !activity.plannedEndDate) return
    e.preventDefault()
    e.stopPropagation()

    const start = new Date(activity.plannedStartDate)
    const end = new Date(activity.plannedEndDate)
    const durationMs = end.getTime() - start.getTime()

    setDragState({
      activityId: activity.activityId,
      startX: e.clientX,
      originalStartDate: start,
      originalEndDate: end,
      durationMs,
      currentStartDate: start,
      currentEndDate: end,
    })
  }, [userCanEdit])

  const handleDragMove = useCallback((
    e: MouseEvent
  ) => {
    if (!dragState) return

    const deltaX = e.clientX - dragState.startX
    // Convert pixel delta to days delta
    const rawDaysDelta = deltaX / pixelsPerDay

    // Snap to whole days for cleaner UX
    const snappedDaysDelta = Math.round(rawDaysDelta)
    const msDelta = snappedDaysDelta * 24 * 60 * 60 * 1000

    const newStartDate = new Date(dragState.originalStartDate.getTime() + msDelta)
    const newEndDate = new Date(dragState.originalEndDate.getTime() + msDelta)

    setDragState(prev => prev ? {
      ...prev,
      currentStartDate: newStartDate,
      currentEndDate: newEndDate,
    } : null)

    // Show tooltip near cursor with Jalali-style date format
    const svgRect = svgRef.current?.getBoundingClientRect()
    if (svgRect) {
      const durationDays = Math.round(
        (newEndDate.getTime() - newStartDate.getTime()) / (1000 * 60 * 60 * 24)
      )
      setDragTooltip({
        x: e.clientX - svgRect.left,
        y: e.clientY - svgRect.top - 30,
        text: `${formatDateShort(newStartDate.toISOString())} → ${formatDateShort(newEndDate.toISOString())} (${durationDays} روز)`,
      })
    }
  }, [dragState, pixelsPerDay])

  const handleDragEnd = useCallback(() => {
    if (!dragState) return

    // Check if dates actually changed
    const startChanged = dragState.currentStartDate.getTime() !== dragState.originalStartDate.getTime()
    const endChanged = dragState.currentEndDate.getTime() !== dragState.originalEndDate.getTime()

    if (startChanged || endChanged) {
      // Call PATCH API to update the activity dates
      fetch(`/api/activities/${dragState.activityId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plannedStartDate: formatDateISO(dragState.currentStartDate),
          plannedEndDate: formatDateISO(dragState.currentEndDate),
          durationDays: Math.round(
            (dragState.currentEndDate.getTime() - dragState.currentStartDate.getTime()) / (1000 * 60 * 60 * 24)
          ),
          _role: user?.role,
          _userId: user?.userId,
        }),
      })
        .then(r => {
          if (r.ok) {
            // Show confirmation indicator
            setUpdateConfirm(prev => {
              const next = new Map(prev)
              next.set(dragState.activityId, Date.now())
              return next
            })
            // Invalidate gantt query to refetch
            queryClient.invalidateQueries({ queryKey: ['gantt', selectedProgramId] })
            // Clear confirmation after 2 seconds
            setTimeout(() => {
              setUpdateConfirm(prev => {
                const next = new Map(prev)
                next.delete(dragState.activityId)
                return next
              })
            }, 2000)
          }
        })
        .catch(console.error)
    }

    setDragState(null)
    setDragTooltip(null)
  }, [dragState, user?.role, user?.userId, queryClient, selectedProgramId])

  // Global mouse events for drag
  useEffect(() => {
    if (!dragState) return

    const onMouseMove = (e: MouseEvent) => handleDragMove(e)
    const onMouseUp = () => handleDragEnd()

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)

    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [dragState, handleDragMove, handleDragEnd])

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

  const totalHeight = sortedActivities.length * ROW_HEIGHT + MONTH_LABEL_HEIGHT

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

        {/* Critical Path Toggle */}
        <Button
          variant={showCriticalPath ? 'default' : 'outline'}
          size="sm"
          onClick={() => setShowCriticalPath(!showCriticalPath)}
          className="gap-1.5"
        >
          <Flame className="w-4 h-4" />
          مسیر بحرانی
        </Button>

        {/* Baseline Toggle */}
        <Button
          variant={showBaseline ? 'default' : 'outline'}
          size="sm"
          onClick={() => setShowBaseline(!showBaseline)}
          className="gap-1.5"
        >
          <Baseline className="w-4 h-4" />
          خط پایه
        </Button>

        {/* Drag indicator */}
        {userCanEdit && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <GripHorizontal className="w-3.5 h-3.5" />
            <span>جابجایی تاریخ</span>
          </div>
        )}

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
      ) : !data || sortedActivities.length === 0 ? (
        <div className="flex items-center justify-center flex-1 text-muted-foreground">
          {selectedProgramId ? 'فعالیتی برای نمایش وجود ندارد' : 'لطفاً یک برنامه انتخاب کنید'}
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* ===== Left Panel: Activity Tree ===== */}
          <div
            className="border-l border-border bg-card shrink-0 flex flex-col"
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

            {/* Sort Controls */}
            <div className="flex items-center gap-0.5 px-2 py-1 border-b border-border/50 bg-muted/30 flex-wrap">
              <span className="text-[10px] text-muted-foreground ml-1">مرتب‌سازی:</span>
              {(Object.keys(SORT_LABELS) as SortField[]).map((field) => (
                <button
                  key={field}
                  onClick={() => handleSort(field)}
                  className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] transition-colors
                    ${sortField === field ? 'bg-primary/15 text-primary font-medium' : 'text-muted-foreground hover:bg-accent'}
                  `}
                >
                  <span>{SORT_LABELS[field]}</span>
                  {sortField === field && (
                    <ArrowUpDown className={`w-2.5 h-2.5 ${sortDirection === 'desc' ? 'rotate-180' : ''}`} />
                  )}
                </button>
              ))}
              {sortField && (
                <button
                  onClick={() => { setSortField(null); setSortDirection('asc') }}
                  className="px-1.5 py-0.5 rounded text-[10px] text-muted-foreground hover:bg-accent"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Rows */}
            <ScrollArea className="flex-1" style={{ height: totalHeight - MONTH_LABEL_HEIGHT }}>
              {sortedActivities.map((activity) => {
                const hasChildren = data.activities.some(
                  a => a.parentActivityId === activity.activityId
                )
                const isCollapsed = collapsedPhases.has(activity.activityId)
                const isConfirming = updateConfirm.has(activity.activityId)

                return (
                  <div
                    key={activity.activityId}
                    className={`flex items-center px-2 border-b border-border/50 hover:bg-accent/50 transition-colors
                      ${isConfirming ? 'bg-emerald-50/50' : ''}
                    `}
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

                    {/* Milestone diamond — fixed, cannot be dragged */}
                    {activity.isMilestone && (
                      <Diamond className="w-3.5 h-3.5 shrink-0 text-amber-500 ml-1" />
                    )}
                    {activity.isMilestone && userCanEdit && (
                      <span className="text-[9px] text-amber-500/70 shrink-0" title="نقطه عطف — قابل جابجایی نیست">🔒</span>
                    )}

                    {/* Name */}
                    <span
                      className={`flex-1 text-sm truncate ${
                        hasChildren ? 'font-bold' : ''
                      } ${activity.isMilestone ? 'text-amber-600' : ''}`}
                    >
                      {activity.activityName}
                    </span>

                    {/* Update confirmation indicator */}
                    {isConfirming && (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500 ml-1" />
                    )}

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
                ref={svgRef}
                width={chartWidth}
                height={totalHeight}
                className={`select-none ${dragState ? 'cursor-grabbing' : ''}`}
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
                {sortedActivities.map((_, idx) => (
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
                {sortedActivities.map((activity, idx) => {
                  const y = MONTH_LABEL_HEIGHT + idx * ROW_HEIGHT
                  const barY = y + 8
                  const barHeight = ROW_HEIGHT - 16
                  const isDragging = dragState?.activityId === activity.activityId
                  const isConfirming = updateConfirm.has(activity.activityId)

                  // Use drag dates if currently dragging this activity
                  const effectiveStartDate = isDragging
                    ? dragState.currentStartDate
                    : activity.plannedStartDate
                      ? new Date(activity.plannedStartDate)
                      : null
                  const effectiveEndDate = isDragging
                    ? dragState.currentEndDate
                    : activity.plannedEndDate
                      ? new Date(activity.plannedEndDate)
                      : null

                  // Milestone: draw diamond
                  if (activity.isMilestone) {
                    const date = effectiveEndDate ?? effectiveStartDate
                    if (!date) return null
                    const cx = dateToX(date)
                    const cy = y + ROW_HEIGHT / 2
                    const size = 8
                    const color = getActivityColor(activity.status, activity.progressPercent)
                    const isMsCritical = showCriticalPath && criticalPathSet.has(activity.activityId)
                    const msCpmNode = showCriticalPath ? cpmNodeMap.get(activity.activityId) : undefined

                    return (
                      <g key={`act-${activity.activityId}`}>
                        {isMsCritical && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={size + 4}
                            fill="none"
                            stroke="#ef4444"
                            strokeWidth={2}
                            opacity={0.7}
                          />
                        )}
                        <polygon
                          points={`${cx},${cy - size} ${cx + size},${cy} ${cx},${cy + size} ${cx - size},${cy}`}
                          fill={isMsCritical ? '#ef4444' : color}
                          stroke={isMsCritical ? '#ef4444' : color}
                          strokeWidth={isMsCritical ? 2 : 1}
                        />
                        <title>{`${activity.activityName} - ${activity.progressPercent}%${msCpmNode ? `\nشناوری کل: ${msCpmNode.totalFloat} روز${msCpmNode.isCritical ? '\n⚠ مسیر بحرانی' : ''}` : ''}`}</title>
                      </g>
                    )
                  }

                  // Regular activity bar
                  if (!effectiveStartDate || !effectiveEndDate) return null

                  const x1 = dateToX(effectiveStartDate)
                  const x2 = dateToX(effectiveEndDate)
                  const barWidth = Math.max(x2 - x1, 4)
                  const progressWidth = barWidth * (activity.progressPercent / 100)
                  const bgColor = getActivityBgColor(activity.status, activity.progressPercent)
                  const fillColor = getActivityColor(activity.status, activity.progressPercent)
                  const isCritical = showCriticalPath && criticalPathSet.has(activity.activityId)
                  const cpmNode = showCriticalPath ? cpmNodeMap.get(activity.activityId) : undefined

                  // Baseline bar data
                  const baselineData = showBaseline ? baselineMap.get(activity.activityId) : null

                  return (
                    <g key={`act-${activity.activityId}`}>
                      {/* Baseline bar (drawn behind the activity bar) */}
                      {baselineData && (
                        <g>
                          <rect
                            x={dateToX(baselineData.start)}
                            y={barY + barHeight / 2 - 3}
                            width={Math.max(dateToX(baselineData.end) - dateToX(baselineData.start), 4)}
                            height={6}
                            rx={2}
                            fill="#9ca3af"
                            fillOpacity={0.25}
                            stroke="#9ca3af"
                            strokeWidth={1}
                            strokeDasharray="4 2"
                            strokeOpacity={0.5}
                          />
                          <title>{`خط پایه: ${formatDateShort(baselineData.start.toISOString())} → ${formatDateShort(baselineData.end.toISOString())}`}</title>
                        </g>
                      )}

                      {/* Critical path glow effect */}
                      {isCritical && (
                        <rect
                          x={x1 - 2}
                          y={barY - 2}
                          width={barWidth + 4}
                          height={barHeight + 4}
                          rx={6}
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth={2.5}
                          opacity={0.7}
                        />
                      )}
                      {/* Snap indicator: dashed outline at snapped position during drag */}
                      {isDragging && (
                        <rect
                          x={x1}
                          y={barY - 1}
                          width={barWidth}
                          height={barHeight + 2}
                          rx={5}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={1.5}
                          strokeDasharray="6 3"
                          opacity={0.8}
                        />
                      )}
                      {/* Background bar */}
                      <rect
                        x={x1}
                        y={barY}
                        width={barWidth}
                        height={barHeight}
                        rx={4}
                        fill={isDragging ? '#fef3c7' : bgColor}
                        stroke={isCritical ? '#ef4444' : isDragging ? '#f59e0b' : isConfirming ? '#10b981' : fillColor}
                        strokeWidth={isCritical ? 2 : isDragging ? 2 : isConfirming ? 2 : 1}
                        opacity={isDragging ? 0.85 : 0.8}
                        style={{ cursor: userCanEdit && !activity.isMilestone ? 'grab' : 'default' }}
                        onMouseDown={(e) => handleDragStart(e as unknown as React.MouseEvent, activity)}
                      />
                      {/* Progress fill */}
                      {activity.progressPercent > 0 && (
                        <rect
                          x={x1}
                          y={barY}
                          width={progressWidth}
                          height={barHeight}
                          rx={4}
                          fill={isCritical ? '#ef4444' : fillColor}
                          opacity={0.6}
                          style={{ cursor: userCanEdit ? 'grab' : 'default', pointerEvents: 'none' }}
                        />
                      )}
                      {/* Label */}
                      <text
                        x={x1 + 6}
                        y={barY + barHeight / 2 + 4}
                        className={`text-[10px] ${isCritical ? 'fill-red-600 font-bold' : 'fill-foreground'}`}
                        fontFamily="inherit"
                        style={{ pointerEvents: 'none' }}
                      >
                        {Math.round(activity.progressPercent)}%
                      </text>
                      {/* Drag handle indicators */}
                      {userCanEdit && !isDragging && (
                        <>
                          <circle
                            cx={x1 + 4}
                            cy={barY + barHeight / 2}
                            r={2}
                            fill={fillColor}
                            fillOpacity={0.5}
                            style={{ pointerEvents: 'none' }}
                          />
                          <circle
                            cx={x1 + barWidth - 4}
                            cy={barY + barHeight / 2}
                            r={2}
                            fill={fillColor}
                            fillOpacity={0.5}
                            style={{ pointerEvents: 'none' }}
                          />
                        </>
                      )}
                      {/* Update confirmation glow */}
                      {isConfirming && (
                        <rect
                          x={x1 - 3}
                          y={barY - 3}
                          width={barWidth + 6}
                          height={barHeight + 6}
                          rx={6}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth={2}
                          opacity={0.7}
                        >
                          <animate attributeName="opacity" values="0.7;0.2;0.7" dur="1s" repeatCount="indefinite" />
                        </rect>
                      )}
                      <title>
                        {`${activity.activityName}\n${formatDateShort(effectiveStartDate.toISOString())} → ${formatDateShort(effectiveEndDate.toISOString())}\nپیشرفت: ${Math.round(activity.progressPercent)}%${cpmNode ? `\nشناوری کل: ${cpmNode.totalFloat} روز\nشناوری آزاد: ${cpmNode.freeFloat} روز${cpmNode.isCritical ? '\n⚠ مسیر بحرانی' : ''}` : ''}${baselineData ? `\nخط پایه: ${formatDateShort(baselineData.start.toISOString())} → ${formatDateShort(baselineData.end.toISOString())}` : ''}`}
                      </title>
                    </g>
                  )
                })}

                {/* Dependencies (arrows) */}
                {data.dependencies.map((dep) => {
                  const fromIdx = activityIndexMap.get(dep.from)
                  const toIdx = activityIndexMap.get(dep.to)
                  if (fromIdx === undefined || toIdx === undefined) return null

                  const fromAct = sortedActivities[fromIdx]
                  const toAct = sortedActivities[toIdx]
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

                {/* Drag Tooltip */}
                {dragTooltip && (
                  <g>
                    <rect
                      x={dragTooltip.x - 80}
                      y={dragTooltip.y - 12}
                      width={160}
                      height={24}
                      rx={4}
                      fill="#1f2937"
                      fillOpacity={0.9}
                    />
                    <text
                      x={dragTooltip.x}
                      y={dragTooltip.y + 4}
                      textAnchor="middle"
                      className="text-[10px] fill-white font-medium"
                      fontFamily="inherit"
                    >
                      {dragTooltip.text}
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
