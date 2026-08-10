import { create } from 'zustand'

export type ViewType =
  | 'dashboard'
  | 'programs'
  | 'project-explorer'
  | 'gantt'
  | 'organization'
  | 'deputies'
  | 'managements'
  | 'tasks'
  | 'milestones'
  | 'reports'
  | 'performance'
  | 'dictionary'
  | 'import-export'
  | 'users'
  | 'settings'
  | 'project-detail'
  | 'deputy-detail'
  | 'management-detail'
  | 'audit-log'
  | 'architecture'

interface AppState {
  // Navigation
  currentView: ViewType
  setCurrentView: (view: ViewType) => void

  // Selected entities
  selectedProjectId: number | null
  setSelectedProjectId: (id: number | null) => void
  selectedDeputyId: number | null
  setSelectedDeputyId: (id: number | null) => void
  selectedManagementId: number | null
  setSelectedManagementId: (id: number | null) => void
  selectedOrgId: number | null
  setSelectedOrgId: (id: number | null) => void

  // Filters
  filters: {
    fiscalYearId: number | null
    deputyId: number | null
    managementId: number | null
    statuses: string[]
    dateRange: { from: string | null; to: string | null } | null
    search: string | null
    progressRange: { min: number; max: number } | null
  }
  setFilter: (key: string, value: any) => void
  resetFilters: () => void

  // Sidebar
  sidebarCollapsed: boolean
  toggleSidebar: () => void

  // Breadcrumb
  breadcrumb: { label: string; view: ViewType; id?: number }[]
  setBreadcrumb: (items: { label: string; view: ViewType; id?: number }[]) => void
}

export const useAppStore = create<AppState>((set) => ({
  currentView: 'dashboard',
  setCurrentView: (view) => set({ currentView: view }),

  selectedProjectId: null,
  setSelectedProjectId: (id) => set({ selectedProjectId: id }),
  selectedDeputyId: null,
  setSelectedDeputyId: (id) => set({ selectedDeputyId: id }),
  selectedManagementId: null,
  setSelectedManagementId: (id) => set({ selectedManagementId: id }),
  selectedOrgId: null,
  setSelectedOrgId: (id) => set({ selectedOrgId: id }),

  filters: {
    fiscalYearId: null,
    deputyId: null,
    managementId: null,
    statuses: [],
    dateRange: null,
    search: null,
    progressRange: null,
  },
  setFilter: (key, value) =>
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    })),
  resetFilters: () =>
    set({
      filters: {
        fiscalYearId: null,
        deputyId: null,
        managementId: null,
        statuses: [],
        dateRange: null,
        search: null,
        progressRange: null,
      },
    }),

  sidebarCollapsed: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  breadcrumb: [],
  setBreadcrumb: (items) => set({ breadcrumb: items }),
}))
