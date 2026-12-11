// The words of the viewer's pages, as slots in viewer/page.html and the ids of the app's messages that fill them. The folder
// File > Export > Web page writes and the hosted viewer (shell.ts) share them. No React, no `?raw`: the build config reads this too.
import { FLOOR_NAMES } from "../floornames";
import type { PageControl } from "./page";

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


/** The words only the hosted viewer has (its own chrome: shell.html), in the same way */
export const SHELL_WORDS = {
  shellTitle: "web.shell.title",
  shellHint: "web.shell.hint",
  shellPick: "web.shell.pick",
  shellDrop: "web.shell.drop",
  shellSourceUrl: "web.shell.sourceUrl",
  shellSourceFile: "web.shell.sourceFile",
  shellSourceWarehouse: "web.shell.sourceWarehouse",
  shellLoading: "web.shell.loading",
  shellBlocked: "web.shell.err.blocked",
  shellFormat: "web.shell.err.format",
  shellLoad: "web.shell.err.load",
  shellAnother: "web.shell.another",
} as const;

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page's html with its words in (escaped), leaving the model's title for the engine, which escapes it. */
export function fillTemplate(template: string, words: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (slot, key: string) => (key in words ? escapeHtml(words[key]) : slot));
}
