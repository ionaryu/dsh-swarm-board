/**
 * The vendored stylesheet: generated from the staged CSS modules, it must carry
 * every class the vendored components reference.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CSS, styles } from '../src/client/graph/styles.ts'

/** The vendored component sources, relative to this spec. */
const SOURCES = [
  new URL('../src/client/graph/TasksGraph.tsx', import.meta.url),
  new URL('../src/client/graph/tasks-card.tsx', import.meta.url),
]

/** Every `styles.<key>` reference in one source file. */
function referencedKeys(text: string): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  // A module path ('./styles.ts') is not a class read.
  return [...code.matchAll(/(?<![./\w])styles\.([A-Za-z0-9_]+)/g)].map(match => match[1]!)
}

describe('vendored stylesheet', () => {
  it('carries every class the vendored code references', () => {
    for (const source of SOURCES) {
      const text = readFileSync(source, 'utf8')
      for (const key of referencedKeys(text)) {
        expect(styles[key], `${source.pathname} reads styles.${key}`).toBeDefined()
      }
    }
  })

  it('prefixes every class so nothing collides with the panel sheet', () => {
    for (const value of Object.values(styles)) expect(value.startsWith('sbx_')).toBe(true)
    // The sheet defines exactly the classes the map names.
    for (const value of Object.values(styles)) expect(CSS.includes(`.${value}`)).toBe(true)
  })

  it('keeps the theme tokens and the media queries of the reference', () => {
    expect(CSS).toContain('var(--dsw-alias-')
    expect(CSS).toMatch(/@media/)
    // No literal palette escaped the transform.
    expect(CSS.match(/#[0-9a-fA-F]{6}\b/g)).toBeNull()
  })

  it('prefixes the classes inside a media query too', () => {
    // A comment directly above `@media` used to hide the at-rule from the
    // transformer, so the reduced-motion overrides inside it kept the
    // reference's unprefixed class names and matched nothing.
    const media = CSS.slice(CSS.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(media).toContain(".sbx_cardBar[data-running='true']")
    expect(media).toContain('.sbx_node')
    expect(media).not.toContain('\n.cardBar')
    expect(media).not.toContain('\n.node {')
  })
})
