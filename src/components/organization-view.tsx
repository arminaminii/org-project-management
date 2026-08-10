'use client'

import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Building2, Users, AlertTriangle, ChevronLeft } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { TreeNode, ProgressBar } from '@/components/shared'
import { useAppStore } from '@/lib/store'

// ============================================================================
// Types
// ============================================================================
interface Alias {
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
  aliases: Alias[]
  programCount: number
  progressPercent: number
  children: OrgNode[]
}

interface OrgData {
  tree: OrgNode[]
  totalNodes: number
}

// ============================================================================
// Type label mapping
// ============================================================================
const TYPE_LABELS: Record<string, string> = {
  COMPANY: 'شرکت',
  DEPUTY: 'معاونت',
  MANAGEMENT: 'مدیریت',
  DEPARTMENT: 'واحد',
  TEAM: 'تیم',
}

const TYPE_COLORS: Record<string, string> = {
  COMPANY: 'bg-primary/10 text-primary',
  DEPUTY: 'bg-violet-500/10 text-violet-600',
  MANAGEMENT: 'bg-sky-500/10 text-sky-600',
  DEPARTMENT: 'bg-amber-500/10 text-amber-600',
  TEAM: 'bg-emerald-500/10 text-emerald-600',
}

// ============================================================================
// Count all descendants in a tree
// ============================================================================
function countChildren(node: OrgNode): number {
  if (!node.children || node.children.length === 0) return 0
  let count = node.children.length
  for (const child of node.children) {
    count += countChildren(child)
  }
  return count
}

// ============================================================================
// Skeleton Loaders
// ============================================================================
function TreeSkeleton() {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <Skeleton key={i} className="h-8" style={{ marginRight: `${(i % 3) * 20}px` }} />
      ))}
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="p-6 space-y-4">
      <Skeleton className="w-40 h-6" />
      <Skeleton className="w-24 h-5" />
      <Separator />
      <Skeleton className="w-full h-4" />
      <Skeleton className="w-3/4 h-4" />
      <Skeleton className="w-1/2 h-4" />
      <Separator />
      <Skeleton className="w-full h-8" />
    </div>
  )
}

// ============================================================================
// Detail Panel Component
// ============================================================================
function DetailPanel({ node }: { node: OrgNode | null }) {
  if (!node) {
    return (
      <Card className="h-full">
        <CardContent className="p-6 flex flex-col items-center justify-center min-h-[300px] text-muted-foreground">
          <Building2 className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-sm">یک گره از درخت سازمانی انتخاب کنید</p>
        </CardContent>
      </Card>
    )
  }

  const typeLabel = TYPE_LABELS[node.organizationType] || node.organizationType
  const typeColor = TYPE_COLORS[node.organizationType] || 'bg-muted text-muted-foreground'
  const childrenCount = countChildren(node)

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${typeColor}`}>
            {node.organizationType === 'DEPUTY' ? (
              <Users className="w-5 h-5" />
            ) : (
              <Building2 className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <CardTitle className="truncate">{node.organizationName}</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">{node.organizationCode}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Type badge */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">نوع:</span>
          <Badge variant="secondary">{typeLabel}</Badge>
        </div>

        {/* Level */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">سطح سلسله‌مراتبی:</span>
          <span className="text-sm font-medium">{node.hierarchyLevel}</span>
        </div>

        {/* Aliases */}
        {node.aliases && node.aliases.length > 0 && (
          <div>
            <p className="text-sm text-muted-foreground mb-2">نام‌های دیگر:</p>
            <div className="flex flex-wrap gap-1.5">
              {node.aliases.map((alias) => (
                <Badge key={alias.aliasId} variant="outline" className="text-xs">
                  {alias.aliasName}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <Separator />

        {/* Programs */}
        <div>
          <p className="text-sm font-medium mb-2">پروژه‌ها</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <p className="text-lg font-bold tabular-nums">{node.programCount}</p>
              <p className="text-xs text-muted-foreground">تعداد پروژه</p>
            </div>
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <p className="text-lg font-bold tabular-nums">{Math.round(node.progressPercent)}%</p>
              <p className="text-xs text-muted-foreground">میانگین پیشرفت</p>
            </div>
          </div>
          {node.programCount > 0 && (
            <div className="mt-3">
              <ProgressBar value={node.progressPercent} size="md" />
            </div>
          )}
        </div>

        <Separator />

        {/* Children */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">زیرمجموعه‌ها:</span>
          <span className="text-sm font-medium tabular-nums">{childrenCount}</span>
          {node.children.length > 0 && (
            <div className="flex gap-1 mr-2">
              {node.children.map((child) => (
                <Badge key={child.organizationId} variant="outline" className="text-[10px] h-4 px-1.5">
                  {TYPE_LABELS[child.organizationType] || child.organizationType}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// Organization View Component
// ============================================================================
export default function OrganizationView() {
  const { selectedOrgId, setSelectedOrgId } = useAppStore()
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [selectedNode, setSelectedNode] = useState<OrgNode | null>(null)

  const { data, isLoading, isError, error } = useQuery<OrgData>({
    queryKey: ['organization', typeFilter],
    queryFn: () => {
      const params = typeFilter !== 'ALL' ? `?type=${typeFilter}` : ''
      return fetch(`/api/organization${params}`).then((r) => {
        if (!r.ok) throw new Error('خطا در دریافت اطلاعات سازمانی')
        return r.json()
      })
    },
  })

  // ---- Handle node selection ----
  const handleNodeSelect = (node: any) => {
    setSelectedNode(node as OrgNode)
    setSelectedOrgId(node.organizationId)
  }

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

  return (
    <div className="space-y-4">
      {/* ================================================================== */}
      {/* Filter Bar                                                          */}
      {/* ================================================================== */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-sm text-muted-foreground">فیلتر نوع:</span>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="انتخاب نوع" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">همه</SelectItem>
            <SelectItem value="DEPUTY">معاونت</SelectItem>
            <SelectItem value="MANAGEMENT">مدیریت</SelectItem>
          </SelectContent>
        </Select>
        {data && (
          <Badge variant="secondary" className="text-xs">
            {data.totalNodes} گره سازمانی
          </Badge>
        )}
      </div>

      {/* ================================================================== */}
      {/* Two-column layout: Tree (60%) + Detail (40%)                        */}
      {/* In RTL, the tree appears on the right naturally                     */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6" style={{ minHeight: '500px' }}>
        {/* Detail Panel - Left side (40% = 2 cols) */}
        <div className="lg:col-span-2 order-2 lg:order-1">
          {isLoading ? (
            <Card className="h-full">
              <DetailSkeleton />
            </Card>
          ) : (
            <DetailPanel node={selectedNode} />
          )}
        </div>

        {/* Organization Tree - Right side (60% = 3 cols) */}
        <div className="lg:col-span-3 order-1 lg:order-2">
          <Card className="h-full">
            <CardHeader>
              <CardTitle>درخت سازمانی</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <TreeSkeleton />
              ) : data?.tree && data.tree.length > 0 ? (
                <ScrollArea className="max-h-[600px]">
                  <div>
                    {data.tree.map((node) => (
                      <TreeNode
                        key={node.organizationId}
                        node={mapOrgNodeToTreeNode(node)}
                        level={0}
                        onSelect={handleNodeSelect}
                        selectedId={selectedOrgId}
                        showProgress={true}
                      />
                    ))}
                  </div>
                </ScrollArea>
              ) : (
                <div className="text-center text-muted-foreground py-12">
                  <Building2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">داده‌ای موجود نیست</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// Map OrgNode to TreeNode-compatible shape
// ============================================================================
function mapOrgNodeToTreeNode(node: OrgNode): any {
  return {
    id: node.organizationId,
    name: node.organizationName,
    type: node.organizationType,
    progress: node.progressPercent,
    programCount: node.programCount,
    children: (node.children || []).map(mapOrgNodeToTreeNode),
  }
}
