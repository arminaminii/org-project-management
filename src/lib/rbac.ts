// ============================================================================
//  Role-Based Access Control (RBAC) Utilities
//  Persian/Farsi Project Management System
// ============================================================================

// Role hierarchy: SUPER_ADMIN > COMPANY_MANAGER > DEPUTY_MANAGER >
//                 MANAGEMENT_MANAGER > PROJECT_MANAGER > COLLABORATOR > VIEWER

export type Role =
  | 'SUPER_ADMIN'
  | 'COMPANY_MANAGER'
  | 'DEPUTY_MANAGER'
  | 'MANAGEMENT_MANAGER'
  | 'PROJECT_MANAGER'
  | 'COLLABORATOR'
  | 'VIEWER'

const roleHierarchy: Record<Role, number> = {
  SUPER_ADMIN: 7,
  COMPANY_MANAGER: 6,
  DEPUTY_MANAGER: 5,
  MANAGEMENT_MANAGER: 4,
  PROJECT_MANAGER: 3,
  COLLABORATOR: 2,
  VIEWER: 1,
}

// ---------------------------------------------------------------------------
// Permission Checks
// ---------------------------------------------------------------------------

/**
 * Check if a user's role meets or exceeds the required role level.
 */
export function hasPermission(userRole: Role, requiredRole: Role): boolean {
  const userLevel = roleHierarchy[userRole]
  const requiredLevel = roleHierarchy[requiredRole]
  if (userLevel === undefined || requiredLevel === undefined) return false
  return userLevel >= requiredLevel
}

/**
 * Can create entities — PROJECT_MANAGER and above.
 */
export function canCreate(userRole: Role): boolean {
  return hasPermission(userRole, 'PROJECT_MANAGER')
}

/**
 * Can edit entities — PROJECT_MANAGER and above.
 */
export function canEdit(userRole: Role): boolean {
  return hasPermission(userRole, 'PROJECT_MANAGER')
}

/**
 * Can delete entities — MANAGEMENT_MANAGER and above.
 */
export function canDelete(userRole: Role): boolean {
  return hasPermission(userRole, 'MANAGEMENT_MANAGER')
}

/**
 * Can view entities — everyone.
 */
export function canView(_userRole: Role): boolean {
  return true
}

/**
 * Can import data — MANAGEMENT_MANAGER and above.
 */
export function canImport(userRole: Role): boolean {
  return hasPermission(userRole, 'MANAGEMENT_MANAGER')
}

/**
 * Can export data — COLLABORATOR and above.
 */
export function canExport(userRole: Role): boolean {
  return hasPermission(userRole, 'COLLABORATOR')
}

// ---------------------------------------------------------------------------
// Organization Scope Checks
// ---------------------------------------------------------------------------

/**
 * Check if a user can access a target organization.
 *
 * - SUPER_ADMIN / COMPANY_MANAGER: access all organizations
 * - DEPUTY_MANAGER: access their deputy org and all children
 * - MANAGEMENT_MANAGER: access their management org and all children
 * - PROJECT_MANAGER / COLLABORATOR / VIEWER: access their own org only
 *
 * @param userRole       The user's role
 * @param userOrgId      The user's organization ID
 * @param targetOrgId    The target organization ID to check access for
 * @param orgHierarchyPath  Materialized path of the target org (e.g. "/1/5/15/")
 */
export function canAccessOrg(
  userRole: Role,
  userOrgId: number,
  targetOrgId: number,
  orgHierarchyPath?: string
): boolean {
  // SUPER_ADMIN and COMPANY_MANAGER can access everything
  if (hasPermission(userRole, 'COMPANY_MANAGER')) {
    return true
  }

  // Same org — always allowed
  if (userOrgId === targetOrgId) {
    return true
  }

  // DEPUTY_MANAGER and MANAGEMENT_MANAGER: check hierarchy path
  if (
    hasPermission(userRole, 'DEPUTY_MANAGER') ||
    hasPermission(userRole, 'MANAGEMENT_MANAGER')
  ) {
    // If we have a hierarchy path, check if the user's org is an ancestor
    if (orgHierarchyPath) {
      const userOrgPathSegment = `/${userOrgId}/`
      // The target's hierarchy path contains the user's org ID as a parent
      return orgHierarchyPath.includes(userOrgPathSegment)
    }
    // Without hierarchy info, deny cross-org access
    return false
  }

  // PROJECT_MANAGER / COLLABORATOR / VIEWER: own org only
  return false
}

// ---------------------------------------------------------------------------
// Role Metadata
// ---------------------------------------------------------------------------

export const roleLabels: Record<Role, string> = {
  SUPER_ADMIN: 'مدیر سیستم',
  COMPANY_MANAGER: 'مدیر شرکت',
  DEPUTY_MANAGER: 'معاون',
  MANAGEMENT_MANAGER: 'مدیر مدیریت',
  PROJECT_MANAGER: 'مدیر پروژه',
  COLLABORATOR: 'همکار',
  VIEWER: 'مشاهده‌گر',
}

export const roleColors: Record<Role, string> = {
  SUPER_ADMIN: 'bg-red-500 text-white',
  COMPANY_MANAGER: 'bg-orange-500 text-white',
  DEPUTY_MANAGER: 'bg-violet-500 text-white',
  MANAGEMENT_MANAGER: 'bg-sky-500 text-white',
  PROJECT_MANAGER: 'bg-emerald-500 text-white',
  COLLABORATOR: 'bg-amber-500 text-white',
  VIEWER: 'bg-gray-400 text-white',
}

/**
 * Get all roles that a user with the given role can assign to others.
 * A user can only assign roles lower in hierarchy than their own.
 */
export function assignableRoles(userRole: Role): Role[] {
  const userLevel = roleHierarchy[userRole]
  return (Object.entries(roleHierarchy) as [Role, number][])
    .filter(([, level]) => level < userLevel)
    .sort((a, b) => b[1] - a[1])
    .map(([role]) => role)
}
