import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";

const JAW = { thickness: 0.006, reach: 0.07 }; // the plates above and below the board, reaching over it
const BODY = { depth: 0.04, height: BOARD.thin + 2 * JAW.thickness };
const BUSHING = { radius: 0.011, reach: 0.012, bore: 0.0045 };
const SCREW = { radius: 0.005, height: 0.03 };
const KNOB = { radius: 0.017, height: 0.016 };
const BOARD_LENGTH = 0.1; // the part of the workpiece shown
const HOLE_PITCH = 0.038;

export const meta = {
  id: "dowelling-jig",
  name: "Dowelling jig",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "dowelling jig", "dowel", "drill guide", "joinery", "shop"],
  description: "A self-centering dowelling jig clamped over the edge of a 19 mm board: a steel body with hardened drill bushings (3 by default) that line up dowel holes, and a knob screw to clamp it.",
  params: { holes: { default: 3, min: 2, max: 6 } },
  size: (p) => [p.holes * HOLE_PITCH + 0.03, BUSHING.reach + BODY.depth + BOARD_LENGTH, BODY.height + SCREW.height + KNOB.height],
};

export const variants = {
  default: { params: {}, requests: ["a dowelling jig", "a three-hole self-centering dowel jig", "a woodworking dowel drilling guide"] },
  pair: { params: { holes: 2 }, requests: ["a two-hole dowelling jig", "a small dowel jig with two bushings"] },
  long: { params: { holes: 5 }, requests: ["a five-hole dowelling jig", "a long dowel jig for wide boards"] },
};

export const build = (input) => assemble(meta, input, (k, { holes }) => {
  const width = holes * HOLE_PITCH + 0.03, midZ = JAW.thickness + BOARD.thin / 2, bodyY = BUSHING.reach + BODY.depth / 2;
  const xs = Array.from({ length: holes }, (_, i) => (i - (holes - 1) / 2) * HOLE_PITCH);
  const topZ = BODY.height;
  return [
    k.box("Workpiece", { at: [0, BUSHING.reach + BODY.depth + BOARD_LENGTH / 2, JAW.thickness], size: [width, BOARD_LENGTH, BOARD.thin], mat: "pine" }),
    k.group("Body",
      k.box("Block", { at: [0, bodyY, 0], size: [width, BODY.depth, BODY.height], mat: "steel" }),
      k.box("Lower jaw", { at: [0, BUSHING.reach + BODY.depth + JAW.reach / 2, 0], size: [width, JAW.reach, JAW.thickness], mat: "steel" }),
      k.box("Upper jaw", { at: [0, BUSHING.reach + BODY.depth + JAW.reach / 2, topZ - JAW.thickness], size: [width, JAW.reach, JAW.thickness], mat: "steel" })),
    k.group("Bushings", ...xs.map((x, i) => k.cyl(`Bushing ${i + 1}`, { at: [x, 0, midZ], r: BUSHING.radius, h: BUSHING.reach, axis: "y", mat: "chrome" }))),
    k.cyl("Clamp screw", { at: [0, BUSHING.reach + BODY.depth + JAW.reach * 0.6, topZ], r: SCREW.radius, h: SCREW.height, mat: "chrome" }),
    k.cyl("Knob", { at: [0, BUSHING.reach + BODY.depth + JAW.reach * 0.6, topZ + SCREW.height], r: KNOB.radius, h: KNOB.height, mat: "black" }),
  ];
});
