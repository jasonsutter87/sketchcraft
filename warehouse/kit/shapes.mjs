// The warehouse kit: helpers that RETURN lists of SketchCraft commands in the training format (tools/minimodel/lib/spec.mjs):
// remembered results are named with "as" and used as "@name", never raw ids. Units are metres, Z is up, the front faces -Y.
//
// Every shape is its own group (a named part), so a finished model is ONE top-level group with parts inside it.
// Positions: `at` is [x, y, z] with x and y at the shape's centre and z at its base, unless a helper says otherwise.
import { PALETTE } from './palette.mjs';

/** circle sides: the engine's own default, so a round part's width is exactly its diameter */
export const SEGMENTS = 24;
/** the printed face laid over a sign plate, in front of it */
export const FACE_THICKNESS = 0.004;
/** how far a door's handle stands out from the door's front face */
export const HANDLE_PROTRUSION = 0.02;
/** a drawer's bar pull is this thick */
export const PULL_THICKNESS = 0.012;
/** a sign plate stands this far in front of its post's face */
export const SIGN_GAP = 0.002;
/** the four corners of a rectangle centred on the origin, half-sizes hx and hy: [[x, y]] */
export const corners = (hx, hy) => [[-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy]];
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const round = (v) => Math.round(v * 1e4) / 1e4; // to 0.1 mm: keeps the command lists short and stable
const r3 = (v) => v.map(round);
const ref = (name) => `@${name}`;

/**
 * One kit per model. It hands out unique names and remembers which palette materials the model used, so `materials()`
 * can emit them (call it after every part is built).
 */
export function makeKit() {
  let count = 0;
  const used = new Set();
  const uid = (prefix) => `${prefix}${++count}`;
  const material = (name) => {
    if (!PALETTE[name]) throw new Error(`unknown material "${name}" (see kit/palette.mjs)`);
    used.add(name);
    return name;
  };
  const paint = (ids, name) => ({ cmd: "paint", ids, material: material(name) });
  /** a part: begin_group, body, paint it, end_group; an optional rotation applies to the finished part */
  const part = (name, body, { mat, rot, after = [] } = {}) => {
    const as = uid("g");
    return [
      { cmd: "begin_group", name, as },
      ...body,
      ...(mat ? [paint([ref(as)], mat)] : []),
      ...after,
      { cmd: "end_group" },
      ...(rot ? [{ cmd: "rotate", ids: [ref(as)], center: r3(rot.center), axis: rot.axis, angle: rot.angle }] : []),
    ];
  };

  /** features drawn on the top face of a solid: [commands now, commands after the part is painted] */
  const feature = (top, f, z) => {
    if (f.type === "crown") { // a softly raised top: the top face steps in, then rises
      const inner = uid("in");
      return [[{ cmd: "offset", face: ref(top), distance: f.inset, as: inner }, { cmd: "pushpull", face: ref(inner), distance: f.rise }], []];
    }
    // a recess or a basin: outline it on the top face, push it down, then give its floor (and drain) their own paint
    const sketch = uid("c"), floor = uid("fl");
    const outline = f.type === "basin"
      ? { cmd: "circle", center: r3([f.x, f.y, z]), radius: round(f.r), normal: AXES.z, as: sketch }
      : { cmd: "offset", face: ref(top), distance: f.inset, as: sketch };
    const body = [outline, { cmd: "pushpull", face: ref(sketch), distance: -f.depth, as: floor }];
    const after = f.floor ? [paint([ref(floor)], f.floor)] : [];
    if (f.drain) { // a small chrome disc on the floor, at (x, y) (the middle by default)
      const drain = uid("dr");
      body.push({ cmd: "circle", center: r3([f.x ?? 0, f.y ?? 0, z - f.depth]), radius: f.drain, normal: AXES.z, as: drain });
      after.push(paint([ref(drain)], "chrome"));
    }
    return [body, after];
  };
  const withFeatures = (base, top, z, features = []) => {
    const body = [...base];
    const after = [];
    for (const f of features) { const [b, a] = feature(top, f, z); body.push(...b); after.push(...a); }
    return { body, after };
  };

  const kit = {
    uid,
    /** the `material` commands for every palette name used so far */
    materials: () => [...used].map((name) => ({ cmd: "material", name, ...PALETTE[name] })),
    paint,
    /** an assembly: parts grouped under one name (a sub-group of the model) */
    group: (name, ...parts) => part(name, parts.flat()),
    /** a rectangular solid: at = centre of the footprint at its base, size = [width x, depth y, height z] */
    box(name, { at, size: [w, d, h], mat, rot, top }) {
      const [x, y, z] = at, f = uid("f"), up = uid("t");
      const base = [{ cmd: "rect", from: r3([x - w / 2, y - d / 2, z]), to: r3([x + w / 2, y + d / 2, z]), as: f }, { cmd: "pushpull", face: ref(f), distance: round(h), as: up }];
      const { body, after } = withFeatures(base, up, z + h, top);
      return part(name, body, { mat, rot, after });
    },
    /** a round solid along axis x, y or z (default z): at = centre of its start end, it extends h in +axis */
    cyl(name, { at, r, h, axis = "z", mat, rot, top }) {
      const f = uid("f"), up = uid("t");
      const base = [{ cmd: "circle", center: r3(at), radius: round(r), normal: AXES[axis], segments: SEGMENTS, as: f }, { cmd: "pushpull", face: ref(f), distance: round(h), as: up }];
      const { body, after } = withFeatures(base, up, at[2] + h, axis === "z" ? top : []);
      return part(name, body, { mat, rot, after });
    },
    /** a cone or tapered post: radius r1 at the base, r2 at the top (the top face is scaled in) */
    frustum(name, { at, r1, r2, h, mat, rot }) {
      const f = uid("f"), up = uid("t");
      return part(name, [
        { cmd: "circle", center: r3(at), radius: round(r1), normal: AXES.z, segments: SEGMENTS, as: f },
        { cmd: "pushpull", face: ref(f), distance: round(h), as: up },
        { cmd: "scale", ids: [ref(up)], center: r3([at[0], at[1], at[2] + h]), factor: round(r2 / r1) },
      ], { mat, rot });
    },
    /** a flat outline pushed out: points = corners [x,y,z] on one plane, dist along `toward` (default the plane's normal) */
    extrude(name, { points, dist, toward, mat, rot }) {
      const f = uid("f");
      return part(name, [{ cmd: "polygon", points: points.map(r3), as: f }, { cmd: "pushpull", face: ref(f), distance: round(dist), ...(toward ? { toward } : {}) }], { mat, rot });
    },
    /** n legs under a rectangle: positions = [[x, y]] centres, they stand on z with height h; round or square */
    legs(name, { positions, z = 0, h, size, round: isRound = false, mat }) {
      return kit.group(name, ...positions.map(([x, y], i) => isRound
        ? kit.cyl(`Leg ${i + 1}`, { at: [x, y, z], r: size / 2, h, mat })
        : kit.box(`Leg ${i + 1}`, { at: [x, y, z], size: [size, size, h], mat })));
    },
    /** a seat or back cushion: a box whose top steps in and rises a little */
    cushion: (name, { at, size, mat, inset = 0.02, rise = 0.025 }) => kit.box(name, { at, size, mat, top: [{ type: "crown", inset, rise }] }),
    /** a thin plate: thickness t along y (facing the front) */
    panel: (name, { at, w, h, t = 0.02, mat }) => kit.box(name, { at, size: [w, t, h], mat }),
    /** n identical boards stepped by `pitch` [dx, dy, dz] from the first (centred at `at`, base z): shelves, pickets, planks */
    slats: (name, { at: [x, y, z], size, count, pitch: [dx, dy, dz], mat }) => kit.group(name,
      ...Array.from({ length: count }, (_, i) => kit.box(`Board ${i + 1}`, { at: [x + i * dx, y + i * dy, z + i * dz], size, mat }))),
    /** a board seen end-on, slanted: a strip from [u, z] to [u, z] in the plane across `across` ("x": the side view, u = y;
     *  "y": the front view, u = x), t thick across its run and `width` wide along the other axis, centred on `c`.
     *  `grounded` lifts it just enough that its lowest corner rests on z = 0 (a slanted leg's foot is cut square to its run). */
    beam(name, { across = "x", c = 0, width, from: [u0, z0], to: [u1, z1], t, mat, rot, grounded = false }) {
      const run = Math.hypot(u1 - u0, z1 - z0), du = (-(z1 - z0) / run) * (t / 2), dz = ((u1 - u0) / run) * (t / 2);
      const lift = grounded ? -Math.min(z0 + dz, z0 - dz, z1 + dz, z1 - dz) : 0;
      const side = [[u0 + du, z0 + dz + lift], [u1 + du, z1 + dz + lift], [u1 - du, z1 - dz + lift], [u0 - du, z0 - dz + lift]];
      const at = ([u, z]) => (across === "x" ? [c - width / 2, u, z] : [u, c - width / 2, z]);
      return kit.extrude(name, { points: side.map(at), dist: width, toward: AXES[across], mat, rot });
    },
    /** a table: a top of thickness `top` on four legs standing `inset` in from its edge; round makes a disc (width = diameter) */
    table(name, { at: [x, y, z], size: [w, d, h], top = 0.04, leg = 0.05, inset = 0.04, mat, legMat = mat, round: isRound = false, shelf }) {
      const legH = h - top, reach = (a) => a / 2 - inset - leg / 2, diag = ((w / 2 - inset) * Math.SQRT1_2) - leg / 2;
      const positions = isRound ? corners(diag, diag).map(([a, b]) => [x + a, y + b]) : corners(reach(w), reach(d)).map(([a, b]) => [x + a, y + b]);
      const slab = (n, zz, t, m) => (isRound ? kit.cyl(n, { at: [x, y, zz], r: w / 2, h: t, mat: m }) : kit.box(n, { at: [x, y, zz], size: [w, d, t], mat: m }));
      return kit.group(name,
        slab("Top", z + legH, top, mat),
        kit.legs("Legs", { positions, z, h: legH, size: leg, mat: legMat }),
        ...(shelf ? [isRound ? kit.cyl("Shelf", { at: [x, y, z + shelf.z], r: diag, h: shelf.t, mat: legMat }) : kit.box("Shelf", { at: [x, y, z + shelf.z], size: [w - 2 * inset - leg, d - 2 * inset - leg, shelf.t], mat: legMat })] : []));
    },
    /** a front of drawers: `count` per column, `columns` across, each with a horizontal bar pull; at = [x, y, z] as for a door */
    drawers(name, { at: [x, y, z], w, h, t = 0.02, count, columns = 1, gap = 0.006, mat, handleMat = "chrome", handleLen = 0.1 }) {
      const cw = (w - (columns - 1) * gap) / columns, ch = (h - (count - 1) * gap) / count;
      const fronts = Array.from({ length: columns }, (_, c) => Array.from({ length: count }, (_, r) => {
        const cx = x - w / 2 + cw / 2 + c * (cw + gap), cz = z + r * (ch + gap);
        return kit.group(`Drawer ${c * count + r + 1}`,
          kit.box("Front", { at: [cx, y, cz], size: [cw, t, ch], mat }),
          kit.box("Pull", { at: [cx, y - t / 2 - HANDLE_PROTRUSION / 2, cz + ch / 2 - PULL_THICKNESS / 2], size: [Math.min(handleLen, cw / 2), HANDLE_PROTRUSION, PULL_THICKNESS], mat: handleMat }));
      })).flat();
      return kit.group(name, ...fronts);
    },
    /** a door slab with a vertical bar handle on its front face (-Y); handleSide is the edge the handle sits near */
    door(name, { at, w, h, t = 0.02, mat, handleSide = "right", handleMat = "chrome", handleLen = 0.12 }) {
      const [x, y, z] = at, hx = x + (handleSide === "right" ? 1 : -1) * (w / 2 - 0.04);
      return kit.group(name,
        kit.box("Panel", { at, size: [w, t, h], mat }),
        kit.box("Handle", { at: [hx, y - t / 2 - HANDLE_PROTRUSION / 2, z + h / 2 - handleLen / 2], size: [0.012, HANDLE_PROTRUSION, handleLen], mat: handleMat }));
    },
    /** a counter or slab with round basins sunk into the top: basins = [{x, y, r, depth, drain?}] */
    counter: (name, { basins, floor = "porcelain", ...rest }) => kit.box(name, { ...rest, top: basins.map((b) => ({ type: "basin", floor, drain: 0.025, ...b })) }),
    /** a flat sign plate facing -Y, centred at `at`: octagon (width across the flats) or rect; optional border colour */
    signPlate(name, { at: [x, y, z], width, height = width, shape = "octagon", t = 0.012, mat, border }) {
      const outline = (w, h) => {
        if (shape === "rect") return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
        const R = w / 2 / Math.cos(Math.PI / 8); // corner radius from the width across the flats
        return Array.from({ length: 8 }, (_, i) => [R * Math.cos(Math.PI / 8 + (i * Math.PI) / 4), R * Math.sin(Math.PI / 8 + (i * Math.PI) / 4)]);
      };
      const plate = (w, h, dy, thick, m, label) => kit.extrude(label, { points: outline(w, h).map(([u, v]) => [x + u, y + dy, z + v]), dist: thick, toward: AXES.y, mat: m });
      const face = border ? [plate(width - 2 * border.width, height - 2 * border.width, -FACE_THICKNESS, FACE_THICKNESS, border.mat, "Face")] : [];
      return kit.group(name, plate(width, height, 0, t, mat, "Plate"), ...face);
    },
    /** a square post with a sign on it: sign centre at signZ, the plate just in front of the post */
    postSign(name, { at: [x, y, z], postSize = 0.05, postH, postMat = "steel", sign }) {
      return kit.group(name,
        kit.box("Post", { at: [x, y, z], size: [postSize, postSize, postH], mat: postMat }),
        kit.signPlate("Sign", { ...sign, at: [x, y - postSize / 2 - SIGN_GAP, sign.z] }));
    },
  };
  return kit;
}
