// The Mac's system menu bar (#655): built from the menu model, with About and Settings in the app menu, the shortcuts
// left to the app's key map, and in place only in the desktop app on a Mac unless Settings brings the window's menus back.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MENUS } from "../src/menumodel";
import type { MenuAction } from "../src/menuactions";
import { APP_MENU_ACTIONS, APP_MENU_NAME, describeNativeMenuBar, PLUGIN_ITEM_PREFIX, type NativeNode, type NativeSubmenu } from "../src/nativemenumodel";
import { loadInWindowMenus, onInWindowMenus, saveInWindowMenus, usesSystemMenuBar } from "../src/menubarpref";
import english from "../src/locale-en";

const t = (id: string) => (english as Record<string, string>)[id] ?? id;
const action = (over: Partial<MenuAction> = {}): MenuAction => ({ enabled: true, run: () => {}, ...over }) as MenuAction;

/** every action id the model mentions, all enabled */
function allActions(): Record<string, MenuAction> {
  const out: Record<string, MenuAction> = {};
  const walk = (items: (typeof MENUS)[number]["items"]) => {
    for (const it of items) {
      if ("id" in it) out[it.id] = action();
      else if ("items" in it) walk(it.items);
    }
  };
  for (const m of MENUS) walk(m.items);
  return out;
}

const flat = (n: NativeNode[]): NativeNode[] => n.flatMap((x) => (x.kind === "submenu" ? [x, ...flat(x.items)] : [x]));
const byText = (bar: NativeSubmenu[], text: string) => bar.find((m) => m.text === text);
const ids = (nodes: NativeNode[]) => flat(nodes).flatMap((n) => (n.kind === "item" ? [n.id] : []));

describe("the model as a system menu bar", () => {
  it("has the app menu first, then the model's menus in order", () => {
    const bar = describeNativeMenuBar(MENUS, allActions(), [], t);
    expect(bar.map((m) => m.text)).toEqual([APP_MENU_NAME, ...MENUS.map((m) => t(m.label))]);
  });

  it("keeps About and Settings in the app menu only, with Hide, Hide Others, Show All and Quit", () => {
    const bar = describeNativeMenuBar(MENUS, allActions(), [], t);
    const app = bar[0];
    expect(ids(app.items)).toEqual([APP_MENU_ACTIONS.about, APP_MENU_ACTIONS.settings]);
    const system = app.items.flatMap((n) => (n.kind === "system" ? [n.item] : []));
    expect(system).toEqual(["Services", "Hide", "HideOthers", "ShowAll", "Quit"]);
    for (const m of bar.slice(1)) for (const id of Object.values(APP_MENU_ACTIONS)) expect(ids(m.items)).not.toContain(id);
  });

  it("gives Window and Help the system's roles", () => {
    const bar = describeNativeMenuBar(MENUS, allActions(), [], t);
    expect(byText(bar, t("menu.window"))?.role).toBe("window");
    expect(byText(bar, t("menu.help"))?.role).toBe("help");
    expect(byText(bar, t("menu.file"))?.role).toBeUndefined();
  });

  it("keeps the system's Cut, Copy, Paste and Select All for text fields in Edit", () => {
    const edit = byText(describeNativeMenuBar(MENUS, allActions(), [], t), t("menu.edit"))!;
    const system = edit.items.flatMap((n) => (n.kind === "system" ? [n.item] : []));
    expect(system).toEqual(["Cut", "Copy", "Paste", "SelectAll"]);
  });

  it("runs every item through the id of its action, and has no key equivalents for the keyboard handler to share", () => {
    const bar = describeNativeMenuBar(MENUS, allActions(), [], t);
    for (const n of flat(bar)) if (n.kind === "item") expect(Object.keys(n).filter((k) => !["checked", "enabled", "id", "kind", "text"].includes(k))).toEqual([]);
    expect(ids(byText(bar, t("menu.edit"))!.items)).toContain("edit.undo");
  });

  it("carries enabled and checked states, and leaves out hidden items", () => {
    const actions = allActions();
    actions["edit.undo"] = action({ enabled: false });
    actions["edit.redo"] = action({ hidden: true });
    const checkId = "view.xray";
    actions[checkId] = action({ checked: true });
    const bar = describeNativeMenuBar(MENUS, actions, [], t);
    const all = flat(bar);
    const find = (id: string) => all.find((n) => n.kind === "item" && n.id === id);
    expect(find("edit.undo")).toMatchObject({ enabled: false });
    expect(find("edit.redo")).toBeUndefined();
    expect(find(checkId)).toMatchObject({ checked: true });
  });

  it("follows the language", () => {
    const fr = (id: string) => `fr:${t(id)}`;
    const bar = describeNativeMenuBar(MENUS, allActions(), [], fr);
    expect(byText(bar, fr("menu.file"))).toBeDefined();
  });

  it("lists plugin commands where the model has the plugins slot", () => {
    const run = () => {};
    const bar = describeNativeMenuBar(MENUS, allActions(), [{ key: "p1", label: "Plugin one", disabled: true, run }], t);
    const entry = flat(bar).find((n) => n.kind === "item" && n.id === `${PLUGIN_ITEM_PREFIX}p1`);
    expect(entry).toMatchObject({ text: "Plugin one", enabled: false });
  });

  it("never starts or ends a menu with a separator, or doubles one", () => {
    const actions = allActions();
    for (const id of Object.keys(actions)) if (id.startsWith("file.")) actions[id] = action({ hidden: true });
    const bar = describeNativeMenuBar(MENUS, actions, [], t);
    for (const n of flat(bar)) {
      if (n.kind !== "submenu") continue;
      expect(n.items[0].kind).not.toBe("sep");
      expect(n.items[n.items.length - 1].kind).not.toBe("sep");
      n.items.forEach((x, i) => i && expect(x.kind === "sep" && n.items[i - 1].kind === "sep").toBe(false));
    }
  });
});

describe("where the menus live", () => {
  const g = globalThis as unknown as { localStorage?: unknown; window?: unknown };
  beforeEach(() => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    g.window = new EventTarget();
  });
  afterEach(() => {
    delete g.localStorage;
    delete g.window;
  });

  it("uses the system menu bar only where there is one, unless the window's menus are asked for", () => {
    expect(usesSystemMenuBar(true, false)).toBe(true);
    expect(usesSystemMenuBar(true, true)).toBe(false);
    expect(usesSystemMenuBar(false, false)).toBe(false); // Windows, Linux, the browser, Android
    expect(usesSystemMenuBar(false, true)).toBe(false);
  });

  it("keeps the in-window choice, off until set, and tells listeners", () => {
    expect(loadInWindowMenus()).toBe(false);
    const heard: boolean[] = [];
    const off = onInWindowMenus((v) => heard.push(v));
    saveInWindowMenus(true);
    off();
    saveInWindowMenus(false);
    expect(heard).toEqual([true]);
    saveInWindowMenus(true);
    expect(loadInWindowMenus()).toBe(true);
  });
});
