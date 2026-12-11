// The menus in the system menu bar, on a Mac (#655): like SketchUp's, instead of in the window. Built from the same
// menu model (menumodel.ts) and actions (menuactions.ts) as the in-window menu bar, so there is one list of menus.
//
// describeNativeMenuBar() turns the model into a plain tree (nothing of Tauri in this file, so the Vitest suite
// checks it); nativemenu.ts builds the system menu from that tree and rebuilds it whenever the tree changes (a check
// or enabled state, a language, a plugin), which also keeps it right when it is opened.
//
// Items carry no key equivalents. The app's own key map handles every shortcut, including the ones a person has
// rebound and the bare letters of the tools, and a system key equivalent would take the key before the page sees it
// (and in a text field, before the field does). So a shortcut is never handled twice.
//
// The app menu holds About and Settings (they are items of Help and Window in the model, and are taken out of those
// two), Hide / Hide Others / Show All and Quit. Edit also keeps the system's Cut, Copy, Paste and Select All
// ("… Text"): on a Mac, text fields only get those keys through the app's Edit menu. Window and Help are given the
// system's roles, so the system adds its own items (a search box in Help, the window list in Window).

import type { MenuAction } from "./menuactions";
import { shortToolName, type Menu as MenuModel, type MenuItem as MenuModelItem } from "./menumodel";
import type { PluginEntry } from "./menubar";

export type Translate = (id: string) => string;

/** the app menu's name */
export const APP_MENU_NAME = "SketchCraft";
/** the menu item ids of a plugin's command in the system menu */
export const PLUGIN_ITEM_PREFIX = "plugin:";
/** the model's items that the Mac keeps in the app menu, not in the menu they are listed under */
export const APP_MENU_ACTIONS = { about: "help.about", settings: "win.settings" } as const;
const MOVED_TO_APP_MENU: ReadonlySet<string> = new Set(Object.values(APP_MENU_ACTIONS));

/** the system's own items (their wording and keys are the system's) */
export type PredefinedName = "Services" | "Hide" | "HideOthers" | "ShowAll" | "Quit" | "Cut" | "Copy" | "Paste" | "SelectAll" | "Minimize" | "Fullscreen";

export type NativeNode =
  | { kind: "sep" }
  | { kind: "system"; item: PredefinedName; text?: string }
  /** `id` is an action id, or PLUGIN_ITEM_PREFIX + a plugin's key */
  | { kind: "item"; id: string; text: string; enabled: boolean; checked?: boolean }
  | { kind: "submenu"; text: string; items: NativeNode[]; role?: "window" | "help" };

export type NativeSubmenu = Extract<NativeNode, { kind: "submenu" }>;

const SEP: NativeNode = { kind: "sep" };
const system = (item: PredefinedName, text?: string): NativeNode => ({ kind: "system", item, ...(text ? { text } : {}) });

/** a separator not first, not last and not twice in a row (hidden items can leave them stranded) */
function tidy(items: NativeNode[]): NativeNode[] {
  const out: NativeNode[] = [];
  for (const n of items) if (n.kind !== "sep" || (out.length && out[out.length - 1].kind !== "sep")) out.push(n);
  while (out.length && out[out.length - 1].kind === "sep") out.pop();
  return out;
}

/** the system menu bar for the menu model: the app menu, then one menu for each of the model's */
export function describeNativeMenuBar(menus: MenuModel[], actions: Record<string, MenuAction>, plugins: PluginEntry[], t: Translate): NativeSubmenu[] {
  const item = (id: string, text: string): NativeNode | null => {
    const a = actions[id];
    return a && !a.hidden ? { kind: "item", id, text, enabled: a.enabled } : null;
  };

  const build = (items: MenuModelItem[]): NativeNode[] => {
    const out: NativeNode[] = [];
    for (const it of items) {
      if ("sep" in it) out.push(SEP);
      else if ("slot" in it) {
        for (const p of plugins) out.push({ kind: "item", id: PLUGIN_ITEM_PREFIX + p.key, text: p.label, enabled: !p.disabled });
      } else if ("items" in it) {
        const sub = tidy(build(it.items));
        if (sub.length) out.push({ kind: "submenu", text: t(it.label), items: sub });
      } else if (!MOVED_TO_APP_MENU.has(it.id)) {
        const text = it.text ?? (it.tool ? shortToolName(t(it.label ?? it.id)) : t(it.label ?? it.id));
        const n = item(it.id, text);
        if (n && n.kind === "item") out.push(it.kind ? { ...n, checked: !!actions[it.id].checked } : n);
      }
    }
    return out;
  };

  const appItems = [APP_MENU_ACTIONS.about, APP_MENU_ACTIONS.settings].map((id) => {
    const it = menus.flatMap((m) => m.items).find((x): x is Extract<MenuModelItem, { id: string }> => "id" in x && x.id === id);
    return it ? item(id, t(it.label ?? id)) : null;
  });
  const [about, settings] = appItems;
  const app: NativeSubmenu = {
    kind: "submenu",
    text: APP_MENU_NAME,
    items: tidy([
      ...(about ? [about] : []),
      SEP,
      ...(settings ? [settings] : []),
      SEP,
      system("Services"),
      SEP,
      system("Hide"),
      system("HideOthers"),
      system("ShowAll"),
      SEP,
      system("Quit"),
    ]),
  };

  const bar = [app];
  for (const m of menus) {
    const items = build(m.items);
    if (m.id === "edit") items.push(SEP, system("Cut", "Cut Text"), system("Copy", "Copy Text"), system("Paste", "Paste Text"), system("SelectAll", "Select All Text"));
    if (m.id === "window") items.push(SEP, system("Minimize"), system("Fullscreen"));
    const tidied = tidy(items);
    if (tidied.length) bar.push({ kind: "submenu", text: t(m.label), items: tidied, ...(m.id === "window" || m.id === "help" ? { role: m.id } : {}) });
  }
  return bar;
}
