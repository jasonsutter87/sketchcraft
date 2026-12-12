import { assemble } from "../../../kit/model.mjs";
import { CASTER, casters } from "../../../kit/fixtures.mjs";
import { corners } from "../../../kit/shapes.mjs";

const LUMBER = { height: 0.089, thickness: 0.038 }; // 2x4 on edge
const DECK = 0.019;
const CASTER_INSET = 0.05;
const HANDLE = { height: 0.7, radius: 0.012, inset: 0.05 };
const FRAME_Z = CASTER.height;
const DECK_Z = FRAME_Z + LUMBER.height;

export const meta = {
  id: "mobile-base",
  name: "Mobile base cart",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "mobile base", "cart", "casters", "shop", "machine stand"],
  description: "A mobile base for a shop machine: a 2x4 frame on edge with a plywood deck on four swivel casters and an optional steel push handle at one end. 60 x 60 cm by default, 19 cm tall (89 cm with the handle).",
  params: {
    width: { default: 0.6, min: 0.4, max: 1.2, unit: "m" },
    depth: { default: 0.6, min: 0.4, max: 1.6, unit: "m" },
    handle: { default: 1, options: [0, 1] },
  },
  size: (p) => [p.width, p.depth, DECK_Z + DECK + p.handle * HANDLE.height],
};

export const variants = {
  default: { params: {}, requests: ["a mobile base cart", "a 60 cm rolling base for a shop machine with a handle", "a casters base for a planer"] },
  long: { params: { depth: 1.2, handle: 0 }, requests: ["a long 1.2 m mobile base for a table saw", "a rolling base with no handle, 60 x 120 cm"] },
  wide: { params: { width: 0.9, depth: 0.75 }, requests: ["a wide 90 cm mobile base with a handle", "a big rolling machine cart"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, handle }) => [
  casters(k, { positions: corners(W / 2 - CASTER_INSET, D / 2 - CASTER_INSET) }),
  k.group("Frame",
    ...[-1, 1].map((s) => k.box("Long", { at: [0, s * (D / 2 - LUMBER.thickness / 2), FRAME_Z], size: [W, LUMBER.thickness, LUMBER.height], mat: "pine" })),
    ...[-1, 1].map((s) => k.box("Short", { at: [s * (W / 2 - LUMBER.thickness / 2), 0, FRAME_Z], size: [LUMBER.thickness, D - 2 * LUMBER.thickness, LUMBER.height], mat: "pine" })),
    k.box("Cross", { at: [0, 0, FRAME_Z], size: [W - 2 * LUMBER.thickness, LUMBER.thickness, LUMBER.height], mat: "pine" })),
  k.box("Deck", { at: [0, 0, DECK_Z], size: [W, D, DECK], mat: "birchPly" }),
  ...(handle ? [k.group("Handle",
    ...[-1, 1].map((s) => k.cyl("Post", { at: [s * (W / 2 - HANDLE.inset), D / 2 - HANDLE.radius, DECK_Z + DECK], r: HANDLE.radius, h: HANDLE.height, mat: "chrome" })),
    k.cyl("Bar", { at: [-(W / 2 - HANDLE.inset), D / 2 - HANDLE.radius, DECK_Z + DECK + HANDLE.height - HANDLE.radius], r: HANDLE.radius, h: W - 2 * HANDLE.inset, axis: "x", mat: "chrome" }))] : []),
]);
