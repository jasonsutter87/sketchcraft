import { assemble } from "../../../kit/model.mjs";
import { JOINT_LENGTH, JOINT_STOCK, cornerJoint, cornerJointSize } from "../../../kit/joinery.mjs";

export const meta = {
  id: "through-dovetail",
  name: "Through dovetail joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "dovetail", "through dovetail", "corner joint", "sample"],
  description: "A through dovetail corner: three tails on one board lock into pin sockets on the other, the classic drawer and carcase joint. The tail board (oak) is pulled out of the pin board (walnut) so the joint reads. 19 mm stock, 89 mm wide by default.",
  params: { ...JOINT_STOCK, count: { default: 3, min: 2, max: 6 } },
  size: (p) => cornerJointSize({ ...p, length: JOINT_LENGTH }),
};

export const variants = {
  default: { params: {}, requests: ["a through dovetail joint", "a dovetail joint sample, exploded", "a woodworking dovetail corner joint"] },
  thick: { params: { thickness: 0.038 }, requests: ["a 38 mm thick through dovetail joint", "a heavy dovetail joint in 2x stock"] },
  wide: { params: { width: 0.14, count: 4 }, requests: ["a wide dovetail joint with four tails", "a 14 cm wide through dovetail sample"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness, width, count }) => cornerJoint(k, { kind: "dovetail", thickness, width, length: JOINT_LENGTH, count }));
