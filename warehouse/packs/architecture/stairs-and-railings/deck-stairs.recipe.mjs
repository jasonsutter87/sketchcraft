import { assemble } from "../../../kit/model.mjs";
import { GUARD_SIDES_PARAM, FLIGHT, GUARD, flightSize, guardSides, stairFlight, stairGuard } from "../../../kit/stairs.mjs";
import { OUTDOOR_WOOD_PARAM } from "../../../kit/fixtures.mjs";

const DECK_RISE = 0.17; // under the 19.6 cm limit for a deck stair
const RUN = 0.28;
const STRINGER_SPACING = 0.45; // the most a 2x12 stringer may be spaced for 2x6 treads
const DECK = { tail: 0.45, joist: 0.185 };
const PAD = { thickness: 0.06, margin: 0.1, front: 0.35, back: 0.25 }; // the concrete landing pad: wider than the stair, this far in front of and behind the first riser

export const meta = {
  id: "deck-stairs",
  name: "Deck stairs",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "stair", "deck stairs", "outdoor stair", "porch steps", "exterior stair", "railing"],
  description: "Exterior deck stairs: notched 2x12 pine stringers (three, spread no more than 45 cm), open risers, two-board cedar treads and a deck edge on a rim joist and posts, landing on a concrete pad. 4 risers at 17 cm, 1.2 m wide with a rail on one side by default.",
  params: {
    risers: { default: 4, min: 2, max: 7 },
    width: { default: 1.2, min: 0.9, max: 2, unit: "m" },
    guards: { ...GUARD_SIDES_PARAM, default: "one" },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => {
    const [, depth, height] = flightSize({ width: p.width, risers: p.risers, rise: DECK_RISE, run: RUN, tail: DECK.tail }, p.guards !== "none");
    return [p.width + 2 * PAD.margin, depth - FLIGHT.nosing + PAD.front, PAD.thickness + height];
  },
};

export const variants = {
  default: { params: {}, requests: ["deck stairs", "a four-step deck staircase with a handrail", "exterior stairs for a deck, 1.2 m wide"] },
  low: { params: { risers: 3, width: 0.9, guards: "none" }, requests: ["low three-step deck stairs, no rail", "a short porch step set, 90 cm wide"] },
  wide: { params: { risers: 6, width: 1.5, guards: "both", wood: "pine" }, requests: ["wide six-riser deck stairs with rails both sides", "a pine deck staircase, 1.5 m wide"] },
};

export const build = (input) => assemble(meta, input, (k, { risers, width, guards, wood }) => {
  const flight = { at: [0, 0, PAD.thickness], width, risers, rise: DECK_RISE, run: RUN }, deckY = (risers - 1) * RUN, deckZ = PAD.thickness + risers * DECK_RISE;
  const stringers = Math.ceil((width - FLIGHT.stringer) / STRINGER_SPACING) + 1;
  const postX = (s) => s * (width / 2 - GUARD.newel / 2);
  return [
    k.box("Pad", { at: [0, (PAD.back - PAD.front) / 2, 0], size: [width + 2 * PAD.margin, PAD.front + PAD.back, PAD.thickness], mat: "concrete" }),
    stairFlight(k, { ...flight, tail: DECK.tail, open: true, stringers, treadBoards: 2, mat: wood, stringerMat: "pine" }),
    k.box("Rim joist", { at: [0, deckY + FLIGHT.stringer / 2, deckZ - FLIGHT.tread - DECK.joist], size: [width, FLIGHT.stringer, DECK.joist], mat: "pine" }),
    k.group("Deck posts", ...[-1, 1].map((s) => k.box("Post", { at: [postX(s), deckY + DECK.tail - GUARD.newel / 2, PAD.thickness], size: [GUARD.newel, GUARD.newel, deckZ - FLIGHT.tread - PAD.thickness], mat: "pine" }))),
    ...guardSides(guards).map((side) => stairGuard(k, { ...flight, side, mat: wood })),
  ];
});
