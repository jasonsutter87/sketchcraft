// Interface size on phones (#619 follow-up): the Android app's menus and panels are sized for a finger, which on a
// phone leaves little room to model in. A smaller size lays the page out wider and shows it scaled down, the way
// a browser zooms out, so every control keeps working where it is drawn. Kept per person; computers don't offer it
// (their windows resize instead). The Android WebView honours this because MainActivity turns on its wide viewport.

/** the sizes offered, as the page's scale: 1 is as designed */
export const UI_SIZES = [1, 0.85, 0.75, 0.65] as const;
export type UiSize = (typeof UI_SIZES)[number];
const KEY = "sketchcraft.uiSize";
/** the page's viewport as index.html has it */
export const DESIGNED_VIEWPORT = "width=device-width, initial-scale=1.0, viewport-fit=cover";

/** a stored value as one of the sizes; anything else is the designed size */
export function cleanUiSize(v: unknown): UiSize {
  const n = Number(v);
  return UI_SIZES.find((s) => s === n) ?? 1;
}

export function loadUiSize(): UiSize {
  try {
    return cleanUiSize(localStorage.getItem(KEY));
  } catch {
    return 1;
  }
}

/** the viewport for a size: wider by 1/size and shown at that scale, held there so a pinch doesn't undo it */
export function viewportFor(size: UiSize): string {
  if (size === 1) return DESIGNED_VIEWPORT;
  return `width=device-width, initial-scale=${size}, minimum-scale=${size}, maximum-scale=${size}, viewport-fit=cover`;
}

export function applyUiSize(size: UiSize) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (meta) meta.content = viewportFor(size);
}

export function saveUiSize(size: UiSize) {
  try {
    localStorage.setItem(KEY, String(size));
  } catch {
    // private mode: it still applies for now
  }
  applyUiSize(size);
}
