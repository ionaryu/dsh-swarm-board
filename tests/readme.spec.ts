/**
 * The three READMEs are one document in three languages.
 *
 * English is the source, and it is the only one npm renders. The other two are
 * full translations, so a section added, removed or reordered in one of them is
 * drift: the translated reader gets a document that no longer says what the
 * English one says. These tests pin the parts that can be checked without
 * understanding either language — the shape, the anchors, the code blocks and
 * the language selector — and leave the prose to review.
 *
 * Code fences are compared byte for byte on purpose: an install line or a
 * config key that differs between languages is a documentation bug that a
 * reader would follow.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** The English source, then the translations. */
const SOURCE = 'README.md'
const TRANSLATIONS = ['README.zh-CN.md', 'README.ko.md'] as const
const ALL = [SOURCE, ...TRANSLATIONS] as const

/** The three language targets the selector must offer. */
const LANGUAGE_URLS = [
  'https://github.com/ionaryu/dsh-swarm-board/blob/main/README.md',
  'https://github.com/ionaryu/dsh-swarm-board/blob/main/README.zh-CN.md',
  'https://github.com/ionaryu/dsh-swarm-board/blob/main/README.ko.md',
] as const

/**
 * Read one README as lines, with the line ending normalised.
 * @param name - file name at the repository root.
 * @returns the lines, without a trailing empty line.
 */
function read(name: string): string[] {
  const lines = readFileSync(new URL(`../${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines
}

/**
 * Classify one line by the structure it carries, ignoring its language.
 * @param line - one source line.
 * @returns a kind string that is equal across languages for equal structure.
 */
function kindOf(line: string): string {
  const trimmed = line.trim()
  if (trimmed === '') return 'blank'
  const heading = /^(#{1,6})\s/.exec(trimmed)
  if (heading !== null) return `heading:${heading[1]?.length ?? 0}`
  if (trimmed.startsWith('```')) return 'fence'
  if (trimmed.startsWith('|')) return `table:${(trimmed.match(/\|/g) ?? []).length}`
  if (/^<a id="[^"]+"><\/a>$/.test(trimmed)) return `anchor:${trimmed}`
  if (/^-{3,}$/.test(trimmed)) return 'rule'
  if (/^[-*]\s/.test(trimmed)) return 'bullet'
  if (/^\s+\S/.test(line)) return 'indented'
  return 'paragraph'
}

/**
 * The lines between fences, fence markers included.
 * @param lines - one README's lines.
 * @returns every fenced block, each as its own array of lines.
 */
function fences(lines: readonly string[]): string[][] {
  const blocks: string[][] = []
  let open: string[] | undefined
  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (open === undefined) open = [line]
      else {
        open.push(line)
        blocks.push(open)
        open = undefined
      }
      continue
    }
    open?.push(line)
  }
  return blocks
}

/**
 * The explicit anchors a README declares.
 * @param lines - one README's lines.
 * @returns the anchor ids, in document order.
 */
function anchors(lines: readonly string[]): string[] {
  return lines
    .map(line => /^<a id="([^"]+)"><\/a>$/.exec(line.trim())?.[1])
    .filter((id): id is string => id !== undefined)
}

/**
 * The in-document links a README uses.
 * @param lines - one README's lines.
 * @returns every `#fragment` target, in document order.
 */
function fragmentLinks(lines: readonly string[]): string[] {
  return lines.flatMap(line => [...line.matchAll(/\]\(#([^)]+)\)/g)].map(match => match[1] as string))
}

describe('the three READMEs', () => {
  it('are the same document in three languages', () => {
    const reference = read(SOURCE).map(kindOf)
    for (const name of TRANSLATIONS) {
      const lines = read(name)
      expect(lines.length, `${name} has a different line count`).toBe(reference.length)
      const mismatch = reference.findIndex((kind, index) => kind !== kindOf(lines[index] ?? ''))
      expect(mismatch, mismatch === -1 ? '' : `${name} first differs at line ${String(mismatch + 1)}: `
        + `expected ${reference[mismatch] ?? ''}, got ${kindOf(lines[mismatch] ?? '')}`).toBe(-1)
    }
  })

  it('keep every fenced block byte-identical', () => {
    const reference = fences(read(SOURCE))
    expect(reference.length).toBeGreaterThan(0)
    for (const name of TRANSLATIONS) {
      const blocks = fences(read(name))
      expect(blocks.length, `${name} has a different number of code blocks`).toBe(reference.length)
      blocks.forEach((block, index) => {
        expect(block, `${name} code block ${String(index + 1)} differs`).toEqual(reference[index])
      })
    }
  })

  it('declare the same anchors in the same order', () => {
    const reference = anchors(read(SOURCE))
    expect(reference.length).toBeGreaterThan(0)
    for (const name of TRANSLATIONS) {
      expect(anchors(read(name)), `${name} anchors`).toEqual(reference)
    }
  })

  it('resolve every in-document link', () => {
    for (const name of ALL) {
      const lines = read(name)
      const declared = new Set(anchors(lines))
      const unresolved = fragmentLinks(lines).filter(target => !declared.has(target))
      expect(unresolved, `${name} links to anchors it does not declare`).toEqual([])
    }
  })

  it('offer the same three languages at the top', () => {
    // Each file links to the other two and bolds its own name: the current
    // language is a label, not a link that reloads the same page.
    const expected: ReadonlyArray<{ readonly name: string; readonly own: string; readonly others: readonly string[] }> = [
      { name: SOURCE, own: 'English', others: [LANGUAGE_URLS[1], LANGUAGE_URLS[2]] },
      { name: TRANSLATIONS[0], own: '简体中文', others: [LANGUAGE_URLS[0], LANGUAGE_URLS[2]] },
      { name: TRANSLATIONS[1], own: '한국어', others: [LANGUAGE_URLS[0], LANGUAGE_URLS[1]] },
    ]
    for (const { name, own, others } of expected) {
      const header = read(name)[2] ?? ''
      for (const url of others) expect(header, `${name} header`).toContain(url)
      expect(header, `${name} names its own language`).toContain(`**${own}**`)
      // Exactly one language is bold, so the header cannot claim two.
      expect(header.match(/\*\*[^*]+\*\*/g)?.length, `${name} bolds one language`).toBe(1)
    }
  })

  it('open with the same title and a summary section', () => {
    for (const name of ALL) {
      const lines = read(name)
      expect(lines[0], `${name} title`).toBe('# dsh-swarm-board')
      expect(lines[1], `${name} blank after title`).toBe('')
      expect(kindOf(lines[3] ?? ''), `${name} blank before the summary`).toBe('blank')
      expect(kindOf(lines[4] ?? ''), `${name} summary heading`).toBe('heading:2')
    }
  })
})
