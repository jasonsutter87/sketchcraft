import { assemble } from "../../../kit/model.mjs";
import { SOFA_HEIGHT, UPHOLSTERY_PARAM, sofa } from "../../../kit/fixtures.mjs";

const DEPTH = 0.88;

export const meta = {
  id: "armchair",
  name: "Armchair",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "armchair", "chair", "seating", "upholstered", "furniture"],
  description: "An upholstered armchair with arms, one seat and one back cushion on four wooden legs. 85 cm wide, 88 cm deep, with a seat 43 cm high and a back 85 cm high by default. Choose the covering.",
  params: {
    width: { default: 0.85, min: 0.7, max: 1.2, unit: "m" },
    upholstery: UPHOLSTERY_PARAM,
  },
  size: (p) => [p.width, DEPTH, SOFA_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["an armchair", "an upholstered living room chair with arms", "a 85 cm wide fabric armchair"] },
  oversized: { params: { width: 1.05 }, requests: ["a big oversized armchair, 1.05 m", "a roomy reading chair"] },
  leather: { params: { upholstery: "leather" }, requests: ["a brown leather armchair", "a leather club chair"] },
};

export const build = (input) => assemble(meta, input, (k, { width, upholstery }) => sofa(k, { width, depth: DEPTH, seats: 1, mat: upholstery }));
