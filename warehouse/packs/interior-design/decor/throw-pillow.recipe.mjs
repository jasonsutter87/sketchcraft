import { assemble } from "../../../kit/model.mjs";
import { UPHOLSTERY_PARAM } from "../../../kit/fixtures.mjs";

const DOME = [[1, 0.31], [0.95, 0.22], [0.85, 0.18], [0.7, 0.16], [0.5, 0.1], [0.25, 0.03]]; // [outline at a tier's foot as a share of the pillow's, share of the dome's height]: the profile of a half ellipsoid
const TOP_SCALE = 0.1; // the outline the top tier closes to
const SEAM = 0.03; // the flat band round the pillow's foot, where the two covers are sewn
const CORNER_CUT = 0.2; // each corner is cut off by this share of the shorter side
const BUTTON = { radius: 0.014, height: 0.012 };

export const meta = {
  id: "throw-pillow",
  name: "Throw pillow",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "pillow", "cushion", "throw pillow", "textile", "sofa"],
  description: "A plump throw pillow lying flat: soft puffed top with a centre button, in fabric, leather, linen, charcoal or sage. 45 cm square and 14 cm thick by default; a lumbar and a big floor size.",
  params: {
    width: { default: 0.45, min: 0.25, max: 0.9, unit: "m" },
    length: { default: 0.45, min: 0.25, max: 0.9, unit: "m" },
    thickness: { default: 0.14, min: 0.08, max: 0.25, unit: "m" },
    cover: UPHOLSTERY_PARAM,
  },
  size: (p) => [p.width, p.length, p.thickness + BUTTON.height],
};

export const variants = {
  default: { params: {}, requests: ["a throw pillow", "a 45 cm square sofa cushion", "a plump decorative pillow"] },
  lumbar: { params: { width: 0.55, length: 0.3, thickness: 0.12, cover: "linen" }, requests: ["a long lumbar pillow in linen", "a 55 x 30 cm lumbar cushion"] },
  floor: { params: { width: 0.7, length: 0.7, thickness: 0.2, cover: "sage" }, requests: ["a big sage floor pillow, 70 cm", "a large floor cushion"] },
};

/** a rectangle w x l with its four corners cut off by c: eight [x, y] points */
const cutRect = (w, l, c) => [[-w / 2 + c, -l / 2], [w / 2 - c, -l / 2], [w / 2, -l / 2 + c], [w / 2, l / 2 - c], [w / 2 - c, l / 2], [-w / 2 + c, l / 2], [-w / 2, l / 2 - c], [-w / 2, -l / 2 + c]];

export const build = (input) => assemble(meta, input, (k, { width, length, thickness, cover }) => {
  const cut = CORNER_CUT * Math.min(width, length), domeH = thickness - SEAM;
  const outline = (scale) => cutRect(width * scale, length * scale, cut * scale);
  let z = SEAM;
  const tiers = DOME.map(([scale, share], i) => {
    const h = share * domeH, tier = k.plan(`Tier ${i + 1}`, { points: outline(scale), z, h, taper: (DOME[i + 1]?.[0] ?? TOP_SCALE) / scale, mat: cover });
    z += h;
    return tier;
  });
  return [k.plan("Seam", { points: outline(1), h: SEAM, mat: cover }), k.group("Pillow", ...tiers), k.cyl("Button", { at: [0, 0, thickness], r: BUTTON.radius, h: BUTTON.height, mat: "charcoal" })];
});
