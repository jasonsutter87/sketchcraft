// Saving the view as a scene, the one way every button does it (the Views panel, the Previz strip, the render window and
// the right-click menu), and showing its tab afterwards. No React and no engine: the Vitest suite runs it with stand-ins.

import type { Reply } from "./engine";

/** how long a scene that was just saved stays marked in the scene tabs (as long as its message) */
export const SAVED_SCENE_MS = 3600;

export interface SceneSaver {
  /** the model's scenes now (read again after each question) */
  names: () => string[];
  /** the camera and what else a scene remembers (style, section, sun); null when there is no view */
  shot: () => Record<string, unknown> | null;
  ask: (title: string, value: string) => Promise<string | null>;
  confirm: (title: string, hint: string, ok: string) => Promise<boolean>;
  run: (cmd: Record<string, unknown>) => Promise<Reply>;
  tr: (id: string) => string;
  /** The scene was added to the model. Disk autosave may be deferred. */
  saved: (name: string) => void;
}

/** The name offered for a new scene: "Scene 3", or the next number no scene has. */
export function nextSceneName(names: string[], tr: SceneSaver["tr"]): string {
  const called = (n: number) => tr("wsstrip.sceneDefault").replace("{n}", () => String(n));
  let n = names.length + 1;
  while (names.includes(called(n))) n++;
  return called(n);
}

/**
 * Save the view as a scene: its name (asked for unless `typed` has one), a question before one is saved over, then the
 * camera and the look. `only`: a scene that shows just these (#229). Answers the name saved, or null: cancelled, refused,
 * or not written to the file. `run` has then said what went wrong, and nothing here may cover that message.
 */
export async function saveScene(io: SceneSaver, typed = "", only?: number[]): Promise<string | null> {
  const name = typed.trim() || (await io.ask(io.tr("wsstrip.nameScene"), nextSceneName(io.names(), io.tr)))?.trim();
  if (!name) return null;
  if (io.names().includes(name) && !(await io.confirm(name, io.tr("save.overwrite"), io.tr("menu.save")))) return null;
  const shot = io.shot();
  if (!shot) return null;
  const r = await io.run({ cmd: "save_view", name, ...shot, ...(only ? { only } : {}) });
  if (!r.ok || r.save_error) return null;
  io.saved(name);
  return name;
}

/** How far to scroll so that `from`..`to` is inside `start`..`end`: 0 when it is; the near edge wins when it can't fit. */
export function scrollNeeded(start: number, end: number, from: number, to: number): number {
  if (from < start || to - from > end - start) return from - start;
  return to > end ? to - end : 0;
}

/** Bring a scene's tab into sight by scrolling its bar, and only the bar (scrollIntoView would also push the model view). */
export function showSceneTab(tab: HTMLElement | null, still: boolean) {
  const bar = tab?.closest<HTMLElement>(".views");
  if (!tab || !bar) return;
  const b = bar.getBoundingClientRect();
  const r = tab.getBoundingClientRect();
  if (!r.width || !b.width) return; // the bar is put away (a phone's)
  const left = scrollNeeded(b.left, b.right, r.left, r.right);
  const top = scrollNeeded(b.top, b.bottom, r.top, r.bottom);
  if (left || top) bar.scrollBy({ left, top, behavior: still ? "auto" : "smooth" });
}
