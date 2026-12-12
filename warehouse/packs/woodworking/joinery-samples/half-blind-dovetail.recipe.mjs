import { assemble } from "../../../kit/model.mjs";
import { JOINT_LENGTH, JOINT_STOCK, cornerJoint, cornerJointSize } from "../../../kit/joinery.mjs";

export const meta = {
  id: "half-blind-dovetail",
  name: "Half-blind dovetail joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "dovetail", "half-blind dovetail", "drawer", "sample"],
  description: "A half-blind dovetail: the tails stop short, leaving a lip on the pin board so no end grain shows on the front, the drawer-front joint. The tail board (oak) is pulled out of the pin board (walnut) so the joint reads. 19 mm stock, 89 mm wide by default.",
  params: { ...JOINT_STOCK, count: { default: 3, min: 2, max: 6 } },
  size: (p) => cornerJointSize({ ...p, length: JOINT_LENGTH }),
};

export const variants = {
  default: { params: {}, requests: ["a half-blind dovetail joint", "a drawer front dovetail sample, exploded", "a half blind dovetail corner"] },
  thick: { params: { thickness: 0.038 }, requests: ["a thick half-blind dovetail joint, 38 mm", "a half-blind dovetail in 2x stock"] },
  wide: { params: { width: 0.14, count: 4 }, requests: ["a wide half-blind dovetail with four tails", "a 14 cm half-blind dovetail drawer joint"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness, width, count }) => cornerJoint(k, { kind: "half-blind", thickness, width, length: JOINT_LENGTH, count }));
