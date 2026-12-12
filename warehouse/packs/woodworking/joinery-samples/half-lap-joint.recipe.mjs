import { assemble } from "../../../kit/model.mjs";
import { EXPLODE_GAP, JOINT_LENGTH, JOINT_STOCK } from "../../../kit/joinery.mjs";

export const meta = {
  id: "half-lap-joint",
  name: "Half-lap joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "half lap", "lap joint", "frame joint", "sample"],
  description: "A corner half-lap: each board is cut away to half its thickness where they cross, so they lock flush. The upper board (walnut) is lifted off the lower (oak). 19 mm stock, 89 mm wide by default.",
  params: JOINT_STOCK,
  size: (p) => [JOINT_LENGTH + p.width, JOINT_LENGTH + p.width, 2 * p.thickness + EXPLODE_GAP],
};

export const variants = {
  default: { params: {}, requests: ["a half-lap joint", "a half lap corner joint sample", "a woodworking lap joint, exploded"] },
  thick: { params: { thickness: 0.038 }, requests: ["a 38 mm thick half-lap joint", "a half-lap joint in 2x stock"] },
  wide: { params: { width: 0.14 }, requests: ["a wide half-lap joint", "a half lap joint, 14 cm boards"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness: t, width: w }) => [
  k.relief("Lower board", { at: [(w - JOINT_LENGTH) / 2, w / 2, 0], size: [JOINT_LENGTH + w, w, t], face: "top", mat: "oak", cuts: [{ u: [JOINT_LENGTH, JOINT_LENGTH + w], v: [0, w], depth: t / 2 }] }),
  k.relief("Upper board", {
    at: [w / 2, (w + JOINT_LENGTH) / 2, t + EXPLODE_GAP], size: [w, w + JOINT_LENGTH, t], face: "bottom", mat: "walnut", cuts: [{ u: [0, w], v: [0, w], depth: t / 2 }],
  }),
]);
