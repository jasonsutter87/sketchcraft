// The standard views (Iso, Top, Front, ...): the way the camera looks from, as a direction out of the model toward the eye.
// The 3D view, its four-view panes and the exported web page all start from these.
import type { Vec3 } from "../engine";

export type StandardView = "iso" | "top" | "front" | "right" | "back" | "left";

/** Top is a hair off straight down, so "up" on screen stays +y */
export const VIEW_DIRECTIONS: Record<StandardView, Vec3> = { iso: [1, -1.35, 0.95], top: [0, -0.001, 1], front: [0, -1, 0], back: [0, 1, 0], right: [1, 0, 0], left: [-1, 0, 0] };

/** Every view but Iso looks straight along an axis, which only reads true in parallel projection (#232). */
export const isAxisView = (name: StandardView) => name !== "iso";
