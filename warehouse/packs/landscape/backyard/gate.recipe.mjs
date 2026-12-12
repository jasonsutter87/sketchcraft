import { assemble } from "../../../kit/model.mjs";
import { FENCE, FENCE_BACK_Y, FENCE_FRONT_Y, OUTDOOR_WOOD_PARAM, fenceDepth, fencePanel } from "../../../kit/fixtures.mjs";

const BRACE = { thickness: FENCE.braceThickness, width: 0.09, inset: 0.05, rail: 0.2 };
const BRACE_Y = FENCE_BACK_Y + FENCE.braceThickness / 2; // behind the rails
const HINGE = { length: 0.14, height: 0.04, thickness: 0.006, fromEnd: 0.25 };
const LATCH = { plate: 0.1, plateHeight: 0.04, knobRadius: 0.012, knobReach: 0.015, shareOfHeight: 0.52 };

export const meta = {
  id: "gate",
  name: "Garden gate",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "gate", "fence", "garden", "entry", "boundary"],
  description: "A timber garden gate: boards on two rails with a diagonal brace behind, two strap hinges and a thumb latch. 1 m wide and 1.83 m tall by default; the picket version is 90 cm wide and 95 cm tall.",
  params: {
    width: { default: 1, min: 0.7, max: 1.6, unit: "m" },
    height: { default: 1.83, min: 0.6, max: 2.4, unit: "m" },
    style: { default: "privacy", options: ["privacy", "picket"] },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => [p.width, fenceDepth(false) + FENCE.braceThickness + LATCH.knobReach + HINGE.thickness, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a garden gate", "a 1 m wooden privacy gate", "a side yard gate with a latch"] },
  picket: { params: { width: 0.9, height: 0.95, style: "picket", wood: "paintedWhite" }, requests: ["a white picket gate", "a low 90 cm garden gate"] },
  wide: { params: { width: 1.5, wood: "pine" }, requests: ["a wide 1.5 m yard gate", "a pine driveway side gate"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, style, wood }) => {
  const front = FENCE_FRONT_Y;
  const strap = (z, x) => k.box("Hinge", { at: [x, front - HINGE.thickness / 2, z], size: [HINGE.length, HINGE.thickness, HINGE.height], mat: "castIron" });
  const hingeX = -W / 2 + HINGE.length / 2;
  return [
    fencePanel(k, { width: W, height: H, style, posts: false, boardMat: wood, postMat: wood }),
    k.beam("Brace", { across: "y", c: BRACE_Y, width: BRACE.thickness, from: [-W / 2 + BRACE.inset, BRACE.rail], to: [W / 2 - BRACE.inset, H - BRACE.rail], t: BRACE.width, mat: wood }),
    k.group("Hinges", strap(HINGE.fromEnd, hingeX), strap(H - HINGE.fromEnd - HINGE.height, hingeX)),
    k.group("Latch",
      k.box("Plate", { at: [W / 2 - LATCH.plate / 2 - 0.02, front - HINGE.thickness / 2, H * LATCH.shareOfHeight], size: [LATCH.plate, HINGE.thickness, LATCH.plateHeight], mat: "castIron" }),
      k.cyl("Knob", { at: [W / 2 - LATCH.plate / 2 - 0.02, front - HINGE.thickness - LATCH.knobReach, H * LATCH.shareOfHeight + LATCH.plateHeight / 2], r: LATCH.knobRadius, h: LATCH.knobReach, axis: "y", mat: "castIron" })),
  ];
});
