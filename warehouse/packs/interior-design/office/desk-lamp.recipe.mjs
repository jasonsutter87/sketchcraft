import { assemble } from "../../../kit/model.mjs";

const COLORS = ["black", "paintedWhite", "brass"];
const BASE = { radius: 0.08, height: 0.02 };
const ARM = { thickness: 0.012, width: 0.014, elbowY: 0.1, elbowShare: 0.55, headY: -0.12 };
const HEAD = { radius: 0.05, topRadius: 0.02, length: 0.11, tilt: Math.PI / 5 }; // a cone shade hanging from the arm tip, tipped forward
const JOINT_RADIUS = 0.015;
const JOINT_OVERHANG = 0.003;

/** the lamp's key points (y, z) and the span of its footprint in y */
function lampShape(height) {
  const pivotZ = height - HEAD.topRadius * Math.sin(HEAD.tilt), elbowZ = BASE.height + (pivotZ - BASE.height) * ARM.elbowShare;
  const minY = ARM.headY - HEAD.length * Math.sin(HEAD.tilt) - HEAD.radius * Math.cos(HEAD.tilt);
  return { pivotZ, elbowZ, minY, maxY: Math.max(BASE.radius, ARM.elbowY + JOINT_RADIUS) };
}

export const meta = {
  id: "desk-lamp",
  name: "Desk lamp",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "lamp", "desk lamp", "task light", "articulated", "lighting"],
  description: "An articulated desk lamp: a round weighted base, a lower and an upper arm joined at an elbow and a conical head tipped over the desk. 50 cm tall by default; choose the colour.",
  params: {
    height: { default: 0.5, min: 0.35, max: 0.7, unit: "m" },
    color: { default: "black", options: COLORS },
  },
  size: (p) => { const s = lampShape(p.height); return [2 * BASE.radius, s.maxY - s.minY, p.height]; },
};

export const variants = {
  default: { params: {}, requests: ["a desk lamp", "a black articulated task lamp", "an adjustable arm lamp for the desk"] },
  white: { params: { color: "paintedWhite", height: 0.42 }, requests: ["a white desk lamp", "a small white adjustable task light"] },
  brass: { params: { color: "brass", height: 0.6 }, requests: ["a tall brass desk lamp", "a brass articulated arm lamp"] },
};

export const build = (input) => assemble(meta, input, (k, { height, color }) => {
  const { pivotZ, elbowZ } = lampShape(height), arm = (name, from, to) => k.beam(name, { width: ARM.width, from, to, t: ARM.thickness, mat: color });
  return [
    k.cyl("Base", { at: [0, 0, 0], r: BASE.radius, h: BASE.height, mat: color }),
    k.group("Arms", arm("Lower arm", [0, BASE.height], [ARM.elbowY, elbowZ]), arm("Upper arm", [ARM.elbowY, elbowZ], [ARM.headY, pivotZ]),
      k.cyl("Elbow", { at: [-ARM.width / 2 - JOINT_OVERHANG, ARM.elbowY, elbowZ], r: JOINT_RADIUS, h: ARM.width + 2 * JOINT_OVERHANG, axis: "x", mat: color })),
    k.frustum("Head", { at: [0, ARM.headY, pivotZ - HEAD.length], r1: HEAD.radius, r2: HEAD.topRadius, h: HEAD.length, mat: color, rot: { center: [0, ARM.headY, pivotZ], axis: [1, 0, 0], angle: -(HEAD.tilt * 180) / Math.PI } }),
  ];
});
