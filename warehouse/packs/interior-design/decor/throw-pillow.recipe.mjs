import { assemble } from "../../../kit/model.mjs";
import { UPHOLSTERY_PARAM } from "../../../kit/fixtures.mjs";

const LAYERS = 6; // the puffed top is built up in this many slices
const EDGE_ROUND = 0.07; // how far the top's edge steps in from the pillow's outline
const CORNER_CUT = 0.18; // each corner is cut off by this share of the shorter side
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
  const step = thickness / LAYERS, cut = CORNER_CUT * Math.min(width, length);
  const layers = Array.from({ length: LAYERS }, (_, i) => {
    const t = (i + 1) / LAYERS, inset = EDGE_ROUND * (1 - Math.sqrt(1 - t * t)), z = i * step;
    return k.extrude(`Layer ${i + 1}`, { points: cutRect(width - 2 * inset, length - 2 * inset, cut).map(([x, y]) => [x, y, z]), dist: step, toward: [0, 0, 1], mat: cover });
  });
  return [k.group("Pillow", ...layers), k.cyl("Button", { at: [0, 0, thickness], r: BUTTON.radius, h: BUTTON.height, mat: "charcoal" })];
});
