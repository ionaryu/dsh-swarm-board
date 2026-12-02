/**
 * The panel's stylesheet injection.
 *
 * The shipped regression: only the panel's own sheet reached the document, so
 * the vendored graph rendered with no CSS at all. These tests run `ensureStyles`
 * against a fake document and read the text that was appended.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { dropStyles, ensureStyles, styleIds } from '../src/client/styles.ts'

/** One node appended to the fake head. */
interface FakeNode {
  id: string
  textContent: string
  remove(): void
}

/** A document just real enough for the injection path. */
function fakeDocument() {
  const nodes: FakeNode[] = []
  return {
    nodes,
    createElement(): FakeNode {
      const node: FakeNode = {
        id: '',
        textContent: '',
        remove(): void {
          const index = nodes.indexOf(node)
          if (index >= 0) nodes.splice(index, 1)
        },
      }
      return node
    },
    head: {
      append(node: FakeNode): void {
        nodes.push(node)
      },
    },
    getElementById(id: string): FakeNode | null {
      return nodes.find(node => node.id === id) ?? null
    },
  }
}

/** Install a fake document for one test. */
function installDocument(): ReturnType<typeof fakeDocument> {
  const doc = fakeDocument()
  ;(globalThis as { document?: unknown }).document = doc
  return doc
}

afterEach(() => {
  dropStyles()
  delete (globalThis as { document?: unknown }).document
})

describe('ensureStyles', () => {
  it('injects the vendored graph sheet, not only the panel sheet', () => {
    const doc = installDocument()
    ensureStyles()
    const ids = styleIds()
    expect(ids.length).toBe(2)
    expect(doc.nodes.map(node => node.id)).toEqual(ids)
    // The regression: a sheet carrying no `.sbx_` rule is the bug.
    const graphSheet = doc.nodes.find(node => node.id === ids[1])
    expect(graphSheet).toBeDefined()
    expect(graphSheet?.textContent).toContain('.sbx_node')
    expect(graphSheet?.textContent).toContain('.sbx_canvas')
    expect(graphSheet?.textContent).toContain('.sbx_cardTop')
    // The panel's own sheet is still there.
    expect(doc.nodes.some(node => node.textContent.includes('.sb-panel'))).toBe(true)
  })

  it('carries the rule that gives the vendored graph view a height', () => {
    const doc = installDocument()
    ensureStyles()
    const panel = doc.nodes.find(node => node.textContent.includes('.sb-hiveScroll'))
    expect(panel).toBeDefined()
    const sheet = panel?.textContent ?? ''
    // The wrapper is a flex column with a real height…
    expect(sheet).toMatch(/\.sb-hiveScroll \{[^}]*display: flex;/)
    expect(sheet).toMatch(/\.sb-hiveScroll \{[^}]*flex-direction: column;/)
    expect(sheet).toMatch(/\.sb-hiveScroll \{[^}]*height: min\(64vh, 520px\);/)
    // …and the vendored view fills it instead of computing height 0.
    expect(sheet).toMatch(/\.sb-hiveScroll \.sbx_graphView \{[^}]*flex: 1;/)
    expect(sheet).toMatch(/\.sb-hiveScroll \.sbx_graphView \{[^}]*min-height: 0;/)
    // The fix is stylesheet, not inline: no view is inline-styled.
    expect(sheet).not.toContain('.sbx_graphView { height')
  })

  it('keeps the fold footer inside the card', () => {
    const doc = installDocument()
    ensureStyles()
    const sheet = doc.nodes.find(node => node.textContent.includes('.sb-foldAction'))?.textContent ?? ''
    // The action takes the bar's free width instead of the 16px icon cell.
    expect(sheet).toMatch(/\.sbx_cardBar > \.sb-foldAction \{[^}]*flex: 1;/)
    expect(sheet).toMatch(/\.sbx_cardBar > \.sb-foldAction \{[^}]*min-width: 0;/)
    // The label clamps, and the chevron is pinned inside the bar's padding.
    expect(sheet).toMatch(/\.sb-foldLabel \{[^}]*text-overflow: ellipsis;/)
    expect(sheet).toMatch(/\.sb-foldChevron \{[^}]*margin-left: auto;/)
    expect(sheet).toMatch(/\.sbx_cardBar > \* \{[^}]*min-width: 0;/)
  })

  it('paints the states the vendored graph only marks', () => {
    const doc = installDocument()
    ensureStyles()
    const sheet = doc.nodes.find(node => node.textContent.includes('.sbx_node'))?.textContent ?? ''
    // The selected card is ringed, never faded like a settled one.
    expect(sheet).toMatch(/\.sb-hiveScroll \.sbx_node\[data-selected='true'\] \{[^}]*box-shadow:/)
    expect(sheet).not.toMatch(/data-selected='true'\] \{[^}]*opacity:/)
    // Hover dimming, the newest and failed edges, and the state dot's tones have
    // rules at all: the vendored sheet marks each of them and paints nothing.
    expect(sheet).toMatch(/\.sbx_edges g\[data-dim='true'\]/)
    expect(sheet).toMatch(/\.sbx_edge\[data-newest='true'\]/)
    expect(sheet).toMatch(/\.sbx_edge\[data-error='true'\]/)
    expect(sheet).toMatch(/\.sbx_barDot\[data-tone='running'\]/)
  })

  it('keeps one .sb-card rule, so the overview cards stay in the flow', () => {
    const doc = installDocument()
    ensureStyles()
    const sheet = doc.nodes.find(node => node.textContent.includes('.sb-panel'))?.textContent ?? ''
    // A second `.sb-card` block left over from the old hive canvas used to
    // override the base rule with `position: absolute`, stacking every card.
    const rules = sheet.match(/\.sb-card \{[^}]*\}/g) ?? []
    expect(rules).toHaveLength(1)
    expect(rules[0]).not.toContain('position: absolute')
  })

  it('is idempotent, so a reload cannot duplicate the sheets', () => {
    const doc = installDocument()
    ensureStyles()
    ensureStyles()
    expect(doc.nodes).toHaveLength(2)
  })

  it('removes every sheet it owns', () => {
    const doc = installDocument()
    ensureStyles()
    dropStyles()
    expect(doc.nodes).toHaveLength(0)
    expect(styleIds()).toHaveLength(2)
  })

  it('does nothing outside a browser', () => {
    delete (globalThis as { document?: unknown }).document
    expect(() => { ensureStyles() }).not.toThrow()
    expect(() => { dropStyles() }).not.toThrow()
  })
})
