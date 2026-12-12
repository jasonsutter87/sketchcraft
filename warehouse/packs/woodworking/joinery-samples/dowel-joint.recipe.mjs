import { assemble } from "../../../kit/model.mjs";
import { EXPLODE_GAP, JOINT_LENGTH, JOINT_STOCK } from "../../../kit/joinery.mjs";

const DOWEL = { radius: 0.004, length: 0.04, hole: 0.009 }; // an 8 mm dowel, 40 mm long, in a slightly larger socket
const SEATED = DOWEL.length / 2; // half of each dowel sits in each board
const BOARD_MATERIAL = "oak", MATING_MATERIAL = "walnut", PEG_MATERIAL = "pine";

export const meta = {
  id: "dowel-joint",
  name: "Dowel joint",
  category: "Woodworking",
  pack: "Joinery samples",
  tags: ["woodworking", "joinery", "dowel", "edge joint", "glue-up", "sample"],
  description: "A doweled edge joint: two boards glued edge to edge, held in line by round dowels. The dowels (pine) stay in the first board (oak); the second (walnut) is pulled away to show its sockets. 19 mm stock, 89 mm wide by default.",
  params: { ...JOINT_STOCK, dowels: { default: 3, min: 2, max: 5 } },
  size: (p) => [JOINT_LENGTH, 2 * p.width + EXPLODE_GAP + SEATED, p.thickness],
};

export const variants = {
  default: { params: {}, requests: ["a dowel joint", "a doweled edge joint sample", "a woodworking dowel joint, exploded"] },
  thick: { params: { thickness: 0.038, dowels: 2 }, requests: ["a 38 mm thick dowel joint", "a dowel joint in 2x stock"] },
  wide: { params: { width: 0.14, dowels: 4 }, requests: ["a wide dowel joint with four dowels", "a dowel joint, 14 cm boards"] },
};

export const build = (input) => assemble(meta, input, (k, { thickness: t, width: w, dowels }) => {
  const pitch = JOINT_LENGTH / dowels, xs = Array.from({ length: dowels }, (_, i) => -JOINT_LENGTH / 2 + (i + 0.5) * pitch);
  const mateY = w + EXPLODE_GAP + SEATED;
  return [
    k.box("Board", { at: [0, w / 2, 0], size: [JOINT_LENGTH, w, t], mat: BOARD_MATERIAL }),
    k.group("Dowels", ...xs.map((x, i) => k.cyl(`Dowel ${i + 1}`, { at: [x, w - SEATED, t / 2], r: DOWEL.radius, h: DOWEL.length, axis: "y", mat: PEG_MATERIAL }))),
    k.relief("Mating board", {
      at: [0, mateY + w / 2, 0], size: [JOINT_LENGTH, w, t], face: "front", mat: MATING_MATERIAL,
      cuts: xs.map((x) => ({ u: [JOINT_LENGTH / 2 + x - DOWEL.hole / 2, JOINT_LENGTH / 2 + x + DOWEL.hole / 2], v: [(t - DOWEL.hole) / 2, (t + DOWEL.hole) / 2], depth: SEATED + 0.002 })),
    }),
  ];
});
