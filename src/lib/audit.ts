import { db } from '@/lib/db'

export interface AuditParams {
  tableName: string
  rowPk: number
  action: 'I' | 'U' | 'D'
  oldData?: Record<string, unknown> | null
  newData?: Record<string, unknown> | null
  changedBy?: number | null
}

/**
 * Log an audit trail entry for any table mutation.
 */
export async function logAudit(params: AuditParams): Promise<void> {
  await db.auditLog.create({
    data: {
      tableName: params.tableName,
      rowPk: params.rowPk,
      action: params.action,
      oldData: params.oldData ? JSON.stringify(params.oldData) : null,
      newData: params.newData ? JSON.stringify(params.newData) : null,
      changedBy: params.changedBy ?? null,
    },
  })
}

/**
 * Compare old and new objects and return only the changed fields.
 * Useful for capturing "what changed" in an UPDATE audit log.
 */
export function diffObjects(
  oldObj: Record<string, unknown>,
  newObj: Record<string, unknown>
): { changed: boolean; oldData: Record<string, unknown>; newData: Record<string, unknown> } {
  const changes: Record<string, unknown> = {}
  const oldChanges: Record<string, unknown> = {}

  for (const key of Object.keys(newObj)) {
    if (oldObj[key] !== newObj[key]) {
      changes[key] = newObj[key]
      oldChanges[key] = oldObj[key]
    }
  }

  return {
    changed: Object.keys(changes).length > 0,
    oldData: oldChanges,
    newData: changes,
  }
}
