import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";

const BLOCK = { depth: 0.13, thickness: 0.02, heel: { depth: 0.02, drop: 0.012 }, handle: { height: 0.07, post: 0.025, bar: 0.025 } };
const STICK = { length: 0.3, width: 0.04, notch: [0.03, 0.015] };
const SOLE_MATERIAL = "black", BODY_MATERIAL = "birchPly";

export const meta = {
  id: "push-block",
  name: "Push block",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "push block", "push stick", "jointer", "table saw", "safety", "shop"],
  description: "A push block or push stick keeps your hands clear of the blade or the jointer. The block has a rubber sole, a heel that hooks the stock's end and an arched handle; the stick is a long board with a notched heel. 16 x 13 cm, handle 9 cm tall by default.",
  params: {
    style: { default: "block", options: ["block", "stick"] },
    width: { default: 0.16, min: 0.08, max: 0.3, unit: "m" },
  },
  size: (p) => (p.style === "stick" ? [STICK.length, STICK.width, BOARD.thin] : [p.width, BLOCK.depth, BLOCK.heel.drop + BLOCK.thickness + BLOCK.handle.height]),
};

export const variants = {
  default: { params: {}, requests: ["a push block", "a table saw push block with a handle", "a jointer push block, 16 cm"] },
  wide: { params: { width: 0.24 }, requests: ["a wide push block, 24 cm", "a big jointer push block"] },
  stick: { params: { style: "stick" }, requests: ["a push stick", "a table saw push stick with a notched heel"] },
};

export const build = (input) => assemble(meta, input, (k, { style, width }) => {
  if (style === "stick") {
    const [notchLength, notchDepth] = STICK.notch, { length, width: w } = STICK;
    return [k.plan("Stick", { points: [[0, 0], [length, 0], [length, w - notchDepth], [length - notchLength, w - notchDepth], [length - notchLength, w], [0, w]], h: BOARD.thin, mat: BODY_MATERIAL })];
  }
  const { heel, handle, thickness, depth } = BLOCK, soleZ = heel.drop, bodyZ = soleZ + 0.004, bodyH = thickness - 0.004, topZ = soleZ + thickness;
  return [
    k.box("Sole", { at: [0, 0, soleZ], size: [width, depth, 0.004], mat: SOLE_MATERIAL }),
    k.box("Body", { at: [0, 0, bodyZ], size: [width, depth, bodyH], mat: BODY_MATERIAL }),
    k.box("Heel", { at: [0, depth / 2 - heel.depth / 2, 0], size: [width, heel.depth, heel.drop], mat: BODY_MATERIAL }),
    k.group("Handle",
      k.box("Front post", { at: [0, -depth * 0.3, topZ], size: [handle.post * 2, handle.post, handle.height - handle.bar], mat: BODY_MATERIAL }),
      k.box("Rear post", { at: [0, depth * 0.3, topZ], size: [handle.post * 2, handle.post, handle.height - handle.bar], mat: BODY_MATERIAL }),
      k.box("Bar", { at: [0, 0, topZ + handle.height - handle.bar], size: [handle.post * 2, depth * 0.6 + handle.post, handle.bar], mat: BODY_MATERIAL })),
  ];
});
