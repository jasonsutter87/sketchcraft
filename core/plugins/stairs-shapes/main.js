// Stairs: L, U and spiral (#593, "Stairs & railings generator"). The built-in Stairs tool climbs straight; this
// climbs round corners.
//
// "Stairs: L, U or spiral" is a tool: click the foot of the stairs (the middle of the first step's front edge, or a
// spiral's centre), then the way it climbs. A form asks the shape (straight, L or U turning left or right, spiral
// either way), the height to climb, the width, the tallest riser and the tread (or a spiral's radius), and railings.
// The risers come out even (as many as the tallest riser allows); an L turns on a square landing halfway, a U on a
// landing across both flights; a spiral winds its wedge treads round a post. A railing (SketchCraft's own, one piece
// for the whole run) follows the open side, or both. Everything is one group, "Stairs", with its steps, landing, post
// and railings named inside it. One Undo.
//
// "Stairs: sample" builds an L, a U and a spiral side by side.

const SHAPES = ["Straight", "L, turning left", "L, turning right", "U, turning left", "U, turning right", "Spiral, anticlockwise", "Spiral, clockwise"];
const RAILS = ["None", "The open side", "Both sides"];
const DEFAULTS = { shape: SHAPES[1], rise: 2.7, width: 0.9, riser: 0.18, tread: 0.28, radius: 1, railing: RAILS[1] };
const MAX_STEPS = 80;
const GAP = 0.1; // between a U's two flights
const SPIRAL_TREAD = 0.05; // a spiral tread's thickness
const SPIRAL_POST = 0.08; // the post's radius
const WALK_LINE = 0.66; // a spiral's tread is measured this far out from the post
const OVERLAP = 1.12; // spiral treads overlap the next a little
const ARC = 6; // segments in a spiral tread's outer arc
const RAIL_IN = 0.05; // a railing stands this far in from the edge
const RAIL_HEIGHT = 0.9;

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") {
    const i = Math.round((m / 0.0254) * 8) / 8;
    return `${Math.floor(i / 12)}' ${+(i % 12).toFixed(3)}"`;
  }
  return units === "m" ? `${+m.toFixed(3)} m` : `${Math.round(m * 1000)} mm`;
};

// ---- shapes, in the stair's own frame: x the way it climbs, y to its left, z up, from the foot ---------------------

/** a prism's faces (outward): a loop (anticlockwise from above) from z0 up to z1 */
function prism(loop, z0, z1) {
  const at = (z) => loop.map(([x, y]) => [x, y, z]);
  const faces = [at(z0).reverse(), at(z1)];
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    faces.push([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]]);
  }
  return faces;
}
const rect = (x0, y0, x1, y1) => [[Math.min(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.max(y0, y1)], [Math.min(x0, x1), Math.max(y0, y1)]];

/** the risers: as many as the tallest riser allows, all the same */
function risers(o) {
  const n = Math.max(2, Math.ceil(o.rise / o.riser - 1e-9));
  return { n, r: o.rise / n };
}

/**
 * A straight run of steps and landings in plan: `steps` [{ loop, z }] (each a solid block from the floor up to z),
 * `landing`, `rails` (each side's railing path of [x, y, z] nosing points) and which of them is `open`.
 */
function flights(o, n, r) {
  const { width: w, tread: t } = o;
  const shape = o.shape;
  const steps = [];
  const turn = shape.includes("left") ? 1 : -1;
  const half = w / 2;
  // railings stand RAIL_IN in from the edges: `e` in from a side, on the open side (away from the turn) and the inner
  const e = RAIL_IN;
  const out = -turn * (half - e);
  const inn = turn * (half - e);
  if (shape === "Straight") {
    // n risers: n - 1 treads, the floor above is the last
    for (let i = 0; i < n - 1; i++) steps.push({ loop: rect(i * t, -half, (i + 1) * t, half), z: (i + 1) * r });
    const run = (n - 1) * t;
    const side = (y) => [[0, y, r], [run, y, n * r]];
    return { steps, landing: null, rails: [side(-(half - e)), side(half - e)], open: [0] };
  }
  // treads before the landing, the landing (a tread too), then the rest
  const n1 = Math.floor((n - 1) / 2);
  const n2 = n - 2 - n1;
  const zL = (n1 + 1) * r;
  for (let i = 0; i < n1; i++) steps.push({ loop: rect(i * t, -half, (i + 1) * t, half), z: (i + 1) * r });
  const x1 = n1 * t; // where the first flight ends
  if (shape.startsWith("L")) {
    const landing = rect(x1, -half, x1 + w, half);
    // the second flight climbs toward the turn, from the landing's side
    for (let j = 0; j < n2; j++) steps.push({ loop: rect(x1, turn * (half + j * t), x1 + w, turn * (half + (j + 1) * t)), z: zL + (j + 1) * r });
    const yEnd = turn * (half + n2 * t);
    // the open side runs round the landing's far corner; the inner side turns at its near corner
    const openSide = [[0, out, r], [x1, out, zL], [x1 + w - e, out, zL], [x1 + w - e, yEnd, n * r]];
    const innerSide = [[0, inn, r], [x1 + e, inn, zL], [x1 + e, yEnd, n * r]];
    return { steps, landing: { loop: landing, z: zL }, rails: [openSide, innerSide], open: [0] };
  }
  // U: the landing spans both flights; the second comes back alongside the first
  const across = turn * (w + GAP);
  const landing = rect(x1, -turn * half, x1 + w, across + turn * half);
  for (let j = 0; j < n2; j++) steps.push({ loop: rect(x1 - j * t, across - half, x1 - (j + 1) * t, across + half), z: zL + (j + 1) * r });
  const xEnd = x1 - n2 * t;
  const far = across + turn * (half - e); // the second flight's open side
  const near = across - turn * (half - e); // and its side by the gap
  const openSide = [[0, out, r], [x1, out, zL], [x1 + w - e, out, zL], [x1 + w - e, far, zL], [x1, far, zL], [xEnd, far, n * r]];
  const innerSide = [[0, inn, r], [x1 + e, inn, zL], [x1 + e, near, zL], [xEnd, near, n * r]];
  return { steps, landing: { loop: landing, z: zL }, rails: [openSide, innerSide], open: [0] };
}

/** a spiral's wedge treads round a post at the origin, the first one's front edge along +x; and its outer railing */
function spiral(o, n, r) {
  const dir = o.shape.includes("anticlockwise") ? 1 : -1;
  const R = o.radius;
  const a = o.tread / (WALK_LINE * R); // each tread's turn, measured on the walk line
  const treads = [];
  for (let i = 0; i < n - 1; i++) {
    const a0 = dir * i * a;
    const a1 = dir * (i + OVERLAP) * a;
    const arc = [];
    for (let k = 0; k <= ARC; k++) {
      const t = a0 + ((a1 - a0) * k) / ARC;
      arc.push([R * Math.cos(t), R * Math.sin(t)]);
    }
    const inner = [[SPIRAL_POST * Math.cos(a1), SPIRAL_POST * Math.sin(a1)], [SPIRAL_POST * Math.cos(a0), SPIRAL_POST * Math.sin(a0)]];
    let loop = [...arc, ...inner];
    if (dir < 0) loop = loop.reverse(); // anticlockwise from above
    treads.push({ loop, z: (i + 1) * r, from: (i + 1) * r - SPIRAL_TREAD });
  }
  const rail = [];
  const Rr = R - RAIL_IN;
  for (let i = 0; i <= (n - 1) * 2; i++) {
    const t = (dir * i * a) / 2;
    rail.push([Rr * Math.cos(t), Rr * Math.sin(t), r + (i / 2) * r]);
  }
  const post = [];
  for (let k = 0; k < 12; k++) post.push([SPIRAL_POST * Math.cos((k * Math.PI) / 6), SPIRAL_POST * Math.sin((k * Math.PI) / 6)]);
  return { treads, rail, post, turn: ((n - 1) * a * 180) / Math.PI };
}

// ---- building ---------------------------------------------------------------------------------------------------

/** from the stair's frame to the model: at the foot, x along `dir` (level), z up */
const placer = (foot, dir) => {
  const [dx, dy] = [Math.cos(dir), Math.sin(dir)];
  return ([x, y, z]) => [foot[0] + x * dx - y * dy, foot[1] + x * dy + y * dx, foot[2] + z];
};

async function build(ctx, foot, dir, o) {
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  const put = placer(foot, dir);
  const faces = (list) => list.map((f) => f.map(put));
  /** a group of faces */
  const part = async (name, list) => {
    const g = await run({ cmd: "begin_group", name });
    await run({ cmd: "polygons", exact: true, items: faces(list) });
    await run({ cmd: "end_group" });
    return g.group;
  };
  const rail = async (path) => run({ cmd: "railing", path: path.map(put), height: RAIL_HEIGHT, closed: false });
  const { n, r } = risers(o);
  if (n > MAX_STEPS) throw new Error(`that's ${n} risers; the most is ${MAX_STEPS}`);
  const stairs = await run({ cmd: "begin_group", name: "Stairs" });
  let turned = null;
  if (o.shape.startsWith("Spiral")) {
    const s = spiral(o, n, r);
    await part("Steps", s.treads.flatMap((t) => prism(t.loop, t.from, t.z)));
    await part("Post", prism(s.post, 0, o.rise));
    if (o.railing !== RAILS[0]) await rail(s.rail);
    turned = s.turn;
  } else {
    const f = flights(o, n, r);
    await part("Steps", f.steps.flatMap((s) => prism(s.loop, 0, s.z)));
    if (f.landing) await part("Landing", prism(f.landing.loop, 0, f.landing.z));
    const sides = o.railing === RAILS[2] ? [0, 1] : o.railing === RAILS[1] ? f.open : [];
    for (const k of sides) await rail(f.rails[k]);
  }
  await run({ cmd: "end_group" });
  return { group: stairs.group, n, r, turned };
}

function settingsFrom(a) {
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Math.min(hi, Math.max(lo, Number(v))) : d);
  return {
    shape: SHAPES.includes(a.shape) ? a.shape : DEFAULTS.shape,
    rise: num(a.rise, 0.3, 12, DEFAULTS.rise),
    width: num(a.width, 0.5, 3, DEFAULTS.width),
    riser: num(a.riser, 0.1, 0.25, DEFAULTS.riser),
    tread: num(a.tread, 0.18, 0.45, DEFAULTS.tread),
    radius: num(a.radius, 0.5, 3, DEFAULTS.radius),
    railing: RAILS.includes(a.railing) ? a.railing : DEFAULTS.railing,
  };
}

const said = (b, o, fmt) =>
  `${o.shape} stairs: ${b.n} risers of ${fmt(b.r)} up ${fmt(o.rise)}${b.turned != null ? `, turning ${Math.round(b.turned)}°` : ""}.`;

// ---- the tool and the sample ------------------------------------------------------------------------------------

let foot = null;

sketchcraft.tool("stairs-shapes", {
  start(ctx) {
    foot = null;
    ctx.hint("Click the foot of the stairs: the middle of the first step's front (a spiral's centre).");
  },
  move(ctx, at) {
    if (foot) ctx.preview([[foot, at.point]]);
  },
  async click(ctx, at) {
    if (!foot) {
      foot = at.point;
      ctx.anchor(foot);
      return ctx.hint("Click the way it climbs.");
    }
    const dir = Math.atan2(at.point[1] - foot[1], at.point[0] - foot[0]);
    if (Math.hypot(at.point[0] - foot[0], at.point[1] - foot[1]) < 1e-6) return ctx.hint("Click away from the foot, the way it climbs.");
    const fmt = lengthFormatter(ctx.units);
    const a = await ctx.ask({
      title: "Stairs: L, U or spiral",
      text: "The risers come out even, as many as the tallest riser allows.",
      ok: "Build",
      fields: [
        { id: "shape", label: "Shape", type: "choice", options: SHAPES, value: DEFAULTS.shape },
        { id: "rise", label: "Height to climb", type: "length", value: DEFAULTS.rise, min: 0.3, max: 12 },
        { id: "width", label: "Width (not a spiral)", type: "length", value: DEFAULTS.width, min: 0.5, max: 3 },
        { id: "riser", label: "Tallest riser", type: "length", value: DEFAULTS.riser, min: 0.1, max: 0.25 },
        { id: "tread", label: "Tread", type: "length", value: DEFAULTS.tread, min: 0.18, max: 0.45, hint: "a spiral's, on its walk line" },
        { id: "radius", label: "Spiral radius", type: "length", value: DEFAULTS.radius, min: 0.5, max: 3 },
        { id: "railing", label: "Railing", type: "choice", options: RAILS, value: DEFAULTS.railing },
      ],
    });
    ctx.preview([]);
    if (!a) {
      foot = null;
      return ctx.hint("Click the foot of the stairs: the middle of the first step's front (a spiral's centre).");
    }
    const o = settingsFrom(a);
    try {
      const b = await build(ctx, foot, dir, o);
      ctx.select({ groups: [b.group] });
      ctx.toast(said(b, o, fmt));
    } catch (e) {
      ctx.toast("Couldn't build the stairs: " + e.message);
    }
    foot = null;
    ctx.finish();
  },
  stop() {
    foot = null;
  },
});

sketchcraft.command("stairs-shapes-sample", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  try {
    const built = [];
    for (const [shape, x] of [["L, turning left", -4], ["U, turning left", 0], ["Spiral, anticlockwise", 5]]) {
      const o = { ...DEFAULTS, shape };
      built.push({ b: await build(ctx, [x, 0, 0], 0, o), o });
    }
    ctx.select({ groups: built.map(({ b }) => b.group) });
    ctx.toast(built.map(({ b, o }) => said(b, o, fmt)).join(" "));
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});
