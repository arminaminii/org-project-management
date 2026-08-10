'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useAppStore } from '@/lib/store'
import { useQuery } from '@tanstack/react-query'
import {
  Filter, X, ChevronDown, ChevronUp, RotateCcw, Search,
  Calendar, TrendingUp, Building2, Users, Tag, Check, Hash
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

// ============================================================================
// Types
// ============================================================================
interface OrgItem {
  organizationId: number
  organizationName: string
  organizationCode: string
  organizationType: string
  parentOrganizationId: number | null
  children?: OrgItem[]
}

interface FiscalYearItem {
  fiscalYearId: number
  yearCode: string
  isActive: boolean
}

// ============================================================================
// Status Options (hardcoded since no direct status API)
// ============================================================================
const STATUS_OPTIONS = [
  { value: 'NOT_STARTED_PROG', label: 'شروع نشده' },
  { value: 'IN_PROGRESS_PROG', label: 'در حال اجرا' },
  { value: 'COMPLETED_PROG', label: 'تکمیل شده' },
  { value: 'DELAYED_PROG', label: 'با تأخیر' },
  { value: 'ON_HOLD_PROG', label: 'متوقف' },
  { value: 'CANCELLED_PROG', label: 'لغو شده' },
]

// ============================================================================
// GlobalFilter Component
// ============================================================================
export function GlobalFilter() {
  const { filters, setFilter, resetFilters } = useAppStore()
  const [isOpen, setIsOpen] = useState(false)

  // Fetch fiscal years
  const { data: fiscalYearData } = useQuery({
    queryKey: ['fiscal-years-filter'],
    queryFn: async () => {
      // Try to fetch from a dedicated endpoint, fallback to hardcoded
      try {
        const res = await fetch('/api/programs?limit=1')
        if (!res.ok) return []
        // We don't have a dedicated fiscal year API
        // Return common fiscal years
        return [
          { fiscalYearId: 1, yearCode: '1401', isActive: true },
          { fiscalYearId: 2, yearCode: '1402', isActive: true },
          { fiscalYearId: 3, yearCode: '1403', isActive: true },
          { fiscalYearId: 4, yearCode: '1404', isActive: true },
        ] as FiscalYearItem[]
      } catch {
        return []
      }
    },
    staleTime: 10 * 60 * 1000,
  })

  const fiscalYears: FiscalYearItem[] = fiscalYearData ?? []

  // Fetch organization data
  const { data: orgData } = useQuery({
    queryKey: ['organization-filter'],
    queryFn: () => fetch('/api/organization?type=DEPUTY').then(r => r.json()),
    staleTime: 5 * 60 * 1000,
  })

  // Fetch all managements
  const { data: mgmtData } = useQuery({
    queryKey: ['organization-management-filter'],
    queryFn: () => fetch('/api/organization?type=MANAGEMENT').then(r => r.json()),
    staleTime: 5 * 60 * 1000,
  })

  // Flatten organization trees
  const deputies: OrgItem[] = useMemo(() => {
    if (!orgData?.tree) return []
    const flat: OrgItem[] = []
    const walk = (nodes: OrgItem[]) => {
      for (const node of nodes) {
        flat.push(node)
        if (node.children) walk(node.children)
      }
    }
    walk(orgData.tree)
    return flat
  }, [orgData])

  const allManagements: OrgItem[] = useMemo(() => {
    if (!mgmtData?.tree) return []
    const flat: OrgItem[] = []
    const walk = (nodes: OrgItem[]) => {
      for (const node of nodes) {
        flat.push(node)
        if (node.children) walk(node.children)
      }
    }
    walk(mgmtData.tree)
    return flat
  }, [mgmtData])

  // Filter managements by selected deputy
  const filteredManagements = useMemo(() => {
    if (!filters.deputyId) return allManagements
    return allManagements.filter(m => m.parentOrganizationId === filters.deputyId)
  }, [allManagements, filters.deputyId])

  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0
    if (filters.fiscalYearId) count++
    if (filters.deputyId) count++
    if (filters.managementId) count++
    if (filters.statuses.length > 0) count++
    if (filters.dateRange) count++
    if (filters.search) count++
    if (filters.progressRange) count++
    return count
  }, [filters])

  // When deputy changes, clear management if it's no longer valid
  useEffect(() => {
    if (filters.managementId && filters.deputyId) {
      const valid = filteredManagements.some(m => m.organizationId === filters.managementId)
      if (!valid) {
        setFilter('managementId', null)
      }
    }
  }, [filters.deputyId, filters.managementId, filteredManagements, setFilter])

  // Reset all
  const handleReset = useCallback(() => {
    resetFilters()
  }, [resetFilters])

  // Toggle a status in the multi-select
  const toggleStatus = useCallback((statusCode: string) => {
    const current = filters.statuses
    if (current.includes(statusCode)) {
      setFilter('statuses', current.filter(s => s !== statusCode))
    } else {
      setFilter('statuses', [...current, statusCode])
    }
  }, [filters.statuses, setFilter])

  // Active filter chips
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string }[] = []

    if (filters.fiscalYearId) {
      const fy = fiscalYears.find(f => f.fiscalYearId === filters.fiscalYearId)
      chips.push({ key: 'fiscalYearId', label: `سال مالی: ${fy?.yearCode ?? filters.fiscalYearId}` })
    }

    if (filters.deputyId) {
      const dep = deputies.find(d => d.organizationId === filters.deputyId)
      chips.push({ key: 'deputyId', label: `معاونت: ${dep?.organizationName ?? filters.deputyId}` })
    }

    if (filters.managementId) {
      const mgmt = allManagements.find(m => m.organizationId === filters.managementId)
      chips.push({ key: 'managementId', label: `مدیریت: ${mgmt?.organizationName ?? filters.managementId}` })
    }

    if (filters.statuses.length > 0) {
      const statusLabels = filters.statuses.map(s => {
        const opt = STATUS_OPTIONS.find(o => o.value === s)
        return opt?.label ?? s
      })
      chips.push({ key: 'statuses', label: `وضعیت: ${statusLabels.join('، ')}` })
    }

    if (filters.dateRange) {
      const from = filters.dateRange.from || '...'
      const to = filters.dateRange.to || '...'
      chips.push({ key: 'dateRange', label: `بازه: ${from} تا ${to}` })
    }

    if (filters.search) {
      chips.push({ key: 'search', label: `جستجو: ${filters.search}` })
    }

    if (filters.progressRange) {
      chips.push({ key: 'progressRange', label: `پیشرفت: ${filters.progressRange.min}% - ${filters.progressRange.max}%` })
    }

    return chips
  }, [filters, deputies, allManagements, fiscalYears])

  const removeChip = useCallback((key: string) => {
    if (key === 'dateRange') {
      setFilter('dateRange', null)
    } else if (key === 'progressRange') {
      setFilter('progressRange', null)
    } else if (key === 'statuses') {
      setFilter('statuses', [])
    } else {
      setFilter(key, null)
    }
  }, [setFilter])

  return (
    <div className="border-b border-border bg-card/50">
      {/* Filter toggle bar */}
      <div className="flex items-center justify-between px-4 py-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-sm"
            onClick={() => setIsOpen(!isOpen)}
          >
            <Filter className="w-4 h-4" />
            <span>فیلترها</span>
            {isOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </Button>

          {/* Active filter chips */}
          {activeChips.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              {activeChips.map((chip) => (
                <Badge
                  key={chip.key}
                  variant="secondary"
                  className="gap-1 text-xs cursor-pointer hover:bg-destructive/10 transition-colors max-w-[200px] truncate"
                  onClick={() => removeChip(chip.key)}
                >
                  {chip.label}
                  <X className="w-3 h-3 shrink-0" />
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeFilterCount > 0 && (
            <>
              <Badge variant="default" className="text-[10px] h-5 px-1.5">
                {activeFilterCount} فعال
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="gap-1 text-xs text-muted-foreground"
                onClick={handleReset}
              >
                <RotateCcw className="w-3 h-3" />
                بازنشانی
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Expandable filter panel */}
      {isOpen && (
        <div className="px-4 pb-3 pt-1 border-t border-border/50">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 gap-3">
            {/* سال مالی (Fiscal Year) */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Hash className="w-3 h-3" />
                سال مالی
              </label>
              <Select
                value={filters.fiscalYearId?.toString() ?? ''}
                onValueChange={(v) => setFilter('fiscalYearId', v ? parseInt(v, 10) : null)}
              >
                <SelectTrigger className="w-full h-8 text-xs">
                  <SelectValue placeholder="همه سال‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">همه سال‌ها</SelectItem>
                  {fiscalYears.map((fy) => (
                    <SelectItem key={fy.fiscalYearId} value={fy.fiscalYearId.toString()}>
                      {fy.yearCode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* معاونت (Deputy) */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Users className="w-3 h-3" />
                معاونت
              </label>
              <Select
                value={filters.deputyId?.toString() ?? ''}
                onValueChange={(v) => setFilter('deputyId', v ? parseInt(v, 10) : null)}
              >
                <SelectTrigger className="w-full h-8 text-xs">
                  <SelectValue placeholder="همه معاونت‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">همه معاونت‌ها</SelectItem>
                  {deputies.map((d) => (
                    <SelectItem key={d.organizationId} value={d.organizationId.toString()}>
                      {d.organizationName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* مدیریت (Management) */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                مدیریت
              </label>
              <Select
                value={filters.managementId?.toString() ?? ''}
                onValueChange={(v) => setFilter('managementId', v ? parseInt(v, 10) : null)}
              >
                <SelectTrigger className="w-full h-8 text-xs">
                  <SelectValue placeholder="همه مدیریت‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">همه مدیریت‌ها</SelectItem>
                  {filteredManagements.map((m) => (
                    <SelectItem key={m.organizationId} value={m.organizationId.toString()}>
                      {m.organizationName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* وضعیت (Status) - Multi-select */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Tag className="w-3 h-3" />
                وضعیت
                {filters.statuses.length > 0 && (
                  <Badge variant="default" className="text-[8px] h-3.5 px-1 ml-1">
                    {filters.statuses.length}
                  </Badge>
                )}
              </label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full h-8 text-xs justify-start gap-1"
                  >
                    <Tag className="w-3 h-3" />
                    {filters.statuses.length === 0
                      ? 'همه وضعیت‌ها'
                      : `${filters.statuses.length} انتخاب شده`}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[200px] p-2" align="start">
                  <div className="space-y-1">
                    {STATUS_OPTIONS.map((status) => (
                      <label
                        key={status.value}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-accent cursor-pointer text-xs"
                      >
                        <Checkbox
                          checked={filters.statuses.includes(status.value)}
                          onCheckedChange={() => toggleStatus(status.value)}
                          className="h-3.5 w-3.5"
                        />
                        <span>{status.label}</span>
                      </label>
                    ))}
                    <Separator className="my-1" />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-xs h-7"
                      onClick={() => setFilter('statuses', [])}
                    >
                      پاک کردن همه
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* بازه زمانی (Date Range) */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                بازه زمانی
              </label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full h-8 text-xs justify-start gap-1"
                  >
                    <Calendar className="w-3 h-3" />
                    {filters.dateRange
                      ? `${filters.dateRange.from || '...'} → ${filters.dateRange.to || '...'}`
                      : 'انتخاب بازه'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-3" align="start">
                  <div className="space-y-2">
                    <div>
                      <label className="text-xs text-muted-foreground">از تاریخ</label>
                      <Input
                        type="date"
                        className="h-8 text-xs mt-1"
                        value={filters.dateRange?.from ?? ''}
                        onChange={(e) =>
                          setFilter('dateRange', {
                            from: e.target.value || null,
                            to: filters.dateRange?.to ?? null,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground">تا تاریخ</label>
                      <Input
                        type="date"
                        className="h-8 text-xs mt-1"
                        value={filters.dateRange?.to ?? ''}
                        onChange={(e) =>
                          setFilter('dateRange', {
                            from: filters.dateRange?.from ?? null,
                            to: e.target.value || null,
                          })
                        }
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-xs"
                      onClick={() => setFilter('dateRange', null)}
                    >
                      پاک کردن
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* بازه پیشرفت (Progress Range) */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                بازه پیشرفت
              </label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full h-8 text-xs justify-start gap-1"
                  >
                    <TrendingUp className="w-3 h-3" />
                    {filters.progressRange
                      ? `${filters.progressRange.min}% - ${filters.progressRange.max}%`
                      : '۰٪ - ۱۰۰٪'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-3" align="start">
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs text-muted-foreground">حداقل</label>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          className="h-8 text-xs mt-1"
                          value={filters.progressRange?.min ?? 0}
                          onChange={(e) =>
                            setFilter('progressRange', {
                              min: parseInt(e.target.value) || 0,
                              max: filters.progressRange?.max ?? 100,
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground">حداکثر</label>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          className="h-8 text-xs mt-1"
                          value={filters.progressRange?.max ?? 100}
                          onChange={(e) =>
                            setFilter('progressRange', {
                              min: filters.progressRange?.min ?? 0,
                              max: parseInt(e.target.value) || 100,
                            })
                          }
                        />
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-xs"
                      onClick={() => setFilter('progressRange', null)}
                    >
                      پاک کردن
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* جستجو (Search) */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Search className="w-3 h-3" />
                جستجو
              </label>
              <div className="relative">
                <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="جستجوی سریع..."
                  className="h-8 text-xs pr-7"
                  value={filters.search ?? ''}
                  onChange={(e) => setFilter('search', e.target.value || null)}
                />
                {filters.search && (
                  <button
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setFilter('search', null)}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
