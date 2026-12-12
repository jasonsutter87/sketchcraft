import { assemble } from "../../../kit/model.mjs";
import { JOINT_LENGTH, JOINT_STOCK, cornerJoint, cornerJointSize } from "../../../kit/joinery.mjs";

export const meta = {
  id: "box-joint",
  name: "Box joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "box joint", "finger joint", "corner joint", "sample"],
  description: "A box (finger) joint: square fingers alternate between the two boards, easy to cut on a table saw jig. The tail board (oak) is pulled out of the pin board (walnut) so the joint reads. 19 mm stock, 89 mm wide by default.",
  params: { ...JOINT_STOCK, count: { default: 3, min: 2, max: 6 } },
  size: (p) => cornerJointSize({ ...p, length: JOINT_LENGTH }),
};

export const variants = {
  default: { params: {}, requests: ["a box joint", "a finger joint corner sample, exploded", "a woodworking box joint"] },
  thick: { params: { thickness: 0.038 }, requests: ["a 38 mm thick box joint", "a heavy finger joint in 2x stock"] },
  wide: { params: { width: 0.14, count: 5 }, requests: ["a wide box joint with five fingers", "a 14 cm wide finger joint sample"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness, width, count }) => cornerJoint(k, { kind: "box", thickness, width, length: JOINT_LENGTH, count }));
