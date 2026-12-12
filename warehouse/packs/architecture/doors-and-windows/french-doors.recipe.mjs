import { assemble } from "../../../kit/model.mjs";
import { DOOR_HEIGHT, DOOR_WIDTH } from "../../../kit/dimensions.mjs";
import { DOOR_FINISH_PARAM, JAMB, LEAF_FLOOR_GAP, LEAF_GAP, doorFrame, doorFrameSize, doorOpening, hinges, lockset, sash } from "../../../kit/openings.mjs";

const LEAF = { thickness: 0.045, border: 0.09, bottom: 0.15, cols: 3, rows: 5, bar: 0.022 }; // a fifteen-lite leaf
const THRESHOLD = { height: 0.02 };
const KNOB_FROM_EDGE = 0.06;

export const meta = {
  id: "french-doors",
  name: "French doors",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "door", "french doors", "glass door", "patio", "double door", "wall unit"],
  description: "A wall-ready pair of French doors: two full-glass leaves of fifteen lites each (three by five) on hinges with lever handles meeting in the middle, in a framed opening on a threshold. 76 cm leaves (1.52 m wide) by default; a single leaf is one option.",
  params: {
    leafWidth: { default: DOOR_WIDTH.narrow, min: 0.6, max: 1.05, unit: "m" },
    leaves: { default: 2, min: 1, max: 2 },
    finish: DOOR_FINISH_PARAM,
  },
  size: (p) => doorFrameSize(doorOpening(p.leaves * p.leafWidth)),
};

export const variants = {
  default: { params: {}, requests: ["french doors", "a pair of french doors, 1.52 m", "double glass french doors with fifteen lites"] },
  wide: { params: { leafWidth: DOOR_WIDTH.wide, finish: "walnut" }, requests: ["wide french doors, 1.82 m", "walnut french doors with 91 cm leaves"] },
  single: { params: { leaves: 1, leafWidth: DOOR_WIDTH.wide }, requests: ["a single french door, 91 cm", "one glass french door leaf"] },
};

export const build = (input) => assemble(meta, input, (k, { leafWidth, leaves, finish }) => {
  const [openW, openH] = doorOpening(leaves * leafWidth), leafZ = LEAF_FLOOR_GAP + THRESHOLD.height, leafH = DOOR_HEIGHT - THRESHOLD.height;
  const xs = leaves === 1 ? [0] : [-leafWidth / 2, leafWidth / 2];
  const sides = leaves === 1 ? [-1] : [-1, 1];
  return [
    doorFrame(k, { opening: [openW, openH] }),
    k.box("Threshold", { at: [0, 0, 0], size: [openW, JAMB.depth, THRESHOLD.height], mat: "stone" }),
    k.group("Leaves", ...xs.map((x, i) => sash(k, { name: `Leaf ${i + 1}`, at: [x, 0, leafZ], w: leafWidth - LEAF_GAP, h: leafH, border: LEAF.border, bottom: LEAF.bottom, t: LEAF.thickness, cols: LEAF.cols, rows: LEAF.rows, bar: LEAF.bar, mat: finish }))),
    ...xs.flatMap((x, i) => [
      hinges(k, { at: [x, 0], w: leafWidth, h: leafH, z: leafZ, side: sides[i], thickness: LEAF.thickness }),
      lockset(k, { at: [x - sides[i] * (leafWidth / 2 - KNOB_FROM_EDGE), 0], thickness: LEAF.thickness, lever: true, dir: sides[i] === -1 ? -1 : 1 }),
    ]),
  ];
});
