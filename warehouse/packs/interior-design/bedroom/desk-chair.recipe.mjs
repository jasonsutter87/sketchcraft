import { assemble } from "../../../kit/model.mjs";

const SEAT = { width: 0.54, depth: 0.52, thickness: 0.06, rise: 0.02 };
const BASE = { arms: 5, reach: 0.26, width: 0.045, thickness: 0.03, casterRadius: 0.025, casterHeight: 0.05 };
const COLUMN_RADIUS = 0.03;
const BACK = { width: 0.5, thickness: 0.07, height: 0.48, above: 0.14, postWidth: 0.05, postDepth: 0.03 };
const ARM = { post: 0.03, height: 0.2, pad: { width: 0.06, depth: 0.26, thickness: 0.03 }, gap: 0.01 };

export const meta = {
  id: "desk-chair",
  name: "Desk chair",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "chair", "desk chair", "office chair", "seating", "furniture"],
  description: "An office desk chair on a five-star base with casters: a gas-lift column, an upholstered seat and back and optional armrests. The seat is 46 cm high and the back reaches 1.1 m by default.",
  params: {
    seatHeight: { default: 0.46, min: 0.4, max: 0.55, unit: "m" },
    arms: { default: 1, options: [0, 1] },
  },
  size: (p) => [SEAT.width + p.arms * 2 * (ARM.gap + ARM.pad.width), SEAT.depth, p.seatHeight + BACK.above + BACK.height - SEAT.rise],
};

export const variants = {
  default: { params: {}, requests: ["a desk chair", "an office chair with armrests on casters", "a swivel chair for a desk"] },
  armless: { params: { arms: 0 }, requests: ["a desk chair without arms", "a simple armless task chair"] },
  high: { params: { seatHeight: 0.54 }, requests: ["a tall desk chair, 54 cm seat", "an office chair raised for a standing desk"] },
};

export const build = (input) => assemble(meta, input, (k, { seatHeight, arms }) => {
  const seatZ = seatHeight - SEAT.thickness - SEAT.rise, baseZ = BASE.casterHeight, spin = 360 / BASE.arms;
  const star = (name, make) => k.group(name, ...Array.from({ length: BASE.arms }, (_, i) => make(i * spin + 180)));
  return [
    k.group("Base",
      star("Legs", (angle) => k.box("Leg", { at: [0, BASE.reach / 2, baseZ], size: [BASE.width, BASE.reach, BASE.thickness], mat: "castIron", rot: { center: [0, 0, baseZ], axis: [0, 0, 1], angle } })),
      star("Casters", (angle) => {
        const a = (angle * Math.PI) / 180, r = BASE.reach - BASE.casterRadius;
        return k.cyl("Caster", { at: [-r * Math.sin(a), r * Math.cos(a), 0], r: BASE.casterRadius, h: BASE.casterHeight, mat: "black" });
      })),
    k.cyl("Column", { at: [0, 0, baseZ + BASE.thickness], r: COLUMN_RADIUS, h: seatZ - baseZ - BASE.thickness, mat: "chrome" }),
    k.cushion("Seat", { at: [0, 0, seatZ], size: [SEAT.width, SEAT.depth, SEAT.thickness], mat: "charcoal", rise: SEAT.rise }),
    k.box("Back post", { at: [0, SEAT.depth / 2 - BACK.postDepth, seatZ + SEAT.thickness], size: [BACK.postWidth, BACK.postDepth, BACK.above], mat: "castIron" }),
    k.cushion("Back", { at: [0, SEAT.depth / 2 - BACK.thickness / 2, seatHeight + BACK.above - SEAT.rise], size: [BACK.width, BACK.thickness, BACK.height - SEAT.rise], mat: "charcoal", rise: SEAT.rise }),
    ...(arms ? [k.group("Arms", ...[-1, 1].map((side) => {
      const x = side * (SEAT.width / 2 + ARM.gap + ARM.pad.width / 2);
      return k.group("Arm", k.box("Post", { at: [x, 0, seatZ], size: [ARM.post, ARM.post, ARM.height + SEAT.thickness], mat: "castIron" }), k.box("Pad", { at: [x, 0, seatZ + SEAT.thickness + ARM.height], size: [ARM.pad.width, ARM.pad.depth, ARM.pad.thickness], mat: "black" }));
    }))] : []),
  ];
});
