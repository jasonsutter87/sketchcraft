import { assemble } from "../../../kit/model.mjs";
import { BAR_STOOL_HEIGHT } from "../../../kit/dimensions.mjs";

const SEAT = { radius: 0.19, thickness: 0.05 };
const LEG = { size: 0.03, reach: 0.12 }; // reach: the legs stand this far from the centre
const FOOTREST_HEIGHT = 0.25;
const RAIL = 0.02;
const BACK = { rise: 0.3, panelHeight: 0.14, panelThickness: 0.02 };

export const meta = {
  id: "bar-stool",
  name: "Bar stool",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "stool", "bar stool", "seating", "counter stool", "furniture"],
  description: "A bar stool: a round leather seat on four steel legs with a square footrest frame, with or without a low back. The seat is 66 cm high by default, for a 91 cm counter (use 76 cm for a bar).",
  params: {
    height: { default: BAR_STOOL_HEIGHT.counter, min: 0.45, max: 0.85, unit: "m" },
    back: { default: 0, options: [0, 1] },
  },
  size: (p) => [2 * SEAT.radius, 2 * SEAT.radius, p.height + p.back * BACK.rise],
};

export const variants = {
  default: { params: {}, requests: ["a bar stool", "a counter stool with a 66 cm seat", "a round kitchen stool with a leather seat"] },
  bar: { params: { height: BAR_STOOL_HEIGHT.bar }, requests: ["a tall bar height stool, 76 cm", "a stool for a bar, 76 cm seat"] },
  backed: { params: { back: 1 }, requests: ["a counter stool with a back", "a kitchen bar stool with a backrest"] },
};

export const build = (input) => assemble(meta, input, (k, { height, back }) => {
  const legH = height - SEAT.thickness, span = 2 * LEG.reach;
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  return [
    k.cyl("Seat", { at: [0, 0, legH], r: SEAT.radius, h: SEAT.thickness, mat: "leather" }),
    k.group("Legs", ...corners.map(([sx, sy], i) => k.box(`Leg ${i + 1}`, { at: [sx * LEG.reach, sy * LEG.reach, 0], size: [LEG.size, LEG.size, back && sy > 0 ? height + BACK.rise : legH], mat: "steel" }))),
    k.group("Footrest",
      ...[-1, 1].map((side) => k.box("Rail", { at: [0, side * LEG.reach, FOOTREST_HEIGHT], size: [span, RAIL, RAIL], mat: "steel" })),
      ...[-1, 1].map((side) => k.box("Rail", { at: [side * LEG.reach, 0, FOOTREST_HEIGHT], size: [RAIL, span, RAIL], mat: "steel" }))),
    ...(back ? [k.box("Back", { at: [0, LEG.reach, height + BACK.rise - BACK.panelHeight], size: [span, BACK.panelThickness, BACK.panelHeight], mat: "leather" })] : []),
  ];
});
