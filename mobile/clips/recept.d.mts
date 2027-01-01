import type { ClipSpec } from '../../src/schema.ts'

/** `langd` seconds long; `ruta` is the square of the picture shown: left, top and side, in widths. */
export type Clip = {
  langd: number
  ruta: [number, number, number]
  draw(ctx: OffscreenCanvasRenderingContext2D, t: number, w: number, h: number): void
}
export const SIDE: string
export const SCENER: string[]
export function sideLook(name: string | undefined): string | null
/** A step's clips: one, several after each other, or none. */
export type StepClips = ClipSpec | readonly ClipSpec[] | null
export function buildClips(specs: readonly StepClips[], side: string | null): (Clip | null)[]
/** The looks a scene can show; null when it is about nothing in particular. */
export function looksFor(scene: string): string[] | null
export function needsNoFood(scene: string): boolean
/** What is wrong with a clip chosen for an ordinary step; null when it can be shown. */
export function clipProblem(spec: ClipSpec, side?: string): string | null
export function clipProblems(specs: readonly (ClipSpec | null)[], side?: string): string[]
