import { assemble } from "../../../kit/model.mjs";
import { EXPLODE_GAP, JOINT_STOCK } from "../../../kit/joinery.mjs";

const SIDE_LENGTH = 0.2;
const END_HEIGHT = 0.1;
const SIDE_MATERIAL = "oak", END_MATERIAL = "walnut";

export const meta = {
  id: "rabbet-joint",
  name: "Rabbet joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "rabbet", "rebate", "corner joint", "sample"],
  description: "A rabbet (rebate) joint: a step cut along the end of one board takes the end of the other, the usual box-corner and cabinet-back joint. The end board (walnut) is lifted off the step. 19 mm stock, 89 mm wide by default.",
  params: JOINT_STOCK,
  size: (p) => [SIDE_LENGTH, p.width, p.thickness + EXPLODE_GAP + END_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a rabbet joint", "a rabbet corner joint sample", "a woodworking rebate joint, exploded"] },
  thick: { params: { thickness: 0.038 }, requests: ["a 38 mm thick rabbet joint", "a rabbet joint in 2x stock"] },
  wide: { params: { width: 0.14 }, requests: ["a wide rabbet joint", "a rebate joint with 14 cm boards"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness: t, width: w }) => [
  k.relief("Stepped board", { at: [SIDE_LENGTH / 2, w / 2, 0], size: [SIDE_LENGTH, w, t], face: "top", mat: SIDE_MATERIAL, cuts: [{ u: [SIDE_LENGTH - t, SIDE_LENGTH], v: [0, w], depth: t / 2 }] }),
  k.box("End board", { at: [SIDE_LENGTH - t / 2, w / 2, t + EXPLODE_GAP], size: [t, w, END_HEIGHT], mat: END_MATERIAL }),
]);
