import { assemble } from "../../../kit/model.mjs";
import { baseRows, cabinet, faucet } from "../../../kit/fixtures.mjs";
import { BASE_CABINET_DEPTH, COUNTER_HEIGHT, COUNTER_OVERHANG, COUNTER_THICKNESS } from "../../../kit/dimensions.mjs";

const KITCHEN_FAUCET_RISE = 0.26;
const FAUCET_REACH = 0.2;
const SINK = { sideMargin: 0.12, frontMargin: 0.08, depth: 0.4, rim: 0.02, floorThickness: 0.005 };
const FAUCET_FROM_BACK = 0.06;

export const meta = {
  id: "sink-base",
  name: "Sink base",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "sink", "cabinet", "base cabinet", "faucet", "fixture"],
  description: "A kitchen sink base cabinet: a stone countertop with a stainless sink set in it, a tall chrome faucet behind it and two oak doors below. 90 cm wide, 63 cm deep and 91 cm to the counter by default (1.17 m with the faucet).",
  params: { width: { default: 0.9, min: 0.7, max: 1.3, unit: "m" } },
  size: (p) => [p.width, BASE_CABINET_DEPTH + COUNTER_OVERHANG, COUNTER_HEIGHT + KITCHEN_FAUCET_RISE],
};

export const variants = {
  default: { params: {}, requests: ["a kitchen sink base", "a 90 cm sink cabinet with a faucet", "a kitchen sink in a base cabinet with doors"] },
  compact: { params: { width: 0.76 }, requests: ["a compact 76 cm sink base", "a small kitchen sink cabinet"] },
  large: { params: { width: 1.1 }, requests: ["a large 1.1 m kitchen sink base", "a wide farmhouse style sink cabinet with a faucet"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W }) => {
  const D = BASE_CABINET_DEPTH, counterDepth = D + COUNTER_OVERHANG, counterZ = COUNTER_HEIGHT - COUNTER_THICKNESS;
  const frontEdge = -D / 2 - COUNTER_OVERHANG, sinkY0 = frontEdge + SINK.frontMargin, sinkY1 = sinkY0 + SINK.depth, backEdge = D / 2;
  const sinkW = W - 2 * SINK.sideMargin;
  const strip = (name, x, y0, y1, w) => k.box(name, { at: [x, (y0 + y1) / 2, counterZ], size: [w, y1 - y0, COUNTER_THICKNESS], mat: "stone" });
  const sideW = SINK.sideMargin, sideX = (W - sideW) / 2;
  return [
    cabinet(k, { at: [0, 0, 0], w: W, d: D, h: counterZ, rows: baseRows("doors", W) }),
    k.group("Countertop",
      strip("Front", 0, frontEdge, sinkY0, W), strip("Back", 0, sinkY1, backEdge, W),
      strip("Left", -sideX, sinkY0, sinkY1, sideW), strip("Right", sideX, sinkY0, sinkY1, sideW)),
    k.box("Sink", { at: [0, (sinkY0 + sinkY1) / 2, counterZ], size: [sinkW, SINK.depth, COUNTER_THICKNESS], mat: "stainless", top: [{ type: "recess", inset: SINK.rim, depth: COUNTER_THICKNESS - SINK.floorThickness, floor: "stainless", drain: 0.03 }] }),
    faucet(k, { at: [0, backEdge - FAUCET_FROM_BACK, COUNTER_HEIGHT], reach: FAUCET_REACH, rise: KITCHEN_FAUCET_RISE }),
  ];
});
