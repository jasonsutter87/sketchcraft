import { assemble } from "../../../kit/model.mjs";
import { swivelChair, swivelChairSize } from "../../../kit/fixtures.mjs";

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
  size: (p) => swivelChairSize(p),
};

export const variants = {
  default: { params: {}, requests: ["a desk chair", "an office chair with armrests on casters", "a swivel chair for a desk"] },
  armless: { params: { arms: 0 }, requests: ["a desk chair without arms", "a simple armless task chair"] },
  high: { params: { seatHeight: 0.54 }, requests: ["a tall desk chair, 54 cm seat", "an office chair raised for a standing desk"] },
};

export const build = (input) => assemble(meta, input, (k, p) => swivelChair(k, p));
