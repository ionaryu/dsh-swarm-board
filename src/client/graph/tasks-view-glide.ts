/**
 * The canvas VIEW transforms: where the auto-fit puts the frame, and how the
 * frame travels when that answer changes.
 *
 * Derived from dsh-better-sidebar (MIT) — https://github.com/omdsh-dev/DSH-better-sidebar
 * Copyright (c) 2026 dsh-external. See `licenses/dsh-better-sidebar.LICENSE`.
 *
 * @module dsh-swarm-board/client/graph/tasks-view-glide
 */
/** One canvas transform: translation in px plus the scale. */
export interface ViewTransform {
  x: number
  y: number
  k: number
}

/** How long the frame takes to glide to a new auto-fit (ms). */
export const GLIDE_MS = 220

/** The inputs of the auto-fit (all px, pre-scale). */
export interface FitInput {
  /** The canvas viewport. */
  containerW: number
  containerH: number
  /** The layout's extent, padding included. */
  layoutW: number
  layoutH: number
  /** The layout's own padding (breathing room, not content). */
  pad: number
  /** The smallest content box the fit will measure (one card). */
  minContentW: number
  minContentH: number
  /** Breathing room the fit leaves around the content, per axis. */
  margin: number
  /** The readability floor and the ballooning cap. */
  minScale: number
  maxScale: number
}

/**
 * The transform that fits and centres the content, or undefined when the
 * container has no size yet (the sidebar mounts hidden at zero size, so a fit
 * before its first measure must do nothing rather than divide by zero).
 */
export function fitTransform(input: FitInput): ViewTransform | undefined {
  const { containerW, containerH } = input
  if (containerW === 0 || containerH === 0) return undefined
  const contentW = Math.max(input.minContentW, input.layoutW - input.pad * 2)
  const contentH = Math.max(input.minContentH, input.layoutH - input.pad * 2)
  const k = Math.max(
    input.minScale,
    Math.min(
      (containerW - input.margin * 2) / contentW,
      (containerH - input.margin * 2) / contentH,
      input.maxScale,
    ),
  )
  return {
    x: (containerW - contentW * k) / 2 - input.pad * k,
    y: Math.max(input.margin / 2, (containerH - contentH * k) / 2) - input.pad * k,
    k,
  }
}

/**
 * One frame of a glide between two transforms.
 *
 * @param from - where the frame is.
 * @param to - where it is going.
 * @param progress - 0…1, already eased by the caller.
 */
export function lerpTransform(from: ViewTransform, to: ViewTransform, progress: number): ViewTransform {
  const mix = (a: number, b: number): number => a + (b - a) * progress
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), k: mix(from.k, to.k) }
}
