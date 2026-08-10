import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search')

    const where: Record<string, unknown> = { isActive: true }
    if (search) {
      where.OR = [
        { originalTerm: { contains: search } },
        { normalizedTerm: { contains: search } },
      ]
    }

    const terms = await db.dictionaryTerm.findMany({
      where,
      orderBy: [{ entityType: 'asc' }, { canonicalId: 'asc' }],
    })

    // Resolve canonical names for UNIT type
    const unitIds = [...new Set(terms.filter((t) => t.entityType === 'UNIT').map((t) => t.canonicalId))]
    const unitMap = new Map<number, string>()
    if (unitIds.length > 0) {
      const orgs = await db.organization.findMany({
        where: { organizationId: { in: unitIds } },
        select: { organizationId: true, organizationName: true },
      })
      for (const o of orgs) {
        unitMap.set(o.organizationId, o.organizationName)
      }
    }

    // Resolve canonical names for PROGRAM type
    const programIds = [...new Set(terms.filter((t) => t.entityType === 'PROGRAM').map((t) => t.canonicalId))]
    const programMap = new Map<number, string>()
    if (programIds.length > 0) {
      const progs = await db.program.findMany({
        where: { programId: { in: programIds } },
        select: { programId: true, programName: true },
      })
      for (const p of progs) {
        programMap.set(p.programId, p.programName)
      }
    }

    // Group by entity type
    const grouped = new Map<
      string,
      {
        termId: number
        entityType: string
        canonicalId: number
        canonicalName: string | null
        originalTerm: string
        normalizedTerm: string | null
        termType: string | null
        source: string | null
        confidence: number | null
        notes: string | null
      }[]
    >()

    for (const t of terms) {
      let canonicalName: string | null = null
      if (t.entityType === 'UNIT') {
        canonicalName = unitMap.get(t.canonicalId) ?? null
      } else if (t.entityType === 'PROGRAM') {
        canonicalName = programMap.get(t.canonicalId) ?? null
      }

      const entry = {
        termId: t.termId,
        entityType: t.entityType,
        canonicalId: t.canonicalId,
        canonicalName,
        originalTerm: t.originalTerm,
        normalizedTerm: t.normalizedTerm,
        termType: t.termType,
        source: t.source,
        confidence: t.confidence,
        notes: t.notes,
      }

      const list = grouped.get(t.entityType) ?? []
      list.push(entry)
      grouped.set(t.entityType, list)
    }

    return NextResponse.json({
      groups: Object.fromEntries(grouped),
      totalTerms: terms.length,
    })
  } catch (error) {
    console.error('Dictionary API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch dictionary terms' },
      { status: 500 }
    )
  }
}
