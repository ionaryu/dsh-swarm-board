/**
 * Test stand-in for the browser half's `react` import.
 *
 * The published bundle never contains React: the client module table supplies
 * it through the factory's `require`. The unit tests register components but do
 * not render them, so this module only has to satisfy the import.
 * @module dsh-swarm-board/tests/react-stub
 */

/** Build a plain description of one element. */
export function createElement(type: unknown, props?: unknown, ...children: unknown[]): unknown {
  return { type, props, children }
}

/** Not used by the tests: rendering a panel is a browser-only concern. */
export function useState(): never {
  throw new Error('react stub: useState is not available in unit tests')
}

/** Not used by the tests. */
export function useEffect(): never {
  throw new Error('react stub: useEffect is not available in unit tests')
}

/** Not used by the tests. */
export function useMemo(): never {
  throw new Error('react stub: useMemo is not available in unit tests')
}
