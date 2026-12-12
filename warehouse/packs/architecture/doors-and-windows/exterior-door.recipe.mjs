import { assemble } from "../../../kit/model.mjs";
import { DOOR_HEIGHT, DOOR_WIDTH } from "../../../kit/dimensions.mjs";
import { DOOR_FINISH_PARAM, JAMB, LEAF_FLOOR_GAP, LEAF_GAP, doorFrame, doorFrameSize, doorOpening, hinges, lockset, muntins, sash, GLASS_THICKNESS } from "../../../kit/openings.mjs";

const LEAF_DEPTH = 0.045; // an entry door is thicker than an interior one
const SIDELIGHT = { width: 0.36, border: 0.07 };
const MULLION = 0.05; // the post between a sidelight and the door
const LITE = { from: 0.95, top: 0.16, stile: 0.14 }; // the door's glass: from this height up to this far below the head, and the stile beside it
const PANEL = { from: 0.22, recess: 0.01, stile: 0.14 };
const KNOB_FROM_EDGE = 0.07;
const THRESHOLD = { height: 0.02, depth: JAMB.depth };

export const meta = {
  id: "exterior-door",
  name: "Exterior door with sidelight",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "door", "exterior door", "entry door", "sidelight", "front door", "wall unit"],
  description: "A wall-ready front door with glazed sidelights: a 91 cm half-glass entry leaf with a lever handle and recessed lower panels, a 36 cm glass sidelight beside it (one by default; two or none), in a framed opening on a threshold.",
  params: {
    width: { default: DOOR_WIDTH.wide, min: 0.76, max: 1.1, unit: "m" },
    sidelights: { default: 1, min: 0, max: 2 },
    finish: { ...DOOR_FINISH_PARAM, default: "walnut" },
  },
  size: (p) => doorFrameSize(opening(p)),
};

export const variants = {
  default: { params: {}, requests: ["an exterior door with a sidelight", "a front door with one glass sidelight, 91 cm", "an entry door with sidelight"] },
  double: { params: { sidelights: 2, finish: "parkGreen" }, requests: ["a front door with two sidelights", "a green entry door with sidelights on both sides"] },
  solid: { params: { width: DOOR_WIDTH.standard, sidelights: 0, finish: "signalRed" }, requests: ["a red 81 cm front door with no sidelight", "a single exterior entry door"] },
};

const opening = ({ width, sidelights }) => doorOpening(width + sidelights * (SIDELIGHT.width + MULLION));

export const build = (input) => assemble(meta, input, (k, { width, sidelights, finish }) => {
  const [openW, openH] = opening({ width, sidelights }), leafH = DOOR_HEIGHT, leafZ = LEAF_FLOOR_GAP;
  const doorX = sidelights === 1 ? openW / 2 - LEAF_GAP - width / 2 : 0;
  const sideXs = sidelights === 1 ? [-openW / 2 + SIDELIGHT.width / 2 + LEAF_GAP] : sidelights === 2 ? [-1, 1].map((s) => s * (width / 2 + MULLION + SIDELIGHT.width / 2)) : [];
  const stile = LITE.stile, glassW = width - 2 * stile, liteH = leafH - LITE.top - LITE.from, panelW = (width - 3 * PANEL.stile) / 2;
  const door = k.group("Leaf",
    k.relief("Slab", {
      at: [doorX, 0, leafZ], size: [width, LEAF_DEPTH, leafH], face: "front", mat: finish,
      cuts: [{ u: [stile, stile + glassW], v: [LITE.from, LITE.from + liteH], depth: LEAF_DEPTH },
        ...[0, 1].map((c) => ({ u: [PANEL.stile + c * (panelW + PANEL.stile), PANEL.stile + c * (panelW + PANEL.stile) + panelW], v: [PANEL.from, LITE.from - PANEL.stile], depth: PANEL.recess }))],
    }),
    k.box("Glass", { at: [doorX, 0, leafZ + LITE.from], size: [glassW, GLASS_THICKNESS, liteH], mat: "glass" }),
    muntins(k, { at: [doorX, 0, leafZ + LITE.from], w: glassW, h: liteH, cols: 2, rows: 3, bar: 0.02, t: 2 * GLASS_THICKNESS, mat: finish }));
  return [
    doorFrame(k, { opening: [openW, openH] }),
    k.box("Threshold", { at: [0, 0, 0], size: [openW, THRESHOLD.depth, THRESHOLD.height], mat: "stone" }),
    door,
    hinges(k, { at: [doorX, 0], w: width, h: leafH, thickness: LEAF_DEPTH }),
    lockset(k, { at: [doorX - width / 2 + width - KNOB_FROM_EDGE, 0], thickness: LEAF_DEPTH, lever: true }),
    ...sideXs.map((x, i) => sash(k, { name: `Sidelight ${i + 1}`, at: [x, 0, leafZ], w: SIDELIGHT.width, h: leafH, border: SIDELIGHT.border, t: LEAF_DEPTH, cols: 1, rows: 4, bar: 0.02, mat: finish })),
    ...(sidelights ? [k.group("Mullions", ...(sidelights === 1 ? [openW / 2 - LEAF_GAP - width - MULLION / 2] : [-1, 1].map((s) => s * (width / 2 + MULLION / 2)))
      .map((x, i) => k.box(`Mullion ${i + 1}`, { at: [x, 0, leafZ], size: [MULLION, LEAF_DEPTH, leafH], mat: finish })))] : []),
  ];
});
