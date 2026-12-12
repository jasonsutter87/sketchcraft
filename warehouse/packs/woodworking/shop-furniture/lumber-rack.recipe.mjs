import { assemble } from "../../../kit/model.mjs";

const POST = { width: 0.089, thickness: 0.038 }; // 2x4 uprights against the wall
const ARM = { length: 0.45, thickness: 0.04, width: 0.038, lip: [0.038, 0.025, 0.06] };
const BRACE = { drop: 0.2, reach: 0.36, t: 0.03 };
const BOARD = { width: 0.089, thickness: 0.038, gap: 0.015 }; // a stored 2x4, laid flat
const BOARDS_PER_TIER = 3;
const FIRST_ARM = 0.45;
const TIER_PITCH = 0.4;
const HEADROOM = 0.3;

export const meta = {
  id: "lumber-rack",
  name: "Lumber rack",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "lumber rack", "storage", "cantilever", "shop", "boards"],
  description: "A wall lumber rack: two 2x4 uprights on the wall with braced cantilever arms and an end lip on every tier, loaded with 2x4 boards. 1.8 m wide with three tiers (1.55 m tall) by default; the back is on the wall plane (y = 0).",
  params: {
    width: { default: 1.8, min: 0.9, max: 3, unit: "m" },
    tiers: { default: 3, min: 1, max: 5, unit: "count" },
    loaded: { default: 1, options: [0, 1] },
  },
  size: (p) => [p.width, POST.thickness + ARM.length, FIRST_ARM + (p.tiers - 1) * TIER_PITCH + HEADROOM],
};

export const variants = {
  default: { params: {}, requests: ["a lumber rack", "a wall lumber rack with three arms and boards", "a cantilever rack loaded with 2x4s"] },
  empty: { params: { loaded: 0, tiers: 4 }, requests: ["an empty four tier lumber rack", "a bare cantilever lumber rack"] },
  small: { params: { width: 1.2, tiers: 2 }, requests: ["a small two tier lumber rack, 1.2 m wide", "a garage lumber rack for offcuts"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, tiers, loaded }) => {
  const H = FIRST_ARM + (tiers - 1) * TIER_PITCH + HEADROOM, postX = W / 2 - POST.width / 2, armY = -POST.thickness - ARM.length / 2;
  const armZ = (t) => FIRST_ARM + t * TIER_PITCH, tierList = Array.from({ length: tiers }, (_, t) => t);
  return [
    k.group("Uprights", ...[-1, 1].map((s) => k.box("Upright", { at: [s * postX, -POST.thickness / 2, 0], size: [POST.width, POST.thickness, H], mat: "pine" }))),
    k.group("Arms", ...tierList.flatMap((t) => [-1, 1].map((s) => k.group("Arm",
      k.box("Arm", { at: [s * postX, armY, armZ(t)], size: [ARM.width, ARM.length, ARM.thickness], mat: "pine" }),
      k.box("Lip", { at: [s * postX, -POST.thickness - ARM.length + ARM.lip[1] / 2, armZ(t) + ARM.thickness], size: ARM.lip, mat: "pine" }),
      k.beam("Brace", { c: s * postX, width: ARM.width, from: [-POST.thickness, armZ(t) - BRACE.drop], to: [-POST.thickness - BRACE.reach, armZ(t)], t: BRACE.t, mat: "pine" }))))),
    ...(loaded ? [k.group("Lumber", ...tierList.map((t) => k.group("Tier", ...Array.from({ length: BOARDS_PER_TIER }, (_, i) => k.box("Board", {
      at: [0, -POST.thickness - BOARD.gap - BOARD.width / 2 - i * (BOARD.width + BOARD.gap), armZ(t) + ARM.thickness], size: [W, BOARD.width, BOARD.thickness], mat: (t + i) % 2 ? "oak" : "cedar",
    })))))] : []),
  ];
});
