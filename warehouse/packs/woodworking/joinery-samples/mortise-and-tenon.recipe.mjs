import { assemble } from "../../../kit/model.mjs";
import { EXPLODE_GAP, JOINT_LENGTH, JOINT_STOCK } from "../../../kit/joinery.mjs";

const UPRIGHT_HEIGHT = 0.12;
const LIFT = 2 * EXPLODE_GAP; // lifted well clear so the whole tenon shows
const TENON = { share: 0.4, reach: 0.75, shoulder: 0.012 }; // thickness as a share of the board's, length as a share of the rail's, and the shoulder on its width
const TENON_MATERIAL = "walnut", RAIL_MATERIAL = "oak";

export const meta = {
  id: "mortise-and-tenon",
  name: "Mortise and tenon joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "mortise and tenon", "tenon", "frame joint", "sample"],
  description: "A mortise and tenon: the post (walnut) ends in a tongue that is lifted out of the slot cut in the rail (oak), the strongest frame joint. 19 mm stock, 89 mm wide by default.",
  params: JOINT_STOCK,
  size: (p) => [JOINT_LENGTH, p.width, p.thickness + LIFT + TENON.reach * p.thickness + UPRIGHT_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a mortise and tenon joint", "a mortise and tenon sample, exploded", "a woodworking tenon joint"] },
  thick: { params: { thickness: 0.038 }, requests: ["a 38 mm thick mortise and tenon", "a heavy mortise and tenon joint in 2x stock"] },
  wide: { params: { width: 0.14 }, requests: ["a wide mortise and tenon joint", "a mortise and tenon with 14 cm boards"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness: t, width: w }) => {
  const reach = TENON.reach * t, tenonT = TENON.share * t, tenonW = w - 2 * TENON.shoulder, postZ = t + LIFT + reach;
  return [
    k.relief("Rail", {
      at: [0, w / 2, 0], size: [JOINT_LENGTH, w, t], face: "top", mat: RAIL_MATERIAL,
      cuts: [{ u: [(JOINT_LENGTH - tenonT) / 2, (JOINT_LENGTH + tenonT) / 2], v: [TENON.shoulder, TENON.shoulder + tenonW], depth: reach }],
    }),
    k.group("Post",
      k.box("Board", { at: [0, w / 2, postZ], size: [t, w, UPRIGHT_HEIGHT], mat: TENON_MATERIAL }),
      k.box("Tenon", { at: [0, w / 2, postZ - reach], size: [tenonT, tenonW, reach], mat: TENON_MATERIAL })),
  ];
});
