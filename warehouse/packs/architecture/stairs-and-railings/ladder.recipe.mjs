import { assemble } from "../../../kit/model.mjs";

const LEAN = 75; // degrees from the ground: a 4 to 1 setback, the safe angle for a straight ladder
const RAIL = { width: 0.06, depth: 0.035 };
const RUNG = { radius: 0.016, pitch: 0.3, margin: 0.3 }; // 12 in apart, the first one a step off the ground

export const meta = {
  id: "ladder",
  name: "Ladder",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "ladder", "straight ladder", "extension ladder", "access", "shop"],
  description: "A straight ladder leaning on the wall at the safe 75 degrees (a 4 to 1 setback): two aluminium rails with round rungs every 30 cm. 2.4 m (8 ft) long and 40 cm wide by default; the wall is the plane y = 0 and the rails touch it at the top.",
  params: {
    length: { default: 2.4, min: 1.5, max: 6, unit: "m" },
    width: { default: 0.4, min: 0.3, max: 0.6, unit: "m" },
  },
  size: (p) => [p.width, p.length * Math.cos(rad()) + RAIL.depth * Math.sin(rad()), p.length * Math.sin(rad()) + RAIL.depth * Math.cos(rad())],
};

export const variants = {
  default: { params: {}, requests: ["a ladder", "an 8 ft straight ladder leaning on a wall", "a 2.4 m aluminium ladder"] },
  long: { params: { length: 3.6 }, requests: ["a 12 ft ladder", "a long 3.6 m straight ladder"] },
  tall: { params: { length: 4.8, width: 0.5 }, requests: ["a 16 ft extension ladder, 50 cm wide", "a tall 4.8 m ladder for a two-storey wall"] },
};

const rad = () => (LEAN * Math.PI) / 180;

export const build = (input) => assemble(meta, input, (k, { length, width }) => {
  const sin = Math.sin(rad()), cos = Math.cos(rad()), tilt = (RAIL.depth / 2) * sin, lift = (RAIL.depth / 2) * cos;
  const topY = -tilt, footY = topY - length * cos, count = Math.floor((length - 2 * RUNG.margin) / RUNG.pitch) + 1;
  return [
    k.group("Rails", ...[-1, 1].map((s) => k.beam("Rail", { across: "x", c: s * (width / 2 - RAIL.width / 2), width: RAIL.width, from: [footY, 0], to: [topY, length * sin], t: RAIL.depth, mat: "stainless", grounded: true }))),
    k.group("Rungs", ...Array.from({ length: count }, (_, i) => {
      const s = RUNG.margin + i * RUNG.pitch;
      return k.cyl(`Rung ${i + 1}`, { at: [-(width / 2 - RAIL.width), footY + s * cos, lift + s * sin], r: RUNG.radius, h: width - 2 * RAIL.width, axis: "x", mat: "steel" });
    })),
  ];
});
