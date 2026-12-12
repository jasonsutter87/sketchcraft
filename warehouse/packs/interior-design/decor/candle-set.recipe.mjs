import { assemble } from "../../../kit/model.mjs";

const TRAYS = ["walnut", "brass", "black"];
const TRAY = { size: [0.36, 0.14], thickness: 0.02 };
const FLAME = { radius: 0.008, topRadius: 0.002, height: 0.022 };
const WAX = "paintedWhite";
const HOLDER = { footRadius: 0.035, footHeight: 0.012, stemRadius: 0.008, stemHeight: 0.08, cupRadius: 0.018, cupHeight: 0.02 };
const VOTIVE = { glassRadius: 0.03, glassHeight: 0.06, waxRadius: 0.026, waxHeight: 0.05 };
// each style lists its candles: [x, radius, height]; tapers stand in holders, votives in glass cups
const STYLES = {
  pillar: [[-0.11, 0.035, 0.12], [0, 0.045, 0.2], [0.11, 0.035, 0.09]],
  taper: [[-0.08, 0.01, 0.28], [0.08, 0.01, 0.28]],
  votive: [[-0.14, VOTIVE.waxRadius, VOTIVE.waxHeight], [-0.07, VOTIVE.waxRadius, VOTIVE.waxHeight], [0, VOTIVE.waxRadius, VOTIVE.waxHeight], [0.07, VOTIVE.waxRadius, VOTIVE.waxHeight], [0.14, VOTIVE.waxRadius, VOTIVE.waxHeight]],
};
const liftOf = (style) => (style === "taper" ? HOLDER.footHeight + HOLDER.stemHeight + HOLDER.cupHeight : 0); // how far a candle stands above the tray
const topOf = (style) => TRAY.thickness + Math.max(...STYLES[style].map(([, , h]) => liftOf(style) + h)) + FLAME.height;

export const meta = {
  id: "candle-set",
  name: "Candle set",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "candles", "candle set", "tray", "table decor", "ambient"],
  description: "A set of candles with lit flames on a small tray: three pillar candles of different heights, two tall tapers in brass holders or a row of five votives in glass. 36 x 14 cm tray. Choose the tray.",
  params: {
    style: { default: "pillar", options: Object.keys(STYLES) },
    tray: { default: "walnut", options: TRAYS },
  },
  size: (p) => [TRAY.size[0], TRAY.size[1], topOf(p.style)],
};

export const variants = {
  default: { params: {}, requests: ["a candle set", "three pillar candles on a wooden tray", "a trio of lit candles for the table"] },
  taper: { params: { style: "taper", tray: "black" }, requests: ["two tall taper candles in brass holders", "a pair of dinner candles on a black tray"] },
  votive: { params: { style: "votive", tray: "brass" }, requests: ["five votive candles in glass on a brass tray", "a row of tea light votives"] },
};

export const build = (input) => assemble(meta, input, (k, { style, tray }) => {
  const flame = (x, z, r) => k.frustum("Flame", { at: [x, 0, z], r1: Math.min(FLAME.radius, r), r2: FLAME.topRadius, h: FLAME.height, mat: "lampGlow" });
  const candle = ([x, r, h], i) => {
    const base = TRAY.thickness;
    if (style === "taper") {
      const z = base + HOLDER.footHeight;
      return k.group(`Candle ${i + 1}`,
        k.group("Holder", k.cyl("Foot", { at: [x, 0, base], r: HOLDER.footRadius, h: HOLDER.footHeight, mat: "brass" }), k.cyl("Stem", { at: [x, 0, z], r: HOLDER.stemRadius, h: HOLDER.stemHeight, mat: "brass" }), k.cyl("Cup", { at: [x, 0, z + HOLDER.stemHeight], r: HOLDER.cupRadius, h: HOLDER.cupHeight, mat: "brass" })),
        k.cyl("Wax", { at: [x, 0, base + liftOf(style)], r, h, mat: WAX }), flame(x, base + liftOf(style) + h, r));
    }
    return k.group(`Candle ${i + 1}`,
      ...(style === "votive" ? [k.cyl("Glass", { at: [x, 0, base], r: VOTIVE.glassRadius, h: VOTIVE.glassHeight, mat: "glass" })] : []),
      k.cyl("Wax", { at: [x, 0, base], r, h, mat: WAX }), flame(x, base + h, r));
  };
  return [k.box("Tray", { at: [0, 0, 0], size: [...TRAY.size, TRAY.thickness], mat: tray }), k.group("Candles", ...STYLES[style].map(candle))];
});
