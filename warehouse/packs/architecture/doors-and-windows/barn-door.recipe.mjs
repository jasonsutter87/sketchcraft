import { assemble } from "../../../kit/model.mjs";
import { DOOR_HEIGHT, DOOR_WIDTH } from "../../../kit/dimensions.mjs";

const SLAB = { thickness: 0.045, board: 0.14, brace: { depth: 0.02, width: 0.12 } };
const TRACK = { height: 0.04, thickness: 0.01, above: 0.1, standoff: 0.045, bracketRadius: 0.012, bracketPitch: 0.6 };
const HANGER = { width: 0.12, height: 0.2, thickness: 0.006, wheelRadius: 0.025 };
const GUIDE = [0.02, 0.025, 0.015];
const SLAB_BACK_GAP = 0.025; // the slab hangs this far off the wall

export const meta = {
  id: "barn-door",
  name: "Barn door",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "door", "barn door", "sliding door", "rail", "rustic", "wall unit"],
  description: "A wall-ready barn door on its rail: a plank slab with a Z brace, two strap hangers with wheels on a steel track held off the wall by standoff brackets, and a floor guide. 91 cm leaf by default, shown closed over its opening; the track is twice the leaf wide so it can slide clear. A double leaf is one option.",
  params: {
    leafWidth: { default: DOOR_WIDTH.wide, min: 0.7, max: 1.2, unit: "m" },
    leaves: { default: 1, min: 1, max: 2 },
    wood: { default: "pine", options: ["pine", "cedar", "oak", "walnut"] },
  },
  size: (p) => [2 * p.leaves * p.leafWidth, SLAB_BACK_GAP + SLAB.thickness + SLAB.brace.depth, DOOR_HEIGHT + TRACK.above + TRACK.height],
};

export const variants = {
  default: { params: {}, requests: ["a barn door", "a sliding barn door on a rail, 91 cm", "a rustic barn door with a Z brace"] },
  wide: { params: { leafWidth: 1.1, wood: "cedar" }, requests: ["a wide cedar barn door, 1.1 m", "a big sliding barn door"] },
  double: { params: { leaves: 2, leafWidth: 0.81, wood: "walnut" }, requests: ["a double barn door, walnut", "a pair of sliding barn doors on one rail"] },
};

export const build = (input) => assemble(meta, input, (k, { leafWidth, leaves, wood }) => {
  const trackLength = 2 * leaves * leafWidth, trackZ = DOOR_HEIGHT + TRACK.above, slabY = -SLAB_BACK_GAP - SLAB.thickness / 2, braceY = slabY - SLAB.thickness / 2 - SLAB.brace.depth / 2;
  const slabX = (i) => (leaves === 1 ? leafWidth / 2 : (i === 0 ? -leafWidth / 2 : leafWidth / 2));
  const count = Math.ceil(leafWidth / SLAB.board), boardW = leafWidth / count;
  const leaf = (i) => {
    const cx = slabX(i), railZ = [0, DOOR_HEIGHT - SLAB.brace.width];
    return k.group(`Leaf ${i + 1}`,
      k.slats("Planks", { at: [cx - leafWidth / 2 + boardW / 2, slabY, 0], size: [boardW - 0.004, SLAB.thickness, DOOR_HEIGHT], count, pitch: [boardW, 0, 0], mat: wood }),
      k.group("Z brace",
        ...railZ.map((z, n) => k.box(`Rail ${n + 1}`, { at: [cx, braceY, z], size: [leafWidth, SLAB.brace.depth, SLAB.brace.width], mat: wood })),
        k.beam("Diagonal", { across: "y", c: braceY, width: SLAB.brace.depth, from: [cx - leafWidth / 2 + 0.06, SLAB.brace.width / 2], to: [cx + leafWidth / 2 - 0.06, DOOR_HEIGHT - SLAB.brace.width / 2], t: SLAB.brace.width, mat: wood })),
      k.group("Hangers", ...[-1, 1].map((s) => k.group("Hanger",
        k.box("Strap", { at: [cx + s * (leafWidth / 2 - HANGER.width), slabY, DOOR_HEIGHT - HANGER.height + 0.1], size: [HANGER.thickness, SLAB.thickness + 0.01, HANGER.height], mat: "black" }),
        k.cyl("Wheel", { at: [cx + s * (leafWidth / 2 - HANGER.width) - 0.01, slabY, trackZ + TRACK.height / 2 - HANGER.wheelRadius], r: HANGER.wheelRadius, h: 0.02, axis: "x", mat: "castIron" })))));
  };
  const brackets = Math.max(2, Math.round(trackLength / TRACK.bracketPitch) + 1);
  return [
    k.box("Track", { at: [0, -TRACK.standoff, trackZ], size: [trackLength, TRACK.thickness, TRACK.height], mat: "black" }),
    k.group("Brackets", ...Array.from({ length: brackets }, (_, i) => k.cyl(`Bracket ${i + 1}`, { at: [-trackLength / 2 + 0.1 + (i * (trackLength - 0.2)) / (brackets - 1), -TRACK.standoff, trackZ + TRACK.height / 2], r: TRACK.bracketRadius, h: TRACK.standoff, axis: "y", mat: "black" }))),
    ...Array.from({ length: leaves }, (_, i) => leaf(i)),
    k.box("Floor guide", { at: [slabX(0), slabY, 0], size: GUIDE, mat: "steel" }),
  ];
});
