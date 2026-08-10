'use client'

import { useState, useCallback, useMemo } from 'react'

interface VirtualScrollParams {
  itemCount: number
  itemHeight: number
  containerHeight: number
  overscan?: number
}

interface VirtualScrollResult {
  visibleItems: number[]
  startIndex: number
  endIndex: number
  totalHeight: number
  offsetY: number
  onScroll: (scrollTop: number) => void
}

/**
 * Simple virtual scrolling hook for large lists.
 * Only renders items that are visible in the viewport plus an overscan buffer.
 */
export function useVirtualScroll(params: VirtualScrollParams): VirtualScrollResult {
  const { itemCount, itemHeight, containerHeight, overscan = 5 } = params

  const [scrollTop, setScrollTop] = useState(0)

  const totalHeight = useMemo(() => itemCount * itemHeight, [itemCount, itemHeight])

  const { startIndex, endIndex, offsetY } = useMemo(() => {
    const rawStart = Math.floor(scrollTop / itemHeight)
    const visibleCount = Math.ceil(containerHeight / itemHeight)
    const rawEnd = rawStart + visibleCount

    const start = Math.max(0, rawStart - overscan)
    const end = Math.min(itemCount - 1, rawEnd + overscan)

    return {
      startIndex: start,
      endIndex: end,
      offsetY: start * itemHeight,
    }
  }, [scrollTop, itemHeight, containerHeight, itemCount, overscan])

  const visibleItems = useMemo(() => {
    const items: number[] = []
    for (let i = startIndex; i <= endIndex; i++) {
      items.push(i)
    }
    return items
  }, [startIndex, endIndex])

  const onScroll = useCallback((newScrollTop: number) => {
    setScrollTop(newScrollTop)
  }, [])

  return {
    visibleItems,
    startIndex,
    endIndex,
    totalHeight,
    offsetY,
    onScroll,
  }
}
