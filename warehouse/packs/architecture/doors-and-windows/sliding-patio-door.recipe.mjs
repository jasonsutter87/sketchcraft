import { assemble } from "../../../kit/model.mjs";
import { DOOR_HEIGHT } from "../../../kit/dimensions.mjs";
import { FRAME_FINISH_PARAM, rectFrame, sash } from "../../../kit/openings.mjs";

const FRAME = { border: 0.07, depth: 0.12, sill: 0.05 };
const PANEL = { border: 0.05, bottom: 0.1, depth: 0.04, lane: 0.025, overlap: 0.04 }; // lane: how far each panel's track is off the middle; overlap: where panels pass
const HANDLE = { width: 0.025, depth: 0.012, height: 0.2, z: 0.9 };

export const meta = {
  id: "sliding-patio-door",
  name: "Sliding patio door",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "door", "sliding door", "patio door", "glass door", "wall unit"],
  description: "A wall-ready sliding patio door: a frame with a track sill and two glass panels that pass each other on separate lanes, the sliding one with a pull handle. 1.83 m (6 ft) wide by 2.03 m by default; three panels for the wide sizes.",
  params: {
    width: { default: 1.83, min: 1.2, max: 3.6, unit: "m" },
    panels: { default: 2, min: 2, max: 4 },
    finish: FRAME_FINISH_PARAM,
  },
  size: (p) => [p.width, FRAME.depth, DOOR_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a sliding patio door", "a 6 ft sliding glass door", "a patio door with two glass panels"] },
  wide: { params: { width: 2.44, finish: "black" }, requests: ["an 8 ft sliding patio door in black", "a wide black sliding glass door"] },
  triple: { params: { width: 3.05, panels: 3, finish: "steel" }, requests: ["a 10 ft three-panel sliding patio door", "a triple sliding glass door"] },
};

export const build = (input) => assemble(meta, input, (k, { width, panels, finish }) => {
  const innerW = width - 2 * FRAME.border, innerH = DOOR_HEIGHT - FRAME.border - FRAME.sill;
  const panelW = (innerW + (panels - 1) * PANEL.overlap) / panels, step = panelW - PANEL.overlap;
  const lane = (i) => (i % 2 ? -1 : 1) * PANEL.lane; // the odd panels slide on the front lane
  const panelX = (i) => -innerW / 2 + panelW / 2 + i * step;
  const slider = panels % 2 ? panels - 2 : panels - 1; // the last panel on the front lane
  return [
    rectFrame(k, { name: "Frame", at: [0, 0, 0], w: width, h: DOOR_HEIGHT, border: FRAME.border, t: FRAME.depth, bottom: FRAME.sill, mat: finish }),
    k.group("Panels", ...Array.from({ length: panels }, (_, i) => sash(k, { name: `Panel ${i + 1}`, at: [panelX(i), lane(i), FRAME.sill], w: panelW, h: innerH, border: PANEL.border, bottom: PANEL.bottom, t: PANEL.depth, mat: finish }))),
    k.box("Handle", { at: [panelX(slider) - panelW / 2 + PANEL.border / 2, lane(slider) - PANEL.depth / 2 - HANDLE.depth / 2, HANDLE.z], size: [HANDLE.width, HANDLE.depth, HANDLE.height], mat: "chrome" }),
  ];
});
