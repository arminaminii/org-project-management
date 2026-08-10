'use client'

import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAppStore } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { ScrollArea } from '@/components/ui/scroll-area'
import { KpiCard, ProgressBar } from '@/components/shared'
import {
  Building2, FolderKanban, ClipboardList, AlertTriangle,
  Flag, Users, TrendingUp, Clock,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts'

// ============================================================================
// Types - Deputy
// ============================================================================
interface DeputyData {
  deputy: {
    organizationId: number
    organizationCode: string
    organizationName: string
    hierarchyLevel: number
    aliases: { aliasId: number; aliasName: string; aliasType: string }[]
  }
  managementList: {
    organizationId: number
    organizationCode: string
    organizationName: string
    programCount: number
    averageProgress: number
  }[]
  performanceRanking: {
    organizationId: number
    organizationCode: string
    organizationName: string
    programCount: number
    averageProgress: number
  }[]
  programSummary: {
    total: number
    completed: number
    inProgress: number
    delayed: number
  }
  delayedPrograms: {
    programId: number
    programName: string
    programCode: string
    ownerUnit: string
    progressPercent: number
    plannedEndDate: string | null
    status: { code: string; name: string } | null
  }[]
}

// ============================================================================
// Types - Management
// ============================================================================
interface ManagementData {
  management: {
    organizationId: number
    organizationCode: string
    organizationName: string
    hierarchyLevel: number
    parent: { organizationId: number; organizationName: string; organizationCode: string } | null
    aliases: { aliasId: number; aliasName: string; aliasType: string }[]
  }
  programs: {
    programId: number
    programCode: string
    programName: string
    projectTitle: string | null
    progressPercent: number
    weightedProgress: number
    plannedStartDate: string | null
    plannedEndDate: string | null
    status: { code: string; name: string } | null
    activityCount: number
  }[]
  activitySummary: {
    total: number
    completed: number
    inProgress: number
    delayed: number
  }
  delayedTasks: {
    activityId: number
    activityName: string
    progressPercent: number
    plannedEndDate: string | null
    status: { code: string; name: string } | null
  }[]
  milestones: {
    activityId: number
    activityName: string
    progressPercent: number
    plannedEndDate: string | null
    status: { code: string; name: string } | null
  }[]
}

// ============================================================================
// Bar Color
// ============================================================================
function getBarColor(progress: number): string {
  if (progress >= 80) return '#10b981'
  if (progress >= 50) return '#0ea5e9'
  if (progress >= 25) return '#f59e0b'
  return '#ef4444'
}

// ============================================================================
// Custom Tooltip
// ============================================================================
function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const data = payload[0].payload
  return (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 shadow-lg text-sm" dir="rtl">
      <p className="font-medium">{data.fullName || data.name}</p>
      <p className="text-muted-foreground">
        پیشرفت: <span className="font-bold text-foreground">{Math.round(data.progress)}%</span>
      </p>
    </div>
  )
}

// ============================================================================
// Deputy Detail Component
// ============================================================================
function DeputyDetail({ deputyId }: { deputyId: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['deputy', deputyId],
    queryFn: () => fetch(`/api/deputy/${deputyId}`).then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری اطلاعات معاونت')
      return r.json()
    }),
    enabled: !!deputyId,
  })

  const deputy = data as DeputyData | undefined

  const barData = useMemo(() =>
    (deputy?.performanceRanking ?? []).map(m => ({
      name: m.organizationName.length > 15 ? m.organizationName.slice(0, 15) + '...' : m.organizationName,
      fullName: m.organizationName,
      progress: Math.round(m.averageProgress * 100) / 100,
      programCount: m.programCount,
    })),
    [deputy?.performanceRanking]
  )

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="flex items-center gap-3 text-muted-foreground">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center">
          <p className="text-red-500 text-lg mb-2">خطا در بارگذاری داده‌ها</p>
          <p className="text-muted-foreground text-sm">{(error as Error).message}</p>
        </div>
      </div>
    )
  }

  if (!deputy) return null

  return (
    <div className="flex flex-col gap-6 p-6 h-full overflow-y-auto" dir="rtl">
      {/* Deputy Header */}
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-violet-500/10 flex items-center justify-center">
          <Users className="w-6 h-6 text-violet-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold">{deputy.deputy.organizationName}</h2>
          <p className="text-sm text-muted-foreground">
            کد: {deputy.deputy.organizationCode}
            {deputy.deputy.aliases.length > 0 && ` · ${deputy.deputy.aliases[0].aliasName}`}
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="تعداد مدیریت‌ها"
          value={deputy.managementList.length}
          icon={Building2}
          color="sky"
        />
        <KpiCard
          title="کل برنامه‌ها"
          value={deputy.programSummary.total}
          icon={FolderKanban}
          color="primary"
        />
        <KpiCard
          title="پروژه‌های تأخیردار"
          value={deputy.programSummary.delayed}
          icon={AlertTriangle}
          color="red"
        />
      </div>

      {/* Management Comparison Bar Chart */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="w-5 h-5 text-primary" />
            مقایسه عملکرد مدیریت‌ها
          </CardTitle>
        </CardHeader>
        <CardContent>
          {barData.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">داده‌ای موجود نیست</div>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(barData.length * 36, 150)}>
              <BarChart
                data={barData}
                layout="vertical"
                margin={{ top: 5, right: 60, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} fontSize={11} />
                <YAxis type="category" dataKey="name" width={130} fontSize={11} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="progress" radius={[0, 4, 4, 0]} barSize={18}>
                  {barData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getBarColor(entry.progress)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Tabs: Programs & Delayed */}
      <Tabs defaultValue="programs" dir="rtl">
        <TabsList>
          <TabsTrigger value="programs">
            <FolderKanban className="w-4 h-4 ml-1" />
            برنامه‌ها
          </TabsTrigger>
          <TabsTrigger value="delayed">
            <AlertTriangle className="w-4 h-4 ml-1" />
            تأخیرها
          </TabsTrigger>
        </TabsList>

        <TabsContent value="programs">
          <Card>
            <CardContent className="pt-4">
              <ScrollArea className="max-h-96">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-right">نام برنامه</TableHead>
                      <TableHead className="text-right">مدیریت</TableHead>
                      <TableHead className="text-right w-40">پیشرفت</TableHead>
                      <TableHead className="text-right">وضعیت</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deputy.managementList.flatMap(m =>
                      // We don't have individual program rows in this API, show managements
                      [{
                        id: m.organizationId,
                        name: m.organizationName,
                        code: m.organizationCode,
                        progress: m.averageProgress,
                        count: m.programCount,
                      }]
                    ).map(item => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">{item.code}</Badge>
                          <span className="text-xs text-muted-foreground mr-1">({item.count} برنامه)</span>
                        </TableCell>
                        <TableCell>
                          <ProgressBar value={item.progress} size="sm" />
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={item.progress >= 80 ? 'default' : item.progress >= 50 ? 'secondary' : 'destructive'}
                            className="text-[10px]"
                          >
                            {item.progress >= 80 ? 'خوب' : item.progress >= 50 ? 'متوسط' : 'ضعیف'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="delayed">
          <Card>
            <CardContent className="pt-4">
              {deputy.delayedPrograms.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">
                  <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  پروژه تأخیرداری یافت نشد
                </div>
              ) : (
                <div className="space-y-2">
                  {deputy.delayedPrograms.map(proj => (
                    <div
                      key={proj.programId}
                      className="flex items-center gap-3 p-3 rounded-lg border border-red-200 bg-red-50/50"
                    >
                      <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-medium">{proj.programName}</span>
                        <span className="text-xs text-muted-foreground mr-2">({proj.ownerUnit})</span>
                      </div>
                      <span className="text-xs font-medium text-red-600 tabular-nums">
                        {Math.round(proj.progressPercent)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ============================================================================
// Management Detail Component
// ============================================================================
function ManagementDetail({ managementId }: { managementId: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['management', managementId],
    queryFn: () => fetch(`/api/management/${managementId}`).then(r => {
      if (!r.ok) throw new Error('خطا در بارگذاری اطلاعات مدیریت')
      return r.json()
    }),
    enabled: !!managementId,
  })

  const mgmt = data as ManagementData | undefined

  // Sort programs by progress for bar chart
  const programBarData = useMemo(() =>
    (mgmt?.programs ?? [])
      .sort((a, b) => b.weightedProgress - a.weightedProgress)
      .map(p => ({
        name: p.programName.length > 18 ? p.programName.slice(0, 18) + '...' : p.programName,
        fullName: p.programName,
        progress: Math.round(p.weightedProgress * 100) / 100,
      })),
    [mgmt?.programs]
  )

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="flex items-center gap-3 text-muted-foreground">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center">
          <p className="text-red-500 text-lg mb-2">خطا در بارگذاری داده‌ها</p>
          <p className="text-muted-foreground text-sm">{(error as Error).message}</p>
        </div>
      </div>
    )
  }

  if (!mgmt) return null

  return (
    <div className="flex flex-col gap-6 p-6 h-full overflow-y-auto" dir="rtl">
      {/* Management Header */}
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-sky-500/10 flex items-center justify-center">
          <Building2 className="w-6 h-6 text-sky-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold">{mgmt.management.organizationName}</h2>
          <p className="text-sm text-muted-foreground">
            کد: {mgmt.management.organizationCode}
            {mgmt.management.parent && ` · زیرمجموعه ${mgmt.management.parent.organizationName}`}
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="تعداد برنامه‌ها"
          value={mgmt.programs.length}
          icon={FolderKanban}
          color="primary"
        />
        <KpiCard
          title="تعداد فعالیت‌ها"
          value={mgmt.activitySummary.total}
          icon={ClipboardList}
          color="sky"
        />
        <KpiCard
          title="فعالیت‌های تأخیردار"
          value={mgmt.activitySummary.delayed}
          icon={AlertTriangle}
          color="red"
        />
      </div>

      {/* Program Progress Bar Chart */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="w-5 h-5 text-primary" />
            پیشرفت برنامه‌ها
          </CardTitle>
        </CardHeader>
        <CardContent>
          {programBarData.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">برنامه‌ای موجود نیست</div>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(programBarData.length * 32, 150)}>
              <BarChart
                data={programBarData}
                layout="vertical"
                margin={{ top: 5, right: 60, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} fontSize={11} />
                <YAxis type="category" dataKey="name" width={140} fontSize={11} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="progress" radius={[0, 4, 4, 0]} barSize={16}>
                  {programBarData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getBarColor(entry.progress)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Tabs: Programs, Delayed Tasks, Milestones */}
      <Tabs defaultValue="programs" dir="rtl">
        <TabsList>
          <TabsTrigger value="programs">
            <FolderKanban className="w-4 h-4 ml-1" />
            برنامه‌ها
          </TabsTrigger>
          <TabsTrigger value="delayed">
            <AlertTriangle className="w-4 h-4 ml-1" />
            وظایف تأخیردار
          </TabsTrigger>
          <TabsTrigger value="milestones">
            <Flag className="w-4 h-4 ml-1" />
            نقاط عطف
          </TabsTrigger>
        </TabsList>

        {/* Programs Tab */}
        <TabsContent value="programs">
          <Card>
            <CardContent className="pt-4">
              <ScrollArea className="max-h-96">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-right">نام برنامه</TableHead>
                      <TableHead className="text-right">تعداد فعالیت</TableHead>
                      <TableHead className="text-right w-40">پیشرفت</TableHead>
                      <TableHead className="text-right">وضعیت</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mgmt.programs.map(prog => (
                      <TableRow key={prog.programId}>
                        <TableCell>
                          <span className="font-medium">{prog.programName}</span>
                          <Badge variant="outline" className="text-[10px] mr-1">{prog.programCode}</Badge>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">{prog.activityCount}</TableCell>
                        <TableCell>
                          <ProgressBar value={prog.weightedProgress} size="sm" />
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              prog.status?.code === 'COMPLETED_PROG' ? 'default' :
                              prog.status?.code === 'DELAYED_PROG' ? 'destructive' :
                              prog.status?.code === 'IN_PROGRESS_PROG' ? 'secondary' : 'outline'
                            }
                            className="text-[10px]"
                          >
                            {prog.status?.name || 'نامشخص'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Delayed Tasks Tab */}
        <TabsContent value="delayed">
          <Card>
            <CardContent className="pt-4">
              {mgmt.delayedTasks.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">
                  <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  وظیفه تأخیرداری یافت نشد
                </div>
              ) : (
                <ScrollArea className="max-h-96">
                  <div className="space-y-2">
                    {mgmt.delayedTasks.map(task => (
                      <div
                        key={task.activityId}
                        className="flex items-center gap-3 p-3 rounded-lg border border-red-200 bg-red-50/50"
                      >
                        <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-medium">{task.activityName}</span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {task.plannedEndDate ? new Date(task.plannedEndDate).toLocaleDateString('fa-IR') : '-'}
                        </span>
                        <span className="text-xs font-medium text-red-600 tabular-nums">
                          {Math.round(task.progressPercent)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Milestones Tab */}
        <TabsContent value="milestones">
          <Card>
            <CardContent className="pt-4">
              {mgmt.milestones.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">
                  <Flag className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  نقطه عطفی یافت نشد
                </div>
              ) : (
                <ScrollArea className="max-h-96">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-right">نام نقطه عطف</TableHead>
                        <TableHead className="text-right">تاریخ پیش‌بینی</TableHead>
                        <TableHead className="text-right w-32">پیشرفت</TableHead>
                        <TableHead className="text-right">وضعیت</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {mgmt.milestones.map(ms => {
                        const isPast = ms.plannedEndDate && new Date(ms.plannedEndDate) < new Date()
                        return (
                          <TableRow key={ms.activityId}>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Flag className={`w-3.5 h-3.5 ${isPast ? 'text-red-500' : 'text-emerald-500'}`} />
                                <span className="font-medium text-sm">{ms.activityName}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {ms.plannedEndDate ? new Date(ms.plannedEndDate).toLocaleDateString('fa-IR') : '-'}
                            </TableCell>
                            <TableCell>
                              <ProgressBar value={ms.progressPercent} size="sm" />
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={ms.progressPercent >= 100 ? 'default' : isPast ? 'destructive' : 'outline'}
                                className="text-[10px]"
                              >
                                {ms.progressPercent >= 100 ? 'تکمیل' : isPast ? 'تأخیردار' : 'در پیش'}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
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
// Main Deputy/Management View
// ============================================================================
export default function DeputyManagementView() {
  const { currentView, selectedDeputyId, selectedManagementId } = useAppStore()

  if (currentView === 'deputy-detail') {
    if (!selectedDeputyId) {
      return (
        <div className="flex items-center justify-center h-full min-h-[400px] text-muted-foreground" dir="rtl">
          <div className="text-center">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-lg">لطفاً یک معاونت انتخاب کنید</p>
          </div>
        </div>
      )
    }
    return <DeputyDetail deputyId={selectedDeputyId} />
  }

  if (currentView === 'management-detail') {
    if (!selectedManagementId) {
      return (
        <div className="flex items-center justify-center h-full min-h-[400px] text-muted-foreground" dir="rtl">
          <div className="text-center">
            <Building2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-lg">لطفاً یک مدیریت انتخاب کنید</p>
          </div>
        </div>
      )
    }
    return <ManagementDetail managementId={selectedManagementId} />
  }

  // Fallback (shouldn't normally reach here)
  return (
    <div className="flex items-center justify-center h-full min-h-[400px] text-muted-foreground" dir="rtl">
      <p>نمای انتخاب‌شده پشتیبانی نمی‌شود</p>
    </div>
  )
}
