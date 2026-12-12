// The Ring / Torus tool (#358): the limits the engine's `torus` command takes, and what the measurements box reads
// for it. "0.5" or "0.5, 0.1": the ring radius, then the tube radius; "48s" or "48, 16s": pieces around the ring (and
// around the tube); "270°", "270d" or "270deg": the sweep, for a partial ring (a handle, an arch).

import { parseLengths } from "./units";

/** The engine's limits (core/src/shapes.rs). */
export const TORUS_MIN_SEGMENTS = 3;
export const TORUS_MAX_SEGMENTS = 256;
export const TORUS_MAX_TUBE_SEGMENTS = 128;
export const TORUS_MIN_SWEEP = 1;
export const TORUS_FULL_SWEEP = 360;
/** How close to the ring's own radius the tube may get (so the hole never closes). */
export const TORUS_MAX_TUBE_FRACTION = 0.98;

export interface TorusTyped {
  /** the ring radius, then the tube radius, as typed */
  radii: number[];
  around?: number;
  tube?: number;
  sweep?: number;
}

const COUNTS = /^(\d+)\s*(?:[,x×]\s*(\d+)\s*)?s$/i;
const SWEEP = /^(\d+(?:\.\d+)?)\s*(?:°|deg|d)$/i;

/** Whole numbers kept between `min` and `max`. */
export const clampCount = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

/** A sweep kept between a sliver and a whole turn, in degrees. */
export const clampSweep = (deg: number) => Math.min(TORUS_FULL_SWEEP, Math.max(TORUS_MIN_SWEEP, deg));

/** What typed text asks for with the Torus tool (nothing set: not for this tool, so the caller reads it as lengths). */
export function parseTorusTyped(text: string, units: string): TorusTyped {
  const s = text.trim();
  const counts = COUNTS.exec(s);
  if (counts) {
    return { radii: [], around: clampCount(Number(counts[1]), TORUS_MIN_SEGMENTS, TORUS_MAX_SEGMENTS), tube: counts[2] ? clampCount(Number(counts[2]), TORUS_MIN_SEGMENTS, TORUS_MAX_TUBE_SEGMENTS) : undefined };
  }
  const sweep = SWEEP.exec(s);
  if (sweep) return { radii: [], sweep: clampSweep(Number(sweep[1])) };
  return { radii: parseLengths(s, units) };
}

/** The `torus` command for a ring drawn at `c` about `n`. */
export function torusCommand(op: { c: number[]; n: number[]; major: number; minor: number }, build: { torusAround: number; torusTube: number; torusSweep: number }) {
  return {
    cmd: "torus",
    center: op.c,
    normal: op.n,
    major: op.major,
    minor: op.minor,
    segments: clampCount(build.torusAround, TORUS_MIN_SEGMENTS, TORUS_MAX_SEGMENTS),
    tube_segments: clampCount(build.torusTube, TORUS_MIN_SEGMENTS, TORUS_MAX_TUBE_SEGMENTS),
    sweep: clampSweep(build.torusSweep),
  };
}

/** The tube may not reach the ring's own radius: kept under it (the engine refuses a tube as wide as the ring). */
export const limitTube = (major: number, minor: number) => Math.min(minor, major * TORUS_MAX_TUBE_FRACTION);
