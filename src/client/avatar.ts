/**
 * Deterministic pixel avatars.
 *
 * A board name hashes to a symmetric 5×5 glyph and one theme color, so the same
 * member always draws the same avatar at 20 px or 40 px and no image asset or
 * dependency exists. The glyph is mirrored around its centre column, which is
 * what makes a random matrix read as a designed mark.
 * @module dsh-swarm-board/client/avatar
 */

import { createElement as h, type ReactElement } from 'react'

/** Glyph width and height in cells. */
export const AVATAR_GRID = 5
/** Independent columns; the rest mirror them. */
const HALF = 3
/** Fewest and most filled cells a glyph may keep. */
const MIN_CELLS = 5
const MAX_CELLS = 13
/** Attempts before the bounds are accepted as they are. */
const ATTEMPTS = 8

/** Theme colors a glyph may use, in a fixed order. */
export const AVATAR_PALETTE = [
  'var(--dsw-alias-brand-primary)',
  'var(--dsw-alias-state-success-primary)',
  'var(--dsw-alias-state-business-primary)',
  'var(--dsw-alias-state-warn-primary)',
] as const

/** One name's glyph: its cells, row-major, and its palette index. */
export interface AvatarShape {
  /** `AVATAR_GRID ** 2` booleans, row-major. */
  readonly cells: readonly boolean[]
  /** Index into {@link AVATAR_PALETTE}. */
  readonly color: number
}

/**
 * FNV-1a over the name, which is the seed every avatar derives from.
 * @param name - board name.
 * @returns unsigned 32-bit seed.
 */
export function avatarSeed(name: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < name.length; index += 1) {
    hash ^= name.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/**
 * The glyph for one name.
 *
 * Deterministic by construction: the seed drives one linear congruential
 * stream, and the bound retry re-derives from the same stream rather than from
 * a clock or randomness, so a test can assert the exact cells.
 * @param name - board name.
 * @returns the cells and the palette index.
 */
export function avatarShape(name: string): AvatarShape {
  const seed = avatarSeed(name)
  let state = seed === 0 ? 1 : seed
  const next = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state
  }
  const first = buildGlyph(next)
  let cells = first
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const filled = countCells(cells)
    if (filled >= MIN_CELLS && filled <= MAX_CELLS) break
    cells = buildGlyph(next)
  }
  return { cells: clampGlyph(cells), color: seed % AVATAR_PALETTE.length }
}

/**
 * One glyph drawn from a pseudo-random stream.
 * @param next - the stream.
 * @returns `AVATAR_GRID ** 2` cells, mirrored around the centre column.
 */
function buildGlyph(next: () => number): boolean[] {
  const cells = new Array<boolean>(AVATAR_GRID * AVATAR_GRID).fill(false)
  for (let row = 0; row < AVATAR_GRID; row += 1) {
    for (let column = 0; column < HALF; column += 1) {
      if ((next() & 7) <= 2) continue
      cells[row * AVATAR_GRID + column] = true
      cells[row * AVATAR_GRID + (AVATAR_GRID - 1 - column)] = true
    }
  }
  return cells
}

/** Filled cells in one glyph. */
function countCells(cells: readonly boolean[]): number {
  return cells.filter(Boolean).length
}

/**
 * Force a glyph into the readable ink range without breaking its symmetry.
 *
 * The generator is random, so the bound is enforced rather than hoped for:
 * excess ink is cleared from the left edge inward (both mirrored cells at
 * once), and a hollow glyph gains cells on the centre column.
 * @param cells - the generated glyph, mutated in place.
 * @returns the same array, within the bounds.
 */
function clampGlyph(cells: boolean[]): boolean[] {
  let filled = countCells(cells)
  for (let index = 0; index < cells.length && filled > MAX_CELLS; index += 1) {
    if (!cells[index]) continue
    const row = Math.floor(index / AVATAR_GRID)
    const column = index % AVATAR_GRID
    const mirror = row * AVATAR_GRID + (AVATAR_GRID - 1 - column)
    cells[index] = false
    cells[mirror] = false
    filled = countCells(cells)
  }
  for (let row = 0; row < AVATAR_GRID && filled < MIN_CELLS; row += 1) {
    const index = row * AVATAR_GRID + 2
    if (cells[index]) continue
    cells[index] = true
    filled += 1
  }
  return cells
}

/** Props one avatar element may be given. */
export interface AvatarOptions {
  /** Rendered size in CSS pixels; 20 and 40 are exact pixel multiples of the grid. */
  readonly size: number
  /** Draw the selection ring. */
  readonly selected?: boolean
  /** The coordinator's larger variant. */
  readonly large?: boolean
}

/**
 * One avatar element.
 *
 * The rectangles are unit-sized in a 5×5 viewBox, so every cell lands on a whole
 * pixel at the rendered size and the glyph stays crisp.
 * @param name - board name to derive the glyph from.
 * @param options - size and selection.
 * @returns the SVG element.
 */
export function avatar(name: string, options: AvatarOptions): ReactElement {
  const shape = avatarShape(name)
  const rects: ReactElement[] = []
  for (let index = 0; index < shape.cells.length; index += 1) {
    if (!shape.cells[index]) continue
    const row = Math.floor(index / AVATAR_GRID)
    const column = index % AVATAR_GRID
    rects.push(h('rect', {
      key: `${String(row)}-${String(column)}`,
      x: column,
      y: row,
      width: 1,
      height: 1,
    }))
  }
  return h('svg', {
    className: 'sb-avatar',
    viewBox: `0 0 ${String(AVATAR_GRID)} ${String(AVATAR_GRID)}`,
    width: options.size,
    height: options.size,
    role: 'img',
    'aria-hidden': 'true',
    'data-avatar': name,
    'data-selected': options.selected === true ? 'true' : undefined,
    'data-large': options.large === true ? 'true' : undefined,
    style: { color: AVATAR_PALETTE[shape.color] },
    shapeRendering: 'crispEdges',
  }, ...rects)
}
