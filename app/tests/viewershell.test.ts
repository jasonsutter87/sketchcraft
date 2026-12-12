// The hosted viewer's page (viewer/shellpage.ts) and the model file the app writes for it (webexport.ts): what the page may load,
// and that its words, its title and its links stay ours.
import { describe, expect, it, vi } from "vitest";
import pageHtml from "../src/viewer/page.html?raw";
import shellHtml from "../src/viewer/shell.html?raw";
import shellSource from "../src/viewer/shell.ts?raw";
import sourceSource from "../src/viewer/source.ts?raw";
import english from "../src/locale-en";
import { shellPage, SHELL_CSP } from "../src/viewer/shellpage";
import { mount } from "../src/viewer/main";
import { PAGE_FORMAT, readPage } from "../src/viewer/page";
import { fillTemplate, PAGE_WORDS, SHELL_WORDS } from "../src/viewer/words";
import { webCommand, type WebOptions } from "../src/webexport";
import type { Styles } from "../src/viewport/types";

const say = (id: string) => (english as Record<string, string>)[id];
const words: Record<string, string> = { lang: "en", title: say(SHELL_WORDS.shellTitle) };
for (const [slot, id] of [...Object.entries(PAGE_WORDS), ...Object.entries(SHELL_WORDS)]) words[slot] = say(id);
const html = shellPage(pageHtml, shellHtml, (h) => fillTemplate(h, words));

describe("the hosted viewer's page", () => {
  it("runs only its own script and loads data only over https", () => {
    const csp = /Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(csp).toBe(SHELL_CSP);
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toMatch(/unsafe|script-src[^;]*(https|\*)/);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src https:");
    expect(csp).not.toMatch(/connect-src[^;]*(http:|\*)/);
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain("base-uri 'none'");
  });

  it("has one script, its own, and none inline or from a model file", () => {
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
    expect(scripts).toEqual(['<script src="shell.js">']);
    expect(html).not.toContain("model.js");
    expect(html).not.toMatch(/\son[a-z]+\s*=|javascript:|style="/i);
  });

  it("keeps a title of its own and has no slot left unfilled", () => {
    expect(html).toContain("<title>SketchCraft viewer</title>");
    expect(html).not.toMatch(/\{\{\w+\}\}/);
    expect(html).toContain('<html lang="en">');
  });

  it("has one link, ours and fixed, and the model has nowhere to put another", () => {
    const links = [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
    expect(links).toEqual(['<a class="credit" href="https://trysketchcraft.com" target="_blank" rel="noopener">']);
    // the code that fills the page from a model never sets a link or navigates
    const code = `${shellSource}\n${sourceSource}`;
    expect(code).not.toMatch(/\.href\s*=|location\.(assign|replace)|window\.open|innerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|importScripts/);
    // the model's title is never the tab's
    expect(shellSource).toContain("setTitle: false");
  });

  it("has an embedded look that only adds a class: nothing about the guards is read from the flag", () => {
    expect(shellSource).toContain('document.body.classList.add("embedded")');
    expect(shellSource).toMatch(/loadModelFromUrl\(link\)/);
  });

  it("shows where the model is from, and offers another", () => {
    expect(html).toContain('id="source"');
    expect(html).toContain('data-url="Model from {host}.');
    expect(html).toContain('id="another"');
  });

  it("fails the build, and does not ship half a page, when the exported page's template has moved", () => {
    expect(() => shellPage("<html></html>", "<main></main>", (h) => h)).toThrow(/no /);
  });

  it("has every word of its own in the English catalog", () => {
    for (const id of Object.values(SHELL_WORDS)) expect(say(id), id).toBeTruthy();
    expect(say(SHELL_WORDS.shellSourceUrl)).toContain("{host}");
  });
});

describe("Export > Web page > Model file only", () => {
  const options: WebOptions = { background: "model", autoRotate: false, start: "", controls: ["iso"] };
  const base = { path: "/tmp/Hut.json", title: "Hut", options, styles: {} as Styles, camera: { eye: [1, 1, 1], target: [0, 0, 0], fov: 40 } as never, assets: {} };
  it("asks the engine for the data file alone, and the folder still asks for the page", () => {
    expect(webCommand({ ...base, fileOnly: true })).toMatchObject({ cmd: "export_web", path: "/tmp/Hut.json", file_only: true, assets: [] });
    expect(webCommand({ ...base, assets: { "index.html": "x" } })).toMatchObject({ file_only: false, assets: [{ name: "index.html", data: "x" }] });
  });
});

describe("a model whose first scene cannot be read", () => {
  // no document here: a mount that touched the page (a canvas, the title, a button) would throw instead of answering false
  const page = readPage({ format: PAGE_FORMAT, pictures: [btoa("not a picture")], scenes: [{ name: "A", camera: { eye: [1, 1, 1], target: [0, 0, 0], fov: 40 }, picture: 0 }], start: 0 });

  it("is refused before anything is added to the page, and the shell is told", () => {
    const onFail = vi.fn();
    expect(mount(page, { setTitle: true, onFail })).toBe(false);
    expect(onFail).toHaveBeenCalledWith("broken");
  });

  it("gives the gate its own words, so Choose is still there and the loading line is gone", () => {
    expect(shellSource).toMatch(/onFail: \(\) => showStatus\("load"\)/);
  });
});
