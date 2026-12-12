import { assemble } from "../../../kit/model.mjs";
import { GLASS_THICKNESS } from "../../../kit/openings.mjs";

const OPENING_HEIGHT = 2.13; // 7 ft
const SECTIONS = 4;
const SECTION = { thickness: 0.045, gap: 0.006, margin: 0.07, recess: 0.012, panelWidth: 0.6 };
const FRAME = { jamb: 0.1, depth: 0.14 };
const TRACK = { width: 0.045, depth: 0.06, behind: 0.025 };
const TUBE = { radius: 0.03, drum: 0.09, drumLength: 0.06 };
const TUBE_Z = OPENING_HEIGHT + TUBE.radius - 0.01; // the tube's centre line, just above the opening
const TRACK_Y = SECTION.thickness / 2 + TRACK.behind + TRACK.depth / 2; // the tracks' and the tube's centre line, behind the door
const HANDLE = [0.16, 0.02, 0.016];
const LITE = { margin: 0.1, depth: 0.05 };

export const meta = {
  id: "garage-door",
  name: "Garage door",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "door", "garage door", "sectional door", "overhead door", "wall unit"],
  description: "A wall-ready sectional garage door in its frame: four panels with recessed raised-look fields, a handle, steel tracks on the inside, the torsion tube above and an optional row of windows in the top section. A 2.44 m (8 ft) single by 2.13 m (7 ft) by default; the double is 4.88 m.",
  params: {
    width: { default: 2.44, min: 2.1, max: 5.2, unit: "m" },
    lites: { default: 0, min: 0, max: 8 },
    finish: { default: "oak", options: ["paintedWhite", "oak", "walnut", "steel"] },
  },
  size: (p) => [p.width + 2 * FRAME.jamb, FRAME.depth / 2 + TRACK_Y + TUBE.drum / 2, OPENING_HEIGHT + FRAME.jamb],
};

export const variants = {
  default: { params: {}, requests: ["a garage door", "a single sectional garage door, 2.44 m", "an 8 x 7 ft overhead garage door"] },
  double: { params: { width: 4.88, finish: "steel" }, requests: ["a double garage door, 4.88 m", "a two-car sectional garage door"] },
  windows: { params: { width: 2.74, lites: 4, finish: "paintedWhite" }, requests: ["a white garage door with a row of windows", "a 9 ft garage door with windows in the top panel"] },
};

export const build = (input) => assemble(meta, input, (k, { width, lites, finish }) => {
  const sectionH = (OPENING_HEIGHT - (SECTIONS - 1) * SECTION.gap) / SECTIONS, fieldCount = Math.max(1, Math.round(width / SECTION.panelWidth));
  const fieldW = (width - (fieldCount + 1) * SECTION.margin) / fieldCount, fieldH = sectionH - 2 * SECTION.margin;
  const liteW = (width - 2 * LITE.margin - (lites - 1) * SECTION.margin) / Math.max(lites, 1), liteH = sectionH - 2 * SECTION.margin;
  const fields = Array.from({ length: fieldCount }, (_, i) => ({ u: [SECTION.margin + i * (fieldW + SECTION.margin), SECTION.margin + i * (fieldW + SECTION.margin) + fieldW], v: [SECTION.margin, SECTION.margin + fieldH], depth: SECTION.recess }));
  const windows = Array.from({ length: lites }, (_, i) => ({ u: [LITE.margin + i * (liteW + SECTION.margin), LITE.margin + i * (liteW + SECTION.margin) + liteW], v: [SECTION.margin, SECTION.margin + liteH], depth: SECTION.thickness }));
  const section = (i) => {
    const z = i * (sectionH + SECTION.gap), glazed = lites > 0 && i === SECTIONS - 1;
    return k.group(`Section ${i + 1}`,
      k.relief("Panel", { at: [0, 0, z], size: [width, SECTION.thickness, sectionH], face: "front", cuts: glazed ? windows : fields, mat: finish }),
      ...(glazed ? windows.map((w, n) => k.box(`Glass ${n + 1}`, { at: [-width / 2 + (w.u[0] + w.u[1]) / 2, 0, z + SECTION.margin], size: [w.u[1] - w.u[0], GLASS_THICKNESS, liteH], mat: "glass" })) : []));
  };
  const frameMat = finish === "steel" ? "steel" : "paintedWhite";
  return [
    k.group("Frame",
      ...[-1, 1].map((s) => k.box("Jamb", { at: [s * (width / 2 + FRAME.jamb / 2), 0, 0], size: [FRAME.jamb, FRAME.depth, OPENING_HEIGHT + FRAME.jamb], mat: frameMat })),
      k.box("Header", { at: [0, 0, OPENING_HEIGHT], size: [width, FRAME.depth, FRAME.jamb], mat: frameMat })),
    k.group("Sections", ...Array.from({ length: SECTIONS }, (_, i) => section(i))),
    k.group("Tracks", ...[-1, 1].map((s) => k.box("Track", { at: [s * (width / 2 + TRACK.width / 2 - 0.002), TRACK_Y, 0], size: [TRACK.width, TRACK.depth, OPENING_HEIGHT], mat: "steel" }))),
    k.group("Torsion tube",
      k.cyl("Tube", { at: [-width / 2, TRACK_Y, TUBE_Z], r: TUBE.radius, h: width, axis: "x", mat: "steel" }),
      ...[-1, 1].map((s) => k.cyl("Drum", { at: [s * (width / 2 - 0.2) - TUBE.drumLength / 2, TRACK_Y, TUBE_Z], r: TUBE.drum / 2, h: TUBE.drumLength, axis: "x", mat: "castIron" }))),
    k.box("Handle", { at: [0, -SECTION.thickness / 2 - HANDLE[1] / 2, sectionH * 0.4], size: HANDLE, mat: "black" }),
  ];
});
