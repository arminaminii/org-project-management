import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

interface OrgNode {
  organizationId: number
  organizationCode: string
  organizationName: string
  organizationType: string
  hierarchyLevel: number
  sortOrder: number
  parentOrganizationId: number | null
  aliases: { aliasId: number; aliasName: string; aliasType: string }[]
  programCount: number
  progressPercent: number
  children: OrgNode[]
}

function calculateWeightedProgress(
  activities: { progressPercent: number; weight: number | null }[]
): number {
  const withWeight = activities.filter((a) => a.weight !== null && a.weight > 0)
  if (withWeight.length > 0) {
    const totalW = withWeight.reduce((s, a) => s + (a.weight ?? 0), 0)
    const totalWP = withWeight.reduce(
      (s, a) => s + a.progressPercent * (a.weight ?? 0),
      0
    )
    return totalW > 0 ? totalWP / totalW : 0
  }
  if (activities.length === 0) return 0
  return activities.reduce((s, a) => s + a.progressPercent, 0) / activities.length
}

function rollUpProgress(node: OrgNode): number {
  // Leaf: use own progress. Branch: weighted average of children
  if (node.children.length === 0) return node.progressPercent
  let totalW = 0
  let totalWP = 0
  for (const child of node.children) {
    const prog = rollUpProgress(child)
    const w = child.programCount || 1
    totalW += w
    totalWP += prog * w
  }
  return totalW > 0 ? totalWP / totalW : 0
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const typeFilter = searchParams.get('type') // DEPUTY / MANAGEMENT

    // Fetch all active organizations
    const orgs = await db.organization.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        ...(typeFilter ? { organizationType: typeFilter } : {}),
      },
      include: {
        aliases: { where: { isActive: true } },
        ownedPrograms: {
          where: { isActive: true, deletedAt: null },
          select: {
            programId: true,
            activities: {
              where: { isActive: true, deletedAt: null },
              select: { progressPercent: true, weight: true },
            },
          },
        },
      },
      orderBy: { sortOrder: 'asc' },
    })

    // Build a map of all organizations (not just filtered) for tree building
    const allOrgs = await db.organization.findMany({
      where: { isActive: true, deletedAt: null },
      include: {
        aliases: { where: { isActive: true } },
        ownedPrograms: {
          where: { isActive: true, deletedAt: null },
          select: {
            programId: true,
            activities: {
              where: { isActive: true, deletedAt: null },
              select: { progressPercent: true, weight: true },
            },
          },
        },
      },
      orderBy: { sortOrder: 'asc' },
    })

    const nodeMap = new Map<number, OrgNode>()

    // Create nodes
    for (const org of allOrgs) {
      const progressPerProgram: number[] = []
      for (const prog of org.ownedPrograms) {
        progressPerProgram.push(calculateWeightedProgress(prog.activities))
      }
      const avgProg =
        progressPerProgram.length > 0
          ? progressPerProgram.reduce((s, v) => s + v, 0) / progressPerProgram.length
          : 0

      nodeMap.set(org.organizationId, {
        organizationId: org.organizationId,
        organizationCode: org.organizationCode,
        organizationName: org.organizationName,
        organizationType: org.organizationType,
        hierarchyLevel: org.hierarchyLevel,
        sortOrder: org.sortOrder,
        parentOrganizationId: org.parentOrganizationId,
        aliases: org.aliases.map((a) => ({
          aliasId: a.aliasId,
          aliasName: a.aliasName,
          aliasType: a.aliasType,
        })),
        programCount: org.ownedPrograms.length,
        progressPercent: Math.round(avgProg * 100) / 100,
        children: [],
      })
    }

    // Build tree
    const roots: OrgNode[] = []
    for (const org of allOrgs) {
      const node = nodeMap.get(org.organizationId)!
      if (org.parentOrganizationId && nodeMap.has(org.parentOrganizationId)) {
        nodeMap.get(org.parentOrganizationId)!.children.push(node)
      } else {
        roots.push(node)
      }
    }

    // Apply type filter to tree if specified
    let resultTree = roots
    if (typeFilter) {
      // If filtering by type, return nodes of that type (with their subtrees)
      const filterTree = (nodes: OrgNode[]): OrgNode[] => {
        const filtered: OrgNode[] = []
        for (const node of nodes) {
          if (node.organizationType === typeFilter) {
            filtered.push(node)
          } else {
            filtered.push(...filterTree(node.children))
          }
        }
        return filtered
      }
      resultTree = filterTree(roots)
    }

    // Roll up progress for each root
    const treeWithRollup = resultTree.map((node) => ({
      ...node,
      progressPercent: Math.round(rollUpProgress(node) * 100) / 100,
    }))

    // Set cache headers — cache for 5 minutes (org structure rarely changes)
    const headers = new Headers()
    headers.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
    return NextResponse.json({
      tree: treeWithRollup,
      totalNodes: allOrgs.length,
    }, { headers })
  } catch (error) {
    console.error('Organization API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch organization tree' },
      { status: 500 }
    )
  }
}
