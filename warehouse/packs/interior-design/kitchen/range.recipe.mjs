import { assemble } from "../../../kit/model.mjs";
import { APPLIANCE_FINISH, PULL_BAR_REACH, pullBar } from "../../../kit/fixtures.mjs";
import { COUNTER_HEIGHT } from "../../../kit/dimensions.mjs";

const DEPTH = 0.65;
const TOE = { height: 0.08, inset: 0.02 };
const COOKTOP_THICKNESS = 0.02;
const BACKGUARD = { height: 0.18, depth: 0.06 };
const BURNER = { radius: 0.09, height: 0.02, capRadius: 0.045, capHeight: 0.012 };
const CONTROL = { height: 0.1, knobRadius: 0.02, knobReach: 0.025, knobs: 5 };
const OVEN = { margin: 0.04, windowMargin: 0.06, windowDepth: 0.004 };

export const meta = {
  id: "range",
  name: "Range",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "range", "stove", "oven", "cooktop", "appliance"],
  description: "A freestanding gas range: a cooktop with four or six burners on cast-iron grates, a backguard, a row of control knobs and an oven door with a window and a chrome bar handle. 76 cm wide and 65 cm deep, with the cooktop at 91 cm and the backguard to 1.09 m by default. Choose the finish.",
  params: {
    width: { default: 0.76, min: 0.6, max: 0.92, unit: "m" },
    burners: { default: 4, options: [4, 6] },
    finish: APPLIANCE_FINISH,
  },
  size: (p) => [p.width, DEPTH + OVEN.windowDepth + PULL_BAR_REACH, COUNTER_HEIGHT + BACKGUARD.height],
};

export const variants = {
  default: { params: {}, requests: ["a kitchen range", "a 76 cm gas stove with four burners and an oven", "a stainless steel stove"] },
  compact: { params: { width: 0.61 }, requests: ["a compact 60 cm range", "a small apartment stove with oven"] },
  pro: { params: { width: 0.91, burners: 6 }, requests: ["a 91 cm six burner range", "a professional gas stove with six burners"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, burners, finish }) => {
  const frontY = -DEPTH / 2, bodyTop = COUNTER_HEIGHT - COOKTOP_THICKNESS, controlZ = bodyTop - CONTROL.height;
  const columns = burners === 6 ? 3 : 2, cellW = (W - 0.1) / columns, cellD = (DEPTH - BACKGUARD.depth - 0.06) / 2;
  const burnerAt = (i) => [-(W - 0.1) / 2 + cellW * ((i % columns) + 0.5), -DEPTH / 2 + 0.03 + cellD * (Math.floor(i / columns) + 0.5)];
  const ovenW = W - 2 * OVEN.margin, ovenZ = TOE.height + OVEN.margin, ovenH = controlZ - ovenZ - OVEN.margin / 2;
  const knobX = (i) => -((CONTROL.knobs - 1) / 2) * 0.1 + i * 0.1;
  return [
    k.box("Toe kick", { at: [0, 0, 0], size: [W - 2 * TOE.inset, DEPTH - 2 * TOE.inset, TOE.height], mat: "castIron" }),
    k.box("Body", { at: [0, 0, TOE.height], size: [W, DEPTH, bodyTop - TOE.height], mat: finish }),
    k.box("Cooktop", { at: [0, 0, bodyTop], size: [W, DEPTH, COOKTOP_THICKNESS], mat: "black" }),
    k.box("Backguard", { at: [0, DEPTH / 2 - BACKGUARD.depth / 2, COUNTER_HEIGHT], size: [W, BACKGUARD.depth, BACKGUARD.height], mat: finish }),
    k.group("Burners", ...Array.from({ length: burners }, (_, i) => {
      const [x, y] = burnerAt(i);
      return k.group(`Burner ${i + 1}`,
        k.cyl("Grate", { at: [x, y, COUNTER_HEIGHT], r: BURNER.radius, h: BURNER.height, mat: "castIron" }),
        k.cyl("Cap", { at: [x, y, COUNTER_HEIGHT + BURNER.height], r: BURNER.capRadius, h: BURNER.capHeight, mat: "steel" }));
    })),
    k.group("Knobs", ...Array.from({ length: CONTROL.knobs }, (_, i) => k.cyl(`Knob ${i + 1}`, { at: [knobX(i), frontY - CONTROL.knobReach, controlZ + CONTROL.height / 2], r: CONTROL.knobRadius, h: CONTROL.knobReach, axis: "y", mat: "black" }))),
    k.group("Oven door",
      k.box("Door", { at: [0, frontY - OVEN.windowDepth / 2, ovenZ], size: [ovenW, OVEN.windowDepth, ovenH], mat: "steel" }),
      k.box("Window", { at: [0, frontY - 1.5 * OVEN.windowDepth, ovenZ + OVEN.windowMargin], size: [ovenW - 2 * OVEN.windowMargin, OVEN.windowDepth, ovenH - 2 * OVEN.windowMargin - 0.04], mat: "black" }),
      pullBar(k, { at: [0, frontY - OVEN.windowDepth, ovenZ + ovenH - 0.035], length: ovenW - 0.1 })),
  ];
});
