// The Tags panel's order (#558) and the preset colours for a tag. Pure, so the order can be tested without a panel.

export type TagSort = "created" | "name" | "color" | "visible";
export const TAG_SORTS: readonly TagSort[] = ["created", "name", "color", "visible"];
export const DEFAULT_TAG_SORT: TagSort = "created";

/** Colours offered on a tag's row before the full picker, as red, green, blue from 0 to 1. */
export const TAG_PRESETS: readonly (readonly [number, number, number])[] = [
  [0.9, 0.3, 0.3],
  [0.95, 0.6, 0.25],
  [0.95, 0.85, 0.3],
  [0.45, 0.75, 0.4],
  [0.3, 0.7, 0.75],
  [0.35, 0.5, 0.9],
  [0.6, 0.4, 0.85],
  [0.85, 0.45, 0.7],
  [0.6, 0.6, 0.6],
];

export interface TagSortInput {
  /** the tags in the order they were first seen (oldest first) */
  created: readonly string[];
  /** red, green, blue from 0 to 1 */
  color: (tag: string) => readonly number[];
  visible: (tag: string) => boolean;
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Hue (0 to 1) of a colour; greys, which have none, come last. */
export function hueOf([r, g, b]: readonly number[]): number {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d < 1e-6) return 2;
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h / 6;
}

/** The tags in the order the person asked for; hidden ones go to the bottom when sorting by visibility. */
export function sortTags(tags: readonly string[], mode: TagSort, input: TagSortInput): string[] {
  const seen = new Map(input.created.map((t, i) => [t, i]));
  const order = (t: string) => seen.get(t) ?? Infinity;
  const out = [...tags];
  switch (mode) {
    case "name":
      return out.sort(byName);
    case "color":
      return out.sort((a, b) => hueOf(input.color(a)) - hueOf(input.color(b)) || byName(a, b));
    case "visible":
      return out.sort((a, b) => Number(input.visible(b)) - Number(input.visible(a)) || byName(a, b));
    default:
      return out.sort((a, b) => order(a) - order(b) || byName(a, b));
  }
}

/** The tags seen so far, in the order they first appeared, with any new ones added at the end (in name order). */
export function rememberTags(seen: readonly string[], now: readonly string[]): string[] {
  const have = new Set(seen);
  const fresh = now.filter((t) => !have.has(t)).sort(byName);
  const here = new Set(now);
  return [...seen.filter((t) => here.has(t)), ...fresh];
}

const SORT_KEY = "sketchcraft.tagSort";

/** The order the person chose last time (the default when none, or something this build doesn't know). */
export function loadTagSort(): TagSort {
  try {
    const v = localStorage.getItem(SORT_KEY);
    return TAG_SORTS.find((s) => s === v) ?? DEFAULT_TAG_SORT;
  } catch {
    return DEFAULT_TAG_SORT;
  }
}

export function saveTagSort(sort: TagSort): void {
  try {
    localStorage.setItem(SORT_KEY, sort);
  } catch {
    // private mode: the order lasts until the page closes
  }
}

const STYLES_KEY = "sketchcraft.tagStyles";
const STYLES_OPEN = "open";

/** Whether each tag shows its line weight, dashes and cut fill under its row (folded away until asked for). */
export function loadTagStyles(): boolean {
  try {
    return localStorage.getItem(STYLES_KEY) === STYLES_OPEN;
  } catch {
    return false;
  }
}

export function saveTagStyles(open: boolean): void {
  try {
    if (open) localStorage.setItem(STYLES_KEY, STYLES_OPEN);
    else localStorage.removeItem(STYLES_KEY);
  } catch {
    // private mode: it lasts until the page closes
  }
}
