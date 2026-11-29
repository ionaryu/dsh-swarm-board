/**
 * The sidebar row's glyph: one coordinator joined to two members.
 * @module dsh-swarm-board/client/icon
 */

import { createElement, type ReactElement } from 'react'

/** Props the sidebar row passes to every panel icon. */
export interface SwarmIconProps {
  /** Square edge in pixels. */
  readonly size?: number
  /** Whether this panel is the selected main panel. */
  readonly active?: boolean
}

/**
 * Draw the swarm glyph in the current text color.
 * @param props - requested size; the row supplies it.
 * @returns the icon element.
 */
export function SwarmIcon(props: SwarmIconProps): ReactElement {
  const size = typeof props.size === 'number' && props.size > 0 ? props.size : 20
  return createElement(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: size,
      height: size,
      viewBox: '0 0 20 20',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.3,
      'stroke-linecap': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    createElement('path', { d: 'M6.1 5.9 8.9 14.1M13.9 5.9 11.1 14.1M6.4 5.2h7.2' }),
    createElement('circle', { cx: 5, cy: 5, r: 2.4 }),
    createElement('circle', { cx: 15, cy: 5, r: 2.4 }),
    createElement('circle', { cx: 10, cy: 15.2, r: 2.4 }),
  )
}
