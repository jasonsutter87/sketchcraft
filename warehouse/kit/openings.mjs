// Doors and windows are made from the same few members: a frame of four, a grid of bars, a glazed sash and a panelled leaf. Each takes the
// model's kit and returns commands. A unit is centred on x = 0 and y = 0 (the wall's thickness) and stands on z = 0; the front faces -Y.
import { DOOR_HEIGHT } from "./dimensions.mjs";

export const GLASS_THICKNESS = 0.006;
/** the bars of a glazing grid stand this much thicker than the glass, a little proud on both faces */
const BAR_DEPTH = 2 * GLASS_THICKNESS;
/** a door frame: jambs and head `width` wide, as deep as the wall; the casing trim is `width` wide and `thickness` thick on both faces */
export const JAMB = { width: 0.035, depth: 0.14 };
export const CASING = { width: 0.07, thickness: 0.018 };
/** the clearance round a door leaf: at each side and the head, and under it */
export const LEAF_GAP = 0.004;
export const LEAF_FLOOR_GAP = 0.01;
export const LEAF_THICKNESS = 0.035;
/** the finishes a painted door offers: palette names */
export const DOOR_FINISH_PARAM = Object.freeze({ default: "paintedWhite", options: ["paintedWhite", "walnut", "oak", "parkGreen", "postalBlue", "signalRed"] });

/** the finishes a window or sliding-door frame offers: palette names */
export const FRAME_FINISH_PARAM = Object.freeze({ default: "paintedWhite", options: ["paintedWhite", "black", "walnut", "steel"] });

/**
 * A rectangular frame of four members: two full-height sides, a head and a bottom between them. at = [x, y, z] the centre of the frame's
 * width and depth, z its base; w x h is the outside size, `border` the width of the sides and head, `bottom` the height of the bottom member
 * (0 leaves it off, as a door frame has no sill).
 */
export function rectFrame(k, { name = "Frame", at: [x, y, z], w, h, border, t, bottom = border, mat }) {
  return k.group(name,
    ...[-1, 1].map((s) => k.box("Side", { at: [x + s * (w / 2 - border / 2), y, z], size: [border, t, h], mat })),
    k.box("Head", { at: [x, y, z + h - border], size: [w - 2 * border, t, border], mat }),
    ...(bottom > 0 ? [k.box("Bottom", { at: [x, y, z], size: [w - 2 * border, t, bottom], mat })] : []));
}

/** a grid of bars across an area w x h standing on z: `cols` panes across and `rows` up, so cols - 1 upright and rows - 1 level bars */
export function muntins(k, { at: [x, y, z], w, h, cols, rows, bar, t, mat }) {
  const bars = [
    ...Array.from({ length: cols - 1 }, (_, i) => k.box(`Upright ${i + 1}`, { at: [x - w / 2 + ((i + 1) * w) / cols, y, z], size: [bar, t, h], mat })),
    ...Array.from({ length: rows - 1 }, (_, i) => k.box(`Level ${i + 1}`, { at: [x, y, z + ((i + 1) * h) / rows - bar / 2], size: [w, t, bar], mat })),
  ];
  return k.group("Bars", ...bars);
}

/**
 * A glazed sash or leaf: a frame, a pane of glass inside it and an optional grid of bars (`cols` x `rows` panes) laid over the glass.
 * `bottom` sets the height of the bottom rail when it differs from the sides.
 */
export function sash(k, { name = "Sash", at: [x, y, z], w, h, border, t, bottom = border, cols = 1, rows = 1, bar = 0.025, mat, glassMat = "glass", barMat = mat }) {
  const paneW = w - 2 * border, paneH = h - border - bottom;
  return k.group(name,
    rectFrame(k, { at: [x, y, z], w, h, border, t, bottom, mat }),
    k.box("Glass", { at: [x, y, z + bottom], size: [paneW, GLASS_THICKNESS, paneH], mat: glassMat }),
    ...(cols * rows > 1 ? [muntins(k, { at: [x, y, z + bottom], w: paneW, h: paneH, cols, rows, bar, t: BAR_DEPTH, mat: barMat })] : []));
}

/** the opening a door frame leaves round `leavesWidth` of leaves standing `leafHeight` tall: [width, height] */
export const doorOpening = (leavesWidth, leafHeight = DOOR_HEIGHT) => [leavesWidth + 2 * LEAF_GAP, leafHeight + LEAF_FLOOR_GAP + LEAF_GAP];
/** the size of a door frame and its casing round an opening [w, h]: [width, depth, height] */
export const doorFrameSize = ([w, h]) => [w + 2 * CASING.width, JAMB.depth + 2 * CASING.thickness, h + CASING.width];

/** a door frame (jambs and head) with its casing on both faces, round the opening [w, h]; nothing under the leaf */
export function doorFrame(k, { opening: [w, h], mat = "paintedWhite" }) {
  const casingY = JAMB.depth / 2 + CASING.thickness / 2;
  return k.group("Frame",
    rectFrame(k, { name: "Jambs", at: [0, 0, 0], w: w + 2 * JAMB.width, h: h + JAMB.width, border: JAMB.width, t: JAMB.depth, bottom: 0, mat }),
    ...[-1, 1].map((s) => rectFrame(k, { name: "Casing", at: [0, s * casingY, 0], w: w + 2 * CASING.width, h: h + CASING.width, border: CASING.width, t: CASING.thickness, bottom: 0, mat })));
}

const HINGE = { width: 0.012, depth: 0.02, height: 0.1, fromEnds: [0.25, 0.25] }; // brass butt hinges: one near each end and one in the middle
/** three hinges up the left (side -1) or right (1) edge of a leaf `w` wide and `h` tall whose base is at `z`; at = [x, y] on the leaf's centre line, `thickness` thick */
export function hinges(k, { at: [x, y], w, h, side = -1, z = LEAF_FLOOR_GAP, thickness = LEAF_THICKNESS, mat = "brass" }) {
  const zs = [HINGE.fromEnds[0], (h - HINGE.height) / 2, h - HINGE.fromEnds[1] - HINGE.height];
  return k.group("Hinges", ...zs.map((hz, i) => k.box(`Hinge ${i + 1}`, { at: [x + side * (w / 2 + LEAF_GAP / 2), y - thickness / 2 + HINGE.depth / 2, z + hz], size: [HINGE.width, HINGE.depth, HINGE.height], mat })));
}

const LOCKSET = { rose: 0.03, roseDepth: 0.008, knob: 0.026, knobDepth: 0.025, stem: 0.008, stemReach: 0.025, leverLength: 0.12, leverThickness: 0.014, height: 0.95 };
/**
 * A knob or lever set on both faces of a leaf `thickness` thick, at height `LOCKSET.height`: at = [x, y] on the leaf's centre line.
 * `lever` swaps the round knob for a lever handle pointing toward `dir` (-1 = -X, 1 = +X).
 */
export function lockset(k, { at: [x, y], thickness = LEAF_THICKNESS, lever = false, dir = -1, mat = "brass" }) {
  const z = LOCKSET.height;
  // a cylinder across the leaf's faces that starts `from` away from the face and is `length` long, on side s (-1 front, +1 back)
  const peg = (s, name, from, length, r) => {
    const near = y + s * (thickness / 2 + from), far = near + s * length;
    return k.cyl(name, { at: [x, Math.min(near, far), z], r, h: length, axis: "y", mat });
  };
  const side = (s, name) => k.group(name,
    peg(s, "Rose", 0, LOCKSET.roseDepth, LOCKSET.rose),
    peg(s, "Stem", LOCKSET.roseDepth, LOCKSET.stemReach, LOCKSET.stem),
    lever
      ? k.box("Lever", { at: [x + dir * (LOCKSET.leverLength / 2 - LOCKSET.stem), y + s * (thickness / 2 + LOCKSET.roseDepth + LOCKSET.stemReach + LOCKSET.leverThickness / 2), z - LOCKSET.leverThickness / 2], size: [LOCKSET.leverLength, LOCKSET.leverThickness, LOCKSET.leverThickness], mat })
      : peg(s, "Knob", LOCKSET.roseDepth + LOCKSET.stemReach, LOCKSET.knobDepth, LOCKSET.knob));
  return k.group("Lockset", side(-1, "Front"), side(1, "Back"));
}

/**
 * A panelled leaf: a slab with `cols` x `rows` raised-look recessed panels on its front, stiles and rails round them. at = [x, y, z] the
 * centre of the leaf's width and thickness on its base. The bottom rail is taller, as a real door's is.
 */
export function panelLeaf(k, { name = "Leaf", at, w, h, thickness = LEAF_THICKNESS, cols = 2, rows = 3, stile = 0.11, bottomRail = 0.2, recess = 0.008, mat }) {
  const midRails = rows - 1, paneW = (w - (cols + 1) * stile) / cols, paneH = (h - stile - bottomRail - midRails * stile) / rows;
  const cuts = Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols, r = Math.floor(i / cols), u0 = stile + c * (paneW + stile), v0 = bottomRail + r * (paneH + stile);
    return { u: [u0, u0 + paneW], v: [v0, v0 + paneH], depth: recess };
  });
  return k.relief(name, { at, size: [w, thickness, h], face: "front", cuts, mat });
}

/** a window unit: its frame (the sides, head and sill are `border` and `sill` wide) is `depth` through the wall; the stool (inside sill) projects past the front */
export const WINDOW = { border: 0.045, sill: 0.06, depth: 0.1, stool: { projection: 0.05, thickness: 0.03 } };
/** the size of a window unit of frame size [w, h]: [width, depth, height] (the stool projects in front) */
export const windowSize = ([w, h]) => [w, WINDOW.depth + WINDOW.stool.projection, h];
/** the clear opening a window frame leaves for its sashes: [width, height] */
export const windowOpening = ([w, h]) => [w - 2 * WINDOW.border, h - WINDOW.border - WINDOW.sill];
/** the sashes of a window stand this far off the middle of the frame on their own lanes (front and back) */
export const SASH_LANE = 0.02;
/** the thickness of a window sash */
export const SASH_DEPTH = 0.035;

/** a window frame of size [w, h] with its stool (the inside sill) projecting from the front, standing on z = 0 */
export function windowFrame(k, { size: [w, h], mat }) {
  const { stool } = WINDOW;
  return k.group("Frame",
    rectFrame(k, { name: "Jambs", at: [0, 0, 0], w, h, border: WINDOW.border, t: WINDOW.depth, bottom: WINDOW.sill, mat }),
    k.box("Stool", { at: [0, -stool.projection / 2, WINDOW.sill - stool.thickness], size: [w, WINDOW.depth + stool.projection, stool.thickness], mat }));
}
