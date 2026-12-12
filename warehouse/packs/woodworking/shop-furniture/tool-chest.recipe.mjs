import { assemble } from "../../../kit/model.mjs";
import { CASTER, casters, cabinet } from "../../../kit/fixtures.mjs";
import { HANDLE_PROTRUSION, corners } from "../../../kit/shapes.mjs";

const COLORS = ["signalRed", "black", "steel", "parkGreen"];
const LID = { thickness: 0.025, overhang: 0.01 };
const DEPTH = 0.46;
const HEIGHT = 1.05;
const CHEST = { height: 0.3, drawers: 3 };
const CASTER_INSET = 0.07;

export const meta = {
  id: "tool-chest",
  name: "Rolling tool chest",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "tool chest", "toolbox", "drawers", "casters", "shop"],
  description: "A rolling steel tool chest: a stack of deep drawers in the base and a shallow tool-drawer chest on top under a lid, on four casters, in red by default. 66 cm wide, 46 cm deep and 1.05 m tall.",
  params: {
    width: { default: 0.66, min: 0.5, max: 1.2, unit: "m" },
    baseDrawers: { default: 4, min: 2, max: 6, unit: "count" },
    color: { default: "signalRed", options: COLORS },
  },
  size: (p) => [p.width + 2 * LID.overhang, DEPTH + HANDLE_PROTRUSION, HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a rolling tool chest", "a red steel tool chest on casters with drawers", "a garage tool chest with a top box"] },
  wide: { params: { width: 1, baseDrawers: 5 }, requests: ["a wide 1 m tool chest with five drawers", "a large rolling tool cabinet"] },
  black: { params: { color: "black", baseDrawers: 3 }, requests: ["a black three drawer tool chest", "a rolling shop tool chest in black"] },
};

export const build = (input) => assemble(meta, input, (k, { width, baseDrawers, color }) => {
  const baseH = HEIGHT - CASTER.height - CHEST.height - LID.thickness, chestZ = CASTER.height + baseH;
  const drawerStack = (name, z, h, count) => cabinet(k, { name, at: [0, 0, z], w: width, d: DEPTH, h, toe: 0, rows: [{ type: "drawers", share: 1, count }], mat: color, frontMat: color });
  return [
    casters(k, { positions: corners(width / 2 - CASTER_INSET, DEPTH / 2 - CASTER_INSET) }),
    drawerStack("Base", CASTER.height, baseH, baseDrawers),
    drawerStack("Top chest", chestZ, CHEST.height, CHEST.drawers),
    k.box("Lid", { at: [0, 0, chestZ + CHEST.height], size: [width + 2 * LID.overhang, DEPTH, LID.thickness], mat: color }),
  ];
});
