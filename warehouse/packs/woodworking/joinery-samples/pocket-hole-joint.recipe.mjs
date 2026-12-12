import { assemble } from "../../../kit/model.mjs";
import { EXPLODE_GAP, JOINT_LENGTH, JOINT_STOCK } from "../../../kit/joinery.mjs";

const UPRIGHT_HEIGHT = 0.12;
const POCKET = { width: 0.026, height: 0.045, depthShare: 0.7 }; // the angled counterbore: its share of the board's thickness
const SCREW = { radius: 0.005, headRadius: 0.01, headHeight: 0.004, angle: 15, seated: 0.015 }; // seated: how far it stands up out of the seat board
const SEAT_MATERIAL = "oak", UPRIGHT_MATERIAL = "walnut";

export const meta = {
  id: "pocket-hole-joint",
  name: "Pocket-hole joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "pocket hole", "pocket screw", "kreg", "sample"],
  description: "A pocket-hole joint: a pocket drilled at an angle in the end of one board (walnut) lets a screw run into the face of the other (oak), a quick frame and cabinet joint with no clamps. The upright board is lifted off. 19 mm stock, 89 mm wide by default.",
  params: JOINT_STOCK,
  size: (p) => [JOINT_LENGTH, p.width, p.thickness + SCREW.seated + EXPLODE_GAP + UPRIGHT_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a pocket-hole joint", "a pocket screw joint sample", "a woodworking pocket hole joint, exploded"] },
  thick: { params: { thickness: 0.038 }, requests: ["a 38 mm thick pocket-hole joint", "a pocket hole joint in 2x stock"] },
  wide: { params: { width: 0.14 }, requests: ["a wide pocket-hole joint", "a pocket-hole joint with 14 cm boards"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness: t, width: w }) => {
  const lift = t + SCREW.seated + EXPLODE_GAP, pivot = [0, w / 2, t];
  return [
    k.box("Seat board", { at: [0, w / 2, 0], size: [JOINT_LENGTH, w, t], mat: SEAT_MATERIAL }),
    k.turned("Screw", { center: pivot, axis: [0, 1, 0], angle: SCREW.angle },
      k.cyl("Shank", { at: [0, w / 2, t / 2], r: SCREW.radius, h: t / 2 + SCREW.seated, mat: "steel" }),
      k.cyl("Head", { at: [0, w / 2, t + SCREW.seated], r: SCREW.headRadius, h: SCREW.headHeight, mat: "steel" })),
    k.relief("Upright board", {
      at: [0, w / 2, lift], size: [t, w, UPRIGHT_HEIGHT], face: "right", mat: UPRIGHT_MATERIAL,
      cuts: [{ u: [(w - POCKET.width) / 2, (w + POCKET.width) / 2], v: [0, POCKET.height], depth: POCKET.depthShare * t }],
    }),
  ];
});
