'use client'

import React, { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, Plus, BookOpen, Loader2, AlertCircle } from 'lucide-react'
import { Input } from '@/components/ui/input'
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
interface DictionaryEntry {
  termId: number
  entityType: string
  canonicalId: number
  canonicalName: string | null
  originalTerm: string
  normalizedTerm: string | null
  termType: string | null
  source: string | null
  confidence: number | null
  notes: string | null
}

interface OrgAlias {
  aliasId: number
  aliasName: string
  aliasType: string
}

interface OrgNode {
  organizationId: number
  organizationCode: string
  organizationName: string
  organizationType: string
  hierarchyLevel: number
  sortOrder: number
  parentOrganizationId: number | null
  aliases: OrgAlias[]
  programCount: number
  progressPercent: number
  children: OrgNode[]
}

// ============================================================================
// Term Type Color Map
// ============================================================================
function getTermTypeBadgeVariant(termType: string | null): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (!termType) return 'outline'
  const t = termType.toUpperCase()
  if (t === 'ABBREVIATION') return 'default'
  if (t === 'ALIAS' || t === 'SYNONYM') return 'secondary'
  if (t === 'TYPO' || t === 'LEGACY') return 'destructive'
  return 'outline'
}

function getTermTypeLabel(termType: string | null): string {
  if (!termType) return '—'
  const map: Record<string, string> = {
    'ABBREVIATION': 'اختصار',
    'ALIAS': 'نام مستعار',
    'SYNONYM': 'مترادف',
    'LEGACY': 'قدیمی',
    'TYPO': 'غلط املایی',
    'IMPORTED': 'واردشده',
    'ALT': 'جایگزین',
  }
  return map[termType.toUpperCase()] || termType
}

// ============================================================================
// Flatten org tree to extract all orgs with aliases
// ============================================================================
function flattenOrgs(nodes: OrgNode[]): { id: number; name: string; type: string; aliases: OrgAlias[] }[] {
  const result: { id: number; name: string; type: string; aliases: OrgAlias[] }[] = []
  for (const node of nodes) {
    result.push({ id: node.organizationId, name: node.organizationName, type: node.organizationType, aliases: node.aliases })
    if (node.children?.length) {
      result.push(...flattenOrgs(node.children))
    }
  }
  return result
}

// ============================================================================
// Dictionary View Component
// ============================================================================
export default function DictionaryView() {
  const [searchQuery, setSearchQuery] = useState('')
  const [activeSearch, setActiveSearch] = useState('')
  const [newAliasInputs, setNewAliasInputs] = useState<Record<number, string>>({})

  // Fetch dictionary terms
  const {
    data: dictData,
    isLoading: dictLoading,
    error: dictError,
  } = useQuery({
    queryKey: ['dictionary', activeSearch],
    queryFn: () =>
      fetch(`/api/dictionary${activeSearch ? `?search=${encodeURIComponent(activeSearch)}` : ''}`).then((r) => {
        if (!r.ok) throw new Error('خطا در بارگذاری دیکشنری')
        return r.json()
      }),
  })

  // Fetch organization tree for aliases section
  const {
    data: orgData,
    isLoading: orgLoading,
    error: orgError,
  } = useQuery({
    queryKey: ['organization-tree'],
    queryFn: () =>
      fetch('/api/organization').then((r) => {
        if (!r.ok) throw new Error('خطا در بارگذاری سازمان')
        return r.json()
      }),
  })

  // Flatten all orgs with aliases
  const allOrgs = useMemo(() => {
    if (!orgData?.tree) return []
    return flattenOrgs(orgData.tree)
  }, [orgData])

  // Filter orgs by search
  const filteredOrgs = useMemo(() => {
    if (!searchQuery) return allOrgs
    const q = searchQuery.toLowerCase()
    return allOrgs.filter(
      (org) =>
        org.name.toLowerCase().includes(q) ||
        org.aliases.some((a) => a.aliasName.toLowerCase().includes(q))
    )
  }, [allOrgs, searchQuery])

  // Flatten all dictionary entries for the table
  const allTerms = useMemo(() => {
    if (!dictData?.groups) return []
    const entries: DictionaryEntry[] = []
    for (const group of Object.values(dictData.groups) as DictionaryEntry[][]) {
      entries.push(...group)
    }
    return entries
  }, [dictData])

  // Handle search
  const handleSearch = () => {
    setActiveSearch(searchQuery)
  }

  // Handle adding alias (UI only)
  const handleAddAlias = (orgId: number) => {
    const val = newAliasInputs[orgId]?.trim()
    if (!val) return
    // For now, just clear the input - actual API call can be added later
    setNewAliasInputs((prev) => ({ ...prev, [orgId]: '' }))
  }

  const isLoading = dictLoading || orgLoading
  const hasError = dictError || orgError

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 gap-2 text-muted-foreground" dir="rtl">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>در حال بارگذاری...</span>
      </div>
    )
  }

  if (hasError) {
    return (
      <div className="flex items-center justify-center h-64 gap-2 text-destructive" dir="rtl">
        <AlertCircle className="w-5 h-5" />
        <span>خطا در بارگذاری اطلاعات. لطفاً دوباره تلاش کنید.</span>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-4" dir="rtl">
      {/* Search Bar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="جستجوی عبارت دیکشنری..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="pr-9"
          />
        </div>
        <Button onClick={handleSearch} variant="default" size="sm">
          <Search className="w-4 h-4 ml-1" />
          جستجو
        </Button>
        {dictData?.totalTerms != null && (
          <Badge variant="outline" className="text-xs">
            {dictData.totalTerms} عبارت
          </Badge>
        )}
      </div>

      {/* Terms Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="w-5 h-5 text-primary" />
            عبارات دیکشنری
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">عبارت اصلی</TableHead>
                  <TableHead className="text-right">عبارت نرمال‌شده</TableHead>
                  <TableHead className="text-right">نوع</TableHead>
                  <TableHead className="text-right">نوع موجودیت</TableHead>
                  <TableHead className="text-right">منبع</TableHead>
                  <TableHead className="text-right">اطمینان</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allTerms.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                      عبارتی یافت نشد
                    </TableCell>
                  </TableRow>
                ) : (
                  allTerms.map((term) => (
                    <TableRow key={term.termId}>
                      <TableCell className="font-medium">{term.originalTerm}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {term.normalizedTerm || '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getTermTypeBadgeVariant(term.termType)}>
                          {getTermTypeLabel(term.termType)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {term.entityType === 'UNIT' ? 'واحد' : term.entityType === 'PROGRAM' ? 'برنامه' : term.entityType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {term.source || '—'}
                      </TableCell>
                      <TableCell className="min-w-[120px]">
                        <ProgressBar
                          value={(term.confidence ?? 0) * 100}
                          showLabel={true}
                          size="sm"
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Organization Aliases Section */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="w-5 h-5 text-primary" />
            نام‌های مستعار سازمانی
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filteredOrgs.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              سازمانی یافت نشد
            </p>
          ) : (
            <div className="space-y-4 max-h-96 overflow-y-auto">
              {filteredOrgs.map((org) => (
                <div
                  key={org.id}
                  className="border border-border rounded-lg p-4 space-y-3"
                >
                  {/* Organization Header */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm">{org.name}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {org.type === 'DEPUTY'
                        ? 'معاونت'
                        : org.type === 'MANAGEMENT'
                          ? 'مدیریت'
                          : org.type === 'UNIT'
                            ? 'واحد'
                            : org.type === 'COMPANY'
                              ? 'شرکت'
                              : org.type}
                    </Badge>
                  </div>

                  {/* Aliases as badges */}
                  {org.aliases.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs text-muted-foreground ml-1">نام‌های مستعار:</span>
                      {org.aliases.map((alias) => (
                        <Badge
                          key={alias.aliasId}
                          variant={alias.aliasType === 'ABBREVIATION' ? 'default' : 'secondary'}
                          className="text-xs"
                        >
                          {alias.aliasName}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {org.aliases.length === 0 && (
                    <p className="text-xs text-muted-foreground">نام مستعاری ثبت نشده</p>
                  )}

                  {/* Add Alias Form */}
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="نام مستعار جدید..."
                      value={newAliasInputs[org.id] || ''}
                      onChange={(e) =>
                        setNewAliasInputs((prev) => ({
                          ...prev,
                          [org.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => e.key === 'Enter' && handleAddAlias(org.id)}
                      className="h-8 text-sm max-w-[200px]"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleAddAlias(org.id)}
                      disabled={!newAliasInputs[org.id]?.trim()}
                      className="h-8"
                    >
                      <Plus className="w-3.5 h-3.5 ml-1" />
                      افزودن
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
