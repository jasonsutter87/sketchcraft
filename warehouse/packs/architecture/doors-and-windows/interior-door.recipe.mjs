import { assemble } from "../../../kit/model.mjs";
import { DOOR_HEIGHT, DOOR_WIDTH } from "../../../kit/dimensions.mjs";
import { DOOR_FINISH_PARAM, LEAF_FLOOR_GAP, doorFrame, doorFrameSize, doorOpening, hinges, lockset, panelLeaf } from "../../../kit/openings.mjs";

const KNOB_FROM_EDGE = 0.06;

export const meta = {
  id: "interior-door",
  name: "Interior door",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "door", "interior door", "panel door", "door frame", "wall unit"],
  description: "A wall-ready interior panel door in its frame: a six-panel leaf (four with two rows) on three hinges with a knob set, in a jamb with casing on both faces. 81 x 203 cm leaf by default; standing on the floor, centred in the wall.",
  params: {
    width: { default: DOOR_WIDTH.standard, min: 0.6, max: 1.05, unit: "m" },
    rows: { default: 3, min: 2, max: 4 },
    finish: { ...DOOR_FINISH_PARAM, default: "oak" },
  },
  size: (p) => doorFrameSize(doorOpening(p.width)),
};

export const variants = {
  default: { params: {}, requests: ["an interior door", "a six-panel interior door, 81 cm", "an oak panel door with frame"] },
  narrow: { params: { width: DOOR_WIDTH.narrow, rows: 2, finish: "paintedWhite" }, requests: ["a narrow 76 cm interior door, four panels", "a white four-panel bedroom door"] },
  wide: { params: { width: DOOR_WIDTH.wide, finish: "walnut" }, requests: ["a wide 91 cm interior door in walnut", "a 36 inch six-panel door"] },
};

export const build = (input) => assemble(meta, input, (k, { width, rows, finish }) => [
  doorFrame(k, { opening: doorOpening(width) }),
  panelLeaf(k, { at: [0, 0, LEAF_FLOOR_GAP], w: width, h: DOOR_HEIGHT, rows, mat: finish }),
  hinges(k, { at: [0, 0], w: width, h: DOOR_HEIGHT }),
  lockset(k, { at: [width / 2 - KNOB_FROM_EDGE, 0] }),
]);
