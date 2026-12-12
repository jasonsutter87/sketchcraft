import { assemble } from "../../../kit/model.mjs";
import { EXPLODE_GAP, JOINT_LENGTH, JOINT_STOCK } from "../../../kit/joinery.mjs";

export const meta = {
  id: "bridle-joint",
  name: "Bridle joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "bridle joint", "open mortise", "frame joint", "sample"],
  description: "A corner bridle (open mortise and tenon): one board is slotted through its end, the other is cut to a tongue a third of its thickness that slides in. 38 mm stock, 89 mm wide by default.",
  params: { ...JOINT_STOCK, thickness: { default: 0.038, min: 0.019, max: 0.06, unit: "m" } },
  size: (p) => [JOINT_LENGTH + p.width, 2 * p.width + EXPLODE_GAP + JOINT_LENGTH, p.thickness],
};

export const variants = {
  default: { params: {}, requests: ["a bridle joint", "a bridle joint sample, exploded", "an open mortise and tenon corner"] },
  thin: { params: { thickness: 0.025 }, requests: ["a 25 mm bridle joint", "a bridle joint in thinner stock"] },
  wide: { params: { width: 0.12 }, requests: ["a wide bridle joint", "a bridle joint with 12 cm wide boards"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness: t, width: w }) => {
  const third = t / 3, shift = w + EXPLODE_GAP;
  return [
    k.relief("Slotted board", { at: [(w - JOINT_LENGTH) / 2, w / 2, 0], size: [JOINT_LENGTH + w, w, t], face: "right", mat: "oak", cuts: [{ u: [0, w], v: [third, 2 * third], depth: w }] }),
    k.group("Tongued board",
      k.box("Board", { at: [w / 2, shift + w + JOINT_LENGTH / 2, 0], size: [w, JOINT_LENGTH, t], mat: "walnut" }),
      k.box("Tongue", { at: [w / 2, shift + w / 2, third], size: [w, w, third], mat: "walnut" })),
  ];
});
