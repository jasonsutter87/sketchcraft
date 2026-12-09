// Kitbash (#593): concept-art set dressing that makes its own pieces, so it needs no library.
//
// "Kitbash: scatter rocks or ruins…" scatters pieces over the picked faces that face up (or every such face of the
// picked groups): low-poly boulders (a lumpy, flattened ball, each one different), and ruins (broken walls with jagged
// tops, column stumps, fallen drums and rubble). They sit on the surface, turned a random way, kept apart, each its own
// named group in one "Rocks" or "Ruins" group.
// "Kitbash: greeble faces…" covers the picked faces (any way they face) with raised panels: each face split again and
// again into rectangles, inset, raised by random heights, some with a smaller panel on top.
// The same seed gives the same result; each run is one Undo.

const MAX_PIECES = 400;
const MAX_PANELS = 3000;
const TRIES = 40; // spots tried for each piece before giving up on it
const SINK = 0.1; // a rock sits this share of its height into the ground
const FOOTPRINT = 0.7; // the share of a piece's radius that must be on the face it stands on
const EPS = 1e-9;
const STONE = ["Weathered stone", [0.62, 0.6, 0.55]];
const ROCK = ["Rock grey", [0.48, 0.47, 0.45]];
const PANEL = ["Panel grey", [0.6, 0.62, 0.66]];
const GROUND = ["Dusty ground", [0.68, 0.62, 0.5]]; // the sample's
const HULL = ["Hull steel", [0.42, 0.45, 0.5]];
const KITS = ["Rocks", "Ruins", "Rocks and ruins"];
const FILL = { Sparse: 0.55, Even: 0.8, Dense: 0.95 };
const SAMPLE = { ground: [16, 12], hull: [5, 3, 1.6], count: 36, size: 0.8, seed: 7 };

// ---- numbers -----------------------------------------------------------------------------------------------------

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") {
    const i = Math.round((m / 0.0254) * 8) / 8;
    return `${Math.floor(i / 12)}' ${+(i % 12).toFixed(3)}"`;
  }
  return units === "m" ? `${+m.toFixed(3)} m` : `${Math.round(m * 1000)} mm`;
};
const add = (...vs) => vs.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => mul(v, 1 / Math.hypot(...v));

/** a seeded random number generator: each call gives the next number in [0, 1) */
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, a, b) => a + (b - a) * r();

/** is the 2D point inside the polygon (even-odd)? */
function inside([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ---- solids ------------------------------------------------------------------------------------------------------

/**
 * A prism's faces, outward: the 2D polygon (counter-clockwise) in the frame { o, U, W } (N = U × W) from t0 to t1
 * along N.
 */
function extrude(poly, f, t0, t1) {
  const ccw = poly.reduce((a, [x, y], i) => a + x * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * y, 0) > 0 ? poly : [...poly].reverse();
  const N = cross(f.U, f.W);
  const P = ([u, w], t) => add(f.o, mul(f.U, u), mul(f.W, w), mul(N, t));
  const lo = ccw.map((p) => P(p, t0));
  const hi = ccw.map((p) => P(p, t1));
  const faces = [[...lo].reverse(), hi];
  for (let i = 0; i < ccw.length; i++) {
    const j = (i + 1) % ccw.length;
    faces.push([lo[i], lo[j], hi[j], hi[i]]);
  }
  return faces;
}

/** the frame of a piece standing at `at`, turned `yaw` about Z: U along it, W across, N up */
const standing = (at, yaw) => ({ o: at, U: [Math.cos(yaw), Math.sin(yaw), 0], W: [-Math.sin(yaw), Math.cos(yaw), 0] });
/** the frame of a piece's upright side, through `at`, along `yaw`: U along it, W up (N across it) */
const upright = (at, yaw) => ({ o: at, U: [Math.cos(yaw), Math.sin(yaw), 0], W: [0, 0, 1] });
const circle = (r, n, [cx, cy] = [0, 0]) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)]);

/** a boulder: an icosahedron split once, each corner pushed in or out, flattened, turned, sunk a little: its faces */
function rock(r, at, size) {
  const t = (1 + Math.sqrt(5)) / 2;
  const vs = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  let tris = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = new Map();
  const half = (a, b) => {
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    if (!mid.has(k)) {
      vs.push(unit(mul(add(vs[a], vs[b]), 0.5)));
      mid.set(k, vs.length - 1);
    }
    return mid.get(k);
  };
  tris = tris.flatMap(([a, b, c]) => {
    const [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)];
    return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
  });
  // lumps, then a squat, stretched shape, turned a random way
  const scale = [size / 2, (size / 2) * between(r, 0.65, 1), (size / 2) * between(r, 0.45, 0.75)];
  const yaw = between(r, 0, 2 * Math.PI);
  const f = standing([0, 0, 0], yaw);
  const pts = vs.map((v) => {
    const p = mul(v, 1 + between(r, -0.22, 0.22));
    return add(mul(f.U, p[0] * scale[0]), mul(f.W, p[1] * scale[1]), [0, 0, p[2] * scale[2]]);
  });
  const lift = -Math.min(...pts.map((p) => p[2])) - SINK * 2 * scale[2];
  const placed = pts.map((p) => add(p, at, [0, 0, lift]));
  // a lumpy ball is still star-shaped round its middle: each triangle faces away from it
  const c = add(at, [0, 0, lift]);
  return tris.map((tri) => {
    const [a, b, d] = tri.map((i) => placed[i]);
    const n = cross(sub(b, a), sub(d, a));
    return dot(n, sub(a, c)) >= 0 ? [a, b, d] : [a, d, b];
  });
}

/** a ruin piece of a random kind, about `size` big: { name, faces, radius (how much room it takes) } */
function ruin(r, at, size) {
  const yaw = between(r, 0, Math.PI);
  const kind = r();
  const k = size / 0.8; // the pieces are drawn for a 0.8 m size
  if (kind < 0.35) {
    // a broken wall: a jagged top, higher at one end
    const L = between(r, 1.5, 3) * k;
    const T = 0.35 * k;
    const top = [];
    let h = between(r, 1.2, 2.4) * k;
    for (let s = L; s > 0; s -= between(r, 0.2, 0.5) * k) {
      top.push([s, h]);
      h = Math.max(0.3 * k, h + between(r, -0.6, 0.3) * k);
    }
    top.push([0, h]);
    const f = upright(add(at, mul([Math.cos(yaw), Math.sin(yaw), 0], -L / 2)), yaw);
    return { name: "Broken wall", faces: extrude([[0, -0.05 * k], [L, -0.05 * k], ...top], f, -T / 2, T / 2), radius: L / 2 + T };
  }
  if (kind < 0.6) {
    const rad = between(r, 0.22, 0.32) * k;
    const h = between(r, 0.4, 2.6) * k;
    return { name: "Column", faces: extrude(circle(rad, 12), standing(add(at, [0, 0, -0.05 * k]), yaw), 0, h), radius: rad * 1.5 };
  }
  if (kind < 0.8) {
    // a drum fallen on its side
    const rad = between(r, 0.22, 0.32) * k;
    const len = between(r, 0.5, 0.9) * k;
    return { name: "Fallen drum", faces: extrude(circle(rad, 12, [0, rad * 0.92]), upright(at, yaw), -len / 2, len / 2), radius: Math.max(rad, len / 2) * 1.3 };
  }
  const w = between(r, 0.25, 0.6) * k;
  const d = between(r, 0.2, 0.45) * k;
  const h = between(r, 0.15, 0.4) * k;
  return { name: "Rubble", faces: extrude([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], standing(add(at, [0, 0, -0.03 * k]), yaw), 0, h), radius: Math.hypot(w, d) * 0.6 };
}

// ---- where pieces go ---------------------------------------------------------------------------------------------

/** a face to stand pieces on: level enough (either way up: a floor drawn on the ground often faces down) */
const level = (f) => Math.abs(f.normal[2]) > 0.5;

/** the picked faces and every face of the picked groups, with outlines, once each */
async function pickedFaces(ctx, sel) {
  const out = new Map();
  for (const g of sel.groups || []) {
    const r = await ctx.run({ cmd: "faces", group: g, outlines: true });
    for (const f of (r && r.faces) || []) out.set(f.id, f);
  }
  if ((sel.faces || []).length) {
    const r = await ctx.run({ cmd: "faces", outlines: true });
    const want = new Set(sel.faces);
    for (const f of (r && r.faces) || []) if (want.has(f.id)) out.set(f.id, f);
  }
  return [...out.values()].filter((f) => f.outer && f.outer.length >= 3);
}

/**
 * Spots on the faces facing up, by area, at least the pieces' radii apart and out of the `avoid` boxes
 * ([x0, y0, x1, y1]): a spot is { at, piece } once its piece is made. `make(r, at)` makes a piece.
 */
function scatter(r, faces, count, make, avoid = []) {
  const ground = faces.filter(level);
  const total = ground.reduce((a, f) => a + f.area, 0);
  const placed = [];
  for (let n = 0; n < count; n++) {
    for (let t = 0; t < TRIES; t++) {
      // a face by its share of the area, then a point on it in plan
      let pick = r() * total;
      const f = ground.find((g) => (pick -= g.area) <= 0) || ground[ground.length - 1];
      const xs = f.outer.map((p) => p[0]);
      const ys = f.outer.map((p) => p[1]);
      const p = [between(r, Math.min(...xs), Math.max(...xs)), between(r, Math.min(...ys), Math.max(...ys))];
      const on = (q) => inside(q, f.outer) && !(f.inner || []).some((h) => inside(q, h)) && !avoid.some(([x0, y0, x1, y1]) => q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1);
      if (!on(p)) continue;
      // on the face's plane
      const z = (dot(f.normal, f.outer[0]) - f.normal[0] * p[0] - f.normal[1] * p[1]) / f.normal[2];
      const piece = make(r, [p[0], p[1], z]);
      // its footprint on the face too (not hanging over an edge or a hole), and clear of the others
      if (!circle(piece.radius * FOOTPRINT, 8, p).every(on)) continue;
      if (placed.some((q) => Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < q.piece.radius + piece.radius)) continue;
      placed.push({ at: [p[0], p[1], z], piece });
      break;
    }
  }
  return placed;
}

/**
 * Greebles for one face: its outline in its own frame split into rectangles (the longer side cut somewhere in its
 * middle, again and again, until the pieces are about `size`), each kept if it lies wholly on the face, inset, and
 * raised up to `height`; some get a smaller panel on top. [{ faces }]
 */
function greebleFace(r, f, o) {
  const N = unit(f.normal);
  const U = Math.abs(N[2]) < 0.9 ? unit(cross([0, 0, 1], N)) : [1, 0, 0];
  const W = cross(N, U);
  const origin = f.outer[0];
  const to2 = (p) => [dot(sub(p, origin), U), dot(sub(p, origin), W)];
  const outer = f.outer.map(to2);
  const holes = (f.inner || []).map((h) => h.map(to2));
  const on = (p) => inside(p, outer) && !holes.some((h) => inside(p, h));
  const xs = outer.map((p) => p[0]);
  const ys = outer.map((p) => p[1]);
  const frame = { o: origin, U, W };
  const panels = [];
  const split = (x0, y0, x1, y1, depth) => {
    const [w, h] = [x1 - x0, y1 - y0];
    if (depth < 8 && Math.max(w, h) > o.size * between(r, 0.6, 1.4)) {
      const t = between(r, 0.3, 0.7);
      if (w >= h) {
        split(x0, y0, x0 + w * t, y1, depth + 1);
        split(x0 + w * t, y0, x1, y1, depth + 1);
      } else {
        split(x0, y0, x1, y0 + h * t, depth + 1);
        split(x0, y0 + h * t, x1, y1, depth + 1);
      }
      return;
    }
    if (r() > o.fill) return;
    const m = Math.min(w, h) * 0.08 + o.size * 0.02;
    const box = [[x0 + m, y0 + m], [x1 - m, y0 + m], [x1 - m, y1 - m], [x0 + m, y1 - m]];
    if (x1 - x0 - 2 * m < EPS || y1 - y0 - 2 * m < EPS) return;
    if (!box.every(on) || holes.some((hole) => hole.some(([px, py]) => px > x0 && px < x1 && py > y0 && py < y1))) return;
    const lift = o.height * between(r, 0.2, 1);
    panels.push({ faces: extrude(box, frame, -o.size * 0.01, lift) });
    if (r() < 0.3) {
      const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
      const [hw, hh] = [(x1 - x0) / 2 - m, (y1 - y0) / 2 - m].map((v) => v * between(r, 0.3, 0.6));
      panels.push({ faces: extrude([[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]], frame, lift - o.size * 0.01, lift + o.height * between(r, 0.2, 0.6)) });
    }
  };
  split(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), 0);
  return panels;
}

// ---- building ----------------------------------------------------------------------------------------------------

/** pieces ({ name, faces }) as one group named `title` of named groups, painted: the group's id */
async function draw(ctx, title, pieces, [material, color]) {
  await ctx.run({ cmd: "material", name: material, color, roughness: 0.95, metalness: 0 });
  const g = await ctx.run({ cmd: "begin_group", name: title });
  const ids = [];
  const smooth = [];
  try {
    for (const p of pieces) {
      const m = await ctx.run({ cmd: "begin_group", name: p.name });
      await ctx.run({ cmd: "polygons", exact: true, items: p.faces });
      await ctx.run({ cmd: "end_group" });
      ids.push(m.group);
      if (p.smooth) smooth.push(m.group);
    }
    if (ids.length) await ctx.run({ cmd: "paint", ids, material });
    // a rock's facets read as a lump, not a mesh: its edges are softened (the outline still shows)
    if (smooth.length) await ctx.run({ cmd: "soften", ids: smooth });
  } finally {
    await ctx.run({ cmd: "end_group" });
  }
  return g.group;
}

/** scatter `kit` over the faces: { group, placed, asked, kinds } */
async function scatterKit(ctx, faces, o, avoid) {
  const r = rng(o.seed);
  const rocks = o.kit === "Rocks";
  const mixed = o.kit === "Rocks and ruins";
  const make = (rr, at) => {
    if (rocks || (mixed && rr() < 0.5)) {
      const size = o.size * between(rr, 0.5, 1.4);
      return { name: "Rock", faces: rock(rr, at, size), radius: size * 0.55, smooth: true };
    }
    return ruin(rr, at, o.size);
  };
  const placed = scatter(r, faces, o.count, make, avoid);
  const title = rocks ? "Rocks" : mixed ? "Rocks and ruins" : "Ruins";
  const group = placed.length ? await draw(ctx, title, placed.map((p) => p.piece), rocks ? ROCK : STONE) : null;
  const kinds = {};
  for (const p of placed) kinds[p.piece.name] = (kinds[p.piece.name] || 0) + 1;
  return { group, placed: placed.length, asked: o.count, kinds };
}

/** greeble the faces: { group, panels, faces } or { error } */
async function greebleAll(ctx, faces, o) {
  const r = rng(o.seed);
  const panels = faces.flatMap((f) => greebleFace(r, f, o));
  if (panels.length > MAX_PANELS) return { error: `That's ${panels.length} panels; the most in one run is ${MAX_PANELS}. Use a bigger panel size.` };
  if (!panels.length) return { error: "No panels fit on those faces at that size. Use a smaller panel size." };
  const group = await draw(ctx, "Greebles", panels.map((p) => ({ name: "Panel", faces: p.faces })), PANEL);
  return { group, panels: panels.length, faces: faces.length };
}

const NAMES = { Rock: ["rock", "rocks"], "Broken wall": ["broken wall", "broken walls"], Column: ["column", "columns"], "Fallen drum": ["fallen drum", "fallen drums"], Rubble: ["piece of rubble", "pieces of rubble"] };
const listOf = (kinds) => Object.entries(kinds).map(([k, n]) => `${n} ${NAMES[k][n === 1 ? 0 : 1]}`).join(", ");
const scatterSaid = (r) => `Scattered ${r.placed}${r.placed < r.asked ? ` of ${r.asked}` : ""}: ${listOf(r.kinds)}.${r.placed < r.asked ? " There wasn't room for the rest: fewer, or smaller." : ""}`;

// a default panel size for these faces: about a fifth of the smallest one's shorter side
function panelSize(faces) {
  const sides = faces.map((f) => {
    const ext = [0, 1, 2].map((a) => Math.max(...f.outer.map((p) => p[a])) - Math.min(...f.outer.map((p) => p[a])));
    return ext.sort((a, b) => b - a)[1];
  });
  return Math.max(0.01, +(Math.min(...sides) / 5).toFixed(3));
}

// ---- commands ----------------------------------------------------------------------------------------------------

sketchcraft.command("kitbash-scatter", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const faces = (await pickedFaces(ctx, ctx.selection || {})).filter(level);
  if (!faces.length) return ctx.toast("Pick the ground to scatter on: faces that face up, or a group (terrain, a floor) that has some.");
  const area = faces.reduce((a, f) => a + f.area, 0);
  const a = await ctx.ask({
    title: "Kitbash: scatter rocks or ruins",
    text: `Over ${faces.length} ${faces.length === 1 ? "face" : "faces"} (${+area.toFixed(1)} m²). The pieces are made here, each one different; the same seed scatters the same ones.`,
    ok: "Scatter",
    fields: [
      { id: "kit", label: "Pieces", type: "choice", options: KITS, value: KITS[0] },
      { id: "count", label: "How many", type: "number", value: 30, min: 1, max: MAX_PIECES },
      { id: "size", label: "Size (a rock across)", type: "length", value: 0.8, min: 0.05, max: 20 },
      { id: "seed", label: "Seed", type: "number", value: 1 + Math.floor(Math.random() * 999), min: 1, max: 1e9 },
    ],
  });
  if (!a) return;
  const o = { kit: KITS.includes(a.kit) ? a.kit : KITS[0], count: Math.round(a.count), size: a.size, seed: Math.round(a.seed) };
  try {
    ctx.progress("Scattering…");
    const r = await scatterKit(ctx, faces, o, []);
    if (!r.placed) return ctx.toast(`No room for ${o.kit.toLowerCase()} ${fmt(o.size)} across there. Use a smaller size.`);
    ctx.select({ groups: [r.group] });
    ctx.toast(scatterSaid(r));
  } catch (e) {
    ctx.toast("Couldn't scatter: " + e.message);
  }
});

sketchcraft.command("kitbash-greeble", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const faces = await pickedFaces(ctx, ctx.selection || {});
  if (!faces.length) return ctx.toast("Pick the faces to greeble (or a group: all its faces).");
  const size = panelSize(faces);
  const a = await ctx.ask({
    title: "Kitbash: greeble faces",
    text: `Raised panels over ${faces.length} ${faces.length === 1 ? "face" : "faces"}, any way they face. The same seed lays out the same panels.`,
    ok: "Greeble",
    fields: [
      { id: "size", label: "Panel size", type: "length", value: size, min: 0.005, max: 50, hint: `About a fifth of the smallest face, ${fmt(size)}` },
      { id: "height", label: "Raised up to", type: "length", value: +(size / 4).toFixed(3), min: 0.001, max: 10 },
      { id: "fill", label: "Panels", type: "choice", options: Object.keys(FILL), value: "Even" },
      { id: "seed", label: "Seed", type: "number", value: 1 + Math.floor(Math.random() * 999), min: 1, max: 1e9 },
    ],
  });
  if (!a) return;
  try {
    ctx.progress("Greebling…");
    const r = await greebleAll(ctx, faces, { size: a.size, height: a.height, fill: FILL[a.fill] || FILL.Even, seed: Math.round(a.seed) });
    if (r.error) return ctx.toast(r.error);
    ctx.select({ groups: [r.group] });
    ctx.toast(`Greebled ${r.faces} ${r.faces === 1 ? "face" : "faces"} with ${r.panels} panels.`);
  } catch (e) {
    ctx.toast("Couldn't greeble: " + e.message);
  }
});

// "Kitbash: sample": a ground with a hull on it; the hull greebled, rocks and ruins scattered round it
sketchcraft.command("kitbash-sample", async (ctx) => {
  const s = SAMPLE;
  try {
    const t0 = Date.now();
    const [gx, gy] = s.ground;
    const [hx, hy, hz] = s.hull;
    const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    const flat = standing([0, 0, 0], 0);
    const g = await ctx.run({ cmd: "begin_group", name: "Ground" });
    await ctx.run({ cmd: "polygons", exact: true, items: [extrude(rect(gx, gy), flat, 0, 0)[1]] });
    await ctx.run({ cmd: "end_group" });
    const hull = await ctx.run({ cmd: "begin_group", name: "Hull" });
    await ctx.run({ cmd: "polygons", exact: true, items: extrude(rect(hx, hy), flat, 0, hz) });
    await ctx.run({ cmd: "end_group" });
    for (const [[name, color], id] of [[GROUND, g.group], [HULL, hull.group]]) {
      await ctx.run({ cmd: "material", name, color, roughness: 0.9, metalness: 0 });
      await ctx.run({ cmd: "paint", ids: [id], material: name });
    }
    const hullFaces = (await pickedFaces(ctx, { groups: [hull.group] })).filter((f) => f.normal[2] > -0.5);
    const greebles = await greebleAll(ctx, hullFaces, { size: 0.45, height: 0.12, fill: FILL.Even, seed: s.seed });
    if (greebles.error) throw new Error(greebles.error);
    const groundFaces = await pickedFaces(ctx, { groups: [g.group] });
    const avoid = [[-hx / 2 - 0.6, -hy / 2 - 0.6, hx / 2 + 0.6, hy / 2 + 0.6]];
    const scattered = await scatterKit(ctx, groundFaces, { kit: "Rocks and ruins", count: s.count, size: s.size, seed: s.seed }, avoid);
    ctx.select({ groups: [greebles.group, scattered.group].filter((x) => x != null) });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    ctx.toast(`A hull greebled with ${greebles.panels} panels, and ${scatterSaid(scattered).replace(/^Scattered /, "")} round it, in ${secs} s.`);
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});
