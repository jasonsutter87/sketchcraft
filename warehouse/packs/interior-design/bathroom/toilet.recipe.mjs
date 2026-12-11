import { assemble } from "../../../kit/model.mjs";

const WIDTH = 0.37; // across the seat
const SEAT_RADIUS = WIDTH / 2;
const SEAT_THICKNESS = 0.03;
const LID_THICKNESS = 0.02;
const BOWL_INSET = 0.012; // the bowl is a little narrower than the seat
const FRONT_Y = -0.35; // the nose of the seat
const SEAT_BACK_Y = 0.15; // where the seat meets the tank
const BASE = { height: 0.15, inset: 0.05 }; // the foot is the bowl's shape, narrower
const TANK = { width: 0.38, depth: 0.19, height: 0.4, backY: 0.35, belowSeat: 0.09, lid: 0.025, lidOverhang: 0.005 };
const BUTTON = { radius: 0.025, height: 0.012 };
const TANK_TOP_ABOVE_SEAT = TANK.height - TANK.belowSeat;

export const meta = {
  id: "toilet",
  name: "Toilet",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "toilet", "wc", "fixture", "plumbing", "porcelain"],
  description: "A two-piece elongated toilet: porcelain bowl and tank, white seat and lid, chrome flush button. The seat is 42 cm high by default (standard 40-43 cm).",
  params: { seatHeight: { default: 0.42, min: 0.3, max: 0.5, unit: "m" } },
  size: (p) => [TANK.width + 2 * TANK.lidOverhang, TANK.backY + TANK.lidOverhang - FRONT_Y, p.seatHeight + TANK_TOP_ABOVE_SEAT + TANK.lid + BUTTON.height],
};

export const variants = {
  default: { params: {}, requests: ["a toilet", "a standard toilet with a 42 cm seat", "a two-piece bathroom toilet with a tank"] },
  "comfort-height": { params: { seatHeight: 0.46 }, requests: ["a comfort height toilet, 46 cm seat", "an ADA accessible toilet with a taller seat"] },
  child: { params: { seatHeight: 0.3 }, requests: ["a small child-height toilet, 30 cm", "a low kids' toilet"] },
};

export const build = (input) => assemble(meta, input, (k, { seatHeight }) => {
  const nose = FRONT_Y + SEAT_RADIUS; // centre of the seat's rounded front
  // a seat-shaped slab: a round nose and a square back, grown or shrunk by `inset`
  const slab = (name, { z, h, inset, mat }) => k.group(name,
    k.cyl("Nose", { at: [0, nose, z], r: SEAT_RADIUS - inset, h, mat }),
    k.box("Back", { at: [0, (nose + SEAT_BACK_Y) / 2, z], size: [WIDTH - 2 * inset, SEAT_BACK_Y - nose, h], mat }));
  const seatBottom = seatHeight - SEAT_THICKNESS, tankZ = seatHeight - TANK.belowSeat;
  return [
    slab("Base", { z: 0, h: BASE.height, inset: BASE.inset, mat: "porcelain" }),
    slab("Bowl", { z: BASE.height, h: seatBottom - BASE.height, inset: BOWL_INSET, mat: "porcelain" }),
    slab("Seat", { z: seatBottom, h: SEAT_THICKNESS, inset: 0, mat: "white" }),
    slab("Lid", { z: seatHeight, h: LID_THICKNESS, inset: BOWL_INSET / 2, mat: "white" }),
    k.group("Tank",
      k.box("Tank body", { at: [0, TANK.backY - TANK.depth / 2, tankZ], size: [TANK.width, TANK.depth, TANK.height], mat: "porcelain" }),
      k.box("Tank lid", { at: [0, TANK.backY - TANK.depth / 2 + TANK.lidOverhang / 2, tankZ + TANK.height], size: [TANK.width + 2 * TANK.lidOverhang, TANK.depth + TANK.lidOverhang, TANK.lid], mat: "porcelain" }),
      k.cyl("Flush button", { at: [0, TANK.backY - TANK.depth / 2, tankZ + TANK.height + TANK.lid], r: BUTTON.radius, h: BUTTON.height, mat: "chrome" })),
  ];
});
