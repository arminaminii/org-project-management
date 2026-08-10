'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useAppStore } from '@/lib/store'
import { useQuery } from '@tanstack/react-query'
import {
  Filter, X, ChevronDown, ChevronUp, RotateCcw, Search,
  Calendar, TrendingUp, Building2, Users, Tag
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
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

interface StatusItem {
  statusId: number
  statusCode: string
  statusName: string
  entityType: string
}

// ============================================================================
// GlobalFilter Component
// ============================================================================
export function GlobalFilter() {
  const { filters, setFilter, resetFilters } = useAppStore()
  const [isOpen, setIsOpen] = useState(false)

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

  // Fetch status dictionary
  const { data: statusData } = useQuery({
    queryKey: ['status-dictionary-filter'],
    queryFn: () => fetch('/api/dictionary').then(r => r.json()).then(d => {
      // The dictionary API returns terms, not status entries
      // We need to fetch statuses separately
      return []
    }),
    staleTime: 5 * 60 * 1000,
  })

  // Fetch statuses directly from a lightweight endpoint
  const { data: statuses } = useQuery({
    queryKey: ['statuses-filter'],
    queryFn: async () => {
      // Use the programs endpoint to infer available statuses
      // Or we could query the DB directly — let's use a dedicated approach
      const res = await fetch('/api/programs?limit=1')
      if (!res.ok) return []
      // We don't have a direct status API, so return hardcoded + discovered statuses
      return [
        { statusCode: 'NOT_STARTED', statusName: 'شروع نشده' },
        { statusCode: 'IN_PROGRESS', statusName: 'در حال اجرا' },
        { statusCode: 'COMPLETED', statusName: 'تکمیل شده' },
        { statusCode: 'DELAYED', statusName: 'با تأخیر' },
        { statusCode: 'ON_HOLD', statusName: 'متوقف' },
        { statusCode: 'CANCELLED', statusName: 'لغو شده' },
      ]
    },
    staleTime: 10 * 60 * 1000,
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
    if (filters.deputyId) count++
    if (filters.managementId) count++
    if (filters.status) count++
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

  // Active filter chips
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string }[] = []

    if (filters.deputyId) {
      const dep = deputies.find(d => d.organizationId === filters.deputyId)
      chips.push({ key: 'deputyId', label: `معاونت: ${dep?.organizationName ?? filters.deputyId}` })
    }

    if (filters.managementId) {
      const mgmt = allManagements.find(m => m.organizationId === filters.managementId)
      chips.push({ key: 'managementId', label: `مدیریت: ${mgmt?.organizationName ?? filters.managementId}` })
    }

    if (filters.status) {
      const st = statuses?.find(s => s.statusCode === filters.status)
      chips.push({ key: 'status', label: `وضعیت: ${st?.statusName ?? filters.status}` })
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
  }, [filters, deputies, allManagements, statuses])

  const removeChip = useCallback((key: string) => {
    if (key === 'dateRange') {
      setFilter('dateRange', null)
    } else if (key === 'progressRange') {
      setFilter('progressRange', null)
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
                  className="gap-1 text-xs cursor-pointer hover:bg-destructive/10 transition-colors"
                  onClick={() => removeChip(chip.key)}
                >
                  {chip.label}
                  <X className="w-3 h-3" />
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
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

            {/* وضعیت (Status) */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Tag className="w-3 h-3" />
                وضعیت
              </label>
              <Select
                value={filters.status ?? ''}
                onValueChange={(v) => setFilter('status', v || null)}
              >
                <SelectTrigger className="w-full h-8 text-xs">
                  <SelectValue placeholder="همه وضعیت‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">همه وضعیت‌ها</SelectItem>
                  {statuses?.map((s: { statusCode: string; statusName: string }) => (
                    <SelectItem key={s.statusCode} value={s.statusCode}>
                      {s.statusName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
