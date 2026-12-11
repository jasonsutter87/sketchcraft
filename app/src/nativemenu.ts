// The menus in the system menu bar, on a Mac (#655): the Tauri side. What the menus are is nativemenumodel.ts (built
// from the same menu model and actions as the in-window menu bar); this builds them as the system's menu and keeps
// them in step: the menu is rebuilt whenever its description changes (a check or enabled state, a language, a plugin).

import { useEffect, useRef } from "react";
import { inTauri } from "./engine";
import { isMac } from "./keymap";
import type { MenuAction } from "./menuactions";
import type { Menu as MenuModel } from "./menumodel";
import type { PluginEntry } from "./menubar";
import { describeNativeMenuBar, PLUGIN_ITEM_PREFIX, type NativeNode, type Translate } from "./nativemenumodel";

/** Is there a system menu bar to use? (the desktop app on a Mac) */
export const hasNativeMenus = () => inTauri && isMac();

export function useNativeMenus(on: boolean, menus: MenuModel[], actions: Record<string, MenuAction>, plugins: PluginEntry[], t: Translate) {
  // the latest actions, so an item built a while ago still runs today's version
  const live = useRef({ actions, plugins });
  live.current = { actions, plugins };
  // what decides how the menus look: they are rebuilt only when this changes
  const tree = on ? describeNativeMenuBar(menus, actions, plugins, t) : null;
  const sig = tree ? JSON.stringify(tree) : "";
  const wasOn = useRef(false);

  useEffect(() => {
    if (!tree) {
      // leaving the system menu bar: give the window the standard menu back
      if (wasOn.current) {
        wasOn.current = false;
        void import("@tauri-apps/api/menu").then(({ Menu }) => Menu.default()).then((m) => m.setAsAppMenu()).catch(() => {});
      }
      return;
    }
    wasOn.current = true;
    let stale = false;
    void (async () => {
      const { Menu, Submenu, MenuItem, CheckMenuItem, PredefinedMenuItem } = await import("@tauri-apps/api/menu");
      const run = (id: string) => () => {
        if (id.startsWith(PLUGIN_ITEM_PREFIX)) live.current.plugins.find((p) => PLUGIN_ITEM_PREFIX + p.key === id)?.run();
        else live.current.actions[id]?.run();
      };
      const make = async (n: NativeNode): Promise<Awaited<ReturnType<typeof PredefinedMenuItem.new>> | Awaited<ReturnType<typeof Submenu.new>>> => {
        switch (n.kind) {
          case "sep":
            return PredefinedMenuItem.new({ item: "Separator" });
          case "system":
            return PredefinedMenuItem.new({ item: n.item, ...(n.text ? { text: n.text } : {}) });
          case "item":
            return n.checked === undefined
              ? MenuItem.new({ id: n.id, text: n.text, enabled: n.enabled, action: run(n.id) })
              : CheckMenuItem.new({ id: n.id, text: n.text, enabled: n.enabled, checked: n.checked, action: run(n.id) });
          case "submenu": {
            const sub = await Submenu.new({ text: n.text, items: await Promise.all(n.items.map(make)) });
            if (n.role === "window") await sub.setAsWindowsMenuForNSApp();
            else if (n.role === "help") await sub.setAsHelpMenuForNSApp();
            return sub;
          }
        }
      };
      const items = [];
      for (const top of tree) items.push(await make(top));
      if (stale) return;
      const bar = await Menu.new({ items });
      if (!stale) await bar.setAsAppMenu();
    })().catch(() => {});
    return () => {
      stale = true;
    };
    // `sig` stands for the tree (and so for the menus, actions, plugins and language)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}
