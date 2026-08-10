# Task: Fix 3 Critical Issues in Iranian Project Management System

## Summary of Fixes Applied

### Issue 1: Programs with null statusId — FIXED ✅

**Script**: `/home/z/my-project/scripts/fix-program-statuses.ts`

**What it does**: Updates all programs based on `progressPercent`:
- `progressPercent === 0` → `statusId: 1` (NOT_STARTED_PROG)
- `progressPercent === 100` → `statusId: 3` (COMPLETED_PROG)
- `0 < progressPercent < 100` → `statusId: 2` (IN_PROGRESS_PROG)

**Results**: 16 programs updated, 2 already correct (total: 18). All 18 programs now have proper statusId values.

**Before**: 14 programs had `statusId: null`, 4 had statusId
**After**: 18 programs all have statusId — { IN_PROGRESS_PROG: 16, NOT_STARTED_PROG: 1, COMPLETED_PROG: 1 }

### Issue 2: Dashboard API and all routes using wrong status codes — FIXED ✅

**Root cause**: Code compared against `IN_PROGRESS`, `COMPLETED`, `DELAYED` etc., but the actual StatusDictionary codes use `_PROG` and `_ACT` suffixes.

**Files fixed** (10 files total):

| File | Changes |
|------|---------|
| `src/app/api/dashboard/route.ts` | `IN_PROGRESS` → `IN_PROGRESS_PROG`, `COMPLETED` → `COMPLETED_PROG`, `DELAYED` → `DELAYED_PROG` (programs), `DELAYED` → `DELAYED_ACT` (activities) |
| `src/app/api/deputy/[id]/route.ts` | Same program status fixes |
| `src/app/api/management/[id]/route.ts` | `COMPLETED` → `COMPLETED_ACT`, `IN_PROGRESS` → `IN_PROGRESS_ACT`, `DELAYED` → `DELAYED_ACT` (activities) |
| `src/app/api/reports/delayed/route.ts` | `DELAYED` → `DELAYED_PROG` (programs), `DELAYED` → `DELAYED_ACT` (activities) |
| `src/app/api/reports/at-risk/route.ts` | `COMPLETED` → `COMPLETED_PROG` |
| `src/lib/notifications.ts` | `COMPLETED` → `COMPLETED_PROG` |
| `src/lib/risk-analysis.ts` | `IN_PROGRESS` → `IN_PROGRESS_PROG`/`IN_PROGRESS_ACT` |
| `src/components/settings-view.tsx` | All status codes updated to `_PROG` versions |
| `src/components/global-filter.tsx` | All status codes updated to `_PROG` versions |
| `src/components/programs-view.tsx` | Filter options updated to `_PROG` versions |
| `src/components/reports-view.tsx` | Badge variant checks updated |
| `src/components/gantt-view.tsx` | Color functions updated to handle both `_PROG` and `_ACT` |
| `src/components/deputy-management-view.tsx` | Badge variant checks updated |

**Verification**: `grep` for unsuffixed status codes returns zero matches in `src/`.

### Issue 3: Login Page & Auth Guard — FIXED ✅

**Created**: `src/app/login/page.tsx` — Professional RTL Persian login page with:
- shadcn/ui Card, Input, Button, Label components
- Persian labels (نام کاربری, رمز عبور)
- Password visibility toggle (Eye/EyeOff icons)
- Error message display with AlertCircle icon
- Loading spinner during authentication
- Session check on mount (auto-redirect if already logged in)
- On successful login, stores user in `useAuthStore` and redirects to `/`
- `dir="rtl"` and `lang="fa"` attributes

**Updated**: `src/components/auth-guard.tsx` — New auth guard that:
- Checks session via `/api/auth/me` on mount
- Redirects to `/login` if not authenticated (and not already on `/login`)
- Redirects to `/` if authenticated but on `/login`
- Shows loading spinner while checking

**Updated**: `src/app/layout.tsx` — Wraps all pages with `AuthGuard`

**Updated**: `src/app/page.tsx` — Removed redundant `AuthGuard` and `Providers` wrapper (now in layout)

## Verification Results

```
Total programs: 18
With status: 18 (was 4 before fix)
By status: { IN_PROGRESS_PROG: 16, NOT_STARTED_PROG: 1, COMPLETED_PROG: 1 }

Dashboard simulation:
  totalPrograms: 18
  activePrograms (IN_PROGRESS_PROG): 16
  completedPrograms (COMPLETED_PROG): 1
  delayedPrograms (DELAYED_PROG): 0
  totalActivities: 107
  delayedActivities (DELAYED_ACT): 0
  activitiesByStatus: { IN_PROGRESS_ACT: 66, COMPLETED_ACT: 18, NOT_STARTED_ACT: 23 }
```

All API routes now return correct data with proper status code matching.
