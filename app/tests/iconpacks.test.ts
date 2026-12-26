// #972, #973: icon sets chosen apart from the theme, and packs read from a zip
import { beforeEach, describe, expect, it, vi } from "vitest";
import { strToU8, zipSync } from "three/examples/jsm/libs/fflate.module.js";
import { CLASSIC_ICONS } from "../src/classicicons";
import { iconsFor, loadIconChoice, loadIconPacks, packSize, readIconZip, saveIconChoice, saveIconPacks, type IconPack } from "../src/iconpacks";
import { SKINS } from "../src/skins";

const TOOLS = ["line", "push", "constructor"];
const svg = (s: string) => strToU8(`<svg xmlns="http://www.w3.org/2000/svg"><title>${s}</title></svg>`);
const text = (url: string) => atob(url.split(",")[1]);
const light = SKINS.find((s) => !s.dark && !s.icons)!;
const dark = SKINS.find((s) => s.dark)!;

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});

describe("readIconZip", () => {
  it("takes the images named after tools, by the light and dark folders they are in", async () => {
    const zip = zipSync({ "my-icons/light/line.svg": svg("L"), "my-icons/dark/line.svg": svg("D"), "my-icons/push.PNG": svg("any"), "my-icons/readme.txt": svg("x"), "my-icons/nothing.svg": svg("x"), "__MACOSX/my-icons/light/line.svg": svg("mac") });
    const p = await readIconZip(zip, "my-icons (1).zip", TOOLS);
    expect(p.name).toBe("my icons");
    expect(packSize(p)).toBe(2);
    expect(text(p.light!.line)).toContain("L");
    expect(text(p.dark!.line)).toContain("D");
    expect(p.light!.push).toMatch(/^data:image\/png;/);
    expect(p.dark!.push).toBe(p.light!.push);
  });
  it("says when there is nothing in it for a tool, and when it is not a zip", async () => {
    await expect(readIconZip(zipSync({ "a.svg": svg("a"), "line.gif": svg("a") }), "a.zip", TOOLS)).rejects.toMatchObject({ why: "none" });
    await expect(readIconZip(strToU8("not a zip at all, only text"), "a.zip", TOOLS)).rejects.toMatchObject({ why: "zip" });
    await expect(readIconZip(new Uint8Array(4 * 1024 * 1024 + 1), "a.zip", TOOLS)).rejects.toMatchObject({ why: "zip" });
  });
  it("leaves out an image that is too big, unpacked or not, and refuses a zip of too many files", async () => {
    const zip = zipSync({ "line.svg": new Uint8Array(5_000_000), "push.svg": svg("ok") });
    expect(zip.length).toBeLessThan(50_000);
    expect(Object.keys((await readIconZip(zip, "a.zip", TOOLS)).light!)).toEqual(["push"]);
    const many = Object.fromEntries([...Array(1001).keys()].map((i) => [`${i}/line.svg`, svg("x")]));
    await expect(readIconZip(zipSync(many), "a.zip", TOOLS)).rejects.toMatchObject({ why: "zip" });
  });
});

describe("the icon choice", () => {
  const pack: IconPack = { id: "p", name: "P", light: { line: "data:image/svg+xml;base64,AAAA" }, dark: { line: "data:image/svg+xml;base64,BBBB" } };
  it("goes with any theme", () => {
    expect(iconsFor("theme", [], light)).toBeUndefined();
    expect(iconsFor("classic", [], dark)).toBe(CLASSIC_ICONS);
    expect(iconsFor("line", [], SKINS.find((s) => s.icons)!)).toBeUndefined();
    expect(iconsFor("pack:p", [pack], light)).toBe(pack.light);
    expect(iconsFor("pack:p", [pack], dark)).toBe(pack.dark);
    expect(iconsFor("pack:p", [{ ...pack, dark: undefined }], dark)).toBe(pack.light);
  });
  it("is kept with its packs, and goes back to the theme's when the pack is gone", () => {
    expect(loadIconChoice([])).toBe("theme");
    expect(saveIconPacks([pack])).toBe(true);
    saveIconChoice("pack:p");
    expect(loadIconPacks()).toEqual([pack]);
    expect(loadIconChoice(loadIconPacks())).toBe("pack:p");
    expect(loadIconChoice([])).toBe("theme");
  });
  it("reads back only images, and does not store more than there is room for", () => {
    kept.set("sketchcraft.iconPacks", JSON.stringify([{ id: "x", name: "X", light: { line: "https://x/y.png" } }, null, 5, pack]));
    expect(loadIconPacks()).toEqual([pack]);
    expect(saveIconPacks([{ ...pack, light: { line: `data:image/png;base64,${"A".repeat(1_600_000)}` } }])).toBe(false);
    expect(loadIconPacks()).toEqual([pack]);
    kept.set("sketchcraft.iconPacks", "{broken");
    expect(loadIconPacks()).toEqual([]);
  });
});
