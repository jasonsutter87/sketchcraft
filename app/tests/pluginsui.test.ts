// Plugins on Android (pluginsui.ts): hidden behind one switch there, untouched everywhere else.
import { describe, expect, it } from "vitest";
import { MENUS, leaves, menusFor, withoutPluginScreens, type MenuItem } from "../src/menumodel";
import { onAndroid, pluginsUi } from "../src/pluginsui";

const ids = (items: MenuItem[]) => leaves(items).map((i) => i.id);
const labels = (items: MenuItem[]): string[] => items.flatMap((i) => ("items" in i ? [i.label, ...labels(i.items)] : []));

describe("where the plugin screens show", () => {
  it("only the Android app hides them, and only while the switch is on", () => {
    const ua = "Mozilla/5.0 (Linux; Android 14; SM-S926B) AppleWebKit/537.36";
    expect(onAndroid(true, ua)).toBe(true);
    expect(onAndroid(false, ua)).toBe(false); // the browser build on a phone keeps them
    expect(onAndroid(true, "Mozilla/5.0 (Macintosh; Intel Mac OS X)")).toBe(false);
    expect(pluginsUi(true, true)).toBe(false);
    expect(pluginsUi(false, true)).toBe(true); // the one switch turns them back on
    expect(pluginsUi(true, false)).toBe(true);
  });
});

describe("the menus without plugin screens", () => {
  const phone = menusFor("model", false);

  it("have no Plugins submenu, Manage plugins or Get more plugins", () => {
    expect(labels(phone.flatMap((m) => m.items))).not.toContain("menu.plugins");
    expect(phone.flatMap((m) => ids(m.items))).not.toContain("win.plugins");
    expect(phone.flatMap((m) => ids(m.items))).not.toContain("file.getplugins");
  });

  it("keep the built-ins' commands, last in Tools", () => {
    const tools = phone.find((m) => m.id === "tools")!;
    expect(tools.items.at(-1)).toEqual({ slot: "plugins" });
    expect("sep" in tools.items.at(-2)!).toBe(true);
    expect(JSON.stringify(phone.find((m) => m.id === "file"))).not.toContain('"slot"');
  });

  it("leave everything else as it was, and the computer's menus untouched", () => {
    const rest = (menus: typeof MENUS) => menus.flatMap((m) => ids(m.items)).filter((i) => i !== "win.plugins" && i !== "file.getplugins");
    expect(rest(phone)).toEqual(rest(MENUS));
    expect(menusFor("model", true)).toBe(MENUS);
    expect(withoutPluginScreens(MENUS)).not.toBe(MENUS);
  });

  it("still give the Animate workspace its Key menu", () => {
    expect(menusFor("animate", false).map((m) => m.id)).toContain("key");
  });
});
