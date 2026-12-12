import { assemble } from "../../../kit/model.mjs";
import { STAIR } from "../../../kit/dimensions.mjs";
import { FLIGHT, GUARD_SIDES_PARAM, flightSize, guardSides, stairFlight, stairGuard } from "../../../kit/stairs.mjs";

const SPINE = { width: 0.1, depth: 0.2, grip: 0.04, start: 0.12 }; // the steel box beam: how deep it is, how far it bites into a tread, and where it starts
const PLATE = { margin: 0.05, thickness: 0.01 };
const FLOOR = { tail: 0.3, thickness: 0.2 }; // the upper floor's edge slab, which the beam is bolted to

export const meta = {
  id: "open-riser-stair",
  name: "Open-riser stair",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "stair", "open riser", "floating stair", "mono stringer", "modern", "railing"],
  description: "A floating open-riser stair: oak treads with no risers, carried by one steel box spine that stands on a base plate and runs into the upper floor, with a newelled handrail and balusters on one side. 13 risers at 18 cm, 90 cm wide.",
  params: {
    risers: { default: 13, min: 6, max: 18 },
    width: { default: STAIR.width, min: 0.7, max: 1.4, unit: "m" },
    guards: GUARD_SIDES_PARAM,
  },
  size: (p) => flightSize({ width: p.width, risers: p.risers, tail: FLOOR.tail }, p.guards !== "none"),
};

export const variants = {
  default: { params: {}, requests: ["an open-riser stair", "a floating stair with a steel spine, 13 risers", "a modern open stair with oak treads"] },
  narrow: { params: { risers: 12, width: 0.8 }, requests: ["a narrow 80 cm floating stair", "a 12-riser open stair on a single stringer"] },
  open: { params: { guards: "none" }, requests: ["a floating stair with no handrail", "an open-riser stair without a guard"] },
};

export const build = (input) => assemble(meta, input, (k, { risers, width, guards }) => {
  const { rise, run } = STAIR, slope = rise / run, flight = { at: [0, 0, 0], width, risers };
  const topLine = (u) => slope * u - FLIGHT.tread + SPINE.grip, last = (risers - 1) * run + FLOOR.tail / 2;
  const footU = (PLATE.thickness + SPINE.depth - topLine(0)) / slope; // where the beam's underside meets the base plate
  const outline = [[SPINE.start, PLATE.thickness], [SPINE.start, topLine(SPINE.start)], [last, topLine(last)], [last, topLine(last) - SPINE.depth], [footU, PLATE.thickness]];
  return [
    stairFlight(k, { ...flight, tail: FLOOR.tail, open: true, stringers: 0, mat: "oak" }),
    k.box("Base plate", { at: [0, (SPINE.start + footU) / 2, 0], size: [2 * SPINE.width, footU - SPINE.start + 2 * PLATE.margin, PLATE.thickness], mat: "steel" }),
    k.prism("Spine", { across: "x", width: SPINE.width, outline, mat: "charcoal" }),
    k.box("Upper floor", { at: [0, (risers - 1) * run + FLOOR.tail / 2, risers * rise - FLOOR.thickness], size: [width, FLOOR.tail, FLOOR.thickness - FLIGHT.tread], mat: "concrete" }),
    ...guardSides(guards).map((side) => stairGuard(k, { ...flight, side, mat: "oak" })),
  ];
});
