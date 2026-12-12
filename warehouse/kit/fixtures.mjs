// Small fixtures several packs share. Each takes the model's kit and returns commands.
import { HANDLE_PROTRUSION } from "./shapes.mjs";
import { COUNTER_HEIGHT, COUNTER_OVERHANG, COUNTER_THICKNESS, BASE_CABINET_DEPTH } from "./dimensions.mjs";

/** height of a faucet above the surface it stands on */
export const FAUCET_RISE = 0.12;
const FAUCET_POST_RADIUS = 0.014;
const FAUCET_BASE_RADIUS = 0.022;
const FAUCET_BASE_HEIGHT = 0.012;
const SPOUT_THICKNESS = 0.022;
const SPOUT_WIDTH = 0.02;

/**
 * A single-post faucet standing on a surface at `at` ([x, y, z], z = the surface), its spout reaching `reach` m toward -Y
 * (or toward -X with `along: "x"`), `rise` m tall (a kitchen faucet stands taller than a basin's).
 */
export function faucet(k, { at: [x, y, z], reach = 0.12, along = "y", rise = FAUCET_RISE, mat = "chrome" }) {
  const spoutZ = z + rise - SPOUT_THICKNESS;
  const spout = along === "y"
    ? k.box("Spout", { at: [x, y - reach / 2 + FAUCET_POST_RADIUS, spoutZ], size: [SPOUT_WIDTH, reach, SPOUT_THICKNESS], mat })
    : k.box("Spout", { at: [x - reach / 2 + FAUCET_POST_RADIUS, y, spoutZ], size: [reach, SPOUT_WIDTH, SPOUT_THICKNESS], mat });
  return k.group("Faucet",
    k.cyl("Base", { at: [x, y, z], r: FAUCET_BASE_RADIUS, h: FAUCET_BASE_HEIGHT, mat }),
    k.cyl("Post", { at: [x, y, z + FAUCET_BASE_HEIGHT], r: FAUCET_POST_RADIUS, h: rise - FAUCET_BASE_HEIGHT - SPOUT_THICKNESS, mat }),
    spout);
}

const CABINET = { frontThickness: 0.02, margin: 0.015, rowGap: 0.004, toeSetback: 0.05, toeSide: 0.02 };

/**
 * A cabinet carcass on a toe kick with a front made of rows, bottom to top: `rows` = [{ type: "doors" | "drawers", share, count, columns? }]
 * (a row's height is its share of the whole). at = [x, y, z] the centre of its footprint on its base; the front faces -Y,
 * flush with the carcass's front, and the pulls stand HANDLE_PROTRUSION out. `toe` 0 gives a wall cabinet with no kick.
 */
export function cabinet(k, { name = "Cabinet", at: [x, y, z = 0], w, d, h, toe = 0.1, rows, mat = "paintedWhite", frontMat = "oak", handleMat = "chrome" }) {
  const { frontThickness: t, margin, rowGap } = CABINET;
  const frontY = y - d / 2 + t / 2, span = h - toe - 2 * margin - (rows.length - 1) * rowGap;
  const total = rows.reduce((sum, r) => sum + r.share, 0);
  let zCursor = z + toe + margin;
  const fronts = rows.map((row, i) => {
    const rowH = (span * row.share) / total, rowZ = zCursor;
    zCursor += rowH + rowGap;
    if (row.type === "drawers") return k.drawers(`Drawers ${i + 1}`, { at: [x, frontY, rowZ], w: w - 2 * margin, h: rowH, t, count: row.count, columns: row.columns, mat: frontMat, handleMat });
    const doorW = (w - 2 * margin - (row.count - 1) * rowGap) / row.count;
    return k.group(`Doors ${i + 1}`, ...Array.from({ length: row.count }, (_, n) => k.door(`Door ${n + 1}`, {
      at: [x - w / 2 + margin + doorW / 2 + n * (doorW + rowGap), frontY, rowZ], w: doorW, h: rowH, t, mat: frontMat, handleMat, handleSide: n < row.count / 2 ? "right" : "left",
    })));
  });
  return k.group(name,
    ...(toe > 0 ? [k.box("Toe kick", { at: [x, y + CABINET.toeSetback / 2, z], size: [w - 2 * CABINET.toeSide, d - CABINET.toeSetback, toe], mat: "castIron" })] : []),
    k.box("Carcass", { at: [x, y + t / 2, z + toe], size: [w, d - t, h - toe], mat }),
    k.group("Front", ...fronts));
}

const SOFA = { armWidth: 0.17, armHeight: 0.6, legHeight: 0.12, frameTop: 0.25, backFrameTop: 0.8, seatThickness: 0.155, backDepth: 0.2, backCushionDepth: 0.17, backTop: 0.85, gap: 0.002, legRadius: 0.03, legInset: 0.1 };
const CUSHION_RISE = 0.025;
/** the height of the top of a sofa's back cushions */
export const SOFA_HEIGHT = SOFA.backTop;

/**
 * A sofa, loveseat or armchair (one seat cushion and one back cushion per `seats`): upholstered arms and frame on four short legs.
 * `width` is across the arms; the footprint is centred on the origin and the back is toward +Y. The seat is SEAT_HEIGHT tall.
 */
export function sofa(k, { width, depth = 0.92, seats, mat = "fabric", legMat = "walnut" }) {
  const { armWidth, armHeight, legHeight, frameTop, backDepth, backCushionDepth } = SOFA;
  const inner = width - 2 * armWidth, seatW = inner / seats, backY = depth / 2 - backDepth, seatDepth = depth - backDepth - backCushionDepth;
  const seatX = (i) => -inner / 2 + seatW * (i + 0.5);
  const legX = width / 2 - SOFA.legInset, legY = depth / 2 - SOFA.legInset;
  const cushionW = seatW - 2 * SOFA.gap;
  return [
    k.group("Legs", ...[-1, 1].flatMap((sx) => [-1, 1].map((sy) => k.cyl("Leg", { at: [sx * legX, sy * legY, 0], r: SOFA.legRadius, h: legHeight, mat: legMat })))),
    k.box("Frame", { at: [0, 0, legHeight], size: [inner, depth, frameTop - legHeight], mat }),
    k.box("Back", { at: [0, backY + backDepth / 2, frameTop], size: [inner, backDepth, SOFA.backFrameTop - frameTop], mat }),
    k.group("Arms", ...[-1, 1].map((side) => k.cushion("Arm", { at: [side * (width / 2 - armWidth / 2), 0, legHeight], size: [armWidth, depth, armHeight - legHeight - CUSHION_RISE], mat, inset: 0.02, rise: CUSHION_RISE }))),
    k.group("Seat cushions", ...Array.from({ length: seats }, (_, i) => k.cushion(`Seat ${i + 1}`, { at: [seatX(i), -depth / 2 + seatDepth / 2, frameTop], size: [cushionW, seatDepth, SOFA.seatThickness], mat, rise: CUSHION_RISE }))),
    k.group("Back cushions", ...Array.from({ length: seats }, (_, i) => k.cushion(`Back ${i + 1}`, { at: [seatX(i), backY - backCushionDepth / 2, frameTop], size: [cushionW, backCushionDepth, SOFA.backTop - frameTop - CUSHION_RISE], mat, rise: CUSHION_RISE }))),
  ];
}

const LAMP_POLE_RADIUS = 0.012;
/**
 * A lamp: a round foot, a thin pole and a tapered shade whose top is at `height`; at = [x, y, z] the centre of the foot on the floor.
 */
export function lamp(k, { at: [x, y, z], height, footRadius, footHeight = 0.03, shadeRadius, shadeHeight, footMat = "castIron", poleMat = "brass", shadeMat = "linen" }) {
  const shadeBase = height - shadeHeight;
  return k.group("Lamp",
    k.cyl("Foot", { at: [x, y, z], r: footRadius, h: footHeight, mat: footMat }),
    k.cyl("Pole", { at: [x, y, z + footHeight], r: LAMP_POLE_RADIUS, h: shadeBase - footHeight, mat: poleMat }),
    k.frustum("Shade", { at: [x, y, z + shadeBase], r1: shadeRadius, r2: shadeRadius * 0.8, h: shadeHeight, mat: shadeMat }));
}

export const FENCE = { post: 0.09, rail: { depth: 0.04, height: 0.07, fromEnds: [0.2, 0.2] }, board: { thickness: 0.02, privacyWidth: 0.14, picketWidth: 0.085, picketPitch: 0.115 }, braceThickness: 0.02 };
const RAIL_Y = 0.01; // the rails sit just behind the boards, inside the post's thickness
/** the planes (y) a fence panel's boards face the front on, and its rails end at the back */
export const FENCE_FRONT_Y = RAIL_Y - FENCE.rail.depth / 2 - FENCE.board.thickness;
export const FENCE_BACK_Y = RAIL_Y + FENCE.rail.depth / 2;
/** the depth of a fence panel (y) with or without its posts: the boards in front of the rails, or the post */
export const fenceDepth = (posts) => (posts ? FENCE.post : FENCE.rail.depth + FENCE.board.thickness);

/**
 * A fence panel standing on z: boards on two rails, between two posts when `posts` is set, centred on x = 0.
 * style "privacy" butts the boards edge to edge; "picket" spaces narrower boards.
 */
export function fencePanel(k, { width, height, style = "privacy", posts = true, boardMat = "cedar", postMat = "cedar" }) {
  const { post, rail, board } = FENCE;
  const span = posts ? width - 2 * post : width, privacy = style === "privacy";
  const count = privacy ? Math.ceil(span / board.privacyWidth) : Math.floor((span + board.picketPitch - board.picketWidth) / board.picketPitch);
  const pitch = privacy ? span / count : board.picketPitch, boardW = privacy ? pitch : board.picketWidth;
  const first = -span / 2 + boardW / 2 + (privacy ? 0 : (span - (count - 1) * pitch - boardW) / 2);
  const boardY = -(rail.depth / 2) + RAIL_Y - board.thickness / 2;
  const railY = RAIL_Y;
  return k.group("Panel",
    ...(posts ? [k.group("Posts", ...[-1, 1].map((side) => k.box("Post", { at: [side * (width / 2 - post / 2), 0, 0], size: [post, post, height], mat: postMat })))] : []),
    k.group("Rails", ...rail.fromEnds.map((from, i) => k.box(`Rail ${i + 1}`, { at: [0, railY, i === 0 ? from : height - from - rail.height], size: [span, rail.depth, rail.height], mat: postMat }))),
    k.slats("Boards", { at: [first, boardY, 0], size: [boardW, board.thickness, height], count, pitch: [pitch, 0, 0], mat: boardMat }));
}

/** the param a sofa, loveseat or armchair offers for its covering: any of these palette names */
export const UPHOLSTERY_PARAM = Object.freeze({ default: "fabric", options: ["fabric", "leather", "linen", "charcoal", "sage"] });

/** how far a bar pull (an oven or dishwasher handle, a towel bar) stands off its door */
export const PULL_BAR_REACH = 0.04;
const PULL_BAR = { thickness: 0.025, standoff: 0.015 };

/** a horizontal bar pull across a door front: a round bar on two posts. at = [x, y, z] the centre of the bar's span on the door face (y), z = its centre */
export function pullBar(k, { at: [x, y, z], length, mat = "chrome" }) {
  const barY = y - PULL_BAR_REACH + PULL_BAR.thickness / 2, postReach = PULL_BAR_REACH - PULL_BAR.thickness;
  return k.group("Handle",
    k.box("Bar", { at: [x, barY, z - PULL_BAR.thickness / 2], size: [length, PULL_BAR.thickness, PULL_BAR.thickness], mat }),
    ...[-1, 1].map((side) => k.box("Post", { at: [x + side * (length / 2 - PULL_BAR.standoff), y - postReach / 2, z - PULL_BAR.standoff / 2], size: [PULL_BAR.standoff, postReach, PULL_BAR.standoff], mat })));
}

/** the finishes an appliance offers: palette names */
export const APPLIANCE_FINISH = Object.freeze({ default: "stainless", options: ["stainless", "white", "black"] });

const BASE_DRAWER_COUNT = 3;
const BASE_DOOR_WIDTH = 0.5;
const BASE_DRAWER_COLUMN_WIDTH = 0.6;
const TOP_DRAWER_SHARE = 0.22;
/** the front rows of a kitchen base cabinet `width` wide: "doors", "drawers" (a stack per 60 cm) or "drawer-doors" (a drawer over doors) */
export function baseRows(layout, width) {
  const doors = { type: "doors", count: Math.max(1, Math.round(width / BASE_DOOR_WIDTH)) };
  if (layout === "drawers") return [{ type: "drawers", share: 1, count: BASE_DRAWER_COUNT, columns: Math.max(1, Math.round(width / BASE_DRAWER_COLUMN_WIDTH)) }];
  if (layout === "drawer-doors") return [{ ...doors, share: 1 - TOP_DRAWER_SHARE }, { type: "drawers", share: TOP_DRAWER_SHARE, count: 1, columns: Math.max(1, Math.round(width / BASE_DRAWER_COLUMN_WIDTH)) }];
  return [{ ...doors, share: 1 }];
}
export const BASE_LAYOUT_PARAM = Object.freeze({ default: "doors", options: ["doors", "drawers", "drawer-doors"] });

/**
 * A kitchen base cabinet with its stone countertop, COUNTER_HEIGHT tall in all. at = [x, y] the centre of the cabinet's footprint;
 * the counter overhangs the doors by `overhangFront` and runs `overhangBack` past the back (an island's seating side).
 * `top` lists features cut into the counter (see the kit's box).
 */
export function baseCabinet(k, { at: [x, y], w, d = BASE_CABINET_DEPTH, layout = "doors", overhangFront = COUNTER_OVERHANG, overhangBack = 0, top, frontMat = "oak" }) {
  const depth = d + overhangFront + overhangBack;
  return [
    cabinet(k, { at: [x, y, 0], w, d, h: COUNTER_HEIGHT - COUNTER_THICKNESS, rows: baseRows(layout, w), frontMat }),
    k.box("Countertop", { at: [x, y + (overhangBack - overhangFront) / 2, COUNTER_HEIGHT - COUNTER_THICKNESS], size: [w, depth, COUNTER_THICKNESS], mat: "stone", top }),
  ];
}

export const CHEST = { top: { thickness: 0.03, overhang: 0.01 }, leg: { size: 0.04, inset: 0.05 } };
/** the footprint a `chest` of this width and depth takes: the top overhangs the two sides; the pulls stand HANDLE_PROTRUSION in front */
export const chestSize = (w, d, h) => [w + 2 * CHEST.top.overhang, d + HANDLE_PROTRUSION, h];
/** the woods a case piece can be made of: palette names */
export const WOOD_PARAM = Object.freeze({ default: "oak", options: ["oak", "walnut", "pine", "paintedWhite"] });

/**
 * A case piece (dresser, nightstand, console, wardrobe): a cabinet front of `rows` under a slab top, standing on four short
 * iron legs when `legHeight` > 0 or on a toe kick of `toe` otherwise. h = the whole height. Sized by `chestSize`.
 */
export function chest(k, { w, d, h, legHeight = 0, toe = 0, rows, wood = "oak", topMat = wood }) {
  const { top, leg } = CHEST, bodyH = h - legHeight - top.thickness, legX = w / 2 - leg.inset, legY = d / 2 - leg.inset;
  return [
    ...(legHeight ? [k.legs("Legs", { positions: [-1, 1].flatMap((sx) => [-1, 1].map((sy) => [sx * legX, sy * legY])), h: legHeight, size: leg.size, mat: "castIron" })] : []),
    cabinet(k, { at: [0, 0, legHeight], w, d, h: bodyH, toe, rows, mat: wood, frontMat: wood }),
    k.box("Top", { at: [0, 0, legHeight + bodyH], size: [w + 2 * top.overhang, d, top.thickness], mat: topMat }),
  ];
}

/** the finishes outdoor timber offers: palette names */
export const OUTDOOR_WOOD_PARAM = Object.freeze({ default: "cedar", options: ["cedar", "pine", "paintedWhite"] });
