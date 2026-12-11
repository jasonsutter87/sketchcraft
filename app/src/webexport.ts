// File > Export > Web page: what the app adds to the model for the engine (core/src/webexport.rs) to write the page. The
// viewer's files are the app's own build (viewer/, vite.viewer.config.ts); the language of its few words is the app's.
import pageTemplate from "./viewer/page.html?raw";
import type { Cam, Styles } from "./Viewport";
import { FLOOR_NAMES } from "./floornames";
import type { PageControl } from "./viewer/page";

/** where the viewer's files are served from (built by vite from src/viewer, see vite.config.ts) */
const VIEWER_DIR = `${import.meta.env.BASE_URL}export-viewer/`;
/** the files the engine takes (core/src/webexport.rs ASSET_NAMES), less index.html, which is the template here */
const VIEWER_FILES = ["viewer.js", "viewer.css"] as const;
/** the words on the page: its template's slot, and the message that fills it */
export const CONTROL_LABELS: Record<PageControl, string> = {
  iso: "menu.view.iso",
  top: "menu.view.top",
  front: "menu.view.front",
  right: "menu.view.right",
  plan: "web.page.plan",
  xray: "menu.xray",
  parallel: "app.t.parallel",
  shadows: "menu.shadows",
  edges: "menu.edges",
  backEdges: "menu.backEdges",
  sections: "web.page.section",
};
export const PAGE_WORDS = {
  fit: "web.page.fit",
  spin: "web.page.spin",
  scenes: "web.page.scenes",
  broken: "web.page.broken",
  noGl: "web.page.noGl",
  credit: "web.page.credit",
  view: "web.page.view",
  views: "web.page.views",
  look: "web.page.look",
  sectionPick: "web.page.sectionPick",
  // a floor's plan is named as the Floors panel names it
  floors: "web.page.floors",
  floor1: FLOOR_NAMES[0],
  floor2: FLOOR_NAMES[1],
  floor3: FLOOR_NAMES[2],
  floor4: FLOOR_NAMES[3],
  floor5: FLOOR_NAMES[4],
  floorN: "wsstrip.floorN",
  // each control's name, as the app's own view bar calls it
  ...CONTROL_LABELS,
} as const;

export type PageBackground = "model" | NonNullable<Styles["background"]>;
export interface WebOptions {
  background: PageBackground;
  autoRotate: boolean;
  /** the saved scene the page opens on; empty: the view the window has now */
  start: string;
  /** the controls the page shows (viewer/page.ts PAGE_CONTROLS) */
  controls: PageControl[];
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page's html with its words in (escaped), leaving the model's title for the engine, which escapes it. */
export function fillTemplate(template: string, words: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (slot, key: string) => (key in words ? escapeHtml(words[key]) : slot));
}

/** The page's own files: the template with its words, and the viewer's script and styles. */
export async function viewerAssets(words: Record<string, string>): Promise<Record<string, string>> {
  const assets: Record<string, string> = { "index.html": fillTemplate(pageTemplate, words) };
  for (const name of VIEWER_FILES) {
    const r = await fetch(VIEWER_DIR + name);
    if (!r.ok) throw new Error(name);
    assets[name] = await r.text();
  }
  return assets;
}

/** The style the page starts from: the window's, less what is only a way of looking at it live. */
export function pageStyle(styles: Styles): Partial<Styles> {
  const { live: _live, liveQuality: _quality, liveExposure: _exposure, liveEdges: _edges, ...style } = styles;
  return style;
}

/** The `export_web` command for these choices. `path`: the folder, or a .zip of it in a browser. */
export function webCommand(o: { path: string; title: string; options: WebOptions; styles: Styles; camera: Cam; assets: Record<string, string>; dryRun?: boolean }): Record<string, unknown> {
  return {
    cmd: "export_web",
    path: o.path,
    title: o.title,
    background: o.options.background === "model" ? undefined : o.options.background,
    auto_rotate: o.options.autoRotate,
    start: o.options.start || undefined,
    controls: o.options.controls,
    style: pageStyle(o.styles),
    camera: o.camera,
    assets: Object.entries(o.assets).map(([name, data]) => ({ name, data })),
    dry_run: !!o.dryRun,
  };
}

/** What the page is called in a folder listing: the model's name, and what it is. */
export const folderName = (base: string, suffix: string) => `${base.replace(/[\\/:*?"<>|]+/g, " ").trim() || "model"} ${suffix}`;
