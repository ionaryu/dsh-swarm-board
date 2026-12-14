/**
 * The panel's bounded caches: an entry is usable only inside its lifetime, and a
 * stale one must not cost a slot a live one needs.
 */
import { describe, expect, it } from 'vitest'
import { LruCache, TtlLruCache } from '../src/lru.ts'

describe('LruCache', () => {
  it('evicts the least recently read entry', () => {
    const cache = new LruCache<string, number>(2)
    cache.set('a', 1)
    cache.set('b', 2)
    // Reading `a` makes `b` the least recently used, so `c` displaces it.
    expect(cache.get('a')).toBe(1)
    cache.set('c', 3)
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('a')).toBe(1)
    expect(cache.get('c')).toBe(3)
  })

  it('drops one entry on request', () => {
    const cache = new LruCache<string, number>(2)
    cache.set('a', 1)
    expect(cache.delete('a')).toBe(true)
    expect(cache.delete('a')).toBe(false)
    expect(cache.size).toBe(0)
  })
})

describe('TtlLruCache', () => {
  it('answers only inside the lifetime', () => {
    const cache = new TtlLruCache<string, number>(2, 100)
    cache.set('a', 1, 1_000)
    expect(cache.get('a', 1_099)?.value).toBe(1)
    expect(cache.get('a', 1_100)).toBeUndefined()
  })

  it('drops an expired entry instead of letting it outlive a live one', () => {
    const cache = new TtlLruCache<string, number>(2, 100)
    cache.set('stale', 1, 0)
    cache.set('live', 2, 450)
    // The read expires `stale`; it must leave, not be promoted to newest.
    expect(cache.get('stale', 500)).toBeUndefined()
    expect(cache.size).toBe(1)
    cache.set('fresh', 3, 500)
    // Room for both live values: the dead one is not what got evicted.
    expect(cache.get('live', 500)?.value).toBe(2)
    expect(cache.get('fresh', 500)?.value).toBe(3)
  })
})
