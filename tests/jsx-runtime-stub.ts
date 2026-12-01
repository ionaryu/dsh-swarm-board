/**
 * Test stand-in for the automatic JSX runtime.
 *
 * The browser half compiles its TSX to `react/jsx-runtime`, which the page's
 * module table supplies. Unit tests never render a component to the DOM, so this
 * module only has to describe one element, exactly like the `react` stand-in.
 * @module dsh-swarm-board/tests/jsx-runtime-stub
 */
import { createElement } from './react-stub.ts'

/**
 * Build one element from the automatic runtime's compiled call.
 * @param type - the element type.
 * @param props - its props, children included.
 * @returns the element description.
 */
export function jsx(type: unknown, props?: Record<string, unknown>): unknown {
  const { children, ...rest } = props ?? {}
  return createElement(type, rest, ...(children === undefined ? [] : Array.isArray(children) ? children : [children]))
}

/** The plural form; identical here. */
export const jsxs = jsx

/** The development build's entry point. */
export const jsxDEV = jsx

/** The fragment marker. */
export const Fragment = 'Fragment'
