// Icon sets, a choice of their own beside the theme (#972): what the theme brings, SketchCraft's own line icons, the
// Classic Color ones, or a pack read from a .zip of images named after the tools (#973). Packs are kept with the
// app's other settings, so they are there before the first frame; a pack of 50 icons is about 70 KB.

import { CLASSIC_ICONS } from "./classicicons";
import { iconOk, readIcons, store, type Skin } from "./skins";

type Icons = Record<string, string>;
export interface IconPack {
  id: string;
  name: string;
  /** the icons for light themes, and for dark ones. A pack with only one of the two wears it on both */
  light?: Icons;
  dark?: Icons;
}
/** "theme": what the theme comes with; "line": SketchCraft's own; "classic": Classic Color; "pack:<id>": a loaded pack */
export type IconChoice = "theme" | "line" | "classic" | `pack:${string}`;

const CHOICE = "sketchcraft.icons";
const PACKS = "sketchcraft.iconPacks";

// what a zip may hold (it came from anywhere). The sizes it states can be lies, so what comes out is counted as it is
// unpacked, a little at a time, and it stops at the limit: a few KB can unpack to hundreds of MB
const MAX_ZIP = 4 * 1024 * 1024;
const MAX_ENTRIES = 1000;
const MAX_ICON = 256 * 1024;
const MAX_UNPACKED = 16 * 1024 * 1024;
/** how much of the zip is read at a time: at most about 1,000 times this comes out before it is counted */
const STEP = 1024;
/** all the packs together, as they are stored: the settings store holds 5 MB for everything, which is 2.5 million characters where one takes two bytes */
const MAX_STORED = 600_000;
const TYPES: Record<string, string> = { svg: "svg+xml", png: "png", jpg: "jpeg", jpeg: "jpeg", webp: "webp" };

/** The icons to wear: undefined is SketchCraft's own. */
export function iconsFor(choice: IconChoice, packs: IconPack[], skin: Skin): Icons | undefined {
  if (choice === "line") return undefined;
  if (choice === "classic") return CLASSIC_ICONS;
  const pack = packs.find((p) => choice === `pack:${p.id}`);
  if (!pack) return skin.icons;
  return packIcons(pack, skin.dark);
}
export const packIcons = (p: IconPack, dark: boolean): Icons => (dark ? (p.dark ?? p.light) : (p.light ?? p.dark)) ?? {};
export const packSize = (p: IconPack) => new Set([...Object.keys(p.light ?? {}), ...Object.keys(p.dark ?? {})]).size;

export class PackError extends Error {
  constructor(readonly why: "zip" | "none") {
    super(why);
  }
}

const base64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Which tool a file in the zip is for, and which themes: a folder called "dark" or "light" says; else it is for both. */
function place(path: string, tools: readonly string[]): { tool: string; type: string; side: "dark" | "light" | "any" } | null {
  const parts = path.toLowerCase().split(/[\\/]/);
  const m = /^([a-z0-9_]+)\.([a-z]+)$/.exec(parts.pop() ?? "");
  // (macOS puts a second copy of every name in __MACOSX)
  if (!m || !Object.hasOwn(TYPES, m[2]) || !tools.includes(m[1]) || parts.includes("__macosx")) return null;
  return { tool: m[1], type: TYPES[m[2]], side: parts.includes("dark") ? "dark" : parts.includes("light") ? "light" : "any" };
}

/** Read a pack from a zip. Throws a `PackError` when it can't be read, or has no icon for any tool. */
export async function readIconZip(bytes: Uint8Array, fileName: string, tools: readonly string[]): Promise<IconPack> {
  if (bytes.length > MAX_ZIP) throw new PackError("zip");
  // (a zip starts with a file's header; anything else is not one)
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new PackError("zip");
  const { Unzip, UnzipInflate } = await import("three/examples/jsm/libs/fflate.module.js");
  const files = new Map<string, Uint8Array>();
  let seen = 0;
  let total = 0;
  try {
    const zip = new Unzip((f) => {
      if (++seen > MAX_ENTRIES) throw new PackError("zip");
      if (!place(f.name, tools)) return; // never started, so never unpacked
      const parts: Uint8Array[] = [];
      let size = 0;
      f.ondata = (err, data, last) => {
        if (err) throw err;
        size += data.length;
        total += data.length;
        if (total > MAX_UNPACKED) throw new PackError("zip");
        if (size > MAX_ICON) return void (parts.length = 0);
        parts.push(data.slice());
        if (!last) return;
        const all = new Uint8Array(size);
        let at = 0;
        for (const p of parts) (all.set(p, at), (at += p.length));
        files.set(f.name, all);
      };
      f.start();
    });
    zip.register(UnzipInflate);
    for (let at = 0; at < bytes.length; at += STEP) zip.push(bytes.subarray(at, at + STEP), at + STEP >= bytes.length);
  } catch {
    throw new PackError("zip");
  }
  const sets: Record<"dark" | "light" | "any", Icons> = { dark: {}, light: {}, any: {} };
  for (const [path, data] of files) {
    const p = place(path, tools)!;
    const url = `data:image/${p.type};base64,${base64(data)}`;
    if (iconOk(url)) sets[p.side][p.tool] = url;
  }
  const side = (own: Icons) => {
    const all = { ...sets.any, ...own };
    return Object.keys(all).length ? all : undefined;
  };
  const [light, dark] = [side(sets.light), side(sets.dark)];
  if (!light && !dark) throw new PackError("none");
  const name = fileName.replace(/\.zip$/i, "").replace(/ \(\d+\)$/, "").replace(/[-_]+/g, " ").trim().slice(0, 40) || "Icons";
  return { id: name.toLowerCase(), name, ...(light ? { light } : {}), ...(dark ? { dark } : {}) };
}

export function loadIconPacks(): IconPack[] {
  let raw: unknown;
  try {
    raw = JSON.parse(store.get(PACKS) ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r: Partial<IconPack> | null) => {
    if (!r || typeof r.id !== "string" || typeof r.name !== "string") return [];
    const [light, dark] = [readIcons(r.light), readIcons(r.dark)];
    return light || dark ? [{ id: r.id, name: r.name.slice(0, 40), light, dark }] : [];
  });
}

/** Remember the packs. False when there is no room for them (nothing is changed then). */
export function saveIconPacks(packs: IconPack[]): boolean {
  const text = JSON.stringify(packs);
  if (text.length > MAX_STORED) return false;
  store.set(PACKS, text);
  return store.get(PACKS) === text;
}

export function loadIconChoice(packs: IconPack[]): IconChoice {
  const v = store.get(CHOICE);
  return v === "line" || v === "classic" || packs.some((p) => v === `pack:${p.id}`) ? (v as IconChoice) : "theme";
}
export const saveIconChoice = (c: IconChoice) => store.set(CHOICE, c);
