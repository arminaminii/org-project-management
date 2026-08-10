'use client'

import React, { Suspense } from 'react'
import { useAppStore, ViewType } from '@/lib/store'
import { Sidebar, Header } from '@/components/shared'
import { Providers } from '@/components/providers'
import AuthGuard from '@/components/auth-guard'

// Lazy load views
import DashboardView from '@/components/dashboard-view'
import OrganizationView from '@/components/organization-view'
import ProgramsView from '@/components/programs-view'
import ProjectDetailView from '@/components/project-detail-view'
import GanttView from '@/components/gantt-view'
import PerformanceView from '@/components/performance-view'
import DeputyManagementView from '@/components/deputy-management-view'
import DictionaryView from '@/components/dictionary-view'
import ReportsView from '@/components/reports-view'
import SettingsView from '@/components/settings-view'
import ImportExcelView from '@/components/import-excel-view'
import ArchitectureView from '@/components/architecture-view'

// ============================================================================
// View Router
// ============================================================================
function ViewRouter() {
  const { currentView } = useAppStore()

  const views: Record<ViewType, React.ReactNode> = {
    'dashboard': <DashboardView />,
    'programs': <ProgramsView />,
    'project-explorer': <ProgramsView />,
    'gantt': <GanttView />,
    'organization': <OrganizationView />,
    'deputies': <DeputyManagementView />,
    'managements': <DeputyManagementView />,
    'tasks': <ProgramsView />,
    'milestones': <ProgramsView />,
    'reports': <ReportsView />,
    'performance': <PerformanceView />,
    'dictionary': <DictionaryView />,
    'import-export': <ImportExcelView />,
    'users': <SettingsView />,
    'settings': <SettingsView />,
    'architecture': <ArchitectureView />,
    'project-detail': <ProjectDetailView />,
    'deputy-detail': <DeputyManagementView />,
    'management-detail': <DeputyManagementView />,
  }

  return views[currentView] || <DashboardView />
}

// ============================================================================
// Loading Fallback
// ============================================================================
function LoadingFallback() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-muted-foreground">در حال بارگذاری...</span>
      </div>
    </div>
  )
}

// ============================================================================
// Main App Layout
// ============================================================================
function AppLayout() {
  const { sidebarCollapsed } = useAppStore()

  return (
    <div className="h-screen flex overflow-hidden bg-background">
      {/* Sidebar */}
      <div className="shrink-0 border-l border-border">
        <Sidebar />
      </div>

      {/* Main Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <Header />

        {/* Content */}
        <main className="flex-1 overflow-auto p-6">
          <Suspense fallback={<LoadingFallback />}>
            <ViewRouter />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

// ============================================================================
// Page Entry — wrapped with AuthGuard
// ============================================================================
export default function Home() {
  return (
    <Providers>
      <AuthGuard>
        <AppLayout />
      </AuthGuard>
    </Providers>
  )
}
