// The Render dialog's settings past quality and sun, its Looks (light, sky, warmth, haze and the sun's height set
// together), and what a Blender render is sent for them.

/** Render settings past quality and sun (the dialog's "More settings"). */
export interface RenderSettings {
  size: string;
  width: number;
  height: number;
  ev: number;
  sun: number;
  sky: number;
  warmth: number;
  bounces: number;
  backdrop: "sky" | "color";
  backdropColor: string;
  ground: boolean;
  groundColor: string;
  denoise: boolean;
  /** mist in the distance, 0–1 (Blender renders only) */
  haze: number;
}
export const RENDER_DEFAULTS: RenderSettings = { size: "quality", width: 1920, height: 1080, ev: 0, sun: 2.4, sky: 1, warmth: 0, bounces: 6, backdrop: "sky", backdropColor: "#ffffff", ground: true, groundColor: "#94948c", denoise: true, haze: 0 };

/** A look: the light, sky, warmth, haze and the sun's height (`alt`, degrees) set together. */
export type LookSettings = Pick<RenderSettings, "ev" | "sun" | "sky" | "warmth" | "haze"> & { alt: number };
export const LOOKS: { id: string; label: string; set: LookSettings }[] = [
  { id: "clear", label: "render.look.clear", set: { ev: 0, sun: 2.4, sky: 1, warmth: 0, haze: 0, alt: 45 } },
  { id: "golden", label: "render.look.golden", set: { ev: 0.3, sun: 2.2, sky: 0.7, warmth: 0.75, haze: 0.2, alt: 8 } },
  { id: "overcast", label: "render.look.overcast", set: { ev: 0.4, sun: 0.3, sky: 2.2, warmth: -0.1, haze: 0.3, alt: 50 } },
  { id: "hazy", label: "render.look.hazy", set: { ev: 0.2, sun: 2.6, sky: 1.2, warmth: 0.25, haze: 0.5, alt: 30 } },
  { id: "blue", label: "render.look.blue", set: { ev: 0.8, sun: 0.15, sky: 0.6, warmth: -0.75, haze: 0.15, alt: 3 } },
];
const LOOK_KEYS = ["ev", "sun", "sky", "warmth", "haze"] as const;

/** the look these settings are ("" for none); `alt` counts only when the sun's height is in use (null: it isn't) */
export const lookOf = (adv: RenderSettings, alt: number | null) =>
  LOOKS.find(({ set }) => LOOK_KEYS.every((k) => Math.abs(adv[k] - set[k]) < 1e-6) && (alt == null || Math.abs(alt - set.alt) < 1e-6))?.id ?? "";

/**
 * Blender's sun and sky for the dialog's: the same at the defaults (the path tracer's sun 2.4 is Blender's 2, and its
 * sky 1 is Blender's physical sky at 0.15, which is far brighter), and in step when they move.
 */
const BLENDER_SUN_PER = 2.0 / 2.4;
const BLENDER_SKY_PER = 0.15;
export const blenderLook = (adv: RenderSettings) => ({ sun_strength: adv.sun * BLENDER_SUN_PER, sky_strength: adv.sky * BLENDER_SKY_PER, warmth: adv.warmth, haze: adv.haze });
