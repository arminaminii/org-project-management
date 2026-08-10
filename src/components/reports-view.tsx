'use client'

import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  FileSpreadsheet,
  FileText,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  BarChart3,
  FolderKanban,
} from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ProgressBar } from '@/components/shared'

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

interface DelayedProgram {
  programId: number
  programName: string
  programCode: string
  ownerUnit: string
  deputy: string | null
  progressPercent: number
  plannedEndDate: string | null
  varianceDays: number | null
  status: { code: string; name: string } | null
}

interface DelayedActivity {
  activityId: number
  activityName: string
  activityCode: string | null
  program: {
    programId: number
    programName: string
    programCode: string
    plannedEndDate: string | null
  }
  progressPercent: number
  plannedEndDate: string | null
  varianceDays: number | null
  status: { code: string; name: string } | null
}

interface PerformanceManagement {
  managementId: number
  managementName: string
  managementCode: string
  values: Record<string, number | null>
}

// ============================================================================
// Pagination Hook
// ============================================================================
function usePagination(totalItems: number, pageSize: number = 10) {
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(currentPage, totalPages)

  return {
    currentPage: safePage,
    totalPages,
    setPage: setCurrentPage,
    pageSize,
    startIndex: (safePage - 1) * pageSize,
    endIndex: Math.min(safePage * pageSize, totalItems),
  }
}

// ============================================================================
// Status Badge Helper
// ============================================================================
function getStatusBadge(status: { code: string; name: string } | null) {
  if (!status) return <Badge variant="outline">—</Badge>
  const variant =
    status.code === 'COMPLETED'
      ? 'default'
      : status.code === 'DELAYED'
        ? 'destructive'
        : status.code === 'IN_PROGRESS'
          ? 'secondary'
          : 'outline'
  return <Badge variant={variant}>{status.name}</Badge>
}

// ============================================================================
// Export Buttons
// ============================================================================
function ExportButtons() {
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" className="gap-1.5" disabled>
        <FileSpreadsheet className="w-4 h-4" />
        اکسل
      </Button>
      <Button variant="outline" size="sm" className="gap-1.5" disabled>
        <FileText className="w-4 h-4" />
        PDF
      </Button>
    </div>
  )
}

// ============================================================================
// Pagination Controls
// ============================================================================
function PaginationControls({
  currentPage,
  totalPages,
  onPageChange,
}: {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
}) {
  return (
    <div className="flex items-center justify-between pt-3">
      <span className="text-xs text-muted-foreground">
        صفحه {currentPage} از {totalPages}
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          className="h-7 w-7"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          <ChevronRight className="w-4 h-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-7 w-7"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}

// ============================================================================
// Programs Report Tab
// ============================================================================
function ProgramsReportTab() {
  const [page, setPage] = useState(1)
  const limit = 10

  const { data, isLoading, error } = useQuery({
    queryKey: ['programs-report', page],
    queryFn: () =>
      fetch(`/api/programs?page=${page}&limit=${limit}`).then((r) => {
        if (!r.ok) throw new Error('خطا')
        return r.json()
      }),
  })

  const items: ProgramItem[] = data?.items ?? []
  const pagination = data?.pagination

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>در حال بارگذاری...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-destructive">
        <AlertCircle className="w-5 h-5" />
        <span>خطا در بارگذاری گزارش برنامه‌ها</span>
      </div>
    )
  }

  return (
    <Card>
      <CardHeader className="pb-3 flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <FolderKanban className="w-5 h-5 text-primary" />
          گزارش برنامه‌ها
        </CardTitle>
        <ExportButtons />
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">کد</TableHead>
                <TableHead className="text-right">نام برنامه</TableHead>
                <TableHead className="text-right">واحد مالک</TableHead>
                <TableHead className="text-right">وضعیت</TableHead>
                <TableHead className="text-right">پیشرفت</TableHead>
                <TableHead className="text-right">تعداد فعالیت</TableHead>
                <TableHead className="text-right">تاریخ پایان</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    برنامه‌ای یافت نشد
                  </TableCell>
                </TableRow>
              ) : (
                items.map((prog) => (
                  <TableRow key={prog.programId}>
                    <TableCell className="font-mono text-xs">{prog.programCode}</TableCell>
                    <TableCell className="font-medium max-w-[200px] truncate">{prog.programName}</TableCell>
                    <TableCell className="text-sm">{prog.ownerUnit.organizationName}</TableCell>
                    <TableCell>{getStatusBadge(prog.status)}</TableCell>
                    <TableCell className="min-w-[120px]">
                      <ProgressBar value={prog.progressPercent} size="sm" />
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{prog.activityCount}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {prog.plannedEndDate
                        ? new Date(prog.plannedEndDate).toLocaleDateString('fa-IR')
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {pagination && (
          <div className="px-4">
            <PaginationControls
              currentPage={pagination.page}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
            />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ============================================================================
// Delayed Report Tab
// ============================================================================
function DelayedReportTab() {
  const [progPage, setProgPage] = useState(1)
  const [actPage, setActPage] = useState(1)
  const pageSize = 10

  const { data, isLoading, error } = useQuery({
    queryKey: ['delayed-report'],
    queryFn: () =>
      fetch('/api/reports/delayed').then((r) => {
        if (!r.ok) throw new Error('خطا')
        return r.json()
      }),
  })

  const delayedPrograms: DelayedProgram[] = data?.delayedPrograms ?? []
  const delayedActivities: DelayedActivity[] = data?.delayedActivities ?? []
  const summary = data?.summary

  // Paginate programs
  const progTotalPages = Math.max(1, Math.ceil(delayedPrograms.length / pageSize))
  const safeProgPage = Math.min(progPage, progTotalPages)
  const pagedPrograms = delayedPrograms.slice(
    (safeProgPage - 1) * pageSize,
    safeProgPage * pageSize
  )

  // Paginate activities
  const actTotalPages = Math.max(1, Math.ceil(delayedActivities.length / pageSize))
  const safeActPage = Math.min(actPage, actTotalPages)
  const pagedActivities = delayedActivities.slice(
    (safeActPage - 1) * pageSize,
    safeActPage * pageSize
  )

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>در حال بارگذاری...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-destructive">
        <AlertCircle className="w-5 h-5" />
        <span>خطا در بارگذاری گزارش تأخیرها</span>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="text-xs text-muted-foreground">برنامه‌های تأخیری</div>
            <div className="text-2xl font-bold tabular-nums text-red-600">{summary.totalDelayedPrograms}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-muted-foreground">فعالیت‌های تأخیری</div>
            <div className="text-2xl font-bold tabular-nums text-red-600">{summary.totalDelayedActivities}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-muted-foreground">میانگین تأخیر برنامه‌ها</div>
            <div className="text-2xl font-bold tabular-nums text-amber-600">{summary.averageProgramVariance} روز</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-muted-foreground">میانگین تأخیر فعالیت‌ها</div>
            <div className="text-2xl font-bold tabular-nums text-amber-600">{summary.averageActivityVariance} روز</div>
          </Card>
        </div>
      )}

      {/* Delayed Programs Table */}
      <Card>
        <CardHeader className="pb-3 flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            برنامه‌های تأخیری
          </CardTitle>
          <ExportButtons />
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">کد</TableHead>
                  <TableHead className="text-right">نام برنامه</TableHead>
                  <TableHead className="text-right">واحد مالک</TableHead>
                  <TableHead className="text-right">پیشرفت</TableHead>
                  <TableHead className="text-right">تاریخ پایان برنامه</TableHead>
                  <TableHead className="text-right">تأخیر (روز)</TableHead>
                  <TableHead className="text-right">وضعیت</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedPrograms.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      برنامه تأخیری یافت نشد
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedPrograms.map((prog) => (
                    <TableRow key={prog.programId}>
                      <TableCell className="font-mono text-xs">{prog.programCode}</TableCell>
                      <TableCell className="font-medium max-w-[200px] truncate">{prog.programName}</TableCell>
                      <TableCell className="text-sm">{prog.ownerUnit}</TableCell>
                      <TableCell className="min-w-[100px]">
                        <ProgressBar value={prog.progressPercent} size="sm" />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {prog.plannedEndDate
                          ? new Date(prog.plannedEndDate).toLocaleDateString('fa-IR')
                          : '—'}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="destructive" className="tabular-nums">
                          {prog.varianceDays ?? '—'}
                        </Badge>
                      </TableCell>
                      <TableCell>{getStatusBadge(prog.status)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="px-4">
            <PaginationControls
              currentPage={safeProgPage}
              totalPages={progTotalPages}
              onPageChange={setProgPage}
            />
          </div>
        </CardContent>
      </Card>

      {/* Delayed Activities Table */}
      <Card>
        <CardHeader className="pb-3 flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            فعالیت‌های تأخیری
          </CardTitle>
          <ExportButtons />
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">کد</TableHead>
                  <TableHead className="text-right">نام فعالیت</TableHead>
                  <TableHead className="text-right">برنامه</TableHead>
                  <TableHead className="text-right">پیشرفت</TableHead>
                  <TableHead className="text-right">تأخیر (روز)</TableHead>
                  <TableHead className="text-right">وضعیت</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedActivities.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                      فعالیت تأخیری یافت نشد
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedActivities.map((act) => (
                    <TableRow key={act.activityId}>
                      <TableCell className="font-mono text-xs">{act.activityCode || '—'}</TableCell>
                      <TableCell className="font-medium max-w-[200px] truncate">{act.activityName}</TableCell>
                      <TableCell className="text-sm">{act.program.programName}</TableCell>
                      <TableCell className="min-w-[100px]">
                        <ProgressBar value={act.progressPercent} size="sm" />
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="destructive" className="tabular-nums">
                          {act.varianceDays ?? '—'}
                        </Badge>
                      </TableCell>
                      <TableCell>{getStatusBadge(act.status)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="px-4">
            <PaginationControls
              currentPage={safeActPage}
              totalPages={actTotalPages}
              onPageChange={setActPage}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
// Performance Report Tab
// ============================================================================
function PerformanceReportTab() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['performance-report'],
    queryFn: () =>
      fetch('/api/stats/performance').then((r) => {
        if (!r.ok) throw new Error('خطا')
        return r.json()
      }),
  })

  const months: string[] = data?.months ?? []
  const managements: PerformanceManagement[] = data?.managements ?? []

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>در حال بارگذاری...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-destructive">
        <AlertCircle className="w-5 h-5" />
        <span>خطا در بارگذاری گزارش عملکرد</span>
      </div>
    )
  }

  // Compute average progress per management
  const managementSummary = managements.map((m) => {
    const vals = Object.values(m.values).filter((v): v is number => v !== null)
    const avg = vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0
    const latest = vals.length > 0 ? vals[vals.length - 1] : 0
    return {
      id: m.managementId,
      name: m.managementName,
      code: m.managementCode,
      averageProgress: Math.round(avg * 100) / 100,
      latestProgress: Math.round(latest * 100) / 100,
      dataPoints: vals.length,
    }
  })

  return (
    <Card>
      <CardHeader className="pb-3 flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 className="w-5 h-5 text-primary" />
          گزارش عملکرد
        </CardTitle>
        <ExportButtons />
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">کد مدیریت</TableHead>
                <TableHead className="text-right">نام مدیریت</TableHead>
                <TableHead className="text-right">میانگین پیشرفت</TableHead>
                <TableHead className="text-right">آخرین پیشرفت</TableHead>
                <TableHead className="text-right">تعداد نقاط داده</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {managementSummary.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    داده‌ای یافت نشد
                  </TableCell>
                </TableRow>
              ) : (
                managementSummary.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-mono text-xs">{m.code}</TableCell>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell className="min-w-[120px]">
                      <ProgressBar value={m.averageProgress} size="sm" />
                    </TableCell>
                    <TableCell className="min-w-[120px]">
                      <ProgressBar value={m.latestProgress} size="sm" />
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{m.dataPoints}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// Reports View Component
// ============================================================================
export default function ReportsView() {
  return (
    <div className="p-4" dir="rtl">
      <Tabs defaultValue="programs" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="programs" className="gap-1.5">
            <FolderKanban className="w-4 h-4" />
            گزارش برنامه‌ها
          </TabsTrigger>
          <TabsTrigger value="delayed" className="gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            گزارش تأخیرها
          </TabsTrigger>
          <TabsTrigger value="performance" className="gap-1.5">
            <BarChart3 className="w-4 h-4" />
            گزارش عملکرد
          </TabsTrigger>
        </TabsList>

        <TabsContent value="programs">
          <ProgramsReportTab />
        </TabsContent>

        <TabsContent value="delayed">
          <DelayedReportTab />
        </TabsContent>

        <TabsContent value="performance">
          <PerformanceReportTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
