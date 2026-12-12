import { assemble } from "../../../kit/model.mjs";
import { STAIR } from "../../../kit/dimensions.mjs";
import { FLIGHT, GUARD, GUARD_SIDES_PARAM, flightSize, guardSides, stairFlight, stairGuard } from "../../../kit/stairs.mjs";
import { WOOD_PARAM } from "../../../kit/fixtures.mjs";

const UPPER_TAIL = 0.3; // floor behind the last riser
const TURN = -90; // the upper flight turns to the right
const POST = GUARD.newel;

export const meta = {
  id: "l-stair",
  name: "L-shaped stair",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "stair", "staircase", "l-shaped stair", "landing", "quarter turn", "railing"],
  description: "An L-shaped stair with a landing: a lower flight of 7 risers climbs to a square landing, then the upper flight of 6 turns right and climbs to the floor above. 18 cm risers, 28 cm treads, 90 cm wide, with newelled handrails on the outer sides and posts under the landing and the upper floor.",
  params: {
    lower: { default: 7, min: 4, max: 10 },
    upper: { default: 6, min: 4, max: 10 },
    width: { default: STAIR.width, min: 0.8, max: 1.4, unit: "m" },
    guards: GUARD_SIDES_PARAM,
    wood: WOOD_PARAM,
  },
  size: (p) => {
    const foot = footLength(), upper = flightSize({ width: p.width, risers: p.upper, tail: UPPER_TAIL }, p.guards !== "none");
    return [p.width - foot + (p.upper - 1) * STAIR.run + UPPER_TAIL, (p.lower - 1) * STAIR.run + p.width + FLIGHT.nosing, Math.max(p.lower * STAIR.rise + upper[2], flightSize({ width: p.width, risers: p.lower, tail: p.width }, p.guards !== "none")[2])];
  },
};

export const variants = {
  default: { params: {}, requests: ["an L-shaped stair with a landing", "a quarter-turn staircase with 13 risers", "an L stair with a square landing and handrails"] },
  long: { params: { lower: 9, upper: 8, wood: "walnut", guards: "both" }, requests: ["a tall L-shaped stair, 17 risers, walnut", "an L-shaped staircase with rails on both sides"] },
  open: { params: { lower: 5, upper: 5, width: 1.1, guards: "none", wood: "pine" }, requests: ["a short wide L-shaped stair with no rail", "a pine quarter-turn stair, 10 risers"] },
};

/** how far back from the landing's edge the upper flight starts, so its first stringer foot stands on the landing */
const footLength = () => (FLIGHT.throat * STAIR.run) / STAIR.rise;

export const build = (input) => assemble(meta, input, (k, { lower, upper, width, guards, wood }) => {
  const { rise, run } = STAIR, landingY = (lower - 1) * run + width / 2, startX = width / 2 - footLength(), landingZ = lower * rise;
  const sides = guardSides(guards);
  const lowerFlight = { at: [0, 0, 0], width, risers: lower };
  const upperFlight = { at: [startX, landingY, landingZ], width, risers: upper };
  const postX = (s) => s * (width / 2 - POST / 2), supportHeight = (rises) => rises * rise - FLIGHT.tread;
  const upperEnd = startX + (upper - 1) * run + UPPER_TAIL - POST / 2;
  const post = (label, x, y, rises) => k.box(label, { at: [x, y, 0], size: [POST, POST, supportHeight(rises)], mat: wood });
  return [
    stairFlight(k, { ...lowerFlight, name: "Lower flight", tail: width, mat: wood }),
    ...sides.map((side) => stairGuard(k, { ...lowerFlight, side, mat: wood })),
    k.group("Landing posts", ...[-1, 1].map((s) => post("Post", postX(s), (lower - 1) * run + width - POST / 2, lower))),
    k.turned("Upper flight", { center: [startX, landingY, 0], axis: [0, 0, 1], angle: TURN },
      stairFlight(k, { ...upperFlight, tail: UPPER_TAIL, mat: wood }),
      ...sides.map((side) => stairGuard(k, { ...upperFlight, side, mat: wood }))),
    k.group("Floor posts", ...[-1, 1].map((s) => post("Post", upperEnd, landingY - s * (width / 2 - POST / 2), lower + upper))),
  ];
});
