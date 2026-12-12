// Where the menus live on a Mac (#655): in the system menu bar, as every Mac app has it. A person who would rather
// have them in the window as well (the way the app looked before) turns this on in Settings. Kept per person, like the
// selection look. It only means something in the desktop app on a Mac; everywhere else the menus are in the window.

import { useSyncExternalStore } from "react";

const KEY = "sketchcraft.inWindowMenus";
const EVENT = "sketchcraft:in-window-menus";

export function loadInWindowMenus(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function saveInWindowMenus(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // private mode: it still applies for now
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
}

/** called whenever the choice changes; returns the unsubscribe */
export function onInWindowMenus(f: (on: boolean) => void): () => void {
  const h = (e: Event) => f((e as CustomEvent<boolean>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

/** the choice, live */
export function useInWindowMenus(): boolean {
  return useSyncExternalStore((f) => onInWindowMenus(f), loadInWindowMenus);
}

/** the menus go in the system menu bar: the desktop app on a Mac, unless the person asked for them in the window */
export const usesSystemMenuBar = (available: boolean, inWindow: boolean) => available && !inWindow;
