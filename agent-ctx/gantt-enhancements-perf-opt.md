# Task: Gantt Chart Enhancements & Performance Optimizations

## Summary

Implemented all requested enhancements for the Persian/Farsi Project Management System:

### 1. Gantt Chart Enhancements (gantt-view.tsx)

#### 1a. Baseline Display
- Added a "خط پایه" (Baseline) toggle button in the toolbar using the `Baseline` icon from lucide-react
- When enabled, shows a thin semi-transparent gray bar behind each activity bar representing the original planned dates
- Baseline bars use `fillOpacity: 0.25` and `strokeDasharray="4 2"` for dashed border effect
- Baseline data is sourced from each activity's own planned start/end dates
- Baseline info is also included in the native SVG tooltip

#### 1b. Sort Functionality
- Added sort controls in the Gantt left panel below the header
- Sort options: نام (name), شروع (start date), پایان (end date), پیشرفت (progress), وزن (weight)
- Click toggles ascending → descending → clear sort
- Active sort field is highlighted with primary color
- ArrowUpDown icon shows current direction
- Sort only affects display order, does not modify actual data
- Uses Farsi locale for name sorting (`localeCompare('fa')`)

#### 1c. Drag & Drop for Date Adjustment
- Implemented mouse-based drag & drop on SVG activity bars
- Uses onMouseDown on bar rects to initiate drag
- Global mousemove/mouseup events for smooth dragging
- During drag: bars move proportionally with cursor, background changes to amber
- Shows a tooltip with the new date range during drag
- On drop: calls PATCH `/api/activities/{id}` to update plannedStartDate, plannedEndDate, durationDays
- Only allowed for users with `canEdit` permission (checked via RBAC)
- After successful update: green confirmation glow with animation + CheckCircle2 icon in left panel
- Uses queryClient.invalidateQueries to refresh Gantt data after update
- Drag handle indicators (small circles) shown at bar edges when user has edit permission

### 2. Performance Optimizations

#### 2a. use-debounce.ts
- Standard debounce hook for search inputs
- Returns debounced value that updates after specified delay
- Properly cleans up timeout on unmount

#### 2b. use-virtual-scroll.ts
- Simple virtual scrolling hook for large lists
- Calculates visible items based on scroll position, item height, and container height
- Supports overscan buffer (default 5) for smooth scrolling
- Returns visibleItems indices, startIndex, endIndex, totalHeight, offsetY, and onScroll handler

#### 2c. use-lazy-tree.ts
- Lazy loading for organization tree
- Only loads children when a node is expanded
- Tracks expanded IDs and loading state
- Prevents duplicate fetches using a ref
- Deep inserts children into the correct tree position

#### 2d. api-cache.ts
- In-memory cache with TTL for API responses
- Methods: get, set, invalidate, clear, size
- Supports glob-style pattern matching for invalidation
- cacheKey helper function for consistent key generation
- Default TTL: 60 seconds

#### 2e. API Route Cache Headers
- `/api/dashboard`: `s-maxage=30, stale-while-revalidate=300` (30 seconds)
- `/api/organization`: `s-maxage=300, stale-while-revalidate=600` (5 minutes)
- `/api/programs`: `s-maxage=60, stale-while-revalidate=300` (1 minute)

#### 2f. organization-view.tsx Updated
- Replaced full tree load with lazy loading using useLazyTree
- Initially loads root + first level from API (company + deputies)
- When a node is expanded, fetches children via `/api/organization/{id}` endpoint
- Shows Loader2 spinner while children are being fetched
- LazyTreeNode component replaces the generic TreeNode for lazy expand behavior
- Prevents loading all 37+ nodes at once

## Files Modified/Created

### Created:
- `/home/z/my-project/src/hooks/use-debounce.ts`
- `/home/z/my-project/src/hooks/use-virtual-scroll.ts`
- `/home/z/my-project/src/hooks/use-lazy-tree.ts`
- `/home/z/my-project/src/lib/api-cache.ts`

### Modified:
- `/home/z/my-project/src/components/gantt-view.tsx` (Baseline, Sort, Drag&Drop)
- `/home/z/my-project/src/components/organization-view.tsx` (Lazy loading)
- `/home/z/my-project/src/app/api/dashboard/route.ts` (Cache headers)
- `/home/z/my-project/src/app/api/organization/route.ts` (Cache headers)
- `/home/z/my-project/src/app/api/programs/route.ts` (Cache headers)

## Lint Result
✅ All lint checks pass with no errors or warnings.
