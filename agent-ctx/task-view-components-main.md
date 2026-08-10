# Task: Build Dashboard View & Organization View Components

## Agent: Main Developer
## Status: Completed

## Summary
Built two major view components for the Persian/Farsi Project Management System:

### 1. Dashboard View (`/home/z/my-project/src/components/dashboard-view.tsx`)
- **'use client'** component fetching from `/api/dashboard` via TanStack Query
- **KPI Row 1**: 4 cards (کل پروژه‌ها, پروژه‌های فعال, تکمیل‌شده, دارای تأخیر) with appropriate icons/colors
- **KPI Row 2**: 4 cards (میانگین پیشرفت, تعداد وظایف, وظایف عقب‌افتاده, Milestoneهای پیش‌رو)
- **Charts Row**: PieChart (Projects by Status with status-color mapping) + AreaChart (Monthly Progress Trend with planned vs actual)
- **Recent Activities Table**: with columns نام پروژه, وضعیت, پیشرفت, تاریخ
- Full loading skeletons, error handling, RTL layout, Persian labels

### 2. Organization View (`/home/z/my-project/src/components/organization-view.tsx`)
- **'use client'** component fetching from `/api/organization` via TanStack Query
- **Filter bar**: Select dropdown for type filtering (همه, معاونت, مدیریت)
- **Two-column layout**: Tree (60% / 3 cols) + Detail Panel (40% / 2 cols) in RTL
- **Organization Tree**: Using shared TreeNode component with node mapping
- **Detail Panel**: Shows selected node's name, type, aliases, program count, average progress, children count
- Full loading skeletons, error handling, RTL layout, Persian labels

### Supporting Changes
- Created `/home/z/my-project/src/components/providers.tsx` with QueryClientProvider
- Updated `/home/z/my-project/src/app/layout.tsx` to wrap children with Providers
- Updated `/home/z/my-project/src/app/page.tsx` to render DashboardView

## Verification
- ESLint: No errors
- Dev server: Both `/api/dashboard` and `/api/organization` return 200 with valid data
- Page renders correctly with skeleton loading states
