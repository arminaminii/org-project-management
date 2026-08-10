# Task: Audit Log System & Global Filter

## Summary

Built the complete Audit Log system and Global Filter component for the Persian/Farsi Project Management System.

## Files Created

### Audit Log System
1. **`/home/z/my-project/src/lib/audit.ts`** — Audit logging utility with `logAudit()` and `diffObjects()` helpers
2. **`/home/z/my-project/src/lib/validation.ts`** — Validation utilities for Program/Activity inputs + RBAC permission checks (`canEdit`, `canDelete`)
3. **`/home/z/my-project/src/app/api/audit/route.ts`** — GET handler for querying audit log entries with filters (tableName, action, userId, entityId, dateFrom, dateTo, limit, offset)
4. **`/home/z/my-project/src/app/api/activities/route.ts`** — GET (list with pagination/filtering) and POST (create with validation + audit) for activities
5. **`/home/z/my-project/src/app/api/activities/[id]/route.ts`** — GET (single), PATCH (update with validation + audit diff), DELETE (soft delete with audit) for activities

### Files Modified
6. **`/home/z/my-project/src/app/api/programs/[id]/route.ts`** — Added PATCH (update with audit trail) and DELETE (soft delete with audit trail) handlers alongside existing GET
7. **`/home/z/my-project/src/app/api/programs/route.ts`** — Enhanced GET handler with `progressMin`, `progressMax`, `dateFrom`, `dateTo` filters

### Global Filter System
8. **`/home/z/my-project/src/components/global-filter.tsx`** — Collapsible filter bar with Deputy, Management, Status, Date Range, Progress Range, and Search filters; active filter chips with remove; reset button; integrates with `useAppStore.filters`
9. **`/home/z/my-project/src/components/shared.tsx`** — Added `GlobalFilter` import and rendered it below the Header component

## Key Design Decisions
- AuditLog model already existed in Prisma schema — no schema changes needed
- `diffObjects()` captures only changed fields for efficient audit storage
- Soft deletes (`deletedAt` + `isActive: false`) instead of hard deletes
- GlobalFilter is collapsible to save screen real estate
- Management dropdown auto-filters when a deputy is selected
- Filter chips show active filters with one-click removal
- All new API routes follow existing patterns (auth, RBAC, validation)
