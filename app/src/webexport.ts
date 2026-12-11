// File > Export > Web page: what the app adds to the model for the engine (core/src/webexport.rs) to write the page. The
// viewer's files are the app's own build (viewer/, vite.viewer.config.ts); the language of its few words is the app's.
import pageTemplate from "./viewer/page.html?raw";
import type { Cam, Styles } from "./Viewport";
import type { PageControl } from "./viewer/page";
import { fillTemplate } from "./viewer/words";

// the page's words and its template filling are shared with the hosted viewer (viewer/words.ts)
export { CONTROL_LABELS, escapeHtml, fillTemplate, PAGE_WORDS } from "./viewer/words";

/** where the viewer's files are served from (built by vite from src/viewer, see vite.config.ts) */
const VIEWER_DIR = `${import.meta.env.BASE_URL}export-viewer/`;
/** the files the engine takes (core/src/webexport.rs ASSET_NAMES), less index.html, which is the template here */
const VIEWER_FILES = ["viewer.js", "viewer.css"] as const;
export type PageBackground = "model" | NonNullable<Styles["background"]>;
export interface WebOptions {
  background: PageBackground;
  autoRotate: boolean;
  /** the saved scene the page opens on; empty: the view the window has now */
  start: string;
  /** the controls the page shows (viewer/page.ts PAGE_CONTROLS) */
  controls: PageControl[];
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

/** The `export_web` command for these choices. `path`: the folder, or a .zip of it in a browser; with `fileOnly`, the .json file. */
export function webCommand(o: { path: string; title: string; options: WebOptions; styles: Styles; camera: Cam; assets: Record<string, string>; dryRun?: boolean; fileOnly?: boolean }): Record<string, unknown> {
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
    // the data file alone (for the hosted viewer, viewer/source.ts) is written to `path` itself and needs none of the viewer's files
    file_only: !!o.fileOnly,
    dry_run: !!o.dryRun,
  };
}

/** What the page is called in a folder listing: the model's name, and what it is. */
export const modelName = (base: string) => base.replace(/[\\/:*?"<>|]+/g, " ").trim() || "model";
export const folderName = (base: string, suffix: string) => `${modelName(base)} ${suffix}`;
