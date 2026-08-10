'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useAppStore, ViewType } from '@/lib/store'
import { useQuery } from '@tanstack/react-query'
import {
  LayoutDashboard, FolderKanban, GitBranch, Building2,
  Users, ClipboardList, Flag, BarChart3, Gauge,
  BookOpen, Settings, ChevronLeft, ChevronRight,
  Bell, Search, Menu, X, Home, TrendingUp,
  Calendar, AlertTriangle, CheckCircle2, Clock,
  ArrowLeft, Filter, LogOut, FileSpreadsheet, Layers
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { useAuthStore } from '@/lib/auth-store'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '@/components/ui/command'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { GlobalFilter } from '@/components/global-filter'
import NotificationPanel from '@/components/notification-panel'

// ============================================================================
// Navigation Items
// ============================================================================
const navItems: { icon: React.ElementType; label: string; view: ViewType; section: string }[] = [
  { icon: LayoutDashboard, label: 'داشبورد', view: 'dashboard', section: 'اصلی' },
  { icon: FolderKanban, label: 'برنامه‌ها و پروژه‌ها', view: 'programs', section: 'اصلی' },
  { icon: GitBranch, label: 'گانت چارت', view: 'gantt', section: 'اصلی' },
  { icon: Building2, label: 'ساختار سازمانی', view: 'organization', section: 'سازمانی' },
  { icon: Users, label: 'معاونت‌ها', view: 'deputies', section: 'سازمانی' },
  { icon: ClipboardList, label: 'مدیریت‌ها', view: 'managements', section: 'سازمانی' },
  { icon: Flag, label: 'وظایف', view: 'tasks', section: 'سازمانی' },
  { icon: Calendar, label: 'Milestones', view: 'milestones', section: 'تحلیلی' },
  { icon: BarChart3, label: 'گزارش‌ها', view: 'reports', section: 'تحلیلی' },
  { icon: Gauge, label: 'داشبورد عملکرد', view: 'performance', section: 'تحلیلی' },
  { icon: FileSpreadsheet, label: 'ورود و خروج Excel', view: 'import-export', section: 'تنظیمات' },
  { icon: Layers, label: 'معماری سیستم', view: 'architecture', section: 'تنظیمات' },
  { icon: Clock, label: 'لاگ حسابرسی', view: 'audit-log', section: 'تنظیمات' },
  { icon: BookOpen, label: 'Dictionary', view: 'dictionary', section: 'تنظیمات' },
  { icon: Settings, label: 'تنظیمات', view: 'settings', section: 'تنظیمات' },
]

// ============================================================================
// Sidebar Component
// ============================================================================
function Sidebar() {
  const { currentView, setCurrentView, sidebarCollapsed, toggleSidebar } = useAppStore()
  const sections = useMemo(() => {
    const map = new Map<string, typeof navItems>()
    navItems.forEach(item => {
      if (!map.has(item.section)) map.set(item.section, [])
      map.get(item.section)!.push(item)
    })
    return Array.from(map.entries())
  }, [])

  return (
    <aside className={`h-full bg-card border-l border-border flex flex-col transition-all duration-300 ${sidebarCollapsed ? 'w-16' : 'w-64'}`}>
      {/* Logo */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-border">
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Building2 className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-sm">مدیریت پروژه</span>
          </div>
        )}
        <Button variant="ghost" size="icon" onClick={toggleSidebar} className="shrink-0">
          {sidebarCollapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </Button>
      </div>

      {/* Navigation */}
      <ScrollArea className="flex-1 py-2">
        <TooltipProvider delayDuration={0}>
          {sections.map(([section, items]) => (
            <div key={section} className="mb-2">
              {!sidebarCollapsed && (
                <div className="px-4 py-1 text-xs font-medium text-muted-foreground">{section}</div>
              )}
              {items.map(item => {
                const isActive = currentView === item.view
                const Icon = item.icon
                const btn = (
                  <button
                    key={item.view}
                    onClick={() => setCurrentView(item.view)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors
                      ${isActive ? 'bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'}
                      ${sidebarCollapsed ? 'justify-center px-2' : ''}
                    `}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    {!sidebarCollapsed && <span>{item.label}</span>}
                  </button>
                )
                if (sidebarCollapsed) {
                  return (
                    <Tooltip key={item.view}>
                      <TooltipTrigger asChild>{btn}</TooltipTrigger>
                      <TooltipContent side="left">{item.label}</TooltipContent>
                    </Tooltip>
                  )
                }
                return <React.Fragment key={item.view}>{btn}</React.Fragment>
              })}
            </div>
          ))}
        </TooltipProvider>
      </ScrollArea>
    </aside>
  )
}

// ============================================================================
// Header Component
// ============================================================================
function Header() {
  const { currentView, breadcrumb } = useAppStore()
  const { user, clearUser } = useAuthStore()
  const [commandOpen, setCommandOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => fetch('/api/notifications').then(r => r.json()),
  })
  const unreadCount = notifData?.unreadCount || 0

  const { data: dictData } = useQuery({
    queryKey: ['dictionary-search', searchQuery],
    queryFn: () => fetch(`/api/dictionary?search=${encodeURIComponent(searchQuery)}`).then(r => r.json()),
    enabled: searchQuery.length >= 2,
  })

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    clearUser()
  }

  const viewLabels: Record<ViewType, string> = {
    'dashboard': 'داشبورد',
    'programs': 'برنامه‌ها و پروژه‌ها',
    'project-explorer': 'کاوشگر پروژه‌ها',
    'gantt': 'گانت چارت',
    'organization': 'ساختار سازمانی',
    'deputies': 'معاونت‌ها',
    'managements': 'مدیریت‌ها',
    'tasks': 'وظایف',
    'milestones': 'Milestones',
    'reports': 'گزارش‌ها',
    'performance': 'داشبورد عملکرد',
    'dictionary': 'Dictionary',
    'import-export': 'ورود و خروج Excel',
    'users': 'مدیریت کاربران',
    'settings': 'تنظیمات',
    'architecture': 'معماری سیستم',
    'audit-log': 'لاگ حسابرسی',
    'project-detail': 'جزئیات پروژه',
    'deputy-detail': 'داشبورد معاونت',
    'management-detail': 'داشبورد مدیریت',
  }

  return (
    <>
    <header className="h-16 bg-card border-b border-border flex items-center justify-between px-6">
      <div className="flex items-center gap-4">
        <h1 className="text-lg font-bold">{viewLabels[currentView] || 'داشبورد'}</h1>
        {breadcrumb.length > 0 && (
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            {breadcrumb.map((item, i) => (
              <React.Fragment key={i}>
                {i > 0 && <ChevronLeft className="w-3 h-3" />}
                <span className={i === breadcrumb.length - 1 ? 'text-foreground font-medium' : ''}>{item.label}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        {/* Search */}
        <Button variant="outline" size="sm" className="gap-2 text-muted-foreground" onClick={() => setCommandOpen(true)}>
          <Search className="w-4 h-4" />
          <span className="hidden md:inline">جستجو...</span>
          <kbd className="hidden md:inline-flex h-5 items-center gap-1 rounded border bg-muted px-1 text-[10px]">⌘K</kbd>
        </Button>

        {/* Notifications - Bell with Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <Badge className="absolute -top-1 -left-1 h-5 min-w-[20px] p-0 flex items-center justify-center text-[10px] bg-destructive text-destructive-foreground">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[380px] p-0">
            <NotificationPanel />
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="flex items-center gap-2 px-2">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-sm font-medium">
                  {user?.fullName?.charAt(0) || user?.username?.charAt(0) || '؟'}
                </span>
              </div>
              <span className="hidden sm:inline text-sm">
                {user?.fullName || user?.username || 'مدیر'}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              {user?.role || 'VIEWER'}
            </div>
            <Separator />
            <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive cursor-pointer">
              <LogOut className="w-4 h-4 ml-2" />
              خروج از سیستم
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Command Palette */}
      <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
        <CommandInput placeholder="جستجوی پروژه، وظیفه، مدیریت..." value={searchQuery} onValueChange={setSearchQuery} />
        <CommandList>
          <CommandEmpty>نتیجه‌ای یافت نشد</CommandEmpty>
          <CommandGroup heading="مشاهده سریع">
            {navItems.map(item => (
              <CommandItem key={item.view} onSelect={() => { useAppStore.getState().setCurrentView(item.view); setCommandOpen(false) }}>
                <item.icon className="w-4 h-4 ml-2" />
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
          {dictData?.terms?.length > 0 && (
            <CommandGroup heading="نتایج جستجو">
              {dictData.terms.slice(0, 10).map((term: any) => (
                <CommandItem key={term.termId}>
                  <BookOpen className="w-4 h-4 ml-2" />
                  {term.originalTerm} → {term.normalizedTerm || term.originalTerm}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </header>
    <GlobalFilter />
    </>
  )
}

// ============================================================================
// Status Color Utility
// ============================================================================
export function getStatusColor(status: string): string {
  const s = status?.toLowerCase() || ''
  if (s.includes('completed') || s.includes('تکمیل')) return 'bg-emerald-500'
  if (s.includes('progress') || s.includes('اجرا')) return 'bg-sky-500'
  if (s.includes('delayed') || s.includes('تأخیر')) return 'bg-red-500'
  if (s.includes('hold') || s.includes('متوقف')) return 'bg-amber-500'
  if (s.includes('cancel') || s.includes('لغو')) return 'bg-gray-400'
  return 'bg-gray-300'
}

export function getStatusBadgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  const s = status?.toLowerCase() || ''
  if (s.includes('completed') || s.includes('تکمیل')) return 'default'
  if (s.includes('delayed') || s.includes('تأخیر')) return 'destructive'
  if (s.includes('progress') || s.includes('اجرا')) return 'secondary'
  return 'outline'
}

export function getProgressColor(progress: number): string {
  if (progress >= 80) return 'text-emerald-600'
  if (progress >= 50) return 'text-sky-600'
  if (progress >= 25) return 'text-amber-600'
  return 'text-red-600'
}

export function getProgressBg(progress: number): string {
  if (progress >= 80) return 'bg-emerald-500'
  if (progress >= 50) return 'bg-sky-500'
  if (progress >= 25) return 'bg-amber-500'
  return 'bg-red-500'
}

// ============================================================================
// Progress Bar Component
// ============================================================================
export function ProgressBar({ value, className = '', showLabel = true, size = 'md' }: { value: number; className?: string; showLabel?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const height = size === 'sm' ? 'h-1.5' : size === 'lg' ? 'h-4' : 'h-2.5'
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className={`flex-1 ${height} bg-muted rounded-full overflow-hidden`}>
        <div className={`${height} ${getProgressBg(value)} rounded-full transition-all duration-500`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
      {showLabel && <span className={`text-xs font-medium tabular-nums min-w-[3ch] ${getProgressColor(value)}`}>{Math.round(value)}%</span>}
    </div>
  )
}

// ============================================================================
// KPI Card Component
// ============================================================================
export function KpiCard({ title, value, icon: Icon, trend, color = 'primary', subtitle }: {
  title: string; value: string | number; icon: React.ElementType; trend?: number; color?: string; subtitle?: string
}) {
  const colorMap: Record<string, string> = {
    primary: 'bg-primary/10 text-primary',
    emerald: 'bg-emerald-500/10 text-emerald-600',
    sky: 'bg-sky-500/10 text-sky-600',
    amber: 'bg-amber-500/10 text-amber-600',
    red: 'bg-red-500/10 text-red-600',
    violet: 'bg-violet-500/10 text-violet-600',
  }
  return (
    <div className="bg-card border border-border rounded-xl p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${colorMap[color] || colorMap.primary}`}>
          <Icon className="w-5 h-5" />
        </div>
        {trend !== undefined && (
          <span className={`text-xs font-medium flex items-center gap-0.5 ${trend >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            <TrendingUp className={`w-3 h-3 ${trend < 0 ? 'rotate-180' : ''}`} />
            {Math.abs(trend)}%
          </span>
        )}
      </div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-sm text-muted-foreground mt-1">{title}</div>
      {subtitle && <div className="text-xs text-muted-foreground mt-0.5">{subtitle}</div>}
    </div>
  )
}

// ============================================================================
// Tree Node Component
// ============================================================================
export function TreeNode({ node, level = 0, onSelect, selectedId, showProgress = true }: {
  node: any; level?: number; onSelect?: (node: any) => void; selectedId?: number | null; showProgress?: boolean
}) {
  const [expanded, setExpanded] = useState(level < 2)
  const hasChildren = node.children && node.children.length > 0
  const isSelected = selectedId === node.id

  return (
    <div>
      <div
        className={`flex items-center gap-1.5 py-1.5 px-2 rounded-md cursor-pointer transition-colors
          ${isSelected ? 'bg-primary/10 text-primary' : 'hover:bg-accent'}
        `}
        style={{ paddingRight: `${level * 20 + 8}px` }}
        onClick={() => { if (hasChildren) setExpanded(!expanded); onSelect?.(node) }}
      >
        {hasChildren ? (
          expanded ? <ChevronLeft className="w-4 h-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground" />
        ) : (
          <span className="w-4 shrink-0" />
        )}
        {node.type === 'DEPUTY' && <Users className="w-4 h-4 shrink-0 text-violet-500" />}
        {node.type === 'MANAGEMENT' && <Building2 className="w-4 h-4 shrink-0 text-sky-500" />}
        {node.type === 'COMPANY' && <Home className="w-4 h-4 shrink-0 text-primary" />}
        {!['COMPANY','DEPUTY','MANAGEMENT'].includes(node.type) && <ClipboardList className="w-4 h-4 shrink-0 text-muted-foreground" />}
        <span className="text-sm truncate flex-1">{node.name}</span>
        {showProgress && node.progress !== undefined && (
          <span className={`text-xs font-medium tabular-nums ${getProgressColor(node.progress)}`}>{Math.round(node.progress)}%</span>
        )}
        {node.programCount > 0 && (
          <Badge variant="outline" className="text-[10px] h-4 px-1">{node.programCount}</Badge>
        )}
      </div>
      {hasChildren && expanded && (
        <div>
          {node.children.map((child: any) => (
            <TreeNode key={child.id} node={child} level={level + 1} onSelect={onSelect} selectedId={selectedId} showProgress={showProgress} />
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// Export all components
// ============================================================================
export { Sidebar, Header }
