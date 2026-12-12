// Woodworking joints drawn as two parts pulled apart ("exploded") so each joint shows its shape. Boards stand on z = 0, w tall.
// Each takes the model's kit and returns commands.
import { BOARD } from "./dimensions.mjs";

/** how far the two parts of a joint are pulled apart beyond what it takes to free them */
export const EXPLODE_GAP = 0.03;
/** a dovetail's sides lean 1 : 4, steeper than hardwood's 1 : 6 so the shape reads on a small sample */
const DOVETAIL_SLOPE = 1 / 4;
/** a tail's far end takes this share of one tail-and-pin pitch */
const TAIL_SHARE = 0.6;
/** a half-blind joint leaves this much of the pin board's thickness as a lip across the sockets */
const LIP_SHARE = 0.3;
const TAIL_BOARD_MATERIAL = "oak", PIN_BOARD_MATERIAL = "walnut";

const rectangle = (z0, z1, d) => [[0, z0], [d, z0], [d, z1], [0, z1]];
/** the tails (on the tail board) and the pins (the pin board's gaps between them): outlines [[x, z]] seen from the front, d = how far they reach */
function fingerOutlines(kind, { w, d, count }) {
  if (kind === "box") {
    const s = w / (2 * count + 1);
    return {
      tails: Array.from({ length: count }, (_, i) => rectangle((2 * i + 1) * s, (2 * i + 2) * s, d)),
      pins: Array.from({ length: count + 1 }, (_, i) => rectangle(2 * i * s, (2 * i + 1) * s, d)),
    };
  }
  const pitch = w / count, wide = TAIL_SHARE * pitch, neck = wide - 2 * d * DOVETAIL_SLOPE;
  const edge = (i, side) => { const c = (i + 0.5) * pitch; return [c + side * neck / 2, c + side * wide / 2]; }; // [at the neck, at the far end]
  const tails = Array.from({ length: count }, (_, i) => { const [n0, f0] = edge(i, -1), [n1, f1] = edge(i, 1); return [[0, n0], [d, f0], [d, f1], [0, n1]]; });
  const pins = Array.from({ length: count + 1 }, (_, j) => {
    const [n0, f0] = j === 0 ? [0, 0] : edge(j - 1, 1), [n1, f1] = j === count ? [w, w] : edge(j, -1);
    return [[0, n0], [d, f0], [d, f1], [0, n1]];
  });
  return { tails, pins };
}

/**
 * A corner joint between two boards `thickness` thick and `width` tall, pulled apart: the tail board (oak, along x) slides out of the pin board's
 * (walnut, along y) end, toward -y. kind: "box" (finger joint), "dovetail" (through) or "half-blind" (the pin board keeps a lip over the sockets).
 * count = tails. The pieces are `length` long; the whole stands in x from -length to thickness and in y from -(thickness + gap) to thickness + length.
 */
export function cornerJoint(k, { kind, thickness: t, width: w, length, count }) {
  const lip = kind === "half-blind" ? LIP_SHARE * t : 0, d = t - lip, shift = -(t + EXPLODE_GAP);
  const { tails, pins } = fingerOutlines(kind === "box" ? "box" : "dovetail", { w, d, count });
  const fingers = (name, outlines, mat, dy) => k.group(name, ...outlines.map((outline, i) => k.prism(`${name} ${i + 1}`, { across: "y", c: t / 2 + dy, width: t, outline, mat })));
  return [
    k.group("Tail board",
      k.box("Board", { at: [-length / 2, t / 2 + shift, 0], size: [length, t, w], mat: TAIL_BOARD_MATERIAL }),
      fingers(kind === "box" ? "Fingers" : "Tails", tails, TAIL_BOARD_MATERIAL, shift)),
    k.group("Pin board",
      k.box("Board", { at: [t / 2, t + length / 2, 0], size: [t, length, w], mat: PIN_BOARD_MATERIAL }),
      fingers(kind === "box" ? "Fingers" : "Pins", pins, PIN_BOARD_MATERIAL, 0),
      ...(lip ? [k.box("Lip", { at: [d + lip / 2, t / 2, 0], size: [lip, t, w], mat: PIN_BOARD_MATERIAL })] : [])),
  ];
}

/** the size a `cornerJoint` stands in: [x, y, z] */
export const cornerJointSize = ({ thickness: t, width: w, length }) => [length + t, length + 2 * t + EXPLODE_GAP, w];

/** the stock a joint sample is cut from: 19 mm boards 89 mm wide by default (see BOARD) */
export const JOINT_STOCK = { thickness: { default: BOARD.thin, min: 0.012, max: 0.05, unit: "m" }, width: { default: BOARD.wide, min: 0.05, max: 0.2, unit: "m" } };
/** how long each board of a joint sample runs from the joint */
export const JOINT_LENGTH = 0.15;
