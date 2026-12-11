// "Follow system": wear a light or dark built-in skin to match the operating system's appearance, live.
// The OS setting is read with the standard prefers-color-scheme media query, which WebKit (macOS, Linux),
// WebView2 (Windows), Android WebView and every browser keep up to date, so one path serves them all.

/** the skins "Follow system" wears: the default light skin, and the standard dark one */
export const SYSTEM_LIGHT_SKIN = "classic";
export const SYSTEM_DARK_SKIN = "midnight";

export const MODE_KEY = "sketchcraft.skinMode";
const SKIN_KEY = "sketchcraft.skin";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** the skin id that "Follow system" wears for this OS appearance */
export const systemSkinId = (dark: boolean): string => (dark ? SYSTEM_DARK_SKIN : SYSTEM_LIGHT_SKIN);

/**
 * Does this install follow the system? A saved choice wins; with none, someone who already picked a
 * skin keeps it (manual) and a brand-new install (nothing saved) follows the system.
 */
export function followsSystem(savedMode: string | null, savedSkin: string | null): boolean {
  if (savedMode === "system") return true;
  if (savedMode === "manual") return false;
  return savedSkin === null;
}

/** read the saved choice (storage reads are passed in so this stays testable) */
export const loadFollow = (get: (key: string) => string | null): boolean => followsSystem(get(MODE_KEY), get(SKIN_KEY));

/** is the OS in dark mode right now? (light where it can't tell) */
export function systemIsDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.(DARK_QUERY).matches;
}

/** call `on` whenever the OS switches between light and dark; returns the stop function */
export function watchSystemDark(on: (dark: boolean) => void): () => void {
  const m = typeof window !== "undefined" ? window.matchMedia?.(DARK_QUERY) : undefined;
  if (!m) return () => {};
  const handler = (e: MediaQueryListEvent) => on(e.matches);
  m.addEventListener("change", handler);
  return () => m.removeEventListener("change", handler);
}
