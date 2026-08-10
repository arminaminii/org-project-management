'use client'

import React, { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Clock, Filter, User, Database, GitCommit, RotateCcw,
  Loader2, AlertCircle, ChevronLeft, ChevronRight,
  ArrowUpRight, ArrowDownRight, Trash2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ScrollArea } from '@/components/ui/scroll-area'

// ============================================================================
// Types
// ============================================================================
interface AuditEntry {
  auditId: number
  tableName: string
  rowPk: number
  action: string // I / U / D
  oldData: Record<string, unknown> | null
  newData: Record<string, unknown> | null
  changedBy: number | null
  changedByName: string | null
  changedAt: string
}

interface AuditResponse {
  items: AuditEntry[]
  pagination: {
    offset: number
    limit: number
    total: number
    hasMore: boolean
  }
}

// ============================================================================
// Action Display Helpers
// ============================================================================
function getActionBadge(action: string) {
  switch (action) {
    case 'I':
      return <Badge variant="default" className="gap-1 text-[10px] bg-emerald-500"><ArrowUpRight className="w-3 h-3" />درج</Badge>
    case 'U':
      return <Badge variant="secondary" className="gap-1 text-[10px]"><GitCommit className="w-3 h-3" />بروزرسانی</Badge>
    case 'D':
      return <Badge variant="destructive" className="gap-1 text-[10px]"><Trash2 className="w-3 h-3" />حذف</Badge>
    default:
      return <Badge variant="outline">{action}</Badge>
  }
}

function getTableLabel(tableName: string): string {
  const labels: Record<string, string> = {
    Program: 'برنامه',
    Activity: 'فعالیت',
    Organization: 'سازمان',
    User: 'کاربر',
    ImportBatch: 'دسته ورود',
    RawProgramHeader: 'هدر خام',
    RawActivityRow: 'ردیف خام',
    StatusDictionary: 'وضعیت',
    FiscalYear: 'سال مالی',
    ProgramUnit: 'واحد برنامه',
    ActivityUnit: 'واحد فعالیت',
    ActivityDependency: 'وابستگی',
    ProgressHistory: 'تاریخچه پیشرفت',
    Notification: 'اعلان',
  }
  return labels[tableName] || tableName
}

// ============================================================================
// Diff Display Component
// ============================================================================
function DiffDisplay({ oldData, newData, action }: {
  oldData: Record<string, unknown> | null
  newData: Record<string, unknown> | null
  action: string
}) {
  if (action === 'I' && newData) {
    // Show new data for insert
    const entries = Object.entries(newData).slice(0, 5)
    return (
      <div className="text-xs space-y-0.5">
        {entries.map(([key, val]) => (
          <div key={key} className="flex gap-1">
            <span className="text-muted-foreground min-w-[60px]">{key}:</span>
            <span className="text-emerald-600 truncate max-w-[150px]">{String(val ?? '—')}</span>
          </div>
        ))}
        {Object.keys(newData).length > 5 && (
          <span className="text-muted-foreground">+{Object.keys(newData).length - 5} بیشتر</span>
        )}
      </div>
    )
  }

  if (action === 'D' && oldData) {
    const entries = Object.entries(oldData).slice(0, 3)
    return (
      <div className="text-xs space-y-0.5">
        {entries.map(([key, val]) => (
          <div key={key} className="flex gap-1">
            <span className="text-muted-foreground min-w-[60px]">{key}:</span>
            <span className="text-red-600 line-through truncate max-w-[150px]">{String(val ?? '—')}</span>
          </div>
        ))}
      </div>
    )
  }

  if (action === 'U' && oldData && newData) {
    // Show only changed fields
    const changes: { key: string; old: string; new: string }[] = []
    for (const key of Object.keys(newData)) {
      if (oldData[key] !== newData[key]) {
        changes.push({
          key,
          old: String(oldData[key] ?? '—'),
          new: String(newData[key] ?? '—'),
        })
      }
    }
    return (
      <div className="text-xs space-y-0.5">
        {changes.slice(0, 4).map((c) => (
          <div key={c.key} className="flex gap-1 items-center">
            <span className="text-muted-foreground min-w-[60px]">{c.key}:</span>
            <span className="text-red-600 line-through truncate max-w-[80px]">{c.old}</span>
            <span className="text-muted-foreground">→</span>
            <span className="text-emerald-600 truncate max-w-[80px]">{c.new}</span>
          </div>
        ))}
        {changes.length > 4 && (
          <span className="text-muted-foreground">+{changes.length - 4} تغییر دیگر</span>
        )}
      </div>
    )
  }

  return <span className="text-xs text-muted-foreground">—</span>
}

// ============================================================================
// Audit Log View Component
// ============================================================================
export default function AuditLogView() {
  const [tableName, setTableName] = useState<string>('')
  const [action, setAction] = useState<string>('')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [page, setPage] = useState(0)
  const limit = 20

  // Build query params
  const queryParams = useMemo(() => {
    const params = new URLSearchParams()
    params.set('limit', String(limit))
    params.set('offset', String(page * limit))
    if (tableName) params.set('tableName', tableName)
    if (action) params.set('action', action)
    if (dateFrom) params.set('dateFrom', dateFrom)
    if (dateTo) params.set('dateTo', dateTo)
    return params.toString()
  }, [page, tableName, action, dateFrom, dateTo])

  // Fetch data
  const { data, isLoading, isError, error, refetch } = useQuery<AuditResponse>({
    queryKey: ['audit-log', page, tableName, action, dateFrom, dateTo],
    queryFn: () => fetch(`/api/audit?${queryParams}`).then((r) => {
      if (!r.ok) throw new Error('خطا در بارگذاری لاگ حسابرسی')
      return r.json()
    }),
  })

  const items = data?.items ?? []
  const pagination = data?.pagination

  const handleReset = () => {
    setTableName('')
    setAction('')
    setDateFrom('')
    setDateTo('')
    setPage(0)
  }

  // Table name options
  const tableOptions = [
    'Program', 'Activity', 'Organization', 'User',
    'ImportBatch', 'RawProgramHeader', 'RawActivityRow',
    'StatusDictionary', 'FiscalYear', 'ProgressHistory', 'Notification',
  ]

  // Format date
  function formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString('fa-IR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return iso
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6" dir="rtl">
      {/* ===== Filter Bar ===== */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="w-5 h-5 text-primary" />
            لاگ حسابرسی
            {pagination && (
              <Badge variant="outline" className="text-[10px] font-mono">
                {pagination.total} رکورد
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Table Name Filter */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">جدول</label>
              <Select value={tableName} onValueChange={(v) => { setTableName(v === '_all' ? '' : v); setPage(0) }}>
                <SelectTrigger className="w-full h-8 text-xs">
                  <SelectValue placeholder="همه جدول‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_all">همه جدول‌ها</SelectItem>
                  {tableOptions.map((t) => (
                    <SelectItem key={t} value={t}>
                      {getTableLabel(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Action Filter */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">نوع عملیات</label>
              <Select value={action} onValueChange={(v) => { setAction(v === '_all' ? '' : v); setPage(0) }}>
                <SelectTrigger className="w-full h-8 text-xs">
                  <SelectValue placeholder="همه عملیات‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_all">همه عملیات‌ها</SelectItem>
                  <SelectItem value="I">درج (Insert)</SelectItem>
                  <SelectItem value="U">بروزرسانی (Update)</SelectItem>
                  <SelectItem value="D">حذف (Delete)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Date From */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">از تاریخ</label>
              <Input
                type="date"
                className="h-8 text-xs"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setPage(0) }}
              />
            </div>

            {/* Date To */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">تا تاریخ</label>
              <Input
                type="date"
                className="h-8 text-xs"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setPage(0) }}
              />
            </div>

            {/* Reset */}
            <div className="space-y-1 flex items-end">
              <Button variant="outline" size="sm" onClick={handleReset} className="gap-1.5 w-full">
                <RotateCcw className="w-3.5 h-3.5" />
                بازنشانی
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ===== Table ===== */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-12 gap-4 text-muted-foreground">
          <AlertCircle className="w-12 h-12 opacity-30" />
          <p className="text-sm">خطا در بارگذاری داده‌ها</p>
          <p className="text-xs text-destructive">{(error as Error)?.message}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            تلاش مجدد
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 gap-4 text-muted-foreground">
          <Clock className="w-12 h-12 opacity-30" />
          <p className="text-sm">رکوردی یافت نشد</p>
          <p className="text-xs">فیلترها را تغییر دهید</p>
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <ScrollArea className="max-h-[600px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right min-w-[140px]">زمان</TableHead>
                    <TableHead className="text-right">کاربر</TableHead>
                    <TableHead className="text-right">جدول</TableHead>
                    <TableHead className="text-right">عملیات</TableHead>
                    <TableHead className="text-right">شناسه رکورد</TableHead>
                    <TableHead className="text-right min-w-[250px]">تغییرات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((entry) => (
                    <TableRow key={entry.auditId}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(entry.changedAt)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {entry.changedByName || (entry.changedBy ? `کاربر ${entry.changedBy}` : 'سیستم')}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">
                          {getTableLabel(entry.tableName)}
                        </Badge>
                      </TableCell>
                      <TableCell>{getActionBadge(entry.action)}</TableCell>
                      <TableCell className="text-xs font-mono tabular-nums">
                        {entry.rowPk}
                      </TableCell>
                      <TableCell>
                        <DiffDisplay
                          oldData={entry.oldData}
                          newData={entry.newData}
                          action={entry.action}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>

            {/* Pagination */}
            {pagination && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                <div className="text-xs text-muted-foreground">
                  نمایش {pagination.offset + 1} — {Math.min(pagination.offset + limit, pagination.total)} از {pagination.total}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    disabled={page <= 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                  <span className="text-sm font-medium tabular-nums min-w-[5ch] text-center">
                    {page + 1}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    disabled={!pagination.hasMore}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
