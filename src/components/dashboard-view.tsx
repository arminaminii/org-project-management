'use client'

import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  FolderKanban, Clock, CheckCircle2, AlertTriangle,
  TrendingUp, ClipboardList, Flag, AlertOctagon
} from 'lucide-react'
import {
  PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { KpiCard, ProgressBar, getStatusBadgeVariant } from '@/components/shared'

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
    program: { programId: number; programName: string } | null
    updatedAt: string | null
  }[]
  monthlyProgressTrend: {
    month: string
    plannedAvg: number
    actualAvg: number
  }[]
}

interface AtRiskData {
  programs: Array<{
    programId: number
    programName: string
    programCode: string
    progressPercent: number
    expectedProgress: number
    progressRatio: number
    isAtRisk: boolean
    riskLevel: string
    riskScore: number
    status: string | null
  }>
  atRiskActivities: Array<{
    activityId: number
    activityName: string
    programId: number
    programName: string
    progressPercent: number
    expectedProgress: number
    progressRatio: number
    isAtRisk: boolean
  }>
  summary: {
    totalAssessed: number
    atRiskCount: number
    atRiskPrograms: number
    atRiskActivities: number
    highRisk: number
    mediumRisk: number
    lowRisk: number
  }
}

// ============================================================================
// Status color & label mapping
// ============================================================================
const STATUS_COLORS: Record<string, string> = {
  COMPLETED: '#059669',
  IN_PROGRESS: '#0284c7',
  DELAYED: '#dc2626',
  NOT_STARTED: '#6b7280',
  ON_HOLD: '#d97706',
}

const STATUS_LABELS: Record<string, string> = {
  COMPLETED: 'تکمیل شده',
  IN_PROGRESS: 'در حال اجرا',
  DELAYED: 'تأخیر',
  NOT_STARTED: 'شروع نشده',
  ON_HOLD: 'متوقف',
  UNKNOWN: 'نامشخص',
}

// ============================================================================
// Skeleton Loaders
// ============================================================================
function KpiSkeleton() {
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex items-start justify-between mb-3">
        <Skeleton className="w-10 h-10 rounded-lg" />
        <Skeleton className="w-12 h-4" />
      </div>
      <Skeleton className="w-16 h-7 mb-2" />
      <Skeleton className="w-24 h-4" />
    </div>
  )
}

function ChartSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="w-32 h-5" />
      </CardHeader>
      <CardContent>
        <Skeleton className="w-full h-64" />
      </CardContent>
    </Card>
  )
}

function TableSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="w-40 h-5" />
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="w-full h-10" />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// Custom Tooltip for Pie Chart
// ============================================================================
function PieTooltip({ active, payload }: any) {
  if (active && payload && payload.length) {
    const data = payload[0]
    return (
      <div className="bg-card border border-border rounded-lg px-3 py-2 shadow-md text-sm">
        <p className="font-medium">{data.name}</p>
        <p className="text-muted-foreground">{data.value} پروژه</p>
      </div>
    )
  }
  return null
}

// ============================================================================
// Custom Tooltip for Area Chart
// ============================================================================
function AreaTooltip({ active, payload, label }: any) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border border-border rounded-lg px-3 py-2 shadow-md text-sm">
        <p className="font-medium mb-1">{label}</p>
        {payload.map((entry: any, idx: number) => (
          <p key={idx} style={{ color: entry.color }} className="text-xs">
            {entry.dataKey === 'plannedAvg' ? 'برنامه‌ریزی' : 'واقعی'}: {Math.round(entry.value)}%
          </p>
        ))}
      </div>
    )
  }
  return null
}

// ============================================================================
// Dashboard View Component
// ============================================================================
export default function DashboardView() {
  const { data, isLoading, isError, error } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () =>
      fetch('/api/dashboard').then((r) => {
        if (!r.ok) throw new Error('خطا در دریافت اطلاعات داشبورد')
        return r.json()
      }),
  })

  // At-risk data
  const { data: atRiskData } = useQuery<AtRiskData>({
    queryKey: ['at-risk'],
    queryFn: () =>
      fetch('/api/reports/at-risk').then((r) => {
        if (!r.ok) throw new Error('خطا در دریافت اطلاعات ریسک')
        return r.json()
      }),
  })

  const atRiskSummary = atRiskData?.summary
  const atRiskPrograms = (atRiskData?.programs ?? []).filter((p) => p.isAtRisk)
  const atRiskActivities = atRiskData?.atRiskActivities ?? []

  // ---- Error state ----
  if (isError) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Card className="max-w-md w-full">
          <CardContent className="p-6 text-center">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">خطا در بارگذاری</h3>
            <p className="text-muted-foreground text-sm">
              {(error as Error)?.message || 'خطایی در دریافت اطلاعات رخ داده است.'}
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ---- Loading state ----
  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <KpiSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
        <TableSkeleton />
      </div>
    )
  }

  // ---- Prepare Pie Chart data ----
  const pieData = Object.entries(data.programsByStatus || {}).map(([key, value]) => ({
    name: STATUS_LABELS[key] || key,
    value,
    code: key,
  }))

  // ---- Prepare Area Chart data ----
  const areaData = (data.monthlyProgressTrend || []).map((item) => ({
    month: item.month,
    plannedAvg: Math.round(item.plannedAvg * 100) / 100,
    actualAvg: Math.round(item.actualAvg * 100) / 100,
  }))

  // ---- Status label helper ----
  const getStatusLabel = (code: string | null | undefined) => {
    if (!code) return 'نامشخص'
    return STATUS_LABELS[code] || code
  }

  // ---- Date formatter ----
  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '—'
    try {
      return new Date(dateStr).toLocaleDateString('fa-IR')
    } catch {
      return dateStr
    }
  }

  return (
    <div className="space-y-6">
      {/* ================================================================== */}
      {/* KPI Cards Row 1                                                     */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="کل پروژه‌ها"
          value={data.totalPrograms}
          icon={FolderKanban}
          color="primary"
        />
        <KpiCard
          title="پروژه‌های فعال"
          value={data.activePrograms}
          icon={Clock}
          color="sky"
        />
        <KpiCard
          title="تکمیل‌شده"
          value={data.completedPrograms}
          icon={CheckCircle2}
          color="emerald"
        />
        <KpiCard
          title="دارای تأخیر"
          value={data.delayedPrograms}
          icon={AlertTriangle}
          color="red"
        />
      </div>

      {/* ================================================================== */}
      {/* KPI Cards Row 2                                                     */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="میانگین پیشرفت"
          value={`${Math.round(data.averageProgress)}%`}
          icon={TrendingUp}
          color="violet"
        />
        <KpiCard
          title="تعداد وظایف"
          value={data.totalActivities}
          icon={ClipboardList}
          color="primary"
        />
        <KpiCard
          title="وظایف عقب‌افتاده"
          value={data.delayedActivities}
          icon={AlertTriangle}
          color="amber"
        />
        <KpiCard
          title="در معرض ریسک"
          value={atRiskSummary?.atRiskCount ?? 0}
          icon={AlertOctagon}
          color="red"
          subtitle={`${atRiskSummary?.atRiskPrograms ?? 0} برنامه، ${atRiskSummary?.atRiskActivities ?? 0} فعالیت`}
        />
        <KpiCard
          title="Milestoneهای پیش‌رو"
          value={data.upcomingMilestones}
          icon={Flag}
          color="sky"
        />
      </div>

      {/* ================================================================== */}
      {/* Charts Row                                                          */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Projects by Status - Pie Chart */}
        <Card>
          <CardHeader>
            <CardTitle>پروژه‌ها بر اساس وضعیت</CardTitle>
          </CardHeader>
          <CardContent>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={3}
                    dataKey="value"
                    nameKey="name"
                    label={({ name, percent }: { name: string; percent: number }) =>
                      `${name} (${Math.round(percent * 100)}%)`
                    }
                    labelLine={false}
                  >
                    {pieData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={STATUS_COLORS[entry.code] || '#9ca3af'}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<PieTooltip />} />
                  <Legend
                    formatter={(value: string) => (
                      <span className="text-xs">{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                داده‌ای موجود نیست
              </div>
            )}
          </CardContent>
        </Card>

        {/* Monthly Progress Trend - Area Chart */}
        <Card>
          <CardHeader>
            <CardTitle>روند پیشرفت ماهانه</CardTitle>
          </CardHeader>
          <CardContent>
            {areaData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart
                  data={areaData}
                  margin={{ top: 5, right: 5, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11 }}
                    className="text-muted-foreground"
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    domain={[0, 100]}
                    className="text-muted-foreground"
                    tickFormatter={(v: number) => `${v}%`}
                  />
                  <Tooltip content={<AreaTooltip />} />
                  <Legend
                    formatter={(value: string) => (
                      <span className="text-xs">
                        {value === 'plannedAvg' ? 'برنامه‌ریزی' : 'واقعی'}
                      </span>
                    )}
                  />
                  <Area
                    type="monotone"
                    dataKey="plannedAvg"
                    stroke="#92400e"
                    fill="rgba(146,64,14,0.1)"
                    strokeWidth={2}
                    name="plannedAvg"
                  />
                  <Area
                    type="monotone"
                    dataKey="actualAvg"
                    stroke="#0284c7"
                    fill="rgba(2,132,199,0.1)"
                    strokeWidth={2}
                    name="actualAvg"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                داده‌ای موجود نیست
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ================================================================== */}
      {/* Recent Activities Table                                             */}
      {/* ================================================================== */}
      <Card>
        <CardHeader>
          <CardTitle>فعالیت‌های اخیر</CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentActivities.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>نام پروژه</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>پیشرفت</TableHead>
                  <TableHead>تاریخ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentActivities.map((activity) => (
                  <TableRow key={activity.activityId}>
                    <TableCell className="font-medium">
                      {activity.program?.programName || '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStatusBadgeVariant(activity.status?.code || '')}>
                        {getStatusLabel(activity.status?.code)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ProgressBar
                        value={activity.progressPercent}
                        size="sm"
                        className="w-24"
                      />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {formatDate(activity.updatedAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center text-muted-foreground py-8">
              فعالیت اخیری موجود نیست
            </div>
          )}
        </CardContent>
      </Card>

      {/* ================================================================== */}
      {/* At-Risk Programs Section                                            */}
      {/* ================================================================== */}
      {atRiskPrograms.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-red-500" />
              برنامه‌های در معرض ریسک
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>نام برنامه</TableHead>
                  <TableHead>کد</TableHead>
                  <TableHead>پیشرفت واقعی</TableHead>
                  <TableHead>پیشرفت مورد انتظار</TableHead>
                  <TableHead>نسبت</TableHead>
                  <TableHead>امتیاز ریسک</TableHead>
                  <TableHead>سطح ریسک</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {atRiskPrograms.slice(0, 10).map((item) => (
                  <TableRow key={item.programId}>
                    <TableCell className="font-medium">{item.programName}</TableCell>
                    <TableCell className="font-mono text-xs">{item.programCode}</TableCell>
                    <TableCell>
                      <ProgressBar value={item.progressPercent} size="sm" className="w-20" />
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {Math.round(item.expectedProgress)}%
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.progressRatio < 0.5 ? 'destructive' : 'outline'} className="text-[10px]">
                        {item.progressRatio}x
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">{Math.round(item.riskScore)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={item.riskLevel === 'HIGH' ? 'destructive' : item.riskLevel === 'MEDIUM' ? 'secondary' : 'outline'}
                        className="text-[10px]"
                      >
                        {item.riskLevel === 'HIGH' ? 'بالا' : item.riskLevel === 'MEDIUM' ? 'متوسط' : 'پایین'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {atRiskPrograms.length > 10 && (
              <p className="text-xs text-muted-foreground mt-3 text-center">
                و {atRiskPrograms.length - 10} برنامه دیگر...
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* ================================================================== */}
      {/* At-Risk Activities Section                                          */}
      {/* ================================================================== */}
      {atRiskActivities.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              فعالیت‌های در معرض ریسک
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>نام فعالیت</TableHead>
                  <TableHead>برنامه</TableHead>
                  <TableHead>پیشرفت واقعی</TableHead>
                  <TableHead>پیشرفت مورد انتظار</TableHead>
                  <TableHead>نسبت</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {atRiskActivities.slice(0, 10).map((item) => (
                  <TableRow key={item.activityId}>
                    <TableCell className="font-medium">{item.activityName}</TableCell>
                    <TableCell className="text-xs">{item.programName}</TableCell>
                    <TableCell>
                      <ProgressBar value={item.progressPercent} size="sm" className="w-20" />
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {Math.round(item.expectedProgress)}%
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.progressRatio < 0.5 ? 'destructive' : 'outline'} className="text-[10px]">
                        {item.progressRatio}x
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {atRiskActivities.length > 10 && (
              <p className="text-xs text-muted-foreground mt-3 text-center">
                و {atRiskActivities.length - 10} فعالیت دیگر...
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
