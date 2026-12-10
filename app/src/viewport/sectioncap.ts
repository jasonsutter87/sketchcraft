// The cut a section plane makes, drawn: the fills of the cut walls and solids (by each tag's cut style), a tag's hatch,
// its outline and the cut's own lines, as the engine's `section` answer lists them (core/src/commands/sections.rs
// `cut_answer`). The 3D view draws it live; the exported web page draws the same one from the answer saved in its data.
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { skipAO } from "./ao";
import { hatchMaterial, PAPER, shaderCan, type CapHatch } from "./hatchshader";
import { PX_PER_MM } from "./linepens";

/** the cut's default fill: the dark poché */
const CAP_FILL = 0x3a3d4a;
/** the colour of the cut's own lines */
const CUT_LINE = 0x0b0c10;
/** the colour of a tag's hatch lines when it names none */
const HATCH_INK = "#1a1a1f";
/** how far toward the viewer the cap is nudged, so the plane's own clip does not cut it away */
const LIFT = 0.002;
/** the cap's fills sit a little behind in depth, so its hatch lines and outlines (in the same plane) draw over them from either side */
const CAP_BEHIND = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 };

/** The parts of the engine's `section` answer that are drawn. */
export interface CutAnswer {
  fill?: number[];
  lines?: number[];
  hatchFill?: number[];
  hatches?: CapHatch[];
  hatch?: { tag: string; color: string; lines: number[] }[];
  solid?: { tag: string; color: string; fill: number[] }[];
  outlines?: { tag: string; weight_mm: number; color: string; lines: number[] }[];
}

/** `plane`'s cut as objects to add to the model: `size` is the view's pixel size, for the outlines' width. */
export function sectionCap(r: CutAnswer, plane: THREE.Plane, size: { width: number; height: number }): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const lift = plane.normal.clone().multiplyScalar(LIFT);
  const shift = (a: number[]) => a.map((v, i) => v + [lift.x, lift.y, lift.z][i % 3]);
  const positions = (a: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(shift(a), 3));
    return g;
  };
  const fillMesh = (a: number[], material: THREE.Material) => {
    const m = new THREE.Mesh(positions(a), material);
    m.userData.sectionFill = true;
    out.push(m);
    return m;
  };
  const fill = r.fill ?? [];
  if (fill.length) fillMesh(fill, new THREE.MeshBasicMaterial({ color: CAP_FILL, side: THREE.DoubleSide, ...CAP_BEHIND }));
  // a tag's hatch, drawn by the hatch shader: paper white with the pattern's lines at the hatch's weight
  for (const h of r.hatches ?? []) {
    if (!h.fill.length || !shaderCan(h.families)) continue;
    const m = new THREE.Mesh(positions(h.fill), hatchMaterial(h, null));
    m.userData.sectionFill = true;
    m.userData.sectionHatchFill = true;
    m.userData.sectionHatch = h.tag;
    m.userData.hatchShader = true;
    out.push(m);
  }
  // (a pattern the shader can't take comes as lines: its cut walls on paper-white, the lines in the hatch colour)
  const paper = r.hatchFill ?? [];
  if (paper.length) fillMesh(paper, new THREE.MeshBasicMaterial({ color: PAPER, side: THREE.DoubleSide, ...CAP_BEHIND })).userData.sectionHatchFill = true;
  // a tag's own solid colour (a tag whose cut fill is none sends nothing: the cut stays open, outlined)
  for (const sf of r.solid ?? []) {
    if (sf.fill.length) fillMesh(sf.fill, new THREE.MeshBasicMaterial({ color: new THREE.Color(sf.color), side: THREE.DoubleSide, ...CAP_BEHIND })).userData.sectionSolid = sf.tag;
  }
  // a tag's own cut outline: its weight as a thick line (paper mm to px, as the edges' pens)
  for (const ol of r.outlines ?? []) {
    if (!ol.lines.length) continue;
    const lg = new LineSegmentsGeometry();
    lg.setPositions(shift(ol.lines));
    const lm = new LineMaterial({ color: new THREE.Color(ol.color), linewidth: Math.max(1, ol.weight_mm * PX_PER_MM), worldUnits: false });
    lm.resolution.set(size.width, size.height);
    const ls = new LineSegments2(lg, lm);
    ls.userData.sectionOutline = ol.tag;
    ls.userData.pen = true;
    // a wide line is a mesh of quads: AO's depth pass would draw its bare quad at the origin, a black square (#514)
    skipAO(ls);
    out.push(ls);
  }
  for (const h of r.hatch ?? []) {
    if (!h.lines.length) continue;
    const ls = new THREE.LineSegments(positions(h.lines), new THREE.LineBasicMaterial({ color: new THREE.Color(h.color || HATCH_INK) }));
    ls.userData.sectionHatch = h.tag;
    out.push(ls);
  }
  if (r.lines?.length) out.push(new THREE.LineSegments(positions(r.lines), new THREE.LineBasicMaterial({ color: CUT_LINE })));
  return out;
}
