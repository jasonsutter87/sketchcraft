import { assemble } from "../../../kit/model.mjs";

const BAR_RADIUS = 0.0125;
const OFFSET = 0.08; // the bar's centre stands this far off the wall
const POST_RADIUS = 0.01;
const PLATE = { radius: 0.03, thickness: 0.012 };
const END_INSET = 0.03; // the mounting plates' centres stand this far in from the bar's ends
const DEPTH = OFFSET + BAR_RADIUS;

export const meta = {
  id: "towel-bar",
  name: "Towel bar",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "towel", "bar", "rail", "wall", "chrome", "accessory"],
  description: "A chrome wall-mounted towel bar on two round plates, 60 cm long and mounted 1.2 m up by default. The wall is the plane y = 0 and the bar stands out toward -Y.",
  params: {
    length: { default: 0.6, min: 0.3, max: 1, unit: "m" },
    mountHeight: { default: 1.2, min: 0.9, max: 1.5, unit: "m" },
  },
  size: (p) => [p.length, DEPTH, 2 * PLATE.radius],
};

export const variants = {
  default: { params: {}, requests: ["a towel bar", "a 60 cm chrome towel bar on the wall", "a bathroom towel rail with two mounting plates"] },
  short: { params: { length: 0.45 }, requests: ["a short 45 cm towel bar", "a small chrome hand towel bar"] },
  long: { params: { length: 0.9 }, requests: ["a long 90 cm bath towel bar", "a 36 inch chrome towel rail"] },
};

export const build = (input) => assemble(meta, input, (k, { length, mountHeight: z }) => {
  const ends = [-1, 1].map((side) => side * (length / 2 - END_INSET));
  return [
    k.cyl("Bar", { at: [-length / 2, -OFFSET, z], r: BAR_RADIUS, h: length, axis: "x", mat: "chrome" }),
    k.group("Mounts", ...ends.map((x) => k.group("Mount",
      k.cyl("Plate", { at: [x, -PLATE.thickness, z], r: PLATE.radius, h: PLATE.thickness, axis: "y", mat: "chrome" }),
      k.cyl("Post", { at: [x, -OFFSET, z], r: POST_RADIUS, h: OFFSET - PLATE.thickness, axis: "y", mat: "chrome" })))),
  ];
});
