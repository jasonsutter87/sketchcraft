// Skin, layout and workspace customizations, remembered between launches.
import { useEffect, useState } from "react";
import { loadTrayOn, loadTrayOpen, saveTrayOn } from "./tray";
import { applySkin, readSkin, SKINS, store, type Skin } from "./skins";
import { iconsFor, loadIconChoice, loadIconPacks, saveIconChoice, saveIconPacks, type IconChoice, type IconPack } from "./iconpacks";
import { loadFollow, MODE_KEY, systemIsDark, systemSkinId, watchSystemDark } from "./systemtheme";
import { cleanEdits, toolAfterSwitch, WORKSPACES, withEdits, type Layout, type LeftTab, type WorkspaceEdits, type WorkspaceId } from "./workspace";
import type { Styles, Tool } from "./Viewport";

/** the skin you wore last time (a built-in by id, or a saved one by its data) */
function rememberedSkin(): Skin {
  const id = store.get("sketchcraft.skin");
  const built = SKINS.find((s) => s.id === id);
  if (built) return built;
  try {
    const data = store.get("sketchcraft.skinData");
    const s = data ? readSkin(JSON.parse(data), "My skin") : null;
    if (s) return s;
  } catch {
    /* fall through */
  }
  return SKINS[0];
}
function rememberedEdits(): Partial<Record<WorkspaceId, WorkspaceEdits>> {
  try {
    return cleanEdits(JSON.parse(store.get("sketchcraft.workspaceEdits") ?? "{}"));
  } catch {
    return {};
  }
}

export type Tab = LeftTab;

export function useLook({ tool, chooseTool, setStyles, setTab }: {
  tool: Tool;
  chooseTool: (t: Tool) => void;
  setStyles: (f: (s: Styles) => Styles) => void;
  setTab: (t: Tab) => void;
}) {
  // skin and workspace, remembered between launches
  const [picked, setSkinState] = useState<Skin>(rememberedSkin);
  // "Follow system": wear the light or dark built-in to match the OS, live (a new install starts this way)
  const [follow, setFollowState] = useState(() => loadFollow(store.get));
  const [systemDark, setSystemDark] = useState(systemIsDark);
  useEffect(() => {
    return watchSystemDark(setSystemDark);
  }, []);
  const skin = follow ? SKINS.find((s) => s.id === systemSkinId(systemDark)) ?? picked : picked;
  // the icons are a choice of their own (#972): what the theme brings, or a set that stays through every theme
  const [iconPacks, setIconPacks] = useState<IconPack[]>(loadIconPacks);
  const [iconChoice, setIconChoice] = useState<IconChoice>(() => loadIconChoice(iconPacks));
  const [, iconsWorn] = useState(0);
  useEffect(() => {
    applySkin({ ...skin, icons: iconsFor(iconChoice, iconPacks, skin) });
    iconsWorn((n) => n + 1); // the tool bars read the worn icons as they draw
  }, [skin, iconChoice, iconPacks]);
  const pickIcons = (c: IconChoice) => {
    setIconChoice(c);
    saveIconChoice(c);
  };
  /** keep a pack (in place of one with its name) and wear it; false when there is no room for it */
  const addIconPack = (p: IconPack): boolean => {
    const next = [...iconPacks.filter((x) => x.id !== p.id), p];
    if (!saveIconPacks(next)) return false;
    setIconPacks(next);
    pickIcons(`pack:${p.id}`);
    return true;
  };
  const removeIconPack = (id: string) => {
    const next = iconPacks.filter((x) => x.id !== id);
    saveIconPacks(next);
    setIconPacks(next);
    if (iconChoice === `pack:${id}`) pickIcons("theme");
  };
  const setFollow = (on: boolean) => {
    setFollowState(on);
    store.set(MODE_KEY, on ? "system" : "manual");
    // turning it off keeps the skin you were seeing
    if (!on) {
      setSkinState(skin);
      store.set("sketchcraft.skin", skin.id);
    }
  };
  const wearSkin = (s: Skin, useBackdrop: boolean) => {
    setFollowState(false);
    store.set(MODE_KEY, "manual");
    setSkinState(s);
    store.set("sketchcraft.skin", s.id);
    store.set("sketchcraft.skinData", JSON.stringify(s));
    if (useBackdrop) setStyles((st) => ({ ...st, background: s.backdrop ?? "default" }));
    // picked from the gallery: it brings its layout (Classic docks, ours float)
    if (useBackdrop && s.layout) setLayout(s.layout);
    // ...and whether it comes with the Classic tray
    if (useBackdrop && s.tray !== undefined) setTray(s.tray);
  };
  const [tray, setTrayState] = useState(loadTrayOn);
  const setTray = (on: boolean) => {
    setTrayState(on);
    saveTrayOn(on);
  };
  const [trayOpen, setTrayOpen] = useState(loadTrayOpen);
  const [wsId, setWsId] = useState<WorkspaceId>(() => (WORKSPACES.some((w) => w.id === store.get("sketchcraft.workspace")) ? (store.get("sketchcraft.workspace") as WorkspaceId) : "model"));
  const [wsEdits, setWsEdits] = useState(rememberedEdits);
  const [layout, setLayoutState] = useState<Layout>(() => {
    const v = store.get("sketchcraft.layout");
    return v === "classic" || v === "floating" || v === "side" || v === "web" || v === "desktop" ? v : (rememberedSkin().layout ?? "classic");
  });
  const setLayout = (l: Layout) => {
    setLayoutState(l);
    store.set("sketchcraft.layout", l);
    // the layout applies everywhere: drop per-workspace tool bar placements
    setWsEdits((all) => {
      const next = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v ? (({ dock: _d, ...rest }) => rest)(v) : v]));
      store.set("sketchcraft.workspaceEdits", JSON.stringify(next));
      return next;
    });
  };
  const ws = withEdits(WORKSPACES.find((w) => w.id === wsId)!, wsEdits[wsId], layout);
  const editWs = (e: WorkspaceEdits | null) => {
    const next = { ...wsEdits };
    if (e) next[wsId] = { ...next[wsId], ...e };
    else delete next[wsId];
    setWsEdits(next);
    store.set("sketchcraft.workspaceEdits", JSON.stringify(next));
    if (e?.leftTab) setTab(e.leftTab);
  };
  const switchWs = (id: WorkspaceId) => {
    const w = withEdits(WORKSPACES.find((x) => x.id === id)!, wsEdits[id]);
    setWsId(id);
    store.set("sketchcraft.workspace", id);
    setTab(w.leftTab);
    if (w.styles) setStyles((s) => ({ ...s, ...w.styles }));
    // a tool that isn't on this workspace's toolbar: back to Select (Layout leaves the model's tool alone)
    const next = toolAfterSwitch(w, tool);
    if (next !== tool) chooseTool(next);
  };
  return { icons: { choice: iconChoice, packs: iconPacks, pick: pickIcons, add: addIconPack, remove: removeIconPack }, skin, setSkinState, wearSkin, follow, setFollow, wsId, setWsId, wsEdits, setWsEdits, layout, setLayoutState, setLayout, ws, editWs, switchWs, tray, setTray, trayOpen, setTrayOpen };
}
