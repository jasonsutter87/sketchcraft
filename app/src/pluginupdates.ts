// Plugin updates (#590): once a day (and from Manage plugins › Check for updates) the engine looks at the plugin library
// (plugin_library: only trysketchcraft.com, size and SHA-256 checked on install) and the plugins that came from it and
// have a newer version are offered an update, or updated by themselves when the person turned that on and the update
// adds no web addresses. A failed check says nothing: plugins work offline and never need an account. /try skips it all.
import { inWasm } from "./engine";
import { PLUGINS_UI } from "./pluginsui";
import { installEntry, loadLibrary, type InstallSteps, type LibEntry, type Library } from "./pluginlibrary";

const CHECK_KEY = "sketchcraft.plugins.checkUpdates";
const AUTO_KEY = "sketchcraft.plugins.autoUpdate";
const LAST_KEY = "sketchcraft.plugins.lastCheck";
const DAY_MS = 24 * 60 * 60 * 1000;
export const FIRST_CHECK_MS = 12_000;

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode and the like: the setting just doesn't stick */
  }
};

/** The daily check is on unless the person turned it off (and never in the browser version). */
/** Off in the browser build, and where plugin screens are hidden (Android). */
export const checkEnabled = (): boolean => PLUGINS_UI && !inWasm && read(CHECK_KEY) !== "off";
export const setCheckEnabled = (on: boolean) => write(CHECK_KEY, on ? "on" : "off");
/** Updating by itself is off unless the person turned it on. */
export const autoEnabled = (): boolean => read(AUTO_KEY) === "on";
export const setAutoEnabled = (on: boolean) => write(AUTO_KEY, on ? "on" : "off");

/** At most one automatic check a day. */
export function checkDue(now = Date.now()): boolean {
  const last = Number(read(LAST_KEY));
  return !Number.isFinite(last) || last <= 0 || now - last >= DAY_MS || last > now;
}
export const markChecked = (now = Date.now()) => write(LAST_KEY, String(now));

/** The plugins that came from the library and have a newer version this app can run. */
export const updatesIn = (lib: Library | null): LibEntry[] => (lib?.plugins ?? []).filter((e) => e.update && e.fromLibrary && e.fits);
/** Those the library has a newer version of that this app is too old for. */
export const tooNewIn = (lib: Library | null): LibEntry[] => (lib?.plugins ?? []).filter((e) => e.update && e.fromLibrary && !e.fits);
/** An update that adds no web addresses may go in without asking, once the person turned that on. */
export const mayAutoUpdate = (e: LibEntry): boolean => e.newHosts.length === 0;

export interface Checked {
  lib: Library;
  /** the library couldn't be reached (the copy from last time was used, or none) */
  failed: boolean;
}

/** Look at the library now. Null in the browser version. */
export async function checkNow(): Promise<Checked | null> {
  if (inWasm) return null;
  const lib = await loadLibrary();
  const failed = lib.offline;
  if (!failed) markChecked();
  return { lib, failed };
}

export interface DailyResult {
  /** updates left for the person to start */
  waiting: LibEntry[];
  /** updates installed by themselves */
  done: number;
}

/** The automatic check: when it is on and due, look, and update by themselves what may be. Silent when it fails. */
export async function dailyCheck(steps: InstallSteps, now = Date.now()): Promise<DailyResult | null> {
  if (!checkEnabled() || !checkDue(now)) return null;
  const r = await checkNow().catch(() => null);
  if (!r || r.failed) return null;
  const found = updatesIn(r.lib);
  if (!autoEnabled()) return { waiting: found, done: 0 };
  let done = 0;
  const waiting: LibEntry[] = [];
  for (const e of found) {
    if (mayAutoUpdate(e) && (await installEntry(e, steps, { auto: true }))) done += 1;
    else waiting.push(e);
  }
  return { waiting, done };
}
