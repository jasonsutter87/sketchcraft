import { assemble } from "../../../kit/model.mjs";
import { swivelChair, swivelChairSize } from "../../../kit/fixtures.mjs";

const COVERINGS = ["charcoal", "leather", "fabric", "sage"];

export const meta = {
  id: "office-chair",
  name: "Office chair",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "chair", "swivel chair", "executive chair", "task chair", "seating"],
  description: "An office swivel chair on a five-star casters base with a gas-lift column, upholstered seat, armrests and a tall back (65 cm cushion by default; the task variant has a shorter back and no arms). 46 cm seat height. Choose the covering.",
  params: {
    seatHeight: { default: 0.46, min: 0.4, max: 0.55, unit: "m" },
    backHeight: { default: 0.65, min: 0.4, max: 0.8, unit: "m" },
    arms: { default: 1, options: [0, 1] },
    covering: { default: "charcoal", options: COVERINGS },
  },
  size: (p) => swivelChairSize(p),
};

export const variants = {
  default: { params: {}, requests: ["an office chair", "a high back swivel office chair with arms", "an ergonomic desk chair on casters"] },
  task: { params: { backHeight: 0.42, arms: 0, covering: "sage" }, requests: ["a task chair with a short back and no arms", "a simple green office task chair"] },
  executive: { params: { backHeight: 0.8, covering: "leather", seatHeight: 0.5 }, requests: ["a tall leather executive office chair", "an executive chair with a high back"] },
};

export const build = (input) => assemble(meta, input, (k, { seatHeight, backHeight, arms, covering }) => swivelChair(k, { seatHeight, backHeight, arms, mat: covering }));
