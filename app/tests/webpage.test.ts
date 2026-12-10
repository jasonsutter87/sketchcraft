// File > Export > Web page: what the exported page reads (viewer/page.ts), how it draws (viewer/build.ts) and what the app
// hands the engine to write it (webexport.ts). The engine's side is core/tests/web_export.rs; the browser's, tools/ui-tests/web-page.mjs.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { decodeScene } from "../src/scenecodec";
import { buildScene } from "../src/viewer/build";
import { bytesOf, PAGE_FORMAT, readCamera, readPage, readStyle, styleOf } from "../src/viewer/page";
import { escapeHtml, fillTemplate, folderName, pageStyle, webCommand } from "../src/webexport";
import type { Styles } from "../src/viewport/types";

const camera = { eye: [1, 2, 3], target: [0, 0, 0], fov: 35 };
const page = (over: Record<string, unknown> = {}) => ({ format: PAGE_FORMAT, title: "T", style: {}, scenes: [{ name: "A", camera, picture: 0 }], pictures: ["AAAA"], ...over });

describe("reading the page's data", () => {
  it("refuses data it does not know", () => {
    expect(() => readPage(null)).toThrow();
    expect(() => readPage({ ...page(), format: 99 })).toThrow(/form/);
    expect(() => readPage(page({ pictures: [] }))).toThrow(/no model/);
    expect(() => readPage(page({ pictures: new Array(65).fill("AAAA") }))).toThrow(/no model/);
  });

  it("keeps a scene only when its camera is three numbers each, and its picture is one that exists", () => {
    const p = readPage(page({ scenes: [{ name: "A", camera, picture: 7 }, { name: "B", camera: { eye: [1, 2], target: [0, 0, 0] } }, { name: 3, camera }, "x", { name: "C", camera, picture: 0, section: { origin: [0, 0, 1], normal: [0, 0, 1] } }] }));
    expect(p.scenes.map((s) => s.name)).toEqual(["A", "C"]);
    expect(p.scenes[0].picture).toBe(0);
    expect(p.scenes[1].section).toEqual({ origin: [0, 0, 1], normal: [0, 0, 1] });
  });

  it("drops a section with no direction, a non-finite number and a lens out of range", () => {
    expect(readPage(page({ scenes: [{ name: "A", camera, section: { origin: [0, 0, 0], normal: [0, 0, 0] } }] })).scenes[0].section).toBeUndefined();
    expect(readCamera({ eye: [1, 2, null], target: [0, 0, 0] })).toBeNull();
    expect(readCamera({ eye: [1, 2, 3], target: [0, 0, 0], fov: 400 })?.fov).toBe(40);
  });

  it("keeps only known style values", () => {
    expect(readStyle({ face: "physical", background: "night", edges: true, shadows: "yes", live: true, face2: "x" })).toEqual({ face: "physical", background: "night", edges: true });
    expect(readStyle({ face: "<script>", background: "javascript:" })).toEqual({});
    expect(readStyle("x")).toEqual({});
  });

  it("starts on a scene that exists, and the person's background wins over every scene's", () => {
    expect(readPage(page({ start: 0 })).start).toBe(0);
    expect(readPage(page({ start: 5 })).start).toBeNull();
    const p = readPage(page({ background: "night", style: { face: "shaded", background: "sky" }, scenes: [{ name: "A", camera, style: { face: "wireframe", background: "paper" } }] }));
    expect(styleOf(p, p.scenes[0])).toEqual({ face: "wireframe", background: "night" });
    expect(styleOf(p, null)).toEqual({ face: "shaded", background: "night" });
  });

  it("decodes base64", () => {
    expect([...new Uint8Array(bytesOf("U0NOMQ=="))]).toEqual([0x53, 0x43, 0x4e, 0x31]);
  });
});

/** One triangle of one face, in the engine's byte form (the shape core/scene.rs writes). */
function triangleBytes(): ArrayBuffer {
  const arrays = [
    { name: "positions", type: "f32", data: [0, 0, 0, 1, 0, 0, 0, 1, 0] },
    { name: "colors", type: "f32", data: [0.5, 0.5, 0.5] },
    { name: "backColors", type: "f32", data: [0.2, 0.2, 0.2] },
    { name: "triFace", type: "u32", data: [1] },
    { name: "triTex", type: "i32", data: [-1] },
    { name: "edges", type: "f32", data: [0, 0, 0, 1, 0, 0] },
    { name: "edgeIds", type: "u32", data: [2] },
  ] as const;
  let off = 0;
  const table = arrays.map((a) => {
    const t = { name: a.name, type: a.type, offset: off, length: a.data.length };
    off += Math.ceil((a.data.length * 4) / 8) * 8;
    return t;
  });
  const head = new TextEncoder().encode(JSON.stringify({ scene: { textures: [], materials: [] }, arrays: table, materials: [], drafts: [] }));
  const base = Math.ceil((8 + head.length) / 8) * 8;
  const buf = new ArrayBuffer(base + off);
  const dv = new DataView(buf);
  dv.setUint32(0, 0x53434e31, false);
  dv.setUint32(4, head.length, true);
  new Uint8Array(buf, 8, head.length).set(head);
  arrays.forEach((a, i) => {
    const at = base + table[i].offset;
    (a.type === "f32" ? new Float32Array(buf, at, a.data.length) : a.type === "u32" ? new Uint32Array(buf, at, a.data.length) : new Int32Array(buf, at, a.data.length)).set([...a.data]);
  });
  return buf;
}

describe("drawing a scene for the page", () => {
  const scene = decodeScene(triangleBytes());
  const kinds = (g: THREE.Group) => g.children.map((c) => c.type);

  it("reads a scene without the lists of faces and edges the viewport picks with", () => {
    expect(scene.faces).toEqual([]);
    expect(scene.positions.length).toBe(9);
  });

  it("draws a front and a back, and the lines of the style", () => {
    expect(kinds(buildScene(scene, { face: "shaded", edges: true }, []).group)).toEqual(["Mesh", "Mesh", "LineSegments"]);
    expect(kinds(buildScene(scene, { face: "shaded", edges: false }, []).group)).toEqual(["Mesh", "Mesh"]);
  });

  it("wireframe draws lines whatever the edge flag says, and hides the faces", () => {
    const b = buildScene(scene, { face: "wireframe", edges: false }, []);
    expect(kinds(b.group)).toContain("LineSegments");
    expect((b.group.children[0] as THREE.Mesh).material).toHaveProperty("visible", false);
  });

  it("profiles add an outline, but not in x-ray", () => {
    expect(kinds(buildScene(scene, { profiles: true, edges: false }, []).group)).toHaveLength(3);
    expect(kinds(buildScene(scene, { profiles: true, xray: true, edges: false }, []).group)).toHaveLength(2);
  });

  it("casts and receives shadows only when the style has them, and clips with the section", () => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const b = buildScene(scene, { shadows: true }, [plane]);
    const m = b.group.children[0] as THREE.Mesh;
    expect([m.castShadow, m.receiveShadow]).toEqual([true, true]);
    expect((m.material as THREE.Material).clippingPlanes).toEqual([plane]);
    expect((buildScene(scene, {}, []).group.children[0] as THREE.Mesh).castShadow).toBe(false);
  });

  it("measures the model and lets go of what it made", () => {
    const b = buildScene(scene, { edges: true }, []);
    expect(b.box.max.toArray()).toEqual([1, 1, 0]);
    expect(() => b.dispose()).not.toThrow();
  });
});

describe("what the app gives the engine", () => {
  it("escapes the page's words and leaves the title slot to the engine", () => {
    expect(fillTemplate("<a>{{fit}}</a>{{title}}{{nope}}", { fit: `"><script>` })).toBe("<a>&#34;&#62;&#60;script&#62;</a>{{title}}{{nope}}");
    expect(escapeHtml(`&<>"'`)).toBe("&#38;&#60;&#62;&#34;&#39;");
  });

  it("takes Live render off the style the page starts from", () => {
    const styles = { face: "shaded", background: "sky", edges: true, shadows: true, live: true, liveQuality: "best", liveExposure: 1, liveEdges: true } as Styles;
    expect(pageStyle(styles)).toEqual({ face: "shaded", background: "sky", edges: true, shadows: true });
  });

  it("builds the command, with the model's own background when none is chosen", () => {
    const base = { path: "/x/y", title: "Lamp", styles: { face: "shaded" } as Styles, camera: { eye: [1, 1, 1], target: [0, 0, 0], fov: 40 } as never, assets: { "index.html": "i" } };
    const c = webCommand({ ...base, options: { background: "model", autoRotate: true, start: "" } });
    expect(c).toMatchObject({ cmd: "export_web", path: "/x/y", title: "Lamp", auto_rotate: true, dry_run: false, assets: [{ name: "index.html", data: "i" }] });
    expect(c.background).toBeUndefined();
    expect(c.start).toBeUndefined();
    expect(webCommand({ ...base, options: { background: "night", autoRotate: false, start: "Front" }, dryRun: true })).toMatchObject({ background: "night", start: "Front", dry_run: true });
  });

  it("names the folder after the model, never with a path in it", () => {
    expect(folderName("Desk lamp", "web page")).toBe("Desk lamp web page");
    expect(folderName("../../etc/passwd", "web page")).toBe(".. .. etc passwd web page");
    expect(folderName("", "web page")).toBe("model web page");
  });
});
