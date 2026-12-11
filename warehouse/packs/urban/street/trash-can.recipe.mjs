import { assemble } from "../../../kit/model.mjs";

const FOOT_HEIGHT = 0.04;
const FOOT_SCALE = 0.9; // the foot's radius as a fraction of the body's
const WALL = 0.025;
const FLOOR = 0.06; // the inside bottom sits this far above the foot
const BAND = { height: 0.03, flare: 0.004 };
const BAND_HEIGHTS = [0.2, 0.15]; // from the foot, and down from the rim

export const meta = {
  id: "trash-can",
  name: "Trash can",
  category: "Urban",
  pack: "Street",
  tags: ["street", "park", "trash", "bin", "litter", "waste", "outdoor"],
  description: "An open-top round street litter bin with a hollow inside, two steel bands and a small foot. 50 cm across and 90 cm tall by default.",
  params: {
    diameter: { default: 0.5, min: 0.3, max: 0.9, unit: "m" },
    height: { default: 0.9, min: 0.5, max: 1.3, unit: "m" },
    finish: { default: "parkGreen", options: ["parkGreen", "steel", "black"] },
  },
  size: (p) => [p.diameter + 2 * BAND.flare, p.diameter + 2 * BAND.flare, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a trash can", "a green street litter bin, 90 cm tall", "an open round park trash bin"] },
  steel: { params: { finish: "steel", diameter: 0.45, height: 0.85 }, requests: ["a steel street trash can", "a 45 cm wide stainless litter bin"] },
  large: { params: { finish: "black", diameter: 0.7, height: 1 }, requests: ["a large black public waste bin, 70 cm across", "a big 1 m tall black trash can"] },
};

export const build = (input) => assemble(meta, input, (k, { diameter, height, finish }) => {
  const r = diameter / 2, bodyH = height - FOOT_HEIGHT;
  const band = (name, z) => k.cyl(name, { at: [0, 0, z], r: r + BAND.flare, h: BAND.height, mat: "castIron" });
  return [
    k.cyl("Foot", { at: [0, 0, 0], r: r * FOOT_SCALE, h: FOOT_HEIGHT, mat: "castIron" }),
    k.cyl("Body", { at: [0, 0, FOOT_HEIGHT], r, h: bodyH, mat: finish, top: [{ type: "recess", inset: WALL, depth: bodyH - FLOOR, floor: "castIron" }] }),
    band("Lower band", FOOT_HEIGHT + BAND_HEIGHTS[0]),
    band("Rim band", height - BAND_HEIGHTS[1] - BAND.height),
  ];
});
