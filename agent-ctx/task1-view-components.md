# Task: Create Three View Components for Persian/Farsi PM System

## Summary

Created three 'use client' view components for the Persian/Farsi Project Management System:

### 1. Dictionary View (`src/components/dictionary-view.tsx`)
- Fetches from `/api/dictionary` using `useQuery` from `@tanstack/react-query`
- Search bar with enter-key support for searching dictionary terms
- Terms Table with columns: عبارت اصلی, عبارت نرمال‌شده, نوع (badge), نوع موجودیت, منبع, اطمینان (ProgressBar)
- Organization Aliases Section: groups by org, shows canonical name with aliases as badges, allows adding new alias (input + button)
- Uses shadcn Table, Input, Button, Badge, Card, and `ProgressBar` from `@/components/shared`
- Full RTL support with `dir="rtl"`, loading/error states

### 2. Reports View (`src/components/reports-view.tsx`)
- Tabbed interface using shadcn Tabs with three tabs:
  - **گزارش برنامه‌ها**: Fetches from `/api/programs` with pagination, shows program metrics table
  - **گزارش تأخیرها**: Fetches from `/api/reports/delayed`, shows delayed programs and activities with variance days, summary cards
  - **گزارش عملکرد**: Fetches from `/api/stats/performance`, shows performance summary per management
- Each tab has Export buttons (Excel, PDF) - disabled placeholders
- All tabs are paginated with page controls
- Uses `useQuery` from `@tanstack/react-query`, `ProgressBar` from `@/components/shared`

### 3. Settings View (`src/components/settings-view.tsx`)
- تنظیمات عمومی section: organization name input, fiscal year select, default language select
- مدیریت کاربران section: placeholder with "coming soon" message
- مدیریت وضعیت‌ها section: displays status list with badges (active/inactive, entity type)
- درباره سامانه section: version info (name, version 1.0.0, framework Next.js 16, database SQLite/Prisma, last update date)
- Uses shadcn Card, Separator, Label, Input, Select

### Common Features
- All components use `'use client'` directive
- All handle loading states (Loader2 spinner) and error states (AlertCircle with message)
- All are fully RTL compatible with `dir="rtl"`
- All use Persian text for labels
- All use `useQuery` from `@tanstack/react-query` for data fetching
- ESLint passes with no errors
