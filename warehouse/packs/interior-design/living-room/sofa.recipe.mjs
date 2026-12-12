import { assemble } from "../../../kit/model.mjs";
import { SOFA_HEIGHT, UPHOLSTERY_PARAM, sofa } from "../../../kit/fixtures.mjs";

const DEPTH = 0.92;

export const meta = {
  id: "sofa",
  name: "Sofa",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "sofa", "couch", "seating", "upholstered", "furniture"],
  description: "An upholstered sofa with arms, loose seat and back cushions and four wooden legs. Three seats, 2.1 m wide, 92 cm deep, with a seat 43 cm high and a back 85 cm high by default. Choose the covering.",
  params: {
    width: { default: 2.1, min: 1.6, max: 3, unit: "m" },
    seats: { default: 3, min: 2, max: 4, unit: "count" },
    upholstery: UPHOLSTERY_PARAM,
  },
  size: (p) => [p.width, DEPTH, SOFA_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a three seat sofa", "a 2.1 m fabric couch with cushions", "a living room sofa with arms"] },
  compact: { params: { width: 1.85 }, requests: ["a compact 3-seat sofa, 1.85 m", "a smaller couch for an apartment"] },
  leather: { params: { upholstery: "leather" }, requests: ["a brown leather sofa", "a three seat leather couch"] },
  large: { params: { width: 2.6, seats: 4 }, requests: ["a large four seat sofa, 2.6 m", "a big family couch with four cushions"] },
};

export const build = (input) => assemble(meta, input, (k, { width, seats, upholstery }) => sofa(k, { width, depth: DEPTH, seats, mat: upholstery }));
