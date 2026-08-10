'use client'

import React, { useState, useRef, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useAppStore } from '@/lib/store'
import {
  FolderKanban, Calendar, Building2, Flag, Target, Activity,
  AlertTriangle, Users, Clock, ChevronDown, ChevronUp,
  ChevronLeft, TrendingUp, Layers, Weight, BarChart3,
  ArrowRight, ShieldCheck, Eye, Handshake, FileText
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts'
import {
  ProgressBar, KpiCard, TreeNode, getStatusColor, getStatusBadgeVariant,
} from '@/components/shared'

// ============================================================================
// Types
// ============================================================================
interface ActivityNode {
  activityId: number
  activityCode: string | null
  activityName: string
  description: string | null
  activityType: string
  sequenceNo: number | null
  objective: string | null
  prerequisiteNote: string | null
  weight: number | null
  progressPercent: number
  isMilestone: boolean
  plannedStartDate: string | null
  plannedEndDate: string | null
  durationDays: number | null
  status: { code: string; name: string } | null
  children: ActivityNode[]
}

interface ProgramDetail {
  programId: number
  programCode: string
  programName: string
  projectTitle: string | null
  goal: string | null
  description: string | null
  ownerUnit: {
    organizationId: number
    organizationName: string
    organizationCode: string
    organizationType: string
    parent: { organizationId: number; organizationName: string } | null
  }
  status: { statusId: number; code: string; name: string } | null
  fiscalYear: { fiscalYearId: number; yearCode: string; startDate: string; endDate: string } | null
  programNumber: string | null
  plannedStartDate: string | null
  plannedEndDate: string | null
  plannedDurationDays: number | null
  overallWeight: number | null
  priority: number | null
  progressPercent: number
  weightedProgress: number
  progressAsOf: string | null
  activityTree: ActivityNode[]
  activityTimings: any[]
  dependencies: any[]
  programUnits: {
    programUnitId: number
    unit: { organizationId: number; organizationName: string; organizationCode: string }
    roleType: string
    isPrimary: boolean
    participationPercent: number | null
  }[]
  kpis: {
    programKpiId: number
    indicatorName: string
    idealTarget: string | null
    sequenceNo: number
    measurementPeriod: { measurementPeriodId: number; periodName: string } | null
  }[]
  risks: { programRiskId: number; riskType: string; description: string }[]
  resources: { programResourceId: number; resourceType: string; amount: number | null; quantity: number | null; description: string | null }[]
  progressHistory: {
    progressId: number
    reportDate: string
    plannedProgressPercent: number | null
    actualProgressPercent: number | null
    comment: string | null
  }[]
  createdAt: string
  updatedAt: string | null
}

// ============================================================================
// Helpers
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

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' }) +
      ' ' + d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return '—'
  }
}

function getPriorityLabel(p: number | null): string {
  if (p === null || p === undefined) return '—'
  if (p >= 4) return 'بالا'
  if (p >= 2) return 'متوسط'
  return 'پایین'
}

function getPriorityColor(p: number | null): string {
  if (p === null || p === undefined) return 'text-muted-foreground'
  if (p >= 4) return 'text-red-600'
  if (p >= 2) return 'text-amber-600'
  return 'text-emerald-600'
}

function getActivityTypeBadge(type: string) {
  const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
    PHASE: { label: 'فاز', variant: 'default' },
    TASK: { label: 'وظیفه', variant: 'secondary' },
    SUBTASK: { label: 'زیروظیفه', variant: 'outline' },
    MILESTONE: { label: 'نقطه عطف', variant: 'destructive' },
  }
  const info = map[type] ?? { label: type, variant: 'outline' as const }
  return <Badge variant={info.variant} className="text-[10px]">{info.label}</Badge>
}

function getRoleTypeLabel(role: string): { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' } {
  const map: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
    OWNER: { label: 'متولی', variant: 'default' },
    RESPONSIBLE: { label: 'مسئول', variant: 'default' },
    COLLABORATOR: { label: 'همکار', variant: 'secondary' },
    SUPERVISOR: { label: 'نظارت‌کننده', variant: 'outline' },
    CONSULTANT: { label: 'مشاور', variant: 'outline' },
    APPROVER: { label: 'تأییدکننده', variant: 'outline' },
  }
  return map[role] ?? { label: role, variant: 'outline' as const }
}

function getResourceTypeLabel(type: string): string {
  const map: Record<string, string> = {
    BUDGET: 'بودجه',
    EQUIPMENT: 'تجهیزات',
    SURPLUS_HR: 'نیروی انسانی مازاد',
  }
  return map[type] ?? type
}

function getRiskTypeLabel(type: string): string {
  const map: Record<string, string> = {
    EXECUTION: 'اجرایی',
    NON_EXECUTION: 'غیراجرایی',
  }
  return map[type] ?? type
}

// ============================================================================
// Activity Tree Node Renderer
// ============================================================================
function ActivityTreeNode({ node, level = 0 }: { node: ActivityNode; level?: number }) {
  const [expanded, setExpanded] = useState(level < 2)
  const hasChildren = node.children && node.children.length > 0

  return (
    <div>
      <div
        className={`flex items-center gap-2 py-2 px-3 rounded-lg transition-colors hover:bg-accent/50 cursor-pointer`}
        style={{ paddingRight: `${level * 24 + 12}px` }}
        onClick={() => { if (hasChildren) setExpanded(!expanded) }}
      >
        {/* Expand/Collapse */}
        {hasChildren ? (
          expanded ?
            <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" /> :
            <ChevronLeft className="w-4 h-4 shrink-0 text-muted-foreground" />
        ) : (
          <span className="w-4 shrink-0" />
        )}

        {/* Name */}
        <span className="text-sm font-medium truncate flex-1 min-w-0">
          {node.activityName}
        </span>

        {/* Type Badge */}
        {getActivityTypeBadge(node.activityType)}

        {/* Weight */}
        {node.weight != null && (
          <span className="text-xs text-muted-foreground tabular-nums shrink-0">
            وزن: {node.weight}
          </span>
        )}

        {/* Progress */}
        <div className="w-24 shrink-0 hidden sm:block">
          <ProgressBar value={node.progressPercent} size="sm" showLabel />
        </div>
        <span className="text-xs font-medium tabular-nums shrink-0 sm:hidden">
          {Math.round(node.progressPercent)}%
        </span>

        {/* Status */}
        {node.status && (
          <Badge variant={getStatusBadgeVariant(node.status.name)} className="text-[10px] shrink-0">
            {node.status.name}
          </Badge>
        )}

        {/* Dates */}
        <span className="text-xs text-muted-foreground shrink-0 hidden lg:block">
          {formatDate(node.plannedStartDate)}
        </span>
      </div>

      {/* Children */}
      {hasChildren && expanded && (
        <div>
          {node.children.map((child) => (
            <ActivityTreeNode key={child.activityId} node={child} level={level + 1} />
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// Virtualized Activity Tree (for large lists > 50 items)
// ============================================================================
function flattenActivityTree(nodes: ActivityNode[], level: number = 0): Array<ActivityNode & { flatLevel: number }> {
  const result: Array<ActivityNode & { flatLevel: number }> = []
  for (const node of nodes) {
    result.push({ ...node, flatLevel: level })
    if (node.children && node.children.length > 0) {
      result.push(...flattenActivityTree(node.children, level + 1))
    }
  }
  return result
}

function VirtualizedActivityTree({ activityTree, allExpanded }: { activityTree: ActivityNode[]; allExpanded: boolean }) {
  const parentRef = useRef<HTMLDivElement>(null)
  const ROW_HEIGHT = 44

  const flatItems = useMemo(
    () => flattenActivityTree(activityTree, allExpanded ? 100 : 0),
    [activityTree, allExpanded]
  )

  const virtualizer = useVirtualizer({
    count: flatItems.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  })

  return (
    <div
      ref={parentRef}
      className="overflow-auto"
      style={{ maxHeight: '60vh' }}
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const node = flatItems[virtualItem.index]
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
              className="flex items-center gap-2 px-3 hover:bg-accent/50 transition-colors"
            >
              <span
                className="text-sm font-medium truncate flex-1 min-w-0"
                style={{ paddingRight: `${node.flatLevel * 24 + 12}px` }}
              >
                {node.activityName}
              </span>
              {getActivityTypeBadge(node.activityType)}
              {node.weight != null && (
                <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                  وزن: {node.weight}
                </span>
              )}
              <div className="w-20 shrink-0 hidden sm:block">
                <ProgressBar value={node.progressPercent} size="sm" showLabel />
              </div>
              {node.status && (
                <Badge variant={getStatusBadgeVariant(node.status.name)} className="text-[10px] shrink-0">
                  {node.status.name}
                </Badge>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ============================================================================
// Loading Skeleton
// ============================================================================
function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <Skeleton className="h-8 w-1/3" />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="gap-3 py-4">
            <CardHeader className="px-4 pb-0">
              <Skeleton className="h-4 w-1/2" />
            </CardHeader>
            <CardContent className="px-4">
              <Skeleton className="h-6 w-3/4" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// Main Component
// ============================================================================
export default function ProjectDetailView() {
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)

  const { data, isLoading, isError, error, refetch } = useQuery<ProgramDetail>({
    queryKey: ['program-detail', selectedProjectId],
    queryFn: () => fetch(`/api/programs/${selectedProjectId}`).then((r) => {
      if (!r.ok) throw new Error('خطا در بارگذاری جزئیات برنامه')
      return r.json()
    }),
    enabled: !!selectedProjectId,
  })

  // Expand/Collapse all for activity tree
  const [allExpanded, setAllExpanded] = useState(false)

  // Back navigation
  const handleBack = () => {
    useAppStore.getState().setCurrentView('programs')
    useAppStore.getState().setSelectedProjectId(null)
  }

  // ===== No project selected =====
  if (!selectedProjectId) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-muted-foreground">
        <FolderKanban className="w-12 h-12 opacity-30" />
        <p className="text-sm">برنامه‌ای انتخاب نشده است</p>
        <Button variant="outline" size="sm" onClick={() => useAppStore.getState().setCurrentView('programs')}>
          بازگشت به لیست برنامه‌ها
        </Button>
      </div>
    )
  }

  // ===== Loading =====
  if (isLoading) return <DetailSkeleton />

  // ===== Error =====
  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-muted-foreground">
        <AlertTriangle className="w-12 h-12 opacity-30" />
        <p className="text-sm">خطا در بارگذاری داده‌ها</p>
        <p className="text-xs text-destructive">{(error as Error)?.message}</p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          تلاش مجدد
        </Button>
      </div>
    )
  }

  if (!data) return null

  const program = data

  // Count all activities recursively
  function countActivities(nodes: ActivityNode[]): number {
    return nodes.reduce((sum, n) => sum + 1 + countActivities(n.children), 0)
  }
  const totalActivities = countActivities(program.activityTree)

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6 h-full">
      {/* ===== Header ===== */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={handleBack} className="shrink-0">
          <ArrowRight className="w-5 h-5" />
        </Button>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold truncate">{program.programName}</h2>
          <p className="text-xs text-muted-foreground">
            {program.programCode}
            {program.ownerUnit?.parent && ` — ${program.ownerUnit.parent.organizationName}`}
          </p>
        </div>
        {program.status && (
          <Badge variant={getStatusBadgeVariant(program.status.name)} className="shrink-0">
            {program.status.name}
          </Badge>
        )}
      </div>

      {/* ===== Tabs ===== */}
      <Tabs defaultValue="overview" className="flex-1" dir="rtl">
        <TabsList className="w-full sm:w-auto flex-wrap">
          <TabsTrigger value="overview" className="gap-1.5">
            <Layers className="w-4 h-4" />
            نمای کلی
          </TabsTrigger>
          <TabsTrigger value="tasks" className="gap-1.5">
            <Activity className="w-4 h-4" />
            وظایف
          </TabsTrigger>
          <TabsTrigger value="progress" className="gap-1.5">
            <BarChart3 className="w-4 h-4" />
            پیشرفت
          </TabsTrigger>
          <TabsTrigger value="team" className="gap-1.5">
            <Users className="w-4 h-4" />
            تیم
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5">
            <Clock className="w-4 h-4" />
            تاریخچه
          </TabsTrigger>
        </TabsList>

        {/* ================================================================ */}
        {/* Overview Tab */}
        {/* ================================================================ */}
        <TabsContent value="overview" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* KPI Cards Row */}
            <KpiCard
              title="پیشرفت وزنی"
              value={`${Math.round(program.weightedProgress)}%`}
              icon={TrendingUp}
              color="sky"
              trend={program.progressPercent > 0 ? Math.round(program.weightedProgress - program.progressPercent) : undefined}
            />
            <KpiCard
              title="تعداد فعالیت‌ها"
              value={totalActivities}
              icon={Activity}
              color="emerald"
              subtitle={`${program.activityTree.length} ریشه‌ای`}
            />
            <KpiCard
              title="وزن کلی"
              value={program.overallWeight ?? '—'}
              icon={Weight}
              color="amber"
            />

            {/* Program Info */}
            <Card className="gap-3 py-4 md:col-span-2 lg:col-span-2">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="text-sm">اطلاعات برنامه</CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  <InfoRow label="نام برنامه" value={program.programName} />
                  <InfoRow label="کد برنامه" value={program.programCode} />
                  <InfoRow label="عنوان پروژه" value={program.projectTitle} />
                  <InfoRow label="مدیریت متولی" value={program.ownerUnit?.organizationName} />
                  <InfoRow label="معاونت" value={program.ownerUnit?.parent?.organizationName} />
                  <InfoRow label="وضعیت" value={program.status?.name} />
                  <InfoRow
                    label="اولویت"
                    value={getPriorityLabel(program.priority)}
                    valueClassName={getPriorityColor(program.priority)}
                  />
                  <InfoRow label="سال مالی" value={program.fiscalYear?.yearCode} />
                  <InfoRow label="تاریخ شروع" value={formatDate(program.plannedStartDate)} />
                  <InfoRow label="تاریخ پایان" value={formatDate(program.plannedEndDate)} />
                  <InfoRow label="مدت برنامه‌ریزی (روز)" value={program.plannedDurationDays?.toString()} />
                  <InfoRow label="پیشرفت تا" value={formatDate(program.progressAsOf)} />
                </div>
              </CardContent>
            </Card>

            {/* Goal */}
            <Card className="gap-3 py-4">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <Target className="w-4 h-4" />
                  هدف
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {program.goal || 'تعریف نشده'}
                </p>
                {program.description && (
                  <>
                    <Separator className="my-3" />
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {program.description}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>

            {/* KPIs */}
            {program.kpis.length > 0 && (
              <Card className="gap-3 py-4 md:col-span-2 lg:col-span-3">
                <CardHeader className="px-4 pb-0">
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    شاخص‌های کلیدی عملکرد
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-right">#</TableHead>
                        <TableHead className="text-right">نام شاخص</TableHead>
                        <TableHead className="text-right">هدف مطلوب</TableHead>
                        <TableHead className="text-right">دوره اندازه‌گیری</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {program.kpis.map((kpi, idx) => (
                        <TableRow key={kpi.programKpiId}>
                          <TableCell className="text-right">{idx + 1}</TableCell>
                          <TableCell className="text-right font-medium">{kpi.indicatorName}</TableCell>
                          <TableCell className="text-right">{kpi.idealTarget ?? '—'}</TableCell>
                          <TableCell className="text-right">{kpi.measurementPeriod?.periodName ?? '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}

            {/* Risks */}
            {program.risks.length > 0 && (
              <Card className="gap-3 py-4 md:col-span-2">
                <CardHeader className="px-4 pb-0">
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    ریسک‌ها
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4">
                  <div className="flex flex-col gap-2">
                    {program.risks.map((risk) => (
                      <div key={risk.programRiskId} className="flex items-start gap-2 p-2 rounded-lg bg-destructive/5 border border-destructive/10">
                        <Badge variant="destructive" className="text-[10px] shrink-0 mt-0.5">
                          {getRiskTypeLabel(risk.riskType)}
                        </Badge>
                        <p className="text-sm leading-relaxed">{risk.description}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Resources */}
            {program.resources.length > 0 && (
              <Card className="gap-3 py-4">
                <CardHeader className="px-4 pb-0">
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    منابع
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4">
                  <div className="flex flex-col gap-2">
                    {program.resources.map((res) => (
                      <div key={res.programResourceId} className="flex items-center gap-2 text-sm p-2 rounded-lg bg-muted/50">
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {getResourceTypeLabel(res.resourceType)}
                        </Badge>
                        <span className="flex-1 truncate">{res.description ?? '—'}</span>
                        {res.amount != null && <span className="text-xs text-muted-foreground tabular-nums">{res.amount}</span>}
                        {res.quantity != null && <span className="text-xs text-muted-foreground tabular-nums">×{res.quantity}</span>}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* ================================================================ */}
        {/* Tasks Tab */}
        {/* ================================================================ */}
        <TabsContent value="tasks" className="mt-4">
          <Card className="gap-3 py-4">
            <CardHeader className="px-4 pb-0 flex-row items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Activity className="w-4 h-4" />
                درخت فعالیت‌ها
                <Badge variant="secondary" className="text-[10px]">{totalActivities}</Badge>
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => setAllExpanded(true)}>
                  <ChevronDown className="w-3.5 h-3.5" />
                  باز کردن همه
                </Button>
                <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => setAllExpanded(false)}>
                  <ChevronUp className="w-3.5 h-3.5" />
                  بستن همه
                </Button>
              </div>
            </CardHeader>
            <CardContent className="px-4">
              {program.activityTree.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  فعالیتی ثبت نشده است
                </div>
              ) : totalActivities > 50 ? (
                <VirtualizedActivityTree
                  activityTree={program.activityTree}
                  allExpanded={allExpanded}
                />
              ) : (
                <ScrollArea className="max-h-[60vh]">
                  {program.activityTree.map((node) => (
                    <ActivityTreeNode
                      key={node.activityId}
                      node={node}
                      level={allExpanded ? 100 : 0}
                    />
                  ))}
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================ */}
        {/* Progress Tab */}
        {/* ================================================================ */}
        <TabsContent value="progress" className="mt-4">
          <div className="flex flex-col gap-4">
            {/* Current Progress */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <KpiCard
                title="پیشرفت وزنی"
                value={`${Math.round(program.weightedProgress)}%`}
                icon={TrendingUp}
                color="sky"
              />
              <KpiCard
                title="پیشرفت خام"
                value={`${Math.round(program.progressPercent)}%`}
                icon={BarChart3}
                color="emerald"
              />
              <KpiCard
                title="وزن کلی"
                value={program.overallWeight ?? '—'}
                icon={Weight}
                color="amber"
              />
            </div>

            {/* S-Curve Chart */}
            <Card className="gap-3 py-4">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4" />
                  منحنی S — پیشرفت برنامه‌ریزی در مقابل واقعی
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                {program.progressHistory.length < 2 ? (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    داده‌های تاریخچه پیشرفت کافی نیست (حداقل ۲ نقطه لازم است)
                  </div>
                ) : (
                  <div className="w-full h-[350px]" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={program.progressHistory.map((ph) => ({
                          date: formatDate(ph.reportDate),
                          planned: ph.plannedProgressPercent ?? 0,
                          actual: ph.actualProgressPercent ?? 0,
                        }))}
                        margin={{ top: 10, right: 30, left: 10, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 10 }}
                          angle={-30}
                          textAnchor="end"
                          height={50}
                        />
                        <YAxis
                          tick={{ fontSize: 10 }}
                          domain={[0, 100]}
                          tickFormatter={(v: number) => `${v}%`}
                        />
                        <Tooltip
                          formatter={(value: number, name: string) => [
                            `${Math.round(value)}%`,
                            name === 'planned' ? 'برنامه‌ریزی' : 'واقعی',
                          ]}
                        />
                        <Legend
                          formatter={(value: string) =>
                            value === 'planned' ? 'برنامه‌ریزی' : 'واقعی'
                          }
                        />
                        <Line
                          type="monotone"
                          dataKey="planned"
                          stroke="#94a3b8"
                          strokeWidth={2}
                          strokeDasharray="5 5"
                          dot={{ r: 3, fill: '#94a3b8' }}
                          name="planned"
                        />
                        <Line
                          type="monotone"
                          dataKey="actual"
                          stroke="#0ea5e9"
                          strokeWidth={2.5}
                          dot={{ r: 3, fill: '#0ea5e9' }}
                          activeDot={{ r: 6 }}
                          name="actual"
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Current Progress Bar */}
            <Card className="gap-3 py-4">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="text-sm">مقدار پیشرفت فعلی</CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <ProgressBar value={program.weightedProgress} size="lg" showLabel />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ================================================================ */}
        {/* Team Tab */}
        {/* ================================================================ */}
        <TabsContent value="team" className="mt-4">
          <div className="flex flex-col gap-4">
            {/* Owner Management */}
            <Card className="gap-3 py-4">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="text-sm flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" />
                  مدیریت متولی
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{program.ownerUnit?.organizationName}</p>
                    <p className="text-xs text-muted-foreground">{program.ownerUnit?.organizationCode}</p>
                  </div>
                  <Badge variant="default">متولی</Badge>
                </div>
                {program.ownerUnit?.parent && (
                  <p className="text-xs text-muted-foreground mt-2">
                    معاونت: {program.ownerUnit.parent.organizationName}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Collaborating Units */}
            {program.programUnits.length > 0 && (
              <Card className="gap-3 py-4">
                <CardHeader className="px-4 pb-0">
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    واحدهای همکار
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-right">نام واحد</TableHead>
                        <TableHead className="text-right">کد</TableHead>
                        <TableHead className="text-right">نقش</TableHead>
                        <TableHead className="text-right">سهم (%)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {program.programUnits.map((pu) => {
                        const role = getRoleTypeLabel(pu.roleType)
                        return (
                          <TableRow key={pu.programUnitId}>
                            <TableCell className="text-right font-medium">{pu.unit.organizationName}</TableCell>
                            <TableCell className="text-right text-muted-foreground">{pu.unit.organizationCode}</TableCell>
                            <TableCell className="text-right">
                              <Badge variant={role.variant} className="text-[10px]">{role.label}</Badge>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {pu.participationPercent != null ? `${pu.participationPercent}%` : '—'}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}

            {program.programUnits.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                واحد همکاری ثبت نشده است
              </div>
            )}
          </div>
        </TabsContent>

        {/* ================================================================ */}
        {/* History Tab */}
        {/* ================================================================ */}
        <TabsContent value="history" className="mt-4">
          <Card className="gap-3 py-4">
            <CardHeader className="px-4 pb-0">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                تاریخچه پیشرفت
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4">
              {program.progressHistory.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  تاریخچه‌ای ثبت نشده است
                </div>
              ) : (
                <ScrollArea className="max-h-[60vh]">
                  <div className="flex flex-col gap-0">
                    {program.progressHistory.map((entry, idx) => {
                      const planned = entry.plannedProgressPercent ?? 0
                      const actual = entry.actualProgressPercent ?? 0
                      const diff = actual - planned
                      return (
                        <div
                          key={entry.progressId}
                          className="flex items-start gap-3 py-3 border-b border-border last:border-b-0"
                        >
                          {/* Timeline dot */}
                          <div className="flex flex-col items-center shrink-0 mt-1">
                            <div className={`w-3 h-3 rounded-full ${diff >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`} />
                            {idx < program.progressHistory.length - 1 && (
                              <div className="w-0.5 h-full min-h-[20px] bg-border mt-1" />
                            )}
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-sm font-medium">{formatDate(entry.reportDate)}</span>
                              {diff !== 0 && (
                                <Badge
                                  variant={diff >= 0 ? 'default' : 'destructive'}
                                  className="text-[10px]"
                                >
                                  {diff > 0 ? '+' : ''}{Math.round(diff)}%
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                              <span>برنامه‌ریزی: {Math.round(planned)}%</span>
                              <span>واقعی: {Math.round(actual)}%</span>
                            </div>
                            {entry.comment && (
                              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                {entry.comment}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ============================================================================
// Info Row Sub-component
// ============================================================================
function InfoRow({ label, value, valueClassName }: { label: string; value?: string | null; valueClassName?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-sm font-medium ${valueClassName ?? ''}`}>{value ?? '—'}</span>
    </div>
  )
}
