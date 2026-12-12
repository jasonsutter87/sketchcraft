import { assemble } from "../../../kit/model.mjs";
import { APPLIANCE_FINISH } from "../../../kit/fixtures.mjs";
import { HANDLE_PROTRUSION } from "../../../kit/shapes.mjs";

const PLINTH = { height: 0.04, inset: 0.03 };
const DOOR = { thickness: 0.03, gap: 0.006, inset: 0.01 };
const FREEZER_SHARE = 0.32; // of the height, for a freezer above or below
const SIDE_FREEZER_SHARE = 0.4; // of the width, for a freezer beside
const HANDLE_LENGTH = 0.5;

export const meta = {
  id: "refrigerator",
  name: "Refrigerator",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "refrigerator", "fridge", "freezer", "appliance", "stainless"],
  description: "A freestanding refrigerator-freezer with chrome handles: a freezer door above, below or beside the fresh-food door. 70 cm wide, 70 cm deep and 1.75 m tall with the freezer on top by default. Choose the finish.",
  params: {
    width: { default: 0.7, min: 0.55, max: 1, unit: "m" },
    depth: { default: 0.7, min: 0.55, max: 0.85, unit: "m" },
    height: { default: 1.75, min: 0.8, max: 1.95, unit: "m" },
    style: { default: "top-freezer", options: ["top-freezer", "bottom-freezer", "side-by-side"] },
    finish: APPLIANCE_FINISH,
  },
  size: (p) => [p.width, p.depth + HANDLE_PROTRUSION, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a refrigerator", "a top freezer fridge, 1.75 m tall", "a stainless steel fridge with a freezer on top"] },
  "bottom-freezer": { params: { width: 0.8, height: 1.8, style: "bottom-freezer" }, requests: ["a bottom freezer refrigerator", "an 80 cm fridge with the freezer drawer below"] },
  "side-by-side": { params: { width: 0.92, depth: 0.75, height: 1.78, style: "side-by-side" }, requests: ["a side by side refrigerator", "a big 92 cm fridge freezer with two doors"] },
  "white-compact": { params: { width: 0.58, depth: 0.6, height: 1.4, finish: "white" }, requests: ["a small white refrigerator", "a compact 58 cm white fridge"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H, style, finish }) => {
  const bodyZ = PLINTH.height, bodyH = H - PLINTH.height, doorY = -D / 2 + DOOR.thickness / 2;
  const x0 = -W / 2 + DOOR.inset, doorSpan = W - 2 * DOOR.inset, z0 = bodyZ + DOOR.inset, zSpan = bodyH - 2 * DOOR.inset;
  const handleMat = finish === "stainless" ? "chrome" : "stainless";
  const door = (name, x, w, z, h, side) => k.door(name, { at: [x, doorY, z], w, h, t: DOOR.thickness, mat: finish, handleSide: side, handleLen: Math.min(HANDLE_LENGTH, h - 0.1), handleMat });
  let doors;
  if (style === "side-by-side") {
    const freezerW = doorSpan * SIDE_FREEZER_SHARE - DOOR.gap / 2, freshW = doorSpan - freezerW - DOOR.gap;
    doors = [door("Freezer door", x0 + freezerW / 2, freezerW, z0, zSpan, "right"), door("Fresh food door", x0 + freezerW + DOOR.gap + freshW / 2, freshW, z0, zSpan, "left")];
  } else {
    const freezerH = zSpan * FREEZER_SHARE - DOOR.gap / 2, freshH = zSpan - freezerH - DOOR.gap;
    const top = style === "top-freezer";
    const freezerZ = top ? z0 + freshH + DOOR.gap : z0, freshZ = top ? z0 : z0 + freezerH + DOOR.gap;
    doors = [
      top ? door("Freezer door", 0, doorSpan, freezerZ, freezerH, "right") : k.drawers("Freezer drawer", { at: [0, doorY, freezerZ], w: doorSpan, h: freezerH, t: DOOR.thickness, count: 1, mat: finish, handleMat, handleLen: HANDLE_LENGTH }),
      door("Fresh food door", 0, doorSpan, freshZ, freshH, "right"),
    ];
  }
  return [
    k.box("Plinth", { at: [0, 0, 0], size: [W - 2 * PLINTH.inset, D - 2 * PLINTH.inset, PLINTH.height], mat: "castIron" }),
    k.box("Body", { at: [0, DOOR.thickness / 2, bodyZ], size: [W, D - DOOR.thickness, bodyH], mat: finish }),
    k.group("Doors", ...doors),
  ];
});
