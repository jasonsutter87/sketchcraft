// Small fixtures several packs share. Each takes the model's kit and returns commands.
import { HANDLE_PROTRUSION, corners } from "./shapes.mjs";
import { COUNTER_HEIGHT, COUNTER_OVERHANG, COUNTER_THICKNESS, BASE_CABINET_DEPTH, PLYWOOD_PANEL } from "./dimensions.mjs";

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
    k.group("Legs", ...corners(legX, legY).map(([x, y]) => k.cyl("Leg", { at: [x, y, 0], r: SOFA.legRadius, h: legHeight, mat: legMat }))),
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
    ...(legHeight ? [k.legs("Legs", { positions: corners(legX, legY), h: legHeight, size: leg.size, mat: "castIron" })] : []),
    cabinet(k, { at: [0, 0, legHeight], w, d, h: bodyH, toe, rows, mat: wood, frontMat: wood }),
    k.box("Top", { at: [0, 0, legHeight + bodyH], size: [w + 2 * top.overhang, d, top.thickness], mat: topMat }),
  ];
}

/** the finishes outdoor timber offers: palette names */
export const OUTDOOR_WOOD_PARAM = Object.freeze({ default: "cedar", options: ["cedar", "pine", "paintedWhite"] });

const SWIVEL_SEAT = { width: 0.54, depth: 0.52, thickness: 0.06, rise: 0.02 };
const SWIVEL_BASE = { arms: 5, reach: 0.26, width: 0.045, thickness: 0.03, casterRadius: 0.025, casterHeight: 0.05 };
const SWIVEL_COLUMN_RADIUS = 0.03;
const SWIVEL_BACK = { width: 0.5, thickness: 0.07, above: 0.14, postWidth: 0.05, postDepth: 0.03 };
const SWIVEL_ARM = { post: 0.03, height: 0.2, pad: { width: 0.06, depth: 0.26, thickness: 0.03 }, gap: 0.01 };
/** the height of a swivel chair's back cushion by default */
export const SWIVEL_BACK_HEIGHT = 0.48;
/** the footprint and height of a `swivelChair`: the arms widen it, the back cushion tops it */
export const swivelChairSize = ({ seatHeight, arms, backHeight = SWIVEL_BACK_HEIGHT }) => [
  SWIVEL_SEAT.width + arms * 2 * (SWIVEL_ARM.gap + SWIVEL_ARM.pad.width), SWIVEL_SEAT.depth, seatHeight + SWIVEL_BACK.above + backHeight - SWIVEL_SEAT.rise,
];

/**
 * An office chair on a five-star base with casters: gas-lift column, upholstered seat and back, optional armrests. The footprint is centred
 * on the origin and the back is toward +Y. The seat top is `seatHeight` high; `backHeight` is the back cushion's height.
 */
export function swivelChair(k, { seatHeight, arms = 1, backHeight = SWIVEL_BACK_HEIGHT, mat = "charcoal" }) {
  const seat = SWIVEL_SEAT, base = SWIVEL_BASE, back = SWIVEL_BACK, arm = SWIVEL_ARM;
  const seatZ = seatHeight - seat.thickness - seat.rise, baseZ = base.casterHeight, spin = 360 / base.arms;
  const star = (name, make) => k.group(name, ...Array.from({ length: base.arms }, (_, i) => make(i * spin + 180)));
  return [
    k.group("Base",
      star("Legs", (angle) => k.box("Leg", { at: [0, base.reach / 2, baseZ], size: [base.width, base.reach, base.thickness], mat: "castIron", rot: { center: [0, 0, baseZ], axis: [0, 0, 1], angle } })),
      star("Casters", (angle) => {
        const a = (angle * Math.PI) / 180, r = base.reach - base.casterRadius;
        return k.cyl("Caster", { at: [-r * Math.sin(a), r * Math.cos(a), 0], r: base.casterRadius, h: base.casterHeight, mat: "black" });
      })),
    k.cyl("Column", { at: [0, 0, baseZ + base.thickness], r: SWIVEL_COLUMN_RADIUS, h: seatZ - baseZ - base.thickness, mat: "chrome" }),
    k.cushion("Seat", { at: [0, 0, seatZ], size: [seat.width, seat.depth, seat.thickness], mat, rise: seat.rise }),
    k.box("Back post", { at: [0, seat.depth / 2 - back.postDepth, seatZ + seat.thickness], size: [back.postWidth, back.postDepth, back.above], mat: "castIron" }),
    k.cushion("Back", { at: [0, seat.depth / 2 - back.thickness / 2, seatHeight + back.above - seat.rise], size: [back.width, back.thickness, backHeight - seat.rise], mat, rise: seat.rise }),
    ...(arms ? [k.group("Arms", ...[-1, 1].map((side) => {
      const x = side * (seat.width / 2 + arm.gap + arm.pad.width / 2);
      return k.group("Arm", k.box("Post", { at: [x, 0, seatZ], size: [arm.post, arm.post, arm.height + seat.thickness], mat: "castIron" }), k.box("Pad", { at: [x, 0, seatZ + seat.thickness + arm.height], size: [arm.pad.width, arm.pad.depth, arm.pad.thickness], mat: "black" }));
    }))] : []),
  ];
}

const FRAME = { leg: 0.07, apron: { height: 0.1, thickness: 0.03 }, rail: { height: 0.04, thickness: 0.03 } };
/**
 * A leg frame under a top: four square legs, four aprons just under the top and, when `railZ` is set, four lower rails at that height.
 * at = [x, y, z] the centre of the footprint on the floor; w x d is the outside size; the legs stand h tall (the top sits on them).
 */
export function legFrame(k, { name = "Base", at: [x, y, z = 0], w, d, h, leg = FRAME.leg, apron = FRAME.apron, rail = FRAME.rail, railZ, mat }) {
  const row = (label, t, bandH, bandZ) => {
    const along = (a) => a - 2 * leg;
    return k.group(label,
      ...[-1, 1].map((s) => k.box("Long", { at: [x, y + s * (d / 2 - t / 2), bandZ], size: [along(w), t, bandH], mat })),
      ...[-1, 1].map((s) => k.box("Short", { at: [x + s * (w / 2 - t / 2), y, bandZ], size: [t, along(d), bandH], mat })));
  };
  return k.group(name,
    k.legs("Legs", { positions: corners(w / 2 - leg / 2, d / 2 - leg / 2).map(([a, b]) => [x + a, y + b]), z, h, size: leg, mat }),
    row("Aprons", apron.thickness, apron.height, z + h - apron.height),
    ...(railZ === undefined ? [] : [row("Rails", rail.thickness, rail.height, z + railZ)]));
}

const LEAF_THICKNESS = 0.004;
/**
 * A ring of flat leaves fanning out from a point: `count` leaves `length` long and `width` wide, rising `tilt` degrees above horizontal
 * (negative droops), evenly spaced round the vertical axis through `at` = [x, y, z] (the leaves' roots).
 */
export function leafRing(k, { name = "Leaves", at: [x, y, z], count, length, width, tilt, mat = "leaf" }) {
  const rad = (tilt * Math.PI) / 180;
  return k.group(name, ...Array.from({ length: count }, (_, i) => k.beam(`Leaf ${i + 1}`, {
    c: x, width, from: [y, z], to: [y + length * Math.cos(rad), z + length * Math.sin(rad)], t: LEAF_THICKNESS, mat,
    rot: { center: [x, y, z], axis: [0, 0, 1], angle: (i * 360) / count },
  })));
}

const CASE = { back: 0.006, stretcher: 0.1, kickSetback: 0.075, shelfSetback: 0.02, pin: { size: 0.006, reach: 0.008, pitch: 0.032, fromFront: 0.06, fromBack: 0.04, margin: 0.1 }, feet: { radius: 0.02 }, frame: { width: 0.038, depth: 0.019 } };
/** how far a face frame stands in front of its box */
export const FACE_FRAME_DEPTH = CASE.frame.depth;
/** the width of a face frame's stiles and rails */
export const FACE_FRAME_WIDTH = CASE.frame.width;

/**
 * A plywood cabinet box (carcass) as its cut parts: two sides, a bottom, a thin back, top stretchers (or a full top panel), an optional toe kick
 * or a plinth on feet, and shelves resting on shelf pins. at = [x, y, z] the centre of the footprint on the floor; the open front faces -Y.
 * top: "stretchers" | "panel" | "none". backGap = { width, height } leaves a plumbing cut-out in the back, centred, from the bottom up.
 * pins draws the 32 mm shelf-pin holes up both sides as little pegs (the shelves rest on the ones nearest their height).
 */
export function caseBox(k, { name = "Box", at: [x, y, z = 0], w, d, h, toe = 0, feet = false, panel = PLYWOOD_PANEL, top = "stretchers", shelves = 0, pins = false, backGap, mat = "birchPly" }) {
  const { back, stretcher, kickSetback, shelfSetback, pin } = CASE;
  const inner = w - 2 * panel, depth = d - back, midY = y - back / 2, floor = z + toe, topZ = z + h - panel;
  const backPiece = (label, cx, bw, bz, bh) => k.box(label, { at: [cx, y + d / 2 - back / 2, bz], size: [bw, back, bh], mat });
  const backParts = backGap
    ? [backPiece("Back left", x - (inner + backGap.width) / 4, (inner - backGap.width) / 2, floor, h - toe), backPiece("Back right", x + (inner + backGap.width) / 4, (inner - backGap.width) / 2, floor, h - toe),
      backPiece("Back strip", x, backGap.width, floor + backGap.height, h - toe - backGap.height)]
    : [backPiece("Back", x, inner, floor, h - toe)];
  const shelfPitch = (topZ - floor - panel) / (shelves + 1);
  const shelfZ = (i) => floor + panel + shelfPitch * (i + 1) - panel / 2;
  const pinZs = pins ? Array.from({ length: Math.floor((topZ - floor - 2 * pin.margin) / pin.pitch) + 1 }, (_, i) => floor + pin.margin + i * pin.pitch) : [];
  const pinYs = [y - d / 2 + pin.fromFront, y + d / 2 - back - pin.fromBack];
  return k.group(name,
    k.group("Sides", ...[-1, 1].map((s) => k.box("Side", { at: [x + s * (w / 2 - panel / 2), y, z], size: [panel, d, h], mat }))),
    k.box("Bottom", { at: [x, midY, floor], size: [inner, depth, panel], mat }),
    k.group("Back", ...backParts),
    ...(top === "none" ? [] : [top === "panel"
      ? k.box("Top", { at: [x, midY, topZ], size: [inner, depth, panel], mat })
      : k.group("Stretchers", k.box("Front stretcher", { at: [x, y - d / 2 + stretcher / 2, topZ], size: [inner, stretcher, panel], mat }), k.box("Back stretcher", { at: [x, y + d / 2 - back - stretcher / 2, topZ], size: [inner, stretcher, panel], mat }))]),
    ...(toe > 0 ? [k.box("Toe kick", { at: [x, y - d / 2 + kickSetback + panel / 2, z], size: [inner, panel, toe], mat })] : []),
    ...(feet ? [k.legs("Feet", { positions: corners(w / 2 - 2 * CASE.feet.radius, d / 2 - kickSetback).map(([a, b]) => [x + a, y + b]), h: toe, size: 2 * CASE.feet.radius, round: true, mat: "black" })] : []),
    ...(shelves ? [k.slats("Shelves", { at: [x, y - back / 2 + shelfSetback / 2, shelfZ(0)], size: [inner, depth - shelfSetback, panel], count: shelves, pitch: [0, 0, shelfPitch], mat })] : []),
    ...(pins ? [k.group("Shelf pins", ...pinZs.flatMap((pz, i) => [-1, 1].flatMap((s) => pinYs.map((py, j) => k.box(`Pin ${i + 1}`, { at: [x + s * (inner / 2 - pin.reach / 2), py, pz], size: [pin.reach, pin.size, pin.size], mat: "brass" })))))] : []));
}

const DOG_HOLE = { radius: 0.01, depth: 0.02, pitch: 0.1 };
/** top features for a bench top: a row of round dog holes along x at `y`, every `pitch` from x0 to x1 (use as the `top` of a box) */
export function dogHoles({ x0, x1, y, pitch = DOG_HOLE.pitch, radius = DOG_HOLE.radius, depth = DOG_HOLE.depth }) {
  const count = Math.floor((x1 - x0) / pitch) + 1;
  return Array.from({ length: count }, (_, i) => ({ type: "basin", x: x0 + i * pitch, y, r: radius, depth, floor: "black" }));
}

export const CASTER = { height: 0.083, wheelRadius: 0.035, wheelWidth: 0.03, forkThickness: 0.004, plate: 0.06, plateThickness: 0.008 };
/** swivel casters under a base: a black wheel between two fork plates under a mounting plate. positions = [[x, y]] caster centres; z = the floor */
export function casters(k, { positions, z = 0 }) {
  const { height, wheelRadius: r, wheelWidth: w, forkThickness: ft, plate, plateThickness } = CASTER;
  return k.group("Casters", ...positions.map(([x, y]) => k.group("Caster",
    k.cyl("Wheel", { at: [x - w / 2, y, z + r], r, h: w, axis: "x", mat: "black" }),
    ...[-1, 1].map((s) => k.box("Fork", { at: [x + s * (w / 2 + ft / 2), y, z + r], size: [ft, 2 * r * 0.8, height - plateThickness - r], mat: "steel" })),
    k.box("Plate", { at: [x, y, z + height - plateThickness], size: [plate, plate, plateThickness], mat: "steel" }))));
}

const ORB_SLICES = [[0.25, 0.45, 0.75], [0.3, 0.75, 0.93], [0.45, 0.93, 1], [0.45, 1, 0.93], [0.3, 0.93, 0.75], [0.25, 0.75, 0.45]]; // [height, start radius, end radius] in radii: a rough ball
/** a rough ball (fruit, a decorative sphere) of radius r resting on z at (x, y): six stacked cone slices */
export function orb(k, { name = "Orb", at: [x, y, z], r, mat }) {
  let zCursor = z;
  return k.group(name, ...ORB_SLICES.map(([h, from, to], i) => {
    const slice = k.frustum(`Slice ${i + 1}`, { at: [x, y, zCursor], r1: from * r, r2: to * r, h: h * r, mat });
    zCursor += h * r;
    return slice;
  }));
}
