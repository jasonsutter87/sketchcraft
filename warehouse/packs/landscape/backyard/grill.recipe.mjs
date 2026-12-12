import { assemble } from "../../../kit/model.mjs";
import { corners } from "../../../kit/shapes.mjs";
import { PULL_BAR_REACH, pullBar } from "../../../kit/fixtures.mjs";

const DEPTH = 0.6;
const LEG = { radius: 0.02, height: 0.5, inset: 0.05 };
const BODY = { z: 0.5, height: 0.45 };
const HOOD = { height: 0.27, shoulder: 0.15, topInset: 0.16 }; // shoulder: where the hood's slope starts, below its top
const SHELF = { width: 0.3, thickness: 0.03, depth: 0.45 };
const WHEEL = { radius: 0.06, width: 0.03 };
const KNOB = { radius: 0.025, reach: 0.03, spacing: 0.2 };
const CONTROL_Z = 0.75;

export const meta = {
  id: "grill",
  name: "Gas grill",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "grill", "barbecue", "bbq", "outdoor kitchen", "appliance"],
  description: "A gas barbecue on a cart: a black body on four legs with a row of control knobs, a domed lid with a chrome handle, two wheels and a folding side shelf each side. The grill body is 90 cm wide and 1.22 m tall with three burners by default (1.5 m with the shelves).",
  params: { width: { default: 0.9, min: 0.5, max: 1.4, unit: "m" } },
  size: (p) => [p.width + 2 * SHELF.width, DEPTH + PULL_BAR_REACH, BODY.z + BODY.height + HOOD.height],
};

export const variants = {
  default: { params: {}, requests: ["a gas grill", "a three burner barbecue with side shelves", "a backyard BBQ on a cart"] },
  compact: { params: { width: 0.6 }, requests: ["a small two burner grill", "a compact 60 cm barbecue for a balcony"] },
  large: { params: { width: 1.2 }, requests: ["a large four burner gas grill", "a big 1.2 m barbecue with a lid and shelves"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W }) => {
  const front = -DEPTH / 2, bodyTop = BODY.z + BODY.height, hoodTop = bodyTop + HOOD.height;
  const knobs = Math.max(2, Math.round(W / KNOB.spacing) - 1), knobX = (i) => (i - (knobs - 1) / 2) * KNOB.spacing;
  const outline = (y, z) => [-W / 2, y, z];
  const legX = W / 2 - LEG.inset, legY = DEPTH / 2 - LEG.inset;
  return [
    k.group("Legs", ...corners(legX, legY).map(([x, y]) => k.cyl("Leg", { at: [x, y, 0], r: LEG.radius, h: LEG.height, mat: "steel" }))),
    k.group("Wheels", ...[-1, 1].map((side) => k.cyl("Wheel", { at: [side > 0 ? legX + LEG.radius : -(legX + LEG.radius) - WHEEL.width, legY - WHEEL.radius * 0.2, WHEEL.radius], r: WHEEL.radius, h: WHEEL.width, axis: "x", mat: "black" }))),
    k.box("Body", { at: [0, 0, BODY.z], size: [W, DEPTH, BODY.height], mat: "castIron" }),
    k.extrude("Lid", { points: [outline(front, bodyTop), outline(-front, bodyTop), outline(-front, bodyTop + HOOD.shoulder), outline(-front - HOOD.topInset, hoodTop), outline(front + HOOD.topInset, hoodTop), outline(front, bodyTop + HOOD.shoulder)], dist: W, toward: [1, 0, 0], mat: "black" }),
    pullBar(k, { at: [0, front, bodyTop + HOOD.shoulder - 0.02], length: W * 0.8 }),
    k.group("Knobs", ...Array.from({ length: knobs }, (_, i) => k.cyl(`Knob ${i + 1}`, { at: [knobX(i), front - KNOB.reach, CONTROL_Z], r: KNOB.radius, h: KNOB.reach, axis: "y", mat: "steel" }))),
    k.group("Shelves", ...[-1, 1].map((side) => k.box("Shelf", { at: [side * (W / 2 + SHELF.width / 2), 0, bodyTop - SHELF.thickness], size: [SHELF.width, SHELF.depth, SHELF.thickness], mat: "steel" }))),
  ];
});
