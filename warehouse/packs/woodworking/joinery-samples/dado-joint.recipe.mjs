import { assemble } from "../../../kit/model.mjs";
import { EXPLODE_GAP, JOINT_STOCK } from "../../../kit/joinery.mjs";

const SIDE_LENGTH = 0.2; // the grooved board
const SHELF_HEIGHT = 0.1; // the board that stands in the groove
const DADO_DEPTH_SHARE = 0.5; // a dado is cut a third to a half the way through
const SIDE_MATERIAL = "oak", SHELF_MATERIAL = "walnut";

export const meta = {
  id: "dado-joint",
  name: "Dado joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "dado", "housing joint", "shelf joint", "sample"],
  description: "A dado (housing) joint: a groove cut across the grain of one board takes the edge of another, the shelf-in-a-carcase joint. The shelf board (walnut) is lifted out of the groove. 19 mm stock, 89 mm wide by default.",
  params: JOINT_STOCK,
  size: (p) => [SIDE_LENGTH, p.width, p.thickness + EXPLODE_GAP + SHELF_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a dado joint", "a dado groove joint sample", "a woodworking housing joint, exploded"] },
  thick: { params: { thickness: 0.038 }, requests: ["a 38 mm thick dado joint", "a dado joint in 2x stock"] },
  wide: { params: { width: 0.14 }, requests: ["a wide dado joint", "a dado joint with 14 cm boards"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness: t, width: w }) => [
  k.relief("Grooved board", { at: [SIDE_LENGTH / 2, w / 2, 0], size: [SIDE_LENGTH, w, t], face: "top", mat: SIDE_MATERIAL, cuts: [{ u: [(SIDE_LENGTH - t) / 2, (SIDE_LENGTH + t) / 2], v: [0, w], depth: DADO_DEPTH_SHARE * t }] }),
  k.box("Shelf board", { at: [SIDE_LENGTH / 2, w / 2, t + EXPLODE_GAP], size: [t, w, SHELF_HEIGHT], mat: SHELF_MATERIAL }),
]);
