import { assemble } from "../../../kit/model.mjs";
import { SOFA_HEIGHT, UPHOLSTERY_PARAM, sofa } from "../../../kit/fixtures.mjs";

const DEPTH = 0.9;

export const meta = {
  id: "loveseat",
  name: "Loveseat",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "loveseat", "sofa", "seating", "upholstered", "furniture"],
  description: "A two-seat upholstered loveseat with arms, loose cushions and wooden legs. 1.5 m wide, 90 cm deep, with a seat 43 cm high and a back 85 cm high by default. Choose the covering.",
  params: {
    width: { default: 1.5, min: 1.2, max: 1.9, unit: "m" },
    upholstery: UPHOLSTERY_PARAM,
  },
  size: (p) => [p.width, DEPTH, SOFA_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a loveseat", "a two seat sofa, 1.5 m wide", "a small fabric couch for two"] },
  compact: { params: { width: 1.3 }, requests: ["a compact 1.3 m loveseat", "a tiny two-seater for a small flat"] },
  leather: { params: { upholstery: "leather", width: 1.7 }, requests: ["a brown leather loveseat", "a 1.7 m leather two seater"] },
};

export const build = (input) => assemble(meta, input, (k, { width, upholstery }) => sofa(k, { width, depth: DEPTH, seats: 2, mat: upholstery }));
