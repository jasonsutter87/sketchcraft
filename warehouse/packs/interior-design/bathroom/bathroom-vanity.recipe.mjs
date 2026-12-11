import { assemble } from "../../../kit/model.mjs";
import { FAUCET_RISE, faucet } from "../../../kit/fixtures.mjs";

const COUNTER_THICKNESS = 0.1;
const BASIN_DEPTH = 0.08;
const BASIN_MAX_RADIUS = 0.18;
const BASIN_SIDE_MARGIN = 0.1; // between a basin and its cabinet's edge
const FRONT_SETBACK = 0.05; // the cabinet front stands this far behind the counter's edge
const TOE_KICK = { height: 0.1, setback: 0.08, side: 0.04 };
const DOOR = { thickness: 0.02, gap: 0.004, bottom: 0.12, topGap: 0.01, targetWidth: 0.45, side: 0.02 };
const FAUCET_FROM_BACK = 0.07;
const BASIN_GAP = 0.03; // between the faucet and the basin's back rim
const BASIN_FRONT_MARGIN = 0.05; // of counter left in front of the basin
const FAUCET_REACH = 0.12;

export const meta = {
  id: "bathroom-vanity",
  name: "Bathroom vanity",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "vanity", "sink", "cabinet", "basin", "furniture", "fixture"],
  description: "A bathroom vanity cabinet with a stone counter, sunk basin or basins, chrome faucets and handled doors. 90 cm wide, 55 cm deep and 85 cm to the counter by default.",
  params: {
    width: { default: 0.9, min: 0.5, max: 2, unit: "m" },
    depth: { default: 0.55, min: 0.45, max: 0.65, unit: "m" },
    height: { default: 0.85, min: 0.75, max: 0.95, unit: "m" },
    basins: { default: 1, min: 1, max: 2, unit: "count" },
  },
  size: (p) => [p.width, p.depth, p.height + FAUCET_RISE],
};

export const variants = {
  default: { params: {}, requests: ["a bathroom vanity with a sink", "a 90 cm single sink vanity", "a bathroom cabinet with one basin and two doors"] },
  compact: { params: { width: 0.6, depth: 0.45 }, requests: ["a small 60 cm bathroom vanity", "a compact powder room vanity with a sink"] },
  double: { params: { width: 1.5, basins: 2 }, requests: ["a double vanity with two sinks", "a 1.5 m bathroom vanity with two basins", "a double sink bathroom cabinet"] },
  "double-wide": { params: { width: 1.8, basins: 2 }, requests: ["a 1.8 m double sink vanity", "a wide master bathroom vanity with two basins"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H, basins }) => {
  const counterZ = H - COUNTER_THICKNESS, frontY = -D / 2 + FRONT_SETBACK;
  const slot = W / basins, centreX = (i) => -W / 2 + slot * (i + 0.5);
  const radius = Math.min(BASIN_MAX_RADIUS, slot / 2 - BASIN_SIDE_MARGIN, (D - FAUCET_FROM_BACK - BASIN_GAP - BASIN_FRONT_MARGIN) / 2);
  const faucetY = D / 2 - FAUCET_FROM_BACK, basinY = faucetY - radius - BASIN_GAP;
  const doorCount = Math.max(2, Math.round(W / DOOR.targetWidth)), doorSlot = (W - 2 * DOOR.side) / doorCount;
  const doorX = (i) => -W / 2 + DOOR.side + (i + 0.5) * doorSlot;
  const slots = Array.from({ length: basins }, (_, i) => i);
  return [
    k.box("Toe kick", { at: [0, TOE_KICK.setback / 2, 0], size: [W - 2 * TOE_KICK.side, D - TOE_KICK.setback, TOE_KICK.height], mat: "castIron" }),
    k.box("Cabinet", { at: [0, FRONT_SETBACK / 2, TOE_KICK.height], size: [W - 2 * TOE_KICK.side, D - FRONT_SETBACK, counterZ - TOE_KICK.height], mat: "paintedWhite" }),
    k.group("Doors", ...Array.from({ length: doorCount }, (_, i) => k.door(`Door ${i + 1}`, {
      at: [doorX(i), frontY - DOOR.thickness / 2, DOOR.bottom], w: doorSlot - DOOR.gap, h: counterZ - DOOR.bottom - DOOR.topGap, t: DOOR.thickness,
      mat: "oak", handleSide: i < doorCount / 2 ? "right" : "left",
    }))),
    k.counter("Countertop", { at: [0, 0, counterZ], size: [W, D, COUNTER_THICKNESS], mat: "stone", basins: slots.map((i) => ({ x: centreX(i), y: basinY, r: radius, depth: BASIN_DEPTH })) }),
    k.group("Faucets", ...slots.map((i) => faucet(k, { at: [centreX(i), faucetY, H], reach: FAUCET_REACH }))),
  ];
});
