// Stairs and their guards. A flight is built in its own frame: it climbs toward +Y, centred on x = 0, with its first riser at y = 0 and its
// foot on z = 0. Each helper takes the model's kit and returns commands.
import { STAIR, HANDRAIL_HEIGHT } from "./dimensions.mjs";

/** the members of a flight: the boards, the stringers that carry them, the nosing a tread overhangs its riser by, and the wood left under a notch */
export const FLIGHT = { tread: 0.038, riser: 0.019, stringer: 0.038, nosing: 0.025, throat: 0.15 };
/** the posts, rail and balusters of a guard on a flight */
export const GUARD = { newel: 0.09, rail: { width: 0.05, thickness: 0.045 }, baluster: 0.025, newelAbove: 0.05, perTread: 3 };
/** how many guards a stair can have: none, one on the left (-X) or one on each side */
export const GUARD_SIDES_PARAM = Object.freeze({ default: "one", options: ["none", "one", "both"] });
const GUARD_SIDES = { none: [], one: [-1], both: [-1, 1] };
export const guardSides = (mode) => GUARD_SIDES[mode];
const TREAD_GAP = 0.006; // between the boards of a decked tread
const NEWEL_FRONT = GUARD.newel / 2; // the first newel stands against the first riser

/** the top of the nosings of a flight's treads along its pitch line, `u` back from the first riser, above the foot of the flight */
export const pitchLine = ({ rise = STAIR.rise, run = STAIR.run }, u) => (rise * (u + FLIGHT.nosing)) / run + rise;
/** the size of a flight [width, depth, height], with its guard when `guarded` */
export function flightSize({ width, risers, rise = STAIR.rise, run = STAIR.run, tail = 0.3 }, guarded = false) {
  const flight = { rise, run }, top = risers * rise;
  return [width, (risers - 1) * run + tail + FLIGHT.nosing, guarded ? pitchLine(flight, (risers - 1) * run + NEWEL_FRONT) + HANDRAIL_HEIGHT + GUARD.newelAbove : top];
}

/** the outline [[y, z]] of a notched stringer for `risers` risers, with `tail` of floor behind the last riser */
export function stringerOutline({ risers, rise, run, tail = 0 }) {
  const { tread, throat } = FLIGHT, last = (risers - 1) * run + tail, slope = rise / run;
  const points = [[0, 0], [0, rise - tread]];
  for (let i = 1; i < risers; i++) points.push([i * run, i * rise - tread], [i * run, (i + 1) * rise - tread]);
  points.push([last, risers * rise - tread], [last, slope * last - throat], [throat / slope, 0]);
  return points;
}

/**
 * A flight of `risers` risers climbing from z at y = 0, `width` wide: notched stringers (`stringers` of them, spread across; none leaves the treads for the caller to carry), treads with a nosing and, unless
 * `open`, risers. The last tread is the floor above: it runs `tail` behind the last riser. `treadBoards` splits each tread into that many boards (decking).
 * at = [x, y, z] the middle of the first riser's foot.
 */
export function stairFlight(k, { name = "Flight", at: [x, y, z], width, risers, rise = STAIR.rise, run = STAIR.run, tail = 0.3, open = false, stringers = 2, treadBoards = 1, mat = "oak", stringerMat = mat, riserMat = "paintedWhite" }) {
  const { tread, riser, stringer, nosing } = FLIGHT, outline = stringerOutline({ risers, rise, run, tail }).map(([u, h]) => [y + u, z + h]);
  const xs = Array.from({ length: stringers }, (_, i) => x - width / 2 + stringer / 2 + (i * (width - stringer)) / (stringers - 1));
  const treadSpan = (i) => [(i - 1) * run - nosing, i === risers ? (risers - 1) * run + tail : i * run + (open ? 0 : riser)];
  const treadBoard = (i, b) => {
    const [from, to] = treadSpan(i), boardW = (to - from - (treadBoards - 1) * TREAD_GAP) / treadBoards, start = from + b * (boardW + TREAD_GAP);
    return k.box(`Board ${b + 1}`, { at: [x, y + start + boardW / 2, z + i * rise - tread], size: [width, boardW, tread], mat });
  };
  const riserBoards = Array.from({ length: risers }, (_, i) => k.box(`Riser ${i + 1}`, { at: [x, y + i * run + riser / 2, z + i * rise], size: [width - 2 * stringer, riser, rise - tread], mat: riserMat }));
  return k.group(name,
    ...(stringers ? [k.group("Stringers", ...xs.map((cx, i) => k.prism(`Stringer ${i + 1}`, { across: "x", c: cx, width: stringer, outline, mat: stringerMat })))] : []),
    k.group("Treads", ...Array.from({ length: risers }, (_, i) => k.group(`Tread ${i + 1}`, ...Array.from({ length: treadBoards }, (__, b) => treadBoard(i + 1, b))))),
    ...(open ? [] : [k.group("Risers", ...riserBoards)]));
}

/**
 * A guard along one side of a flight (side -1 = -X, 1 = +X): a newel at each end, a handrail on the pitch line and balusters on every tread.
 * It stands flush with the flight's outer edge. `risers`, `rise`, `run`, `width`, `at` are the flight's.
 */
export function stairGuard(k, { name = "Guard", side, at: [x, y, z], width, risers, rise = STAIR.rise, run = STAIR.run, mat = "oak", balusterMat = "black" }) {
  const { newel, rail, baluster, newelAbove, perTread } = GUARD, flight = { rise, run };
  const gx = x + side * (width / 2 - newel / 2), uBottom = NEWEL_FRONT, uTop = (risers - 1) * run + NEWEL_FRONT;
  const railTop = (u) => pitchLine(flight, u) + HANDRAIL_HEIGHT;
  const post = (label, u, base) => k.box(label, { at: [gx, y + u, z + base], size: [newel, newel, railTop(u) + newelAbove - base], mat });
  const balusters = Array.from({ length: (risers - 1) * perTread }, (_, n) => {
    const tread = Math.floor(n / perTread) + 1, u = (tread - 1) * run + ((n % perTread) + 0.5) * (run / perTread);
    return { u, base: tread * rise };
  }).filter(({ u }) => u > uBottom + newel / 2 + baluster);
  return k.group(name,
    post("Bottom newel", uBottom, 0),
    post("Top newel", uTop, risers * rise),
    k.beam("Handrail", { across: "x", c: gx, width: rail.width, from: [y + uBottom, z + railTop(uBottom) - rail.thickness / 2], to: [y + uTop, z + railTop(uTop) - rail.thickness / 2], t: rail.thickness, mat }),
    k.group("Balusters", ...balusters.map(({ u, base }, i) => k.box(`Baluster ${i + 1}`, { at: [gx, y + u, z + base], size: [baluster, baluster, railTop(u) - rail.thickness - base], mat: balusterMat }))));
}
