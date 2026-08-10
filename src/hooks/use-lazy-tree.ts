'use client'

import { useState, useCallback, useRef } from 'react'

interface LazyTreeParams {
  fetchChildren: (parentId: number) => Promise<any[]>
  rootNodes: any[]
}

interface LazyTreeResult {
  nodes: any[]
  expandedIds: Set<number>
  toggleExpand: (id: number) => void
  isLoading: Set<number>
}

/**
 * Lazy loading for organization tree.
 * Only loads children when a node is expanded.
 * Prevents loading all nodes at once.
 */
export function useLazyTree(params: LazyTreeParams): LazyTreeResult {
  const { fetchChildren, rootNodes } = params

  const [nodes, setNodes] = useState<any[]>(rootNodes)
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set())
  const [isLoading, setIsLoading] = useState<Set<number>>(new Set())

  // Track fetched children to avoid duplicate fetches
  const fetchedRef = useRef<Set<number>>(new Set())

  const toggleExpand = useCallback(
    (id: number) => {
      // If already expanded, collapse
      if (expandedIds.has(id)) {
        setExpandedIds((prev) => {
          const next = new Set(prev)
          next.delete(id)
          return next
        })
        return
      }

      // Expand
      setExpandedIds((prev) => {
        const next = new Set(prev)
        next.add(id)
        return next
      })

      // If already fetched, don't fetch again
      if (fetchedRef.current.has(id)) {
        return
      }

      // Fetch children
      setIsLoading((prev) => {
        const next = new Set(prev)
        next.add(id)
        return next
      })

      fetchChildren(id)
        .then((children) => {
          fetchedRef.current.add(id)

          setNodes((currentNodes) => {
            // Deep clone to insert children into the correct node
            const insertChildren = (items: any[]): any[] => {
              return items.map((item) => {
                if (item.id === id || item.organizationId === id) {
                  return { ...item, children }
                }
                if (item.children && item.children.length > 0) {
                  return { ...item, children: insertChildren(item.children) }
                }
                return item
              })
            }
            return insertChildren(currentNodes)
          })
        })
        .catch((error) => {
          console.error('Error loading tree children:', error)
        })
        .finally(() => {
          setIsLoading((prev) => {
            const next = new Set(prev)
            next.delete(id)
            return next
          })
        })
    },
    [expandedIds, fetchChildren]
  )

  return {
    nodes,
    expandedIds,
    toggleExpand,
    isLoading,
  }
}
