'use client'

import React, { useState, useRef, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useAppStore } from '@/lib/store'
import {
  Search, Filter, RotateCcw, FolderKanban, Calendar,
  ChevronLeft, ChevronRight, Activity, Weight,
  ArrowRight, LayoutGrid, AlertTriangle
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ProgressBar, getStatusColor, getStatusBadgeVariant } from '@/components/shared'
import { ExportButton } from '@/components/export-button'

// ============================================================================
// Types
// ============================================================================
interface ProgramItem {
  programId: number
  programCode: string
  programName: string
  projectTitle: string | null
  goal: string | null
  plannedStartDate: string | null
  plannedEndDate: string | null
  progressPercent: number
  weightedProgress: number
  overallWeight: number | null
  ownerUnit: {
    organizationId: number
    organizationName: string
    organizationCode: string
    parent: { organizationId: number; organizationName: string } | null
  }
  status: { statusId: number; code: string; name: string } | null
  activityCount: number
  topLevelActivityCount: number
  fiscalYearId: number
  priority: number | null
  updatedAt: string | null
}

interface ProgramsResponse {
  items: ProgramItem[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

// ============================================================================
// Status Options
// ============================================================================
const statusOptions = [
  { value: 'all', label: 'همه' },
  { value: 'NOT_STARTED_PROG', label: 'شروع نشده' },
  { value: 'IN_PROGRESS_PROG', label: 'در حال اجرا' },
  { value: 'COMPLETED_PROG', label: 'تکمیل شده' },
  { value: 'DELAYED_PROG', label: 'تأخیر' },
]

const sortOptions = [
  { value: 'progressPercent', label: 'پیشرفت' },
  { value: 'programName', label: 'نام' },
  { value: 'plannedStartDate', label: 'تاریخ' },
]

// ============================================================================
// Helper: Format Date
// ============================================================================
function formatDate(iso: string | null): string {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' })
  } catch {
    return '—'
  }
}

// ============================================================================
// Loading Skeleton
// ============================================================================
function ProgramsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <Card key={i} className="gap-4 py-4">
          <CardHeader className="px-4 pb-0">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </CardHeader>
          <CardContent className="px-4">
            <Skeleton className="h-2 w-full mb-3" />
            <Skeleton className="h-4 w-1/3" />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ============================================================================
// Programs View Component
// ============================================================================
export default function ProgramsView() {
  // Filter state
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('programName')
  const [page, setPage] = useState(1)
  const limit = 12

  // Build query params
  const queryParams = new URLSearchParams()
  queryParams.set('page', String(page))
  queryParams.set('limit', String(limit))
  queryParams.set('sortBy', sortBy)
  queryParams.set('sortOrder', 'asc')
  if (search.trim()) queryParams.set('search', search.trim())
  if (statusFilter && statusFilter !== 'all') queryParams.set('status', statusFilter)

  // Fetch data
  const { data, isLoading, isError, error, refetch } = useQuery<ProgramsResponse>({
    queryKey: ['programs', page, search, statusFilter, sortBy],
    queryFn: () => fetch(`/api/programs?${queryParams.toString()}`).then((r) => {
      if (!r.ok) throw new Error('خطا در بارگذاری برنامه‌ها')
      return r.json()
    }),
  })

  // Reset filters
  const handleReset = () => {
    setSearch('')
    setStatusFilter('all')
    setSortBy('programName')
    setPage(1)
  }

  // Navigate to project detail
  const handleProgramClick = (programId: number) => {
    useAppStore.getState().setSelectedProjectId(programId)
    useAppStore.getState().setCurrentView('project-detail')
  }

  const items = data?.items ?? []
  const pagination = data?.pagination

  // At-risk data for badges
  const { data: atRiskData } = useQuery<{
    programs: Array<{ programId: number; isAtRisk: boolean }>
  }>({
    queryKey: ['at-risk-ids'],
    queryFn: () => fetch('/api/reports/at-risk').then(r => {
      if (!r.ok) return { programs: [] }
      return r.json()
    }),
    staleTime: 60000, // Cache for 1 minute
  })
  const atRiskSet = useMemo(() => {
    const set = new Set<number>()
    if (atRiskData?.programs) {
      for (const p of atRiskData.programs) {
        if (p.isAtRisk) set.add(p.programId)
      }
    }
    return set
  }, [atRiskData?.programs])

  // Virtual scrolling for large lists
  const VIRTUAL_THRESHOLD = 50
  const useVirtual = items.length > VIRTUAL_THRESHOLD
  const parentRef = useRef<HTMLDivElement>(null)
  const CARD_HEIGHT = 180 // approximate card height
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => CARD_HEIGHT,
    overscan: 5,
  })

  // Program card renderer (shared between virtual and regular)
  const renderProgramCard = (program: ProgramItem, isAtRisk?: boolean) => (
    <Card
      key={program.programId}
      className={`gap-3 py-4 cursor-pointer hover:shadow-md transition-all duration-200 border-border group ${isAtRisk ? 'border-red-300 bg-red-50/30' : ''}`}
      onClick={() => handleProgramClick(program.programId)}
    >
      <CardHeader className="px-4 pb-0 gap-1">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-sm font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">
            {program.programName}
          </CardTitle>
          <div className="flex items-center gap-1 shrink-0">
            {isAtRisk && (
              <span className="text-amber-500" title="در معرض ریسک">⚠</span>
            )}
            {program.status && (
              <Badge variant={getStatusBadgeVariant(program.status.name)} className="text-[10px]">
                {program.status.name}
              </Badge>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground truncate">
          {program.ownerUnit?.organizationName ?? '—'}
        </p>
      </CardHeader>

      <CardContent className="px-4 flex flex-col gap-2.5">
        {/* Progress */}
        <ProgressBar value={program.weightedProgress ?? program.progressPercent} size="sm" />

        {/* Activity Count */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Activity className="w-3.5 h-3.5" />
          <span>{program.activityCount} فعالیت</span>
          {program.topLevelActivityCount !== program.activityCount && (
            <span className="text-muted-foreground/60">
              ({program.topLevelActivityCount} ریشه‌ای)
            </span>
          )}
        </div>

        {/* Planned Dates */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {formatDate(program.plannedStartDate)} — {formatDate(program.plannedEndDate)}
          </span>
        </div>

        {/* Weight */}
        {program.overallWeight != null && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Weight className="w-3.5 h-3.5" />
            <span>وزن: {program.overallWeight}</span>
          </div>
        )}

        {/* Navigate Indicator */}
        <div className="flex justify-end mt-1">
          <ArrowRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-[-4px] transition-all" />
        </div>
      </CardContent>
    </Card>
  )

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6 h-full">
      {/* ===== Filter Bar ===== */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-card border border-border rounded-xl p-4">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="جستجو نام یا کد برنامه..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="pr-9 w-full"
          />
        </div>

        {/* Status Filter */}
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1) }}>
          <SelectTrigger className="w-full sm:w-[160px]">
            <SelectValue placeholder="وضعیت" />
          </SelectTrigger>
          <SelectContent>
            {statusOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Sort */}
        <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger className="w-full sm:w-[130px]">
            <SelectValue placeholder="مرتب‌سازی" />
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Reset */}
        <Button variant="outline" size="sm" onClick={handleReset} className="gap-1.5 shrink-0">
          <RotateCcw className="w-4 h-4" />
          بازنشانی
        </Button>

        {/* Export */}
        <ExportButton dataType="programs" />
      </div>

      {/* ===== Content Area ===== */}
      {isLoading ? (
        <ProgramsSkeleton />
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-muted-foreground">
          <Filter className="w-12 h-12 opacity-30" />
          <p className="text-sm">خطا در بارگذاری داده‌ها</p>
          <p className="text-xs text-destructive">{(error as Error)?.message}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            تلاش مجدد
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-muted-foreground">
          <FolderKanban className="w-12 h-12 opacity-30" />
          <p className="text-sm">برنامه‌ای یافت نشد</p>
          <p className="text-xs">فیلترها را تغییر دهید یا جستجو را پاک کنید</p>
        </div>
      ) : useVirtual ? (
        <>
          {/* Virtualized list for large datasets */}
          <div
            ref={parentRef}
            className="flex-1 overflow-auto rounded-xl"
            style={{ maxHeight: 'calc(100vh - 280px)' }}
          >
            <div
              style={{
                height: `${virtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {virtualizer.getVirtualItems().map((virtualItem) => {
                const program = items[virtualItem.index]
                return (
                  <div
                    key={virtualItem.key}
                    style={{
                      position: 'absolute',
                      top: 0,
                      right: 0,
                      width: '100%',
                      height: `${virtualItem.size}px`,
                      transform: `translateY(${virtualItem.start}px)`,
                    }}
                  >
                    <div className="p-1">
                      {renderProgramCard(program, atRiskSet.has(program.programId))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
          {/* Virtual list info */}
          <div className="text-xs text-muted-foreground text-center">
            نمایش {virtualizer.getVirtualItems().length} از {items.length} برنامه (حالت مجازی)
          </div>
        </>
      ) : (
        <>
          {/* Program Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((program) => renderProgramCard(program, atRiskSet.has(program.programId)))}
          </div>

          {/* ===== Pagination ===== */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between gap-4 bg-card border border-border rounded-xl p-3 mt-2">
              <div className="text-xs text-muted-foreground">
                نمایش {(pagination.page - 1) * pagination.limit + 1} —{' '}
                {Math.min(pagination.page * pagination.limit, pagination.total)} از{' '}
                {pagination.total} برنامه
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>

                <span className="text-sm font-medium tabular-nums min-w-[5ch] text-center">
                  {pagination.page} / {pagination.totalPages}
                </span>

                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
