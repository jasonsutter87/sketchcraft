// Openings (#589): punch windows and doors into a wall by count and spacing, and frame the wall round them.
//
// "Openings: punch into a wall…" takes a picked wall (the group, or one of its sides) and places a row, or a grid, of
// windows, doors, garage doors or rough openings: spread evenly or centred at a gap, with sill and head heights. Each
// one goes through the engine's `opening` command, so the Door and Window components cut their own holes and the wall
// stays a Wall part that can be rebuilt; a rough opening is a cut whose component is taken away again.
//
// "Openings: frame the wall…" builds Stud wall framing for a picked wall: plates and studs at a spacing, and round
// every hole in its side (whoever made it: this plugin, the Door and Window tools or a push/pull) a header, king and
// jack studs, a sill and cripples. Every member is its own named group, so Cut list and Quantities count the lumber.
//
// A wall is worked in its own frame: u along its side (left to right, looking at it), z up, v into it from that side.

const MAX_OPENINGS = 60;
const MAX_MEMBERS = 800;
const EDGE = 0.1; // the least wall left at each end of a row
const TOP_GAP = 0.05; // the least wall left above the top row
const EPS = 1e-4;

const KINDS = {
  Windows: { engine: "window", width: 0.9, height: 1.2, sill: 0.9, count: 3 },
  Doors: { engine: "door", width: 0.9, height: 2.1, sill: 0, count: 1 },
  "Garage doors": { engine: "door", width: 2.4, height: 2.1, sill: 0, count: 1 },
  "Rough openings": { engine: "rough", width: 0.9, height: 1.2, sill: 0.9, count: 2 },
};
const SPREAD = "Spread evenly along the wall";
const CENTRED = "Centred, at a set gap";

// lumber, as Stud wall's defaults (2x4 at 16" on centre) and a 2x8 header
const LUMBER = { spacing: 0.4064, thick: 0.0381, deep: 0.0889, header: 0.1842 };
const MATERIAL = ["Framing lumber", [0.82, 0.68, 0.47]];

// ---- numbers -----------------------------------------------------------------------------------------------------

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") {
    const i = Math.round((m / 0.0254) * 8) / 8;
    return `${Math.floor(i / 12)}' ${+(i % 12).toFixed(3)}"`;
  }
  return units === "m" ? `${+m.toFixed(3)} m` : `${Math.round(m * 1000)} mm`;
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (...vs) => vs.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k];

// ---- the wall ----------------------------------------------------------------------------------------------------

/**
 * The wall a selection means: { group, n (out of the side), along, plane (n·p on the side), faces (the side's faces,
 * coplanar, with outlines), u0, u1, z0, z1 (the side's extent) } or { error }. A picked face is that side; a picked
 * group is its biggest upright side.
 */
async function findWall(ctx, sel = ctx.selection || {}) {
  const all = await ctx.run({ cmd: "faces", outlines: true });
  if (!all || all.ok === false) return { error: "Couldn't read the model's faces." };
  const upright = (f) => Math.abs(f.normal[2]) < 1e-3;
  let side = null;
  if ((sel.faces || []).length === 1) {
    side = all.faces.find((f) => f.id === sel.faces[0]);
    if (!side || !upright(side)) return { error: "Pick the side of a wall: an upright face." };
  } else if ((sel.groups || []).length === 1) {
    const mine = all.faces.filter((f) => f.group === sel.groups[0] && upright(f));
    side = mine.sort((a, b) => b.area - a.area)[0];
    if (!side) return { error: "That group has no upright sides. Pick a wall." };
  } else {
    return { error: "Pick one wall first: click it (the whole wall), or double-click into it and click the side to work on." };
  }
  const n = side.normal;
  const along = [-n[1], n[0], 0].map((x) => x / Math.hypot(n[0], n[1])); // (-n) × Z: left to right, looking at the side
  const plane = dot(n, side.outer[0]);
  // the side may be in more than one face (an opening can split it): every face in the group on the same plane
  const faces = all.faces.filter((f) => f.group === side.group && dot(f.normal, n) > 0.999 && Math.abs(dot(n, f.outer[0]) - plane) < 1e-4);
  const us = faces.flatMap((f) => f.outer.map((p) => dot(p, along)));
  const zs = faces.flatMap((f) => f.outer.map((p) => p[2]));
  return { group: side.group, side: side.id, n, along, plane, faces, u0: Math.min(...us), u1: Math.max(...us), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** a point on the wall's side at (u along, z up), `v` behind it */
const onWall = (w, u, z, v = 0) => add(mul(w.along, u), mul(w.n, w.plane - v), [0, 0, z]);

/** a face outline in wall coordinates: [u, z] */
const flat = (w, pts) => pts.map((p) => [dot(p, w.along), p[2]]);

function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/**
 * The openings in a wall's side, as rectangles { a, b, lo, hi } in wall coordinates: the side's bounding rectangle
 * cut into cells on every corner's u and z, each cell in the wall or not, and the cells that aren't joined up. A gap
 * that reaches the ends or the top is the wall's shape (a gable), not an opening; one at the foot is a door.
 */
function findOpenings(w) {
  const loops = w.faces.map((f) => ({ outer: flat(w, f.outer), inner: (f.inner || []).map((h) => flat(w, h)) }));
  const cuts = (k) => [...new Set(loops.flatMap((l) => [l.outer, ...l.inner].flatMap((p) => p.map((q) => +q[k].toFixed(5)))))].sort((a, b) => a - b);
  const us = cuts(0);
  const zs = cuts(1);
  const solid = (u, z) => loops.some((l) => inside([u, z], l.outer) && !l.inner.some((h) => inside([u, z], h)));
  const nu = us.length - 1;
  const nz = zs.length - 1;
  const gap = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nz; j++) gap.push(!solid((us[i] + us[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2));
  const seen = new Set();
  const out = [];
  for (let s = 0; s < gap.length; s++) {
    if (!gap[s] || seen.has(s)) continue;
    const box = { a: Infinity, b: -Infinity, lo: Infinity, hi: -Infinity };
    let edge = false;
    const stack = [s];
    seen.add(s);
    while (stack.length) {
      const c = stack.pop();
      const i = Math.floor(c / nz);
      const j = c % nz;
      box.a = Math.min(box.a, us[i]);
      box.b = Math.max(box.b, us[i + 1]);
      box.lo = Math.min(box.lo, zs[j]);
      box.hi = Math.max(box.hi, zs[j + 1]);
      if (i === 0 || i === nu - 1 || j === nz - 1) edge = true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [ii, jj] = [i + di, j + dj];
        const k = ii * nz + jj;
        if (ii >= 0 && ii < nu && jj >= 0 && jj < nz && gap[k] && !seen.has(k)) {
          seen.add(k);
          stack.push(k);
        }
      }
    }
    if (!edge) out.push(box);
  }
  return out.sort((x, y) => x.a - y.a || x.lo - y.lo);
}

/** a side that isn't a rectangle (a gable, a stepped top) can't be framed with straight plates */
function rectangular(w) {
  const solidArea = w.faces.reduce((s, f) => s + f.area, 0);
  const holes = findOpenings(w).reduce((s, o) => s + (o.b - o.a) * (o.hi - o.lo), 0);
  return Math.abs((w.u1 - w.u0) * (w.z1 - w.z0) - solidArea - holes) < 1e-3 * (w.u1 - w.u0) * (w.z1 - w.z0) + 1e-4;
}

// ---- punching ----------------------------------------------------------------------------------------------------

/** where a row of `n` openings `width` wide goes along [u0, u1]: their left ends, or { error } */
function layoutRow(u0, u1, n, width, how, gap, fmt) {
  const L = u1 - u0;
  if (how === CENTRED) {
    const total = n * width + (n - 1) * gap;
    if (total > L - 2 * EDGE) return { error: `${n} openings ${fmt(width)} wide with ${fmt(gap)} between them need ${fmt(total + 2 * EDGE)} of wall; this one is ${fmt(L)}.` };
    const start = u0 + (L - total) / 2;
    return { lefts: Array.from({ length: n }, (_, i) => start + i * (width + gap)) };
  }
  const g = (L - n * width) / (n + 1);
  if (g < EDGE) return { error: `${n} openings ${fmt(width)} wide don't fit in ${fmt(L)} of wall with room between them. Use fewer, or narrower.` };
  return { lefts: Array.from({ length: n }, (_, i) => u0 + g + i * (width + g)) };
}

/** the opening rectangles a punch form asks for, in wall coordinates, or { error } */
function planOpenings(w, p, fmt) {
  const kind = KINDS[p.kind];
  const rows = kind.engine === "door" ? 1 : Math.max(1, Math.round(p.rows));
  const sill = kind.engine === "door" ? 0 : p.sill;
  const top = sill + rows * p.height + (rows - 1) * p.rowGap;
  if (top > w.z1 - w.z0 - TOP_GAP) return { error: `That reaches ${fmt(top)} up the wall, and the wall is ${fmt(w.z1 - w.z0)} tall. Lower the sill, or make them shorter.` };
  const row = layoutRow(w.u0, w.u1, Math.round(p.count), p.width, p.spacing, p.gap, fmt);
  if (row.error) return row;
  const out = [];
  for (let r = 0; r < rows; r++) {
    const lo = sill + r * (p.height + p.rowGap);
    for (const a of row.lefts) out.push({ a, b: a + p.width, lo, hi: lo + p.height });
  }
  if (out.length > MAX_OPENINGS) return { error: `That's ${out.length} openings; the most in one go is ${MAX_OPENINGS}.` };
  return { openings: out, engine: kind.engine };
}

/** cut one opening; returns null or the engine's reason */
async function punch(ctx, w, o, engine) {
  const mid = onWall(w, (o.a + o.b) / 2, w.z0 + (o.lo + o.hi) / 2);
  // an opening splits the side: the face under this one is found again each time
  const at = await ctx.run({ cmd: "pick", at: mid, facing: w.n });
  const host = at && at.ok !== false && at.exact ? at.face : null;
  if (host == null) return "there's already an opening there";
  const kind = engine === "rough" ? (o.lo > EPS ? "window" : "door") : engine;
  const r = await ctx.run({ cmd: "opening", kind, host, at: mid, width: o.b - o.a, height: o.hi - o.lo, sill: o.lo });
  if (!r || r.ok === false) return (r && r.error) || "the engine refused it";
  // a rough opening is the cut alone: the component goes, the hole stays
  if (engine === "rough") await ctx.run({ cmd: "delete", ids: [r.instance] });
  return null;
}

async function punchForms(ctx, w, fmt) {
  const k = await ctx.ask({
    title: "Openings: punch into the wall",
    text: `The wall's side is ${fmt(w.u1 - w.u0)} long and ${fmt(w.z1 - w.z0)} tall. Openings go in a row along it, or a grid of windows.`,
    ok: "Next",
    fields: [
      { id: "kind", label: "Openings", type: "choice", options: Object.keys(KINDS), value: "Windows" },
      { id: "count", label: "How many in a row", type: "number", value: 3, min: 1, max: 20 },
      { id: "rows", label: "Rows (windows and rough openings)", type: "number", value: 1, min: 1, max: 6 },
      { id: "spacing", label: "Spacing", type: "choice", options: [SPREAD, CENTRED], value: SPREAD },
    ],
  });
  if (!k) return null;
  const d = KINDS[k.kind];
  const door = d.engine === "door";
  const a = await ctx.ask({
    title: `${k.kind}: the sizes`,
    text: door ? "Doors stand on the wall's foot." : "The sill is measured from the wall's foot; the head is the sill plus the height.",
    ok: "Punch",
    fields: [
      { id: "width", label: "Width", type: "length", value: d.width, min: 0.2, max: 5, section: "Each opening" },
      { id: "height", label: "Height", type: "length", value: d.height, min: 0.2, max: 3.5 },
      ...(door ? [] : [{ id: "sill", label: "Sill height", type: "length", value: d.sill, min: 0, max: 3 }]),
      ...(k.spacing === CENTRED ? [{ id: "gap", label: "Gap between them", type: "length", value: 0.6, min: 0.05, max: 10, section: "Spacing" }] : []),
      ...(!door && k.rows > 1 ? [{ id: "rowGap", label: "Between rows", type: "length", value: 0.5, min: 0.05, max: 3, section: "Rows" }] : []),
      { id: "frame", label: "Frame the wall afterwards (studs, headers, kings, jacks, sills, cripples)", type: "check", value: false, section: "Framing" },
    ],
  });
  if (!a) return null;
  return { kind: k.kind, count: k.count, rows: k.rows, spacing: k.spacing, width: a.width, height: a.height, sill: a.sill ?? 0, gap: a.gap ?? 0, rowGap: a.rowGap ?? 0, frame: !!a.frame };
}

/** punch `p`'s openings into wall `w`; returns { made, failed: [reason] } or { error } */
async function punchAll(ctx, w, p, fmt) {
  const plan = planOpenings(w, p, fmt);
  if (plan.error) return plan;
  let made = 0;
  const failed = [];
  for (const o of plan.openings) {
    const why = await punch(ctx, w, o, plan.engine);
    if (why) failed.push(why);
    else made++;
  }
  return { made, failed };
}

// ---- framing -----------------------------------------------------------------------------------------------------

/** stud positions (left edges) along [u0, u1] at `s` on centre, and one at the end */
function layout(u0, u1, s, t) {
  const xs = [];
  for (let x = u0; x <= u1 - t + 1e-9; x += s) xs.push(x);
  if (u1 - t - xs[xs.length - 1] > 1e-6) xs.push(u1 - t);
  return xs;
}

/** openings stacked over each other (their spans along the wall overlap) share one bay: [{ a, b, stack (low to high) }] */
function columns(openings) {
  const cols = [];
  for (const o of [...openings].sort((x, y) => x.a - y.a)) {
    const c = cols.find((k) => o.a < k.b - EPS && k.a < o.b - EPS);
    if (c) {
      c.a = Math.min(c.a, o.a);
      c.b = Math.max(c.b, o.b);
      c.stack.push(o);
    } else cols.push({ a: o.a, b: o.b, stack: [o] });
  }
  for (const c of cols) c.stack.sort((x, y) => x.lo - y.lo);
  return cols;
}

/**
 * The members framing a wall side `W` units long and `H` tall with `openings` (wall coordinates from its foot and
 * left end), lumber `L`: [{ name, a: [u, z], b: [u, z] }] (the boards' faces on the side; each is L.deep through).
 * Each bay (a column of openings) gets king studs either side, jack studs up to its top opening's head, a header on
 * them, and between and under its openings sills, more headers and cripple studs on the stud layout.
 */
function planFraming(W, H, openings, L) {
  const { spacing: s, thick: t, header } = L;
  const m = [];
  const board = (name, u0, z0, u1, z1) => {
    if (u1 - u0 > EPS && z1 - z0 > EPS) m.push({ name, a: [u0, z0], b: [u1, z1] });
  };
  const studTop = H - 2 * t;
  const bays = columns(openings);
  // the bottom plate stops at doors
  let from = 0;
  for (const d of openings.filter((o) => o.lo < t + EPS).sort((x, y) => x.a - y.a)) {
    board("Bottom plate", from, 0, Math.max(from, d.a), t);
    from = Math.max(from, d.b);
  }
  board("Bottom plate", from, 0, W, t);
  board("Top plate", 0, studTop, W, H - t);
  board("Top plate", 0, H - t, W, H);
  const grid = layout(0, W, s, t);
  for (const bay of bays) {
    const { a, b, stack } = bay;
    const head = stack[stack.length - 1].hi;
    board("King stud", a - 2 * t, t, a - t, studTop);
    board("King stud", b + t, t, b + 2 * t, studTop);
    board("Jack stud", a - t, t, a, head);
    board("Jack stud", b, t, b + t, head);
    const within = grid.filter((x) => x >= a - EPS && x + t <= b + EPS);
    const cripples = within.length ? within : b - a > t ? [(a + b - t) / 2] : [];
    const cripplesFrom = (z0, z1) => {
      if (z1 - z0 > EPS) for (const x of cripples) board("Cripple stud", x, z0, x + t, z1);
    };
    // up the bay: under each opening a sill (unless it's at the foot), over it a header
    let below = t; // the top of whatever is under the next opening
    stack.forEach((o, i) => {
      if (o.lo > t + EPS) {
        board("Sill", a, o.lo - t, b, o.lo);
        cripplesFrom(below, o.lo - t);
      }
      const top = i === stack.length - 1;
      const z1 = Math.min(o.hi + header, top ? studTop : stack[i + 1].lo - t);
      // the top header sits on the jacks; one between openings sits between them
      if (top) board("Header", a - t, o.hi, b + t, z1);
      else board("Header", a, o.hi, b, z1);
      below = z1;
    });
    cripplesFrom(below, studTop);
  }
  // common studs on the layout, except where a bay has its own
  for (const x of grid) {
    if (!bays.some((c) => x + t > c.a - 2 * t + EPS && x < c.b + 2 * t - EPS)) board("Stud", x, t, x + t, studTop);
  }
  return m;
}

async function frameWall(ctx, w, L, hide) {
  const openings = findOpenings(w);
  const W = w.u1 - w.u0;
  const H = w.z1 - w.z0;
  const tooTight = openings.find((o) => o.hi > H - 2 * L.thick - EPS);
  if (tooTight) return { error: "An opening reaches the top plates. Framing needs room for a header above every opening." };
  const bays = columns(openings);
  if (bays.some((c, i) => i > 0 && c.a - bays[i - 1].b < 4 * L.thick - EPS)) return { error: "Two openings are closer than their king and jack studs allow side by side. Move them apart, or frame them by hand." };
  if (bays.some((c) => c.a - w.u0 < 2 * L.thick - EPS || w.u1 - c.b < 2 * L.thick - EPS)) return { error: "An opening is too near the end of the wall for its king and jack studs." };
  const plan = planFraming(W, H, openings.map((o) => ({ ...o, a: o.a - w.u0, b: o.b - w.u0, lo: o.lo - w.z0, hi: o.hi - w.z0 })), L);
  if (plan.length > MAX_MEMBERS) return { error: `That's ${plan.length} members; the most in one wall is ${MAX_MEMBERS}. Use a wider spacing.` };
  // the lumber sits in the middle of the wall's thickness
  const info = await ctx.run({ cmd: "wall_info", face: w.side });
  const thick = info && info.ok !== false && info.thickness > 0 ? info.thickness : L.deep;
  const v0 = Math.max(0, (thick - L.deep) / 2);
  const P = (u, z, v) => onWall(w, w.u0 + u, w.z0 + z, v);
  await ctx.run({ cmd: "material", name: MATERIAL[0], color: MATERIAL[1], roughness: 0.8 });
  const g = await ctx.run({ cmd: "begin_group", name: "Wall framing" });
  const ids = [];
  for (const b of plan) {
    const [u0, z0] = b.a;
    const [u1, z1] = b.b;
    const [y0, y1] = [v0, v0 + L.deep];
    // a closed box with its faces outward: the side's corners in front (v = y0) and behind (v = y1)
    const f = [P(u0, z0, y0), P(u1, z0, y0), P(u1, z1, y0), P(u0, z1, y0)];
    const k = [P(u0, z0, y1), P(u1, z0, y1), P(u1, z1, y1), P(u0, z1, y1)];
    const m = await ctx.run({ cmd: "begin_group", name: b.name });
    await ctx.run({
      cmd: "polygons",
      exact: true,
      items: [
        [f[0], f[1], f[2], f[3]],
        [k[0], k[3], k[2], k[1]],
        [f[0], k[0], k[1], f[1]],
        [f[3], f[2], k[2], k[3]],
        [f[0], f[3], k[3], k[0]],
        [f[1], k[1], k[2], f[2]],
      ],
    });
    await ctx.run({ cmd: "end_group" });
    ids.push(m.group);
  }
  await ctx.run({ cmd: "paint", ids, material: MATERIAL[0] });
  await ctx.run({ cmd: "end_group" });
  if (hide) await ctx.run({ cmd: "hide", ids: [w.group] });
  const count = (name) => plan.filter((b) => b.name === name).length;
  return { group: g.group, members: plan.length, openings: openings.length, studs: count("Stud"), headers: count("Header") };
}

function framingFields(v) {
  return [
    { id: "spacing", label: "Stud spacing (on center)", type: "length", value: v.spacing, min: 0.2, max: 1.2, section: "Lumber" },
    { id: "thick", label: "Lumber thickness", type: "length", value: v.thick, min: 0.02, max: 0.1 },
    { id: "deep", label: "Lumber depth", type: "length", value: v.deep, min: 0.05, max: 0.3 },
    { id: "header", label: "Header height", type: "length", value: v.header, min: 0.05, max: 0.6, hint: "The header over each opening, on the jack studs" },
    { id: "hide", label: "Hide the solid wall", type: "check", value: true, section: "The wall" },
  ];
}

async function askFraming(ctx, w, fmt) {
  const n = findOpenings(w).length;
  return ctx.ask({
    title: "Openings: frame the wall",
    text: `A stud wall for this side, ${fmt(w.u1 - w.u0)} long and ${fmt(w.z1 - w.z0)} tall, framed round its ${n} ${n === 1 ? "opening" : "openings"}. Every member is its own part, so Cut list counts the lumber.`,
    ok: "Frame",
    fields: framingFields(LUMBER),
  });
}

const frameSaid = (r) => `Framed the wall: ${r.members} members (${r.studs} studs, ${r.headers} ${r.headers === 1 ? "header" : "headers"}) round ${r.openings} ${r.openings === 1 ? "opening" : "openings"}. File › Plugins › Cut list… lists the lumber.`;

// ---- commands ----------------------------------------------------------------------------------------------------

sketchcraft.command("openings-punch", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const w = await findWall(ctx);
  if (w.error) return ctx.toast(w.error);
  const p = await punchForms(ctx, w, fmt);
  if (!p) return;
  try {
    ctx.progress("Punching the openings…");
    const r = await punchAll(ctx, w, p, fmt);
    if (r.error) return ctx.toast(r.error);
    let said = `Punched ${r.made} of ${r.made + r.failed.length} ${p.kind.toLowerCase()}.`;
    if (r.failed.length) said += ` The rest didn't go in: ${r.failed[0]}.`;
    if (p.frame && r.made) {
      const again = await findWall(ctx, { groups: [w.group] });
      const f = again.error ? again : await frameWall(ctx, again, LUMBER, true);
      said += " " + (f.error ? f.error : frameSaid(f));
    }
    ctx.toast(said);
  } catch (e) {
    ctx.toast("Couldn't finish the openings: " + e.message);
  }
});

sketchcraft.command("openings-frame", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const w = await findWall(ctx);
  if (w.error) return ctx.toast(w.error);
  if (!rectangular(w)) return ctx.toast("That side isn't a rectangle (a gable or a stepped top). Framing follows straight plates, so frame it by hand for now.");
  const a = await askFraming(ctx, w, fmt);
  if (!a) return;
  if (a.thick * 3 >= w.z1 - w.z0) return ctx.toast("The lumber is too thick for a wall that short.");
  try {
    ctx.progress("Framing the wall…");
    const r = await frameWall(ctx, w, { spacing: a.spacing, thick: a.thick, deep: a.deep, header: a.header }, !!a.hide);
    if (r.error) return ctx.toast(r.error);
    ctx.select({ groups: [r.group] });
    ctx.toast(frameSaid(r));
  } catch (e) {
    ctx.toast("Couldn't frame the wall: " + e.message);
  }
});

// "Openings: sample wall": a 6 m wall framed round a door and three windows, and the same wall, solid, behind it.
sketchcraft.command("openings-sample", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  try {
    const t0 = Date.now();
    const built = [];
    for (const y of [0, 1.5]) {
      const wall = await ctx.run({ cmd: "wall", points: [[0, y, 0], [6, y, 0]], thickness: 0.2, height: 2.6, closed: false });
      if (!wall || wall.ok === false) throw new Error((wall && wall.error) || "no wall");
      built.push(wall.group);
      const pick = { groups: [wall.group] };
      let w = await findWall(ctx, pick);
      if (w.error) throw new Error(w.error);
      // the door first, at the left; then three windows spread over the rest
      const door = await punch(ctx, w, { a: w.u0 + 0.6, b: w.u0 + 1.5, lo: 0, hi: 2.1 }, "door");
      if (door) throw new Error(door);
      const row = layoutRow(w.u0 + 2.0, w.u1, 3, 1.0, SPREAD, 0, fmt);
      for (const a of row.lefts) {
        const why = await punch(ctx, w, { a, b: a + 1.0, lo: 0.9, hi: 2.1 }, "window");
        if (why) throw new Error(why);
      }
      if (y === 0) {
        w = await findWall(ctx, pick);
        const f = await frameWall(ctx, w, LUMBER, true);
        if (f.error) throw new Error(f.error);
        built.push(f.group);
      }
    }
    ctx.select({ groups: built });
    ctx.toast(`A 6 m wall framed round a door and three windows, and behind it the same wall solid, in ${((Date.now() - t0) / 1000).toFixed(1)} s. Pick a wall and use Openings: punch into a wall… or frame the wall….`);
  } catch (e) {
    ctx.toast("Couldn't make the sample: " + e.message);
  }
});
