// File > Export > Web page: what the exported page reads (viewer/page.ts), how it draws (viewer/build.ts) and what the app
// hands the engine to write it (webexport.ts). The engine's side is core/tests/web_export.rs; the browser's, tools/ui-tests/web-page.mjs.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { decodeScene } from "../src/scenecodec";
import { buildScene } from "../src/viewer/build";
import { bytesOf, DEFAULT_PAGE_CONTROLS, PAGE_CONTROLS, PAGE_FORMAT, readCamera, readCut, readPage, readStyle, styleOf } from "../src/viewer/page";
import { blendPose, easeInOut, viewPose } from "../src/viewer/views";
import { sectionCap } from "../src/viewport/sectioncap";
import { isAxisView } from "../src/viewport/standardviews";
import { CONTROL_LABELS, escapeHtml, fillTemplate, folderName, PAGE_WORDS, pageStyle, webCommand } from "../src/webexport";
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

  it("shows a scene's and a section's name without direction-turning or hidden characters", () => {
    const p = readPage(page({ scenes: [{ name: "Front\u202Eevil\u0000", camera, picture: 0, section: { name: "Cut\u202E1", origin: [0, 0, 1], normal: [0, 0, 1] } }], sections: [{ name: "Roof\u202Ecut", origin: [0, 0, 1], normal: [0, 0, 1] }] }));
    expect(p.scenes[0].name).toBe("Frontevil");
    expect(p.sections.map((s) => s.name)).toEqual(["Roofcut"]);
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

  it("keeps the controls it knows, in the page's order, once each", () => {
    expect(readPage(page({ controls: ["xray", "top", "xray", "<img>", 3, "sections"] })).controls).toEqual(["top", "xray", "sections"]);
    expect(readPage(page({ controls: "iso" })).controls).toEqual([]);
    expect(readPage(page()).controls).toEqual([]);
    expect(DEFAULT_PAGE_CONTROLS).toEqual(["iso", "top", "front", "right", "plan", "xray", "parallel", "shadows", "edges", "sections"]);
    // every control has a name in the dialog and on the page
    for (const c of PAGE_CONTROLS) expect(Object.values(PAGE_WORDS)).toContain(CONTROL_LABELS[c]);
  });

  it("reads the saved sections with their cuts, and drops one that is not a plane", () => {
    const cut = { fill: [0, 0, 1, 1, 0, 1, 0, 1, 1], lines: [0, 0, 1, 1, 0, 1], solid: [{ tag: "Wall", color: "#336699", fill: [0, 0, 1, 1, 0, 1, 0, 1, 1] }], outlines: [{ tag: "Wall", weight_mm: 0.5, color: "#000", lines: [0, 0, 1, 1, 0, 1] }] };
    const p = readPage(page({ sectionsOn: true, sections: [{ name: "Plan", origin: [0, 0, 1], normal: [0, 0, -1], cut }, { name: "Flat", origin: [0, 0, 0], normal: [0, 0, 0], cut }, { name: 4, origin: [0, 0, 0], normal: [1, 0, 0] }, { name: "Bare", origin: [1, 0, 0], normal: [1, 0, 0], cut: null }] }));
    expect(p.sections.map((s) => s.name)).toEqual(["Plan", "Bare"]);
    expect(p.sectionsOn).toBe(true);
    expect(p.sections[0].cut?.fill).toHaveLength(9);
    expect(p.sections[1].cut).toBeNull();
    expect(readPage(page({ sectionsOn: true })).sectionsOn).toBe(false);
  });

  it("reads each floor's plan, lowest first, and drops one with no height or no direction", () => {
    const cut = { fill: [0, 0, 1, 1, 0, 1, 0, 1, 1] };
    const p = readPage(page({ plans: [{ level: 0, origin: [0, 0, 1.22], normal: [0, 0, -1], cut }, { level: "3", origin: [0, 0, 4.22], normal: [0, 0, -1] }, { level: 3, origin: [0, 0, 4.22], normal: [0, 0, 0] }, { level: 3, origin: [0, 0, 4.22], normal: [0, 0, -1], cut: null }] }));
    expect(p.plans.map((x) => x.level)).toEqual([0, 3]);
    expect(p.plans[0].cut?.fill).toHaveLength(9);
    expect(p.plans[1].cut).toBeNull();
    expect(readPage(page()).plans).toEqual([]);
    expect(readPage(page({ plans: new Array(20).fill({ level: 0, origin: [0, 0, 1], normal: [0, 0, -1] }) })).plans).toHaveLength(12);
  });

  it("checks every number and colour of a cut as untrusted", () => {
    const c = readCut({ fill: [0, 1, "x"], lines: [0, 1, 2, 3], hatchFill: [0, 1, 2], solid: [{ tag: "A", color: "red; background: url(x)", fill: [0, 0, 0] }], outlines: [{ tag: "A", weight_mm: "heavy", color: "#fff", lines: [0, 0, 0] }], hatches: [{ tag: "H", color: "#000", weight_mm: 0.1, fill: [0, 0, 0], families: new Array(17).fill({ angle: 0, base: [0, 0], offset: [1, 1], dash: [] }), origin: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }] });
    expect(c?.fill).toEqual([]);
    expect(c?.lines).toEqual([]);
    expect(c?.hatchFill).toEqual([0, 1, 2]);
    expect(c?.solid?.[0].color).toBe("#000000");
    expect(c?.outlines).toEqual([]);
    expect(c?.hatches).toEqual([]);
    expect(readCut("x")).toBeNull();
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

  it("back edges are dashed lines drawn through the faces, and not in x-ray", () => {
    const back = (g: THREE.Group) => g.children.filter((c) => (c as THREE.LineSegments).material instanceof THREE.LineDashedMaterial);
    expect(back(buildScene(scene, { backEdges: true, edges: false }, []).group)).toHaveLength(1);
    expect(back(buildScene(scene, { backEdges: true, edges: true }, []).group)).toHaveLength(1);
    expect(back(buildScene(scene, { backEdges: true, xray: true }, []).group)).toHaveLength(0);
    expect(back(buildScene(scene, { edges: true }, []).group)).toHaveLength(0);
  });

  it("measures the model and lets go of what it made", () => {
    const b = buildScene(scene, { edges: true }, []);
    expect(b.box.max.toArray()).toEqual([1, 1, 0]);
    expect(() => b.dispose()).not.toThrow();
  });
});

describe("a section's cut", () => {
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1);
  const size = { width: 800, height: 600 };

  it("draws the fill, the colours of a tag and the cut's lines, a hair toward the viewer", () => {
    const tri = [0, 0, 1, 1, 0, 1, 0, 1, 1];
    const parts = sectionCap({ fill: tri, lines: [0, 0, 1, 1, 0, 1], solid: [{ tag: "Wall", color: "#336699", fill: tri }], outlines: [{ tag: "Wall", weight_mm: 0.5, color: "#000000", lines: [0, 0, 1, 1, 0, 1] }] }, plane, size);
    expect(parts.map((o) => o.type)).toEqual(["Mesh", "Mesh", "LineSegments2", "LineSegments"]);
    const z = (parts[0] as THREE.Mesh).geometry.getAttribute("position").getZ(0);
    expect(z).toBeGreaterThan(1);
    expect(z).toBeLessThan(1.01);
    expect(parts[1].userData.sectionSolid).toBe("Wall");
  });

  it("draws nothing for a cut with nothing in it", () => {
    expect(sectionCap({}, plane, size)).toEqual([]);
    expect(sectionCap({ fill: [], solid: [{ tag: "A", color: "#000", fill: [] }] }, plane, size)).toEqual([]);
  });
});

describe("the page's views", () => {
  const box = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(4, 2, 2));

  it("stands the camera on the side of each view, looking at the middle of the model", () => {
    const top = viewPose("top", box, 40);
    expect(top.target.toArray()).toEqual([2, 1, 1]);
    expect(top.position.z).toBeGreaterThan(top.target.z);
    expect(Math.abs(top.position.x - 2)).toBeLessThan(0.01);
    expect(viewPose("front", box, 40).position.y).toBeLessThan(0);
    expect(viewPose("right", box, 40).position.x).toBeGreaterThan(4);
    const iso = viewPose("iso", box, 40);
    expect(iso.position.x).toBeGreaterThan(iso.target.x);
    expect(iso.position.y).toBeLessThan(iso.target.y);
    // the whole model is in view: farther than its own size
    expect(iso.position.distanceTo(iso.target)).toBeGreaterThan(box.getSize(new THREE.Vector3()).length() / 2);
  });

  it("only Iso is a view in perspective: the others look straight along an axis", () => {
    expect(["iso", "top", "front", "right"].map((n) => isAxisView(n as never))).toEqual([false, true, true, true]);
  });

  it("moves between two poses from one to the other, keeping its distance on the way", () => {
    const a = viewPose("front", box, 40);
    const b = viewPose("top", box, 40);
    expect(blendPose(a, b, 0).position.distanceTo(a.position)).toBeLessThan(1e-9);
    expect(blendPose(a, b, 1).position.distanceTo(b.position)).toBeLessThan(1e-9);
    const mid = blendPose(a, b, 0.5);
    expect(mid.position.distanceTo(mid.target)).toBeCloseTo(a.position.distanceTo(a.target), 6);
    // halfway round a quarter turn, not through the model
    expect(mid.position.y).toBeLessThan(mid.target.y);
    expect(mid.position.z).toBeGreaterThan(mid.target.z);
  });

  it("eases: slow at both ends, half way at the half", () => {
    expect([easeInOut(0), easeInOut(0.5), easeInOut(1)]).toEqual([0, 0.5, 1]);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
    expect(easeInOut(0.9)).toBeGreaterThan(0.9);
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
    const c = webCommand({ ...base, options: { background: "model", autoRotate: true, start: "", controls: ["top", "xray"] } });
    expect(c).toMatchObject({ cmd: "export_web", path: "/x/y", title: "Lamp", auto_rotate: true, dry_run: false, assets: [{ name: "index.html", data: "i" }] });
    expect(c.controls).toEqual(["top", "xray"]);
    expect(c.background).toBeUndefined();
    expect(c.start).toBeUndefined();
    expect(webCommand({ ...base, options: { background: "night", autoRotate: false, start: "Front", controls: [] }, dryRun: true })).toMatchObject({ background: "night", start: "Front", dry_run: true });
  });

  it("names the folder after the model, never with a path in it", () => {
    expect(folderName("Desk lamp", "web page")).toBe("Desk lamp web page");
    expect(folderName("../../etc/passwd", "web page")).toBe(".. .. etc passwd web page");
    expect(folderName("", "web page")).toBe("model web page");
  });
});
