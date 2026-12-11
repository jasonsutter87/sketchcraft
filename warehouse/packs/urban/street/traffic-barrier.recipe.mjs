import { assemble } from "../../../kit/model.mjs";

const LEG_SIZE = 0.05;
const LEG_SPREAD = 0.3; // how far each leg's foot stands out from the rails, front and back
const LEG_INSET = 0.12; // the A-frames stand this far in from each end
const RAIL_HEIGHT = 0.2; // an 8 in board
const RAIL_THICKNESS = 0.04;
const RAIL_GAP = 0.1; // between the two rails
const STRIPE_WIDTH = 0.2;
const SIDES = [-1, 1]; // each A-frame leans out to the front and the back

/** the A-frame legs: how far they lean, where they pivot, how long each is and how far its foot reaches from centre */
function legGeometry(height) {
  const tilt = Math.atan(LEG_SPREAD / height), sin = Math.sin(tilt), cos = Math.cos(tilt);
  const pivotZ = height - (LEG_SIZE / 2) * sin; // the leg's top corner reaches the top of the barrier
  const length = (pivotZ - (LEG_SIZE / 2) * sin) / cos; // and its lowest corner touches the ground
  return { degrees: (tilt * 180) / Math.PI, pivotZ, length, halfDepth: length * sin + (LEG_SIZE / 2) * cos };
}

export const meta = {
  id: "traffic-barrier",
  name: "Traffic barrier",
  category: "Urban",
  pack: "Street",
  tags: ["road", "safety", "barricade", "sawhorse", "construction", "traffic"],
  description: "A Type I sawhorse barricade: two A-frame legs and two striped orange and white rails. 1 m tall and 1.8 m long by default.",
  params: {
    length: { default: 1.8, min: 1, max: 3, unit: "m" },
    height: { default: 1, min: 0.8, max: 1.3, unit: "m" },
  },
  size: (p) => [p.length, 2 * legGeometry(p.height).halfDepth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a traffic barrier", "a road sawhorse barricade 1.8 m long", "an orange and white striped barricade with A-frame legs"] },
  short: { params: { length: 1.2 }, requests: ["a short 1.2 m road barrier", "a small sawhorse barricade, 1.2 meters wide"] },
  long: { params: { length: 2.4 }, requests: ["a long 2.4 m traffic barricade", "a wide striped road barrier, 2.4 m"] },
};

export const build = (input) => assemble(meta, input, (k, { length, height }) => {
  const { degrees, pivotZ, length: legLength } = legGeometry(height);
  const frame = (x) => k.group("A-frame", ...SIDES.map((side) => k.box("Leg", {
    at: [x, 0, pivotZ - legLength], size: [LEG_SIZE, LEG_SIZE, legLength], mat: "white",
    rot: { center: [x, 0, pivotZ], axis: [1, 0, 0], angle: side * degrees },
  })));
  const stripes = Math.round(length / STRIPE_WIDTH), stripeW = length / stripes;
  const rail = (name, top) => k.group(name, ...Array.from({ length: stripes }, (_, i) => k.box(`Stripe ${i + 1}`, {
    at: [-length / 2 + (i + 0.5) * stripeW, 0, top - RAIL_HEIGHT], size: [stripeW, RAIL_THICKNESS, RAIL_HEIGHT], mat: i % 2 ? "white" : "safetyOrange",
  })));
  const legX = length / 2 - LEG_INSET;
  return [frame(-legX), frame(legX), rail("Top rail", height), rail("Lower rail", height - RAIL_HEIGHT - RAIL_GAP)];
});
