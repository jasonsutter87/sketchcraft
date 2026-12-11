import { assemble } from "../../../kit/model.mjs";

const DEPTH = 1.5;
const HEIGHT = 2.5;
const ROOF = { overhang: 0.1, thickness: 0.08 };
const POST = 0.08;
const GLASS_THICKNESS = 0.01;
const GLASS_BOTTOM = 0.3;
const BENCH = { depth: 0.4, thickness: 0.04, height: 0.45, maxLength: 1.8, wallMargin: 0.6, leg: 0.05 };
const MAP = { width: 0.8, height: 1.1, z: 1.0, thickness: 0.01 };

export const meta = {
  id: "bus-stop-shelter",
  name: "Bus stop shelter",
  category: "Urban",
  pack: "Street",
  tags: ["street", "transit", "bus", "shelter", "bench", "stop"],
  description: "A bus shelter: a flat steel roof on four posts, glass back and left side, a bench and a route map. 3 m wide and 2.5 m tall by default.",
  params: { width: { default: 3, min: 1.8, max: 5, unit: "m" } },
  size: (p) => [p.width + 2 * ROOF.overhang, DEPTH + 2 * ROOF.overhang, HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a bus stop shelter", "a 3 m bus shelter with a bench and glass walls", "a glass bus stop with a roof and a seat"] },
  compact: { params: { width: 2 }, requests: ["a small 2 m bus shelter", "a compact bus stop with a bench"] },
  long: { params: { width: 4.2 }, requests: ["a long 4.2 m bus stop shelter", "a wide transit shelter with glass and a bench"] },
};

export const build = (input) => assemble(meta, input, (k, { width }) => {
  const halfW = width / 2, halfD = DEPTH / 2, postH = HEIGHT - ROOF.thickness, glassH = postH - GLASS_BOTTOM;
  const benchLength = Math.min(BENCH.maxLength, width - BENCH.wallMargin), benchY = halfD - GLASS_THICKNESS - BENCH.depth / 2;
  const post = (x, y) => k.box("Post", { at: [x, y, 0], size: [POST, POST, postH], mat: "steel" });
  return [
    k.group("Frame", post(-halfW, -halfD), post(halfW, -halfD), post(-halfW, halfD), post(halfW, halfD)),
    k.box("Roof", { at: [0, 0, postH], size: [width + 2 * ROOF.overhang, DEPTH + 2 * ROOF.overhang, ROOF.thickness], mat: "parkGreen" }),
    k.box("Back glass", { at: [0, halfD, GLASS_BOTTOM], size: [width - POST, GLASS_THICKNESS, glassH], mat: "glass" }),
    k.box("Side glass", { at: [-halfW, 0, GLASS_BOTTOM], size: [GLASS_THICKNESS, DEPTH - POST, glassH], mat: "glass" }),
    k.group("Bench",
      k.box("Seat", { at: [0, benchY, BENCH.height - BENCH.thickness], size: [benchLength, BENCH.depth, BENCH.thickness], mat: "oak" }),
      k.legs("Legs", { positions: [[-benchLength / 2 + BENCH.leg, benchY], [benchLength / 2 - BENCH.leg, benchY]], h: BENCH.height - BENCH.thickness, size: BENCH.leg, mat: "castIron" })),
    k.panel("Route map", { at: [0.25 * width / 2, halfD - GLASS_THICKNESS - MAP.thickness / 2, MAP.z], w: MAP.width, h: MAP.height, t: MAP.thickness, mat: "white" }),
  ];
});
