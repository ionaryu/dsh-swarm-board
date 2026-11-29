/**
 * The slice of React this plugin's browser half uses.
 *
 * React is never bundled: the shell seeds it into the client module table and
 * the bundle's factory receives a `require` for it. This declaration keeps the
 * repository typecheck independent of an installed `@types/react`, and states
 * exactly which members the panel relies on.
 * @module dsh-swarm-board/client/react
 */
declare module 'react' {
  /** Opaque element handle; this plugin only builds and returns them. */
  export interface ReactElement {
    readonly type?: unknown
  }

  /** Build one element. Props and children are passed through untouched. */
  export function createElement(type: unknown, props?: unknown, ...children: unknown[]): ReactElement

  /** Local component state. */
  export function useState<S>(initial: S | (() => S)): [S, (next: S | ((previous: S) => S)) => void]

  /** Run an effect after render; the returned cleanup runs on unmount. */
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void

  /** Memoize one value between renders while `deps` are unchanged. */
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T
}
