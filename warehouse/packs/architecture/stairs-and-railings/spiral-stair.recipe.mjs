import { assemble } from "../../../kit/model.mjs";
import { HANDRAIL_HEIGHT } from "../../../kit/dimensions.mjs";
import { FLIGHT } from "../../../kit/stairs.mjs";
import { spanOf } from "../../../kit/shapes.mjs";

const COLUMN_RADIUS = 0.09;
const TREAD = { thickness: FLIGHT.tread, innerRadius: 0.08, arcSteps: 3 }; // a wedge reaches in under the column; its outer edge is cut in a few chords
const RAIL = { inset: 0.04, baluster: 0.012, width: 0.04, thickness: 0.04 };
const COLUMN_ABOVE = 0.05;

export const meta = {
  id: "spiral-stair",
  name: "Spiral stair",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "stair", "spiral stair", "spiral staircase", "winding stair", "railing"],
  description: "A spiral stair: pie-shaped oak treads wound once round a steel centre column, rising 20 cm a step (12 steps, 2.4 m), with a baluster guard and handrail on the outer edge. 1.4 m across by default.",
  params: {
    radius: { default: 0.7, min: 0.5, max: 1.2, unit: "m" },
    risers: { default: 12, min: 8, max: 16 },
    rise: { default: 0.2, min: 0.16, max: 0.23, unit: "m" },
  },
  size: (p) => {
    const [width, depth] = spanOf(Object.values(wedges(p)).flat());
    return [width, depth, p.risers * p.rise + HANDRAIL_HEIGHT];
  },
};

export const variants = {
  default: { params: {}, requests: ["a spiral stair", "a spiral staircase, 1.4 m across", "a 12-step spiral stair with a handrail"] },
  wide: { params: { radius: 0.95, risers: 14, rise: 0.19 }, requests: ["a wide spiral stair, 1.9 m across", "a 14-step spiral staircase"] },
  compact: { params: { radius: 0.55, risers: 10, rise: 0.22 }, requests: ["a compact spiral stair, 1.1 m across", "a small 10-step spiral staircase"] },
};

const point = (radius, degrees) => [radius * Math.cos((degrees * Math.PI) / 180), radius * Math.sin((degrees * Math.PI) / 180)];
/** each tread's wedge outline [[x, y]] keyed by tread number: one full turn shared out over the risers */
function wedges({ radius, risers }) {
  const step = 360 / risers;
  return Object.fromEntries(Array.from({ length: risers }, (_, i) => {
    const from = i * step, outer = Array.from({ length: TREAD.arcSteps + 1 }, (__, n) => point(radius, from + (n * step) / TREAD.arcSteps));
    return [i + 1, [point(TREAD.innerRadius, from), ...outer, point(TREAD.innerRadius, from + step)]];
  }));
}

export const build = (input) => assemble(meta, input, (k, { radius, risers, rise }) => {
  const step = 360 / risers, top = risers * rise, railTop = (i) => i * rise + HANDRAIL_HEIGHT;
  const baluster = (i) => { const [x, y] = point(radius - RAIL.inset, (i - 0.5) * step); return { x, y, base: i * rise }; };
  const posts = Array.from({ length: risers }, (_, i) => baluster(i + 1));
  return [
    k.cyl("Column", { at: [0, 0, 0], r: COLUMN_RADIUS, h: top + HANDRAIL_HEIGHT + COLUMN_ABOVE - rise, mat: "steel" }),
    k.group("Treads", ...Object.entries(wedges({ radius, risers })).map(([n, points]) => k.plan(`Tread ${n}`, { points, z: n * rise - TREAD.thickness, h: TREAD.thickness, mat: "oak" }))),
    k.group("Balusters", ...posts.map(({ x, y, base }, i) => k.cyl(`Baluster ${i + 1}`, { at: [x, y, base], r: RAIL.baluster, h: railTop(i + 1) - RAIL.thickness - base, mat: "black" }))),
    k.group("Handrail", ...posts.slice(0, -1).map((from, i) => {
      const to = posts[i + 1], dx = to.x - from.x, dy = to.y - from.y, chord = Math.hypot(dx, dy), heading = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
      const z0 = railTop(i + 1) - RAIL.thickness / 2;
      return k.beam(`Rail ${i + 1}`, { across: "x", c: from.x, width: RAIL.width, from: [from.y, z0], to: [from.y + chord, z0 + rise], t: RAIL.thickness, mat: "walnut", rot: { center: [from.x, from.y, z0], axis: [0, 0, 1], angle: heading } });
    })),
  ];
});
