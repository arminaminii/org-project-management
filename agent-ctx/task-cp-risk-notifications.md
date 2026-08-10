# Task: Critical Path, At Risk Detection, and Notification System

## Summary
Implemented three major features for the Persian/Farsi Project Management System:

### 1. Critical Path Calculation (CPM Algorithm)
- **`src/lib/critical-path.ts`**: Full CPM implementation with forward pass (ES, EF), backward pass (LS, LF), total float, free float, and critical path identification
- **`src/app/api/programs/[id]/critical-path/route.ts`**: GET API endpoint that fetches activities/dependencies and returns critical path analysis
- **`src/components/gantt-view.tsx`**: Added "مسیر بحرانی" toggle button, critical path highlighting with red glow/border, and tooltip showing total/free float

### 2. At Risk Detection
- **`src/lib/risk-analysis.ts`**: Risk assessment with 5 risk factors (LOW_PROGRESS, SCHEDULE_DELAY, MISSED_MILESTONE, CRITICAL_DEPENDENCY, HIGH_FLOAT_RISK) and weighted scoring (0-100)
- **`src/app/api/reports/at-risk/route.ts`**: GET API endpoint that assesses all active programs, sorted by risk score
- **`src/components/performance-view.tsx`**: Added "پروژه‌های در معرض خطر" section with risk cards showing level badges, score, factors, and progress

### 3. Notification System
- **`src/lib/notifications.ts`**: Auto-generation functions (delay, milestone, progress notifications) and scanner for automated detection
- **`src/app/api/notifications/route.ts`**: Updated with PATCH (mark read/mark all read) and DELETE (clear specific/clear read/clear all) handlers, plus scan support
- **`src/components/notification-panel.tsx`**: Full notification panel with Persian time-ago, type icons/colors, read/unread indicators, and actions
- **`src/components/shared.tsx`**: Integrated notification panel into header via Sheet slide-out

## Files Created
- `/home/z/my-project/src/lib/critical-path.ts`
- `/home/z/my-project/src/lib/risk-analysis.ts`
- `/home/z/my-project/src/lib/notifications.ts`
- `/home/z/my-project/src/app/api/programs/[id]/critical-path/route.ts`
- `/home/z/my-project/src/app/api/reports/at-risk/route.ts`
- `/home/z/my-project/src/components/notification-panel.tsx`

## Files Modified
- `/home/z/my-project/src/components/gantt-view.tsx`
- `/home/z/my-project/src/components/performance-view.tsx`
- `/home/z/my-project/src/app/api/notifications/route.ts`
- `/home/z/my-project/src/components/shared.tsx`

## Verification
- `bun run lint` passed with no errors
- Dev server running successfully (200 responses)
