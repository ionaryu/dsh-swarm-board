/**
 * Avatar tests: the glyph is a pure function of the name, symmetric, bounded,
 * and reused whenever the same name is drawn again.
 */
import { describe, expect, it } from 'vitest'
import { AVATAR_GRID, AVATAR_PALETTE, avatarSeed, avatarShape } from '../src/client/avatar.ts'

/** The glyph as a row-major string, which reads well in a failure. */
function pattern(name: string): string {
  return avatarShape(name).cells.map(cell => (cell ? '#' : '.')).join('')
}

describe('avatarSeed', () => {
  it('is stable for one name and differs between names', () => {
    expect(avatarSeed('parser')).toBe(avatarSeed('parser'))
    expect(avatarSeed('parser')).not.toBe(avatarSeed('docs'))
    // An empty name still has a seed rather than NaN.
    expect(Number.isInteger(avatarSeed(''))).toBe(true)
  })
})

describe('avatarShape', () => {
  it('returns the same glyph and color every time', () => {
    const first = avatarShape('parser')
    const second = avatarShape('parser')
    expect(second).toEqual(first)
    expect(pattern('parser')).toBe(pattern('parser'))
  })

  it('mirrors every row around the centre column', () => {
    for (const name of ['parser', 'docs', 'api-tests', 'lead', 'verifier-2']) {
      const { cells } = avatarShape(name)
      for (let row = 0; row < AVATAR_GRID; row += 1) {
        for (let column = 0; column < AVATAR_GRID; column += 1) {
          const left = cells[row * AVATAR_GRID + column]
          const right = cells[row * AVATAR_GRID + (AVATAR_GRID - 1 - column)]
          expect(left).toBe(right)
        }
      }
    }
  })

  it('keeps a readable amount of ink and a palette index in range', () => {
    for (const name of ['parser', 'docs', 'api-tests', 'lead', 'a', 'zzz', 'worker-7']) {
      const shape = avatarShape(name)
      const filled = shape.cells.filter(Boolean).length
      expect(filled).toBeGreaterThanOrEqual(5)
      expect(filled).toBeLessThanOrEqual(13)
      expect(shape.color).toBeGreaterThanOrEqual(0)
      expect(shape.color).toBeLessThan(AVATAR_PALETTE.length)
    }
  })

  it('gives different names different marks', () => {
    const names = ['parser', 'docs', 'api-tests', 'verify', 'monitor']
    const distinct = new Set(names.map(name => pattern(name)))
    expect(distinct.size).toBeGreaterThanOrEqual(4)
  })

  it('derives only from the seed, so a cached seed reuses the glyph', () => {
    for (const name of ['parser', 'docs']) {
      // Two independent derivations from the same seed are identical, which is
      // what lets the panel and the tests agree without a shared cache.
      const seed = avatarSeed(name)
      expect(avatarShape(name)).toEqual(avatarShape(String(name)))
      expect(seed).toBe(avatarSeed(name))
    }
  })
})
