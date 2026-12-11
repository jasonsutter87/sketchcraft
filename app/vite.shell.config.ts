import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import english from "./src/locale-en";
import { LANGUAGE_IDS, LANGUAGE_TABLE, type Language } from "./src/languages";
import { shellPage } from "./src/viewer/shellpage";
import { fillTemplate, PAGE_WORDS, SHELL_WORDS } from "./src/viewer/words";

// The hosted viewer (src/viewer/shell.ts), a static folder for trysketchcraft.com/view/: index.html, shell.js, viewer.css.
// Built by tools/web/build-viewer.mjs. The page's words are filled in at build time, in the language SKETCHCRAFT_SHELL_LANG names (default en).
export const SHELL_OUT = "dist-viewer";
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const lang = (LANGUAGE_IDS as readonly string[]).includes(env.SKETCHCRAFT_SHELL_LANG ?? "") ? (env.SKETCHCRAFT_SHELL_LANG as Language) : "en";

const shellHtml: Plugin = {
  name: "sketchcraft-shell-html",
  generateBundle() {
    const catalog: Readonly<Record<string, string | null>> = LANGUAGE_TABLE[lang].catalog;
    const say = (id: string) => catalog[id] ?? (english as Record<string, string>)[id];
    const words: Record<string, string> = { lang: LANGUAGE_TABLE[lang].tag, title: say(SHELL_WORDS.shellTitle) };
    for (const [slot, id] of [...Object.entries(PAGE_WORDS), ...Object.entries(SHELL_WORDS)]) words[slot] = say(id);
    const read = (name: string) => readFileSync(new URL(`./src/viewer/${name}`, import.meta.url), "utf8");
    this.emitFile({ type: "asset", fileName: "index.html", source: shellPage(read("page.html"), read("shell.html"), (html) => fillTemplate(html, words)) });
  },
};

export default defineConfig({
  publicDir: false,
  plugins: [shellHtml],
  build: {
    outDir: SHELL_OUT,
    emptyOutDir: true,
    target: ["safari15", "chrome100", "firefox100"],
    cssCodeSplit: false,
    lib: { entry: "src/viewer/shell.ts", name: "SketchCraftShell", formats: ["iife"], fileName: () => "shell.js", cssFileName: "viewer" },
  },
  define: { "import.meta.env.DEV": "false" },
});
