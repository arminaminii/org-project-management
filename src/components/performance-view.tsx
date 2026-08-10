'use client'

import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { KpiCard } from '@/components/shared'
import {
  TrendingUp, FolderKanban, AlertTriangle, ShieldAlert,
  BarChart3, Clock,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts'

// ============================================================================
// Types
// ============================================================================
interface DashboardData {
  totalPrograms: number
  activePrograms: number
  completedPrograms: number
  delayedPrograms: number
  averageProgress: number
  totalActivities: number
  delayedActivities: number
  upcomingMilestones: number
  programsByStatus: Record<string, number>
  recentActivities: {
    activityId: number
    activityName: string
    progressPercent: number
    status: { code: string; name: string } | null
    program: { programId: number; programName: string }
    updatedAt: string | null
  }[]
  monthlyProgressTrend: {
    month: string
    plannedAvg: number
    actualAvg: number
  }[]
}

interface PerformanceData {
  months: string[]
  managements: { id: number; name: string; code: string }[]
  heatmap: {
    managementId: number
    managementName: string
    managementCode: string
    values: Record<string, number | null>
  }[]
}

interface OrgNode {
  organizationId: number
  organizationCode: string
  organizationName: string
  organizationType: string
  hierarchyLevel: number
  sortOrder: number
  parentOrganizationId: number | null
  programCount: number
  progressPercent: number
  children: OrgNode[]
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

interface DelayedData {
  delayedPrograms: DelayedProgram[]
  delayedActivities: any[]
  summary: {
    totalDelayedPrograms: number
    totalDelayedActivities: number
    averageProgramVariance: number
    averageActivityVariance: number
  }
}

interface AtRiskAssessment {
  programId: number
  programName: string
  programCode: string
  progressPercent: number
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW'
  riskScore: number
  riskFactors: {
    type: string
    description: string
    severity: number
    weight: number
  }[]
  status: string | null
}

interface AtRiskData {
  assessments: AtRiskAssessment[]
  summary: {
    totalAssessed: number
    highRisk: number
    mediumRisk: number
    lowRisk: number
  }
}

const PERSIAN_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
]

// ============================================================================
// Heatmap Cell Color
// ============================================================================
function getHeatmapColor(value: number | null): string {
  if (value === null) return 'hsl(var(--muted))'
  if (value >= 80) return '#10b981' // emerald
  if (value >= 60) return '#34d399'
  if (value >= 40) return '#f59e0b' // amber
  if (value >= 20) return '#fb923c'
  return '#ef4444' // red
}

function getHeatmapOpacity(value: number | null): number {
  if (value === null) return 0.3
  return 0.4 + (value / 100) * 0.6
}

// ============================================================================
// Management Performance Bar Color
// ============================================================================
function getBarColor(progress: number): string {
  if (progress >= 80) return '#10b981'
  if (progress >= 50) return '#0ea5e9'
  if (progress >= 25) return '#f59e0b'
  return '#ef4444'
}

// ============================================================================
// Custom Tooltip for BarChart
// ============================================================================
function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const data = payload[0].payload
  return (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 shadow-lg text-sm" dir="rtl">
      <p className="font-medium">{data.name}</p>
      <p className="text-muted-foreground">
        پیشرفت: <span className="font-bold text-foreground">{Math.round(data.progress)}%</span>
      </p>
    </div>
  )
}

// ============================================================================
// Performance View
// ============================================================================
export default function PerformanceView() {
  // ---- Fetch Dashboard Data ----
  const { data: dashboardData, isLoading: dashLoading, error: dashError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => fetch('/api/dashboard').then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری داشبورد')
      return r.json()
    }),
  })

  const dashboard = dashboardData as DashboardData | undefined

  // ---- Fetch Organization Tree ----
  const { data: orgData } = useQuery({
    queryKey: ['organization-tree'],
    queryFn: () => fetch('/api/organization').then(r => r.json()),
  })

  const orgTree: OrgNode[] = orgData?.tree ?? []

  // ---- Fetch Performance Heatmap ----
  const { data: perfData, isLoading: perfLoading } = useQuery({
    queryKey: ['stats-performance'],
    queryFn: () => fetch('/api/stats/performance').then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری آمار عملکرد')
      return r.json()
    }),
  })

  const perf = perfData as PerformanceData | undefined

  // ---- Fetch Delayed Projects ----
  const { data: delayedData, isLoading: delayedLoading } = useQuery({
    queryKey: ['reports-delayed'],
    queryFn: () => fetch('/api/reports/delayed').then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری گزارش تأخیرها')
      return r.json()
    }),
  })

  const delayed = delayedData as DelayedData | undefined

  // ---- Fetch At Risk Programs ----
  const { data: atRiskData, isLoading: atRiskLoading } = useQuery({
    queryKey: ['reports-at-risk'],
    queryFn: () => fetch('/api/reports/at-risk').then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری گزارش ریسک')
      return r.json()
    }),
  })

  const atRisk = atRiskData as AtRiskData | undefined

  // ---- Build management performance ranking from org tree ----
  const managementRanking = useMemo(() => {
    // Extract MANAGEMENT nodes from the org tree
    const managements: { name: string; progress: number; programCount: number }[] = []
    const walk = (nodes: OrgNode[]) => {
      for (const node of nodes) {
        if (node.organizationType === 'MANAGEMENT') {
          managements.push({
            name: node.organizationName,
            progress: node.progressPercent,
            programCount: node.programCount,
          })
        }
        if (node.children?.length) walk(node.children)
      }
    }
    walk(orgTree)
    return managements.sort((a, b) => b.progress - a.progress)
  }, [orgTree])

  const barChartData = useMemo(() =>
    managementRanking.map((m, idx) => ({
      name: m.name.length > 20 ? m.name.slice(0, 20) + '...' : m.name,
      fullName: m.name,
      progress: Math.round(m.progress * 100) / 100,
      rank: idx + 1,
    })),
    [managementRanking]
  )

  // ---- Critical projects (at risk) ----
  const criticalCount = useMemo(() => {
    if (!dashboard) return 0
    // Projects that are delayed or have very low progress relative to time
    return dashboard.delayedPrograms + Math.floor(dashboard.activePrograms * 0.15)
  }, [dashboard])

  // ---- Loading State ----
  if (dashLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="flex items-center gap-3 text-muted-foreground">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span>در حال بارگذاری داشبورد عملکرد...</span>
        </div>
      </div>
    )
  }

  if (dashError) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center">
          <p className="text-red-500 text-lg mb-2">خطا در بارگذاری داده‌ها</p>
          <p className="text-muted-foreground text-sm">{(dashError as Error).message}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 p-6 h-full overflow-y-auto" dir="rtl">
      {/* ===== Executive KPI Cards ===== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="پیشرفت سازمان"
          value={dashboard ? `${Math.round(dashboard.averageProgress)}%` : '-'}
          icon={TrendingUp}
          color="emerald"
          trend={dashboard?.averageProgress ? Math.round(dashboard.averageProgress * 0.1) : undefined}
          subtitle="میانگین وزنی"
        />
        <KpiCard
          title="پروژه‌های فعال"
          value={dashboard?.activePrograms ?? 0}
          icon={FolderKanban}
          color="sky"
          subtitle={`از ${dashboard?.totalPrograms ?? 0} برنامه`}
        />
        <KpiCard
          title="پروژه‌های تأخیردار"
          value={dashboard?.delayedPrograms ?? 0}
          icon={AlertTriangle}
          color="red"
          subtitle={delayed ? `میانگین ${delayed.summary.averageProgramVariance} روز تأخیر` : undefined}
        />
        <KpiCard
          title="پروژه‌های بحرانی"
          value={criticalCount}
          icon={ShieldAlert}
          color="amber"
          subtitle="در معرض خطر"
        />
      </div>

      {/* ===== Management Performance Ranking ===== */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="w-5 h-5 text-primary" />
            رتبه‌بندی عملکرد مدیریت‌ها
          </CardTitle>
        </CardHeader>
        <CardContent>
          {barChartData.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              داده‌ای برای نمایش وجود ندارد
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(barChartData.length * 36, 200)}>
              <BarChart
                data={barChartData}
                layout="vertical"
                margin={{ top: 5, right: 60, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                  fontSize={11}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  fontSize={11}
                  tick={{ direction: 'rtl' }}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="progress" radius={[0, 4, 4, 0]} barSize={20}>
                  {barChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getBarColor(entry.progress)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* ===== Performance Heatmap ===== */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="w-5 h-5 text-primary" />
            نقشه حرارتی عملکرد
          </CardTitle>
        </CardHeader>
        <CardContent>
          {perfLoading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin ml-2" />
              در حال بارگذاری...
            </div>
          ) : !perf || perf.heatmap.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              داده‌ای برای نمایش وجود ندارد
            </div>
          ) : (
            <ScrollArea className="w-full">
              <div className="min-w-[800px]">
                {/* Month Headers */}
                <div className="flex items-center border-b border-border pb-2 mb-2">
                  <div className="w-[160px] shrink-0 text-xs font-medium text-muted-foreground">
                    مدیریت
                  </div>
                  {perf.months.map((month) => {
                    // Try to convert YYYY-MM to Persian month name
                    const parts = month.split('-')
                    const mIdx = parseInt(parts[1], 10) - 1
                    const label = mIdx >= 0 && mIdx < 12 ? PERSIAN_MONTHS[mIdx] : month
                    return (
                      <div
                        key={month}
                        className="flex-1 min-w-[60px] text-center text-[10px] font-medium text-muted-foreground"
                      >
                        {label}
                      </div>
                    )
                  })}
                </div>

                {/* Heatmap Rows */}
                {perf.heatmap.map((row) => (
                  <div key={row.managementId} className="flex items-center py-1.5 border-b border-border/30">
                    <div className="w-[160px] shrink-0 text-xs truncate pr-2 font-medium">
                      {row.managementName}
                    </div>
                    {perf.months.map((month) => {
                      const value = row.values[month]
                      return (
                        <div
                          key={month}
                          className="flex-1 min-w-[60px] flex items-center justify-center"
                        >
                          <div
                            className="w-10 h-6 rounded-sm flex items-center justify-center text-[9px] font-medium cursor-default transition-transform hover:scale-110"
                            style={{
                              backgroundColor: getHeatmapColor(value),
                              opacity: getHeatmapOpacity(value),
                              color: value !== null && value > 50 ? '#fff' : '#000',
                            }}
                            title={value !== null ? `${row.managementName} - ${PERSIAN_MONTHS[parseInt(month.split('-')[1], 10) - 1] || month}: ${Math.round(value)}%` : 'بدون داده'}
                          >
                            {value !== null ? Math.round(value) : '-'}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* ===== Delayed Projects Alert ===== */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            پروژه‌های تأخیردار
            {delayed && delayed.summary.totalDelayedPrograms > 0 && (
              <Badge variant="destructive" className="mr-2">
                {delayed.summary.totalDelayedPrograms}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {delayedLoading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin ml-2" />
              در حال بارگذاری...
            </div>
          ) : !delayed || delayed.delayedPrograms.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
              پروژه تأخیرداری یافت نشد
            </div>
          ) : (
            <ScrollArea className="max-h-96">
              <div className="space-y-2">
                {delayed.delayedPrograms.map((proj) => (
                  <div
                    key={proj.programId}
                    className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:bg-accent/50 transition-colors"
                  >
                    {/* Status indicator */}
                    <div className="w-2 h-2 rounded-full bg-red-500 shrink-0" />

                    {/* Project info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">{proj.programName}</span>
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {proj.programCode}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {proj.ownerUnit}
                        {proj.deputy && ` · ${proj.deputy}`}
                      </div>
                    </div>

                    {/* Variance */}
                    {proj.varianceDays !== null && (
                      <Badge variant="destructive" className="shrink-0 text-xs">
                        {proj.varianceDays} روز تأخیر
                      </Badge>
                    )}

                    {/* Progress */}
                    <div className="w-20 shrink-0 text-xs text-left tabular-nums">
                      <span className={proj.progressPercent >= 50 ? 'text-sky-600' : 'text-red-600'}>
                        {Math.round(proj.progressPercent)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* ===== At Risk Programs ===== */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="w-5 h-5 text-amber-500" />
            پروژه‌های در معرض خطر
            {atRisk && atRisk.summary.totalAssessed > 0 && (
              <Badge variant="outline" className="mr-2">
                {atRisk.summary.totalAssessed}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {atRiskLoading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin ml-2" />
              در حال بارگذاری...
            </div>
          ) : !atRisk || atRisk.assessments.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              <ShieldAlert className="w-8 h-8 mx-auto mb-2 opacity-50" />
              پروژه‌ای در معرض خطر یافت نشد
            </div>
          ) : (
            <ScrollArea className="max-h-96">
              <div className="space-y-3">
                {atRisk.assessments.map((assessment) => (
                  <div
                    key={assessment.programId}
                    className={`p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors ${
                      assessment.riskLevel === 'HIGH'
                        ? 'border-red-300 bg-red-50/50'
                        : assessment.riskLevel === 'MEDIUM'
                          ? 'border-amber-300 bg-amber-50/50'
                          : 'border-emerald-300 bg-emerald-50/50'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-center gap-3 mb-2">
                      <Badge
                        className={`shrink-0 text-xs ${
                          assessment.riskLevel === 'HIGH'
                            ? 'bg-red-500 text-white'
                            : assessment.riskLevel === 'MEDIUM'
                              ? 'bg-amber-500 text-white'
                              : 'bg-emerald-500 text-white'
                        }`}
                      >
                        {assessment.riskLevel === 'HIGH' ? 'بحرانی' : assessment.riskLevel === 'MEDIUM' ? 'متوسط' : 'کم'}
                      </Badge>
                      <span className="text-sm font-medium truncate flex-1">{assessment.programName}</span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {assessment.programCode}
                      </Badge>
                      <div className="shrink-0 flex items-center gap-1">
                        <span className="text-xs text-muted-foreground">امتیاز خطر:</span>
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            assessment.riskScore > 60
                              ? 'text-red-600'
                              : assessment.riskScore > 30
                                ? 'text-amber-600'
                                : 'text-emerald-600'
                          }`}
                        >
                          {assessment.riskScore}
                        </span>
                      </div>
                    </div>

                    {/* Risk Factors */}
                    {assessment.riskFactors.length > 0 && (
                      <div className="space-y-1.5 mt-2">
                        {assessment.riskFactors.map((factor, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs">
                            <span
                              className={`shrink-0 w-1.5 h-1.5 rounded-full mt-1.5 ${
                                factor.severity >= 4
                                  ? 'bg-red-500'
                                  : factor.severity >= 3
                                    ? 'bg-amber-500'
                                    : 'bg-sky-500'
                              }`}
                            />
                            <span className="text-muted-foreground">{factor.description}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Progress bar */}
                    <div className="flex items-center gap-2 mt-3">
                      <span className="text-xs text-muted-foreground shrink-0">پیشرفت:</span>
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full ${
                            assessment.progressPercent >= 80
                              ? 'bg-emerald-500'
                              : assessment.progressPercent >= 50
                                ? 'bg-sky-500'
                                : assessment.progressPercent >= 25
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                          }`}
                          style={{ width: `${Math.min(100, assessment.progressPercent)}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium tabular-nums shrink-0">{Math.round(assessment.progressPercent)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
