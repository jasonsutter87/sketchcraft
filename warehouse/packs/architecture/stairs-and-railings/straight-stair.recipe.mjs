import { assemble } from "../../../kit/model.mjs";
import { STAIR } from "../../../kit/dimensions.mjs";
import { GUARD_SIDES_PARAM, flightSize, guardSides, stairFlight, stairGuard } from "../../../kit/stairs.mjs";
import { WOOD_PARAM } from "../../../kit/fixtures.mjs";

export const meta = {
  id: "straight-stair",
  name: "Straight stair",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "stair", "staircase", "straight stair", "stairs", "railing"],
  description: "A straight flight of stairs: 13 risers at 18 cm with 28 cm treads (2.34 m up), closed notched stringers, treads with nosings, risers, a newelled handrail with balusters on one side and the floor above. 90 cm wide; choose the wood and the guards.",
  params: {
    risers: { default: 13, min: 6, max: 18 },
    width: { default: STAIR.width, min: 0.7, max: 1.6, unit: "m" },
    guards: GUARD_SIDES_PARAM,
    wood: WOOD_PARAM,
  },
  size: (p) => flightSize({ width: p.width, risers: p.risers }, p.guards !== "none"),
};

export const variants = {
  default: { params: {}, requests: ["a straight stair", "a straight staircase with 13 risers", "a stair with a handrail, 90 cm wide"] },
  tall: { params: { risers: 14, guards: "both", wood: "walnut" }, requests: ["a 14-riser straight staircase with rails on both sides", "a walnut stair with handrails both sides"] },
  wide: { params: { width: 1.2, risers: 12, guards: "none" }, requests: ["a wide 1.2 m straight stair with no rail", "a 12-riser open entry stair"] },
};

export const build = (input) => assemble(meta, input, (k, { risers, width, guards, wood }) => {
  const flight = { at: [0, 0, 0], width, risers };
  return [
    stairFlight(k, { ...flight, mat: wood, stringerMat: wood }),
    ...guardSides(guards).map((side) => stairGuard(k, { ...flight, side, mat: wood })),
  ];
});
