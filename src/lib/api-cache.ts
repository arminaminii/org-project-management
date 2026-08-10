// ============================================================================
// In-memory API response caching with TTL
// ============================================================================

interface CacheEntry<T> {
  data: T
  expiry: number
}

class ApiCache {
  private cache = new Map<string, CacheEntry<any>>()

  /**
   * Get a cached value by key.
   * Returns null if the key doesn't exist or has expired.
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    if (Date.now() > entry.expiry) {
      this.cache.delete(key)
      return null
    }

    return entry.data as T
  }

  /**
   * Set a cached value with an optional TTL in milliseconds.
   * Default TTL is 60 seconds.
   */
  set<T>(key: string, data: T, ttlMs: number = 60_000): void {
    this.cache.set(key, {
      data,
      expiry: Date.now() + ttlMs,
    })
  }

  /**
   * Invalidate cache entries matching a pattern.
   * Pattern supports simple glob-style matching with * wildcard.
   * If no pattern is provided, clears all entries.
   */
  invalidate(pattern?: string): void {
    if (!pattern) {
      this.cache.clear()
      return
    }

    // Convert glob pattern to regex
    const regex = new RegExp(
      '^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'
    )

    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        this.cache.delete(key)
      }
    }
  }

  /**
   * Clear all cache entries.
   */
  clear(): void {
    this.cache.clear()
  }

  /**
   * Get the number of active (non-expired) cache entries.
   */
  get size(): number {
    // Clean up expired entries
    const now = Date.now()
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiry) {
        this.cache.delete(key)
      }
    }
    return this.cache.size
  }
}

export const apiCache = new ApiCache()

/**
 * Generate a cache key from an endpoint and optional params.
 * Sorts params by key for consistent key generation.
 */
export function cacheKey(endpoint: string, params?: Record<string, any>): string {
  if (!params || Object.keys(params).length === 0) {
    return endpoint
  }
  const sortedParams = Object.keys(params)
    .sort()
    .map((k) => `${k}=${JSON.stringify(params[k])}`)
    .join('&')
  return `${endpoint}?${sortedParams}`
}
