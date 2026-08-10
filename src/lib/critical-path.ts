// ============================================================================
//  Critical Path Method (CPM) Algorithm
//  Calculates ES, EF, LS, LF, Total Float, Free Float for activities
// ============================================================================

export interface CPMNode {
  activityId: number
  activityName: string
  durationDays: number
  earliestStart: number  // ES
  earliestFinish: number // EF
  latestStart: number    // LS
  latestFinish: number   // LF
  totalFloat: number     // LF - EF (or LS - ES)
  freeFloat: number
  isCritical: boolean    // totalFloat === 0
}

export interface CriticalPathResult {
  nodes: CPMNode[]
  criticalPath: number[] // activity IDs on critical path
  projectDuration: number
}

interface ActivityInput {
  activityId: number
  activityName: string
  durationDays: number
  plannedStartDate?: Date | null
  plannedEndDate?: Date | null
}

interface DependencyInput {
  predecessorActivityId: number
  successorActivityId: number
  dependencyType: string
  lagDays: number
}

/**
 * Calculates the Critical Path using the CPM algorithm.
 *
 * Algorithm:
 * 1. Forward pass: Calculate ES and EF for each activity
 *    - ES = max(EF of all predecessors) + lag
 *    - EF = ES + duration
 * 2. Backward pass: Calculate LS and LF
 *    - LF = min(LS of all successors) - lag
 *    - LS = LF - duration
 * 3. Calculate Total Float = LS - ES (or LF - EF)
 * 4. Critical path = activities with Total Float = 0
 * 5. Free Float = min(ES of successors) - EF
 */
export function calculateCriticalPath(params: {
  activities: ActivityInput[]
  dependencies: DependencyInput[]
}): CriticalPathResult {
  const { activities, dependencies } = params

  if (activities.length === 0) {
    return { nodes: [], criticalPath: [], projectDuration: 0 }
  }

  // Build lookup maps
  const activityMap = new Map<number, ActivityInput>()
  for (const a of activities) {
    activityMap.set(a.activityId, a)
  }

  // Build predecessor and successor adjacency lists
  const predecessors = new Map<number, { predId: number; lagDays: number; depType: string }[]>()
  const successors = new Map<number, { succId: number; lagDays: number; depType: string }[]>()

  for (const a of activities) {
    predecessors.set(a.activityId, [])
    successors.set(a.activityId, [])
  }

  for (const dep of dependencies) {
    // Only consider FS (Finish-to-Start) dependencies for CPM
    // Other types are approximated as FS for simplicity
    const predList = predecessors.get(dep.successorActivityId)
    if (predList) {
      predList.push({
        predId: dep.predecessorActivityId,
        lagDays: dep.lagDays,
        depType: dep.dependencyType,
      })
    }
    const succList = successors.get(dep.predecessorActivityId)
    if (succList) {
      succList.push({
        succId: dep.successorActivityId,
        lagDays: dep.lagDays,
        depType: dep.dependencyType,
      })
    }
  }

  // ---- Step 1: Topological Sort (for forward pass) ----
  // Activities with no predecessors come first
  const inDegree = new Map<number, number>()
  for (const a of activities) {
    inDegree.set(a.activityId, predecessors.get(a.activityId)?.length ?? 0)
  }

  const topoOrder: number[] = []
  const queue: number[] = []

  for (const a of activities) {
    if ((inDegree.get(a.activityId) ?? 0) === 0) {
      queue.push(a.activityId)
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!
    topoOrder.push(current)

    const succs = successors.get(current) ?? []
    for (const s of succs) {
      const deg = (inDegree.get(s.succId) ?? 1) - 1
      inDegree.set(s.succId, deg)
      if (deg === 0) {
        queue.push(s.succId)
      }
    }
  }

  // Handle any activities not in topo order (circular deps) - add them at end
  for (const a of activities) {
    if (!topoOrder.includes(a.activityId)) {
      topoOrder.push(a.activityId)
    }
  }

  // ---- Step 2: Forward Pass (ES, EF) ----
  const es = new Map<number, number>()
  const ef = new Map<number, number>()

  for (const actId of topoOrder) {
    const act = activityMap.get(actId)
    if (!act) continue

    const preds = predecessors.get(actId) ?? []
    let maxEF = 0

    for (const p of preds) {
      const predEF = ef.get(p.predId) ?? 0
      const lag = p.lagDays ?? 0

      // For FS (Finish-to-Start): ES = max(EF_predecessor + lag)
      // For SS (Start-to-Start): ES = max(ES_predecessor + lag)  -- approximated as FS
      // For FF (Finish-to-Finish): handled approximately as FS
      const candidate = predEF + lag
      if (candidate > maxEF) {
        maxEF = candidate
      }
    }

    const duration = Math.max(act.durationDays, 0)
    es.set(actId, maxEF)
    ef.set(actId, maxEF + duration)
  }

  // Project duration = max EF of all activities
  let projectDuration = 0
  for (const a of activities) {
    const actEF = ef.get(a.activityId) ?? 0
    if (actEF > projectDuration) {
      projectDuration = actEF
    }
  }

  // ---- Step 3: Backward Pass (LS, LF) ----
  const ls = new Map<number, number>()
  const lf = new Map<number, number>()

  // Reverse topological order
  const reverseOrder = [...topoOrder].reverse()

  // Initialize LF for activities with no successors = projectDuration
  for (const a of activities) {
    const succs = successors.get(a.activityId) ?? []
    if (succs.length === 0) {
      lf.set(a.activityId, projectDuration)
    } else {
      lf.set(a.activityId, Infinity)
    }
  }

  for (const actId of reverseOrder) {
    const act = activityMap.get(actId)
    if (!act) continue

    const succs = successors.get(actId) ?? []

    if (succs.length > 0) {
      let minLS = Infinity
      for (const s of succs) {
        const succLS = ls.get(s.succId) ?? projectDuration
        const lag = s.lagDays ?? 0
        // For FS: LF = min(LS_successor - lag)
        const candidate = succLS - lag
        if (candidate < minLS) {
          minLS = candidate
        }
      }
      lf.set(actId, minLS === Infinity ? projectDuration : minLS)
    }

    const duration = Math.max(act.durationDays, 0)
    ls.set(actId, (lf.get(actId) ?? projectDuration) - duration)
  }

  // ---- Step 4: Calculate Floats ----
  const nodes: CPMNode[] = []
  const criticalPath: number[] = []

  for (const a of activities) {
    const actES = es.get(a.activityId) ?? 0
    const actEF = ef.get(a.activityId) ?? 0
    const actLS = ls.get(a.activityId) ?? 0
    const actLF = lf.get(a.activityId) ?? 0

    const totalFloat = Math.round((actLS - actES) * 100) / 100
    // Free Float = min(ES of successors) - EF
    const succs = successors.get(a.activityId) ?? []
    let freeFloat = 0
    if (succs.length > 0) {
      let minSuccES = Infinity
      for (const s of succs) {
        const succES = es.get(s.succId) ?? 0
        if (succES < minSuccES) {
          minSuccES = succES
        }
      }
      freeFloat = Math.round((minSuccES - actEF) * 100) / 100
      if (freeFloat < 0) freeFloat = 0
    }

    const isCritical = totalFloat === 0

    nodes.push({
      activityId: a.activityId,
      activityName: a.activityName,
      durationDays: a.durationDays,
      earliestStart: actES,
      earliestFinish: actEF,
      latestStart: actLS,
      latestFinish: actLF,
      totalFloat,
      freeFloat,
      isCritical,
    })

    if (isCritical) {
      criticalPath.push(a.activityId)
    }
  }

  // Sort nodes by ES
  nodes.sort((a, b) => a.earliestStart - b.earliestStart)

  return {
    nodes,
    criticalPath,
    projectDuration,
  }
}
