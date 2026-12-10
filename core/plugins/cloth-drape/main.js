// Cloth drape (#547): drape cloth over a model: a tablecloth over a table, a sheet over a sofa, a curtain on a rod.
//
// "Cloth drape…" takes the picked face (the cloth, any flat shape, holes too) and the picked groups and components (what
// it falls on) and runs a cloth simulation: a grid of points held at their spacing, with shear and bending springs, under
// gravity, kept a thickness off what it falls on (and off the ground), with friction. It can be pinned (its top edge,
// gathered into folds for a curtain; its corners; or edges picked with it). It runs in rounds, the cloth redrawn after
// each so it can be watched settling, and stops when it has settled, or asks whether to keep it or carry on. The result
// is a smooth mesh in its own group, painted as the face was; the face is hidden, and nothing it fell on changes. One
// Undo removes it.
//
// "Cloth drape: sample" builds a table with a tablecloth falling on it and a window with a gathered curtain.

const MAX_POINTS = 4096;
const MAX_COLLIDER_TRIANGLES = 60000;
const MAX_SECONDS = 30;
const MAX_PIN_EDGES = 200;
const DT = 1 / 60; // a frame
const SUBSTEPS = 3;
const GRAVITY = -9.81;
const DAMPING = 0.995; // of the speed, each substep
const ROUND = 1; // seconds simulated between redraws
const SETTLED = 0.02; // m/s: the fastest point slower than this is settled
const SNAP = 0.5; // a point within this many spacings of the outline is put on it
const HASH = 0.1; // m: the collision grid's cell, at least
const DETAIL = { Coarse: 24, Medium: 40, Fine: 60 }; // points along its longest side
const NOTHING = "Nothing: it falls";
const TOP_EDGE = "Its top edge (a curtain)";
const CORNERS = "Its corners";
const PICKED_EDGES = "The edges picked with it";
const KEEP = "Keep it";
const CARRY_ON = "Carry on";
const CLOTH_COLOUR = [0.86, 0.84, 0.78];
const DEFAULTS = { stiffness: 40, weight: 200, friction: 0.5, thickness: 0.004, pin: NOTHING, gather: 60, detail: "Medium", seconds: 5 };

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") {
    const i = Math.round((m / 0.0254) * 8) / 8;
    return `${Math.floor(i / 12)}' ${+(i % 12).toFixed(3)}"`;
  }
  return units === "m" ? `${+m.toFixed(3)} m` : `${Math.round(m * 1000)} mm`;
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const plural = (n, one, many) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

// ---- the cloth: a grid over the face ---------------------------------------------------------------------------

/** inside a 2D ring (even-odd) */
function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** the nearest point on a 2D ring's outline, and how far */
function nearestOnRing(p, ring) {
  let best = { d: Infinity, q: p };
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
    const ab = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2 || 1)));
    const q = [a[0] + ab[0] * t, a[1] + ab[1] * t];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best.d) best = { d, q };
  }
  return best;
}

/**
 * The cloth's points and springs from a face's outline (`outer`, `inner`, `normal`), `n` points along its longest side
 * (fewer if that's over MAX_POINTS): a grid in the face's plane, points within SNAP spacings of an outline put on it, and
 * the triangles between them.
 */
function weave(face, n) {
  const N = unit(face.normal);
  const outer = face.outer;
  // the frame: U along its longest edge
  let U = [1, 0, 0];
  let longest = 0;
  for (let i = 0; i < outer.length; i++) {
    const e = sub(outer[(i + 1) % outer.length], outer[i]);
    if (len(e) > longest) [longest, U] = [len(e), unit(e)];
  }
  const W = cross(N, U);
  const o = outer[0];
  const flat = (p) => [dot(sub(p, o), U), dot(sub(p, o), W)];
  const rings = [outer, ...(face.inner || [])].map((r) => r.map(flat));
  const xs = rings[0].map((p) => p[0]);
  const ys = rings[0].map((p) => p[1]);
  const [u0, u1, w0, w1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let h = Math.max(u1 - u0, w1 - w0) / n;
  while ((Math.ceil((u1 - u0) / h) + 1) * (Math.ceil((w1 - w0) / h) + 1) > MAX_POINTS) h *= 1.1;
  // a whole number of cells each way, so the grid reaches the outline's far sides
  const nu = Math.max(1, Math.ceil((u1 - u0) / h - 1e-9));
  const nw = Math.max(1, Math.ceil((w1 - w0) / h - 1e-9));
  const [hu, hw] = [(u1 - u0) / nu, (w1 - w0) / nw];
  const index = new Map();
  const points = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nw; j++) {
      let q = [u0 + i * hu, w0 + j * hw];
      const inside = inRing(q, rings[0]) && !rings.slice(1).some((r) => inRing(q, r));
      const near = rings.map((r) => nearestOnRing(q, r)).reduce((a, b) => (b.d < a.d ? b : a));
      if (!inside && near.d > SNAP * h) continue;
      if (near.d < SNAP * h) q = near.q;
      index.set(i * (nw + 1) + j, points.length);
      points.push({ i, j, uv: q, p: add(o, add(mul(U, q[0]), mul(W, q[1]))) });
    }
  }
  const at = (i, j) => (i < 0 || j < 0 || i > nu || j > nw ? undefined : index.get(i * (nw + 1) + j));
  const springs = [];
  const tie = (a, b, kind) => {
    if (a === undefined || b === undefined) return;
    springs.push({ a, b, rest: len(sub(points[a].p, points[b].p)), kind });
  };
  const tris = [];
  for (const { i, j } of points) {
    const k = at(i, j);
    tie(k, at(i + 1, j), "stretch");
    tie(k, at(i, j + 1), "stretch");
    tie(k, at(i + 1, j + 1), "shear");
    tie(at(i + 1, j), at(i, j + 1), "shear");
    tie(k, at(i + 2, j), "bend");
    tie(k, at(i, j + 2), "bend");
    const [r, t, rt] = [at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
    if (r !== undefined && rt !== undefined) tris.push([k, r, rt]);
    if (t !== undefined && rt !== undefined) tris.push([k, rt, t]);
    if (rt === undefined && r !== undefined && t !== undefined) tris.push([k, r, t]);
  }
  return { points, springs, tris, U, W, N, h };
}

// ---- what it falls on ------------------------------------------------------------------------------------------

/** the colliders' triangles, with a grid to find those near a point */
function obstacles(flat, thickness) {
  const tris = [];
  for (const t of flat) {
    const [a, b, c] = [t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)];
    const n = cross(sub(b, a), sub(c, a));
    if (len(n) < 1e-12) continue;
    tris.push({ a, b, c, n: unit(n) });
  }
  const size = Math.max(HASH, thickness * 4);
  const grid = new Map();
  const key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  const pad = thickness * 2;
  for (const [k, t] of tris.entries()) {
    const lo = [0, 1, 2].map((d) => Math.floor((Math.min(t.a[d], t.b[d], t.c[d]) - pad) / size));
    const hi = [0, 1, 2].map((d) => Math.floor((Math.max(t.a[d], t.b[d], t.c[d]) + pad) / size));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const s = key(x, y, z);
          if (!grid.has(s)) grid.set(s, []);
          if (!grid.get(s).includes(k)) grid.get(s).push(k);
        }
  }
  // the triangles near a point (a hashed cell may hold a few from elsewhere too: they're only tested)
  const cell = (x, y, z) => grid.get(key(Math.floor(x / size), Math.floor(y / size), Math.floor(z / size)));
  const lowest = tris.length ? Math.min(...tris.flatMap((t) => [t.a[2], t.b[2], t.c[2]])) : 0;
  return { tris, cell, lowest };
}

/** is q (on the triangle's plane) inside it, with a margin */
function onTriangle(q, t, margin) {
  const v0 = sub(t.b, t.a);
  const v1 = sub(t.c, t.a);
  const v2 = sub(q, t.a);
  const [d00, d01, d11, d20, d21] = [dot(v0, v0), dot(v0, v1), dot(v1, v1), dot(v2, v0), dot(v2, v1)];
  const den = d00 * d11 - d01 * d01;
  const v = (d11 * d20 - d01 * d21) / den;
  const w = (d00 * d21 - d01 * d20) / den;
  const m = margin / Math.sqrt(Math.max(d00, d11));
  return v >= -m && w >= -m && v + w <= 1 + m;
}

// ---- the simulation ------------------------------------------------------------------------------------------------

/**
 * Make the simulation (flat arrays, nothing made per step): `step(seconds)` runs it on and answers the fastest point's
 * speed at the end; `points()` is where they are now.
 */
function simulator(cloth, world, o, pinned, floor) {
  const n = cloth.points.length;
  const X = new Float64Array(n * 3);
  for (const [k, p] of cloth.points.entries()) X.set(p.p, k * 3);
  const PX = X.slice();
  const free = Uint8Array.from(cloth.points, (_, k) => (pinned.has(k) ? 0 : 1));
  const s = o.stiffness / 100;
  // heavier cloth hangs heavier against the same bending
  const bend = Math.min(1, (0.02 + 0.6 * s * s) / Math.sqrt(o.weight / 200));
  const iterations = Math.round(10 + 10 * s);
  // a spring's strength over a whole substep, whatever the passes (each pass takes its share)
  const perPass = (k) => 1 - Math.pow(1 - Math.min(k, 0.999999), 1 / iterations);
  const strength = { stretch: 1, shear: perPass(0.9), bend: perPass(bend) };
  // springs between two pinned points do nothing
  const springs = cloth.springs.filter((sp) => free[sp.a] || free[sp.b]);
  const A = Int32Array.from(springs, (sp) => sp.a * 3);
  const B = Int32Array.from(springs, (sp) => sp.b * 3);
  const REST = Float64Array.from(springs, (sp) => sp.rest);
  const K = Float64Array.from(springs, (sp) => strength[sp.kind]);
  // each end's share of a correction: half each, or all of it to the free one
  const WA = Float64Array.from(springs, (sp) => (free[sp.a] ? (free[sp.b] ? 0.5 : 1) : 0));
  const WB = Float64Array.from(springs, (sp) => (free[sp.b] ? (free[sp.a] ? 0.5 : 1) : 0));
  const h = DT / SUBSTEPS;
  const g = GRAVITY * h * h;
  const T = o.thickness;
  // springs relaxed forwards then backwards in turn, so neither end of the cloth is favoured (it would drift)
  const solve = (backwards) => {
    for (let j = 0; j < A.length; j++) {
      const i = backwards ? A.length - 1 - j : j;
      const a = A[i];
      const b = B[i];
      const dx = X[b] - X[a];
      const dy = X[b + 1] - X[a + 1];
      const dz = X[b + 2] - X[a + 2];
      const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (L < 1e-12) continue;
      const c = ((L - REST[i]) / L) * K[i];
      const ca = c * WA[i];
      const cb = c * WB[i];
      X[a] += dx * ca;
      X[a + 1] += dy * ca;
      X[a + 2] += dz * ca;
      X[b] -= dx * cb;
      X[b + 1] -= dy * cb;
      X[b + 2] -= dz * cb;
    }
  };
  const q = [0, 0, 0];
  const out = [0, 0, 0];
  /**
   * Is a point (now `c`, a substep ago `was`, each three numbers from `at`/`wasAt`) in triangle `t`, or did it go
   * through it? Then `out` is how far to move it to the side it came from, its thickness off, and the answer that side.
   */
  const into = (C, at, W, wasAt, t) => {
    const [nx, ny, nz] = t.n;
    const dp = (W[wasAt] - t.a[0]) * nx + (W[wasAt + 1] - t.a[1]) * ny + (W[wasAt + 2] - t.a[2]) * nz;
    const dc = (C[at] - t.a[0]) * nx + (C[at + 1] - t.a[1]) * ny + (C[at + 2] - t.a[2]) * nz;
    const side = dp >= 0 ? 1 : -1;
    if (side * dc >= T || side * dp < -T) return 0; // clear of it, or was well behind it already
    q[0] = C[at] - nx * dc;
    q[1] = C[at + 1] - ny * dc;
    q[2] = C[at + 2] - nz * dc;
    if (!onTriangle(q, t, T)) return 0;
    const by = side * T - dc;
    out[0] = nx * by;
    out[1] = ny * by;
    out[2] = nz * by;
    return side;
  };
  /** the triangles near a point now and where it was (the same list once) */
  const nearBoth = (C, at, W, wasAt) => {
    const now = world.cell(C[at], C[at + 1], C[at + 2]);
    const was = world.cell(W[wasAt], W[wasAt + 1], W[wasAt + 2]);
    return was === now ? [now] : [now, was];
  };
  const collide = () => {
    for (let k = 0; k < n * 3; k += 3) {
      if (!free[k / 3]) continue;
      let tx = 0;
      let ty = 0;
      let tz = 0;
      for (const list of nearBoth(X, k, PX, k)) {
        for (const ti of list || []) {
          const side = into(X, k, PX, k, world.tris[ti]);
          if (!side) continue;
          X[k] += out[0];
          X[k + 1] += out[1];
          X[k + 2] += out[2];
          [tx, ty, tz] = world.tris[ti].n.map((v) => v * side);
        }
      }
      if (floor != null && X[k + 2] < floor + T) {
        X[k + 2] = floor + T;
        [tx, ty, tz] = [0, 0, 1];
      }
      if (tx || ty || tz) {
        // friction: hold back its slide along what it touches
        const vx = X[k] - PX[k];
        const vy = X[k + 1] - PX[k + 1];
        const vz = X[k + 2] - PX[k + 2];
        const vn = vx * tx + vy * ty + vz * tz;
        X[k] -= (vx - tx * vn) * o.friction;
        X[k + 1] -= (vy - ty * vn) * o.friction;
        X[k + 2] -= (vz - tz * vn) * o.friction;
      }
    }
  };
  // the cloth's edges between its points: a sharp corner of what it falls on (a table's rim) can come through between
  // two points that are both clear of it, so each edge's middle is kept out too, by moving its ends
  const EDGES = Int32Array.from(springs.flatMap((sp, i) => (sp.kind === "stretch" ? [i] : [])));
  const M = new Float64Array(3);
  const PM = new Float64Array(3);
  const collideEdges = () => {
    for (const i of EDGES) {
      const a = A[i];
      const b = B[i];
      for (let d = 0; d < 3; d++) {
        M[d] = (X[a + d] + X[b + d]) / 2;
        PM[d] = (PX[a + d] + PX[b + d]) / 2;
      }
      for (const list of nearBoth(M, 0, PM, 0)) {
        for (const ti of list || []) {
          if (!into(M, 0, PM, 0, world.tris[ti])) continue;
          // the ends move so the middle moves by `out` (a pinned end stays: the free one moves twice as far)
          const [ka, kb] = [2 * WA[i], 2 * WB[i]];
          for (let d = 0; d < 3; d++) {
            M[d] += out[d];
            X[a + d] += out[d] * ka;
            X[b + d] += out[d] * kb;
          }
        }
      }
    }
  };
  let fastest = 0;
  const substep = () => {
    for (let k = 0; k < n * 3; k += 3) {
      if (!free[k / 3]) continue;
      for (let d = 0; d < 3; d++) {
        const v = (X[k + d] - PX[k + d]) * DAMPING;
        PX[k + d] = X[k + d];
        X[k + d] += v;
      }
      X[k + 2] += g;
    }
    for (let it = 0; it < iterations; it++) {
      solve(it % 2 === 1);
      if (it === iterations >> 1) collide();
    }
    collideEdges();
    collide();
  };
  return {
    points: () => cloth.points.map((_, k) => [X[k * 3], X[k * 3 + 1], X[k * 3 + 2]]),
    step(seconds) {
      const steps = Math.round((seconds / DT) * SUBSTEPS);
      for (let i = 0; i < steps; i++) substep();
      fastest = 0;
      for (let k = 0; k < n * 3; k += 3) fastest = Math.max(fastest, Math.hypot(X[k] - PX[k], X[k + 1] - PX[k + 1], X[k + 2] - PX[k + 2]) / h);
      return fastest;
    },
  };
}

// ---- pins ---------------------------------------------------------------------------------------------------------

/**
 * The pinned points (their indices), moved where the pins hold them: a gathered top edge is pulled in along its length
 * to `gather`% and waved in and out of the face, the rest of the cloth with it, so it falls into folds.
 */
async function pin(ctx, cloth, o, edges) {
  const pts = cloth.points;
  const pinned = new Set();
  if (o.pin === CORNERS) {
    // the points furthest out on its four diagonals
    for (const [su, sw] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      let best = 0;
      for (let k = 1; k < pts.length; k++) if (su * pts[k].uv[0] + sw * pts[k].uv[1] > su * pts[best].uv[0] + sw * pts[best].uv[1]) best = k;
      pinned.add(best);
    }
  } else if (o.pin === PICKED_EDGES) {
    const segs = [];
    for (const e of edges.slice(0, MAX_PIN_EDGES)) {
      const r = await ctx.run({ cmd: "path_points", path: [e] });
      if (r && r.ok !== false && r.points && r.points.length >= 2) segs.push([r.points[0], r.points[r.points.length - 1]]);
    }
    for (const [k, p] of pts.entries()) {
      for (const [a, b] of segs) {
        const ab = sub(b, a);
        const t = Math.max(0, Math.min(1, dot(sub(p.p, a), ab) / (dot(ab, ab) || 1)));
        if (len(sub(p.p, add(a, mul(ab, t)))) < cloth.h * 0.6) pinned.add(k);
      }
    }
  } else if (o.pin === TOP_EDGE) {
    // its highest points (on a face lying flat, its far edge)
    const lying = Math.abs(cloth.N[2]) > 0.7;
    const height = (p) => (lying ? dot(p.p, cloth.W) : p.p[2]);
    const top = Math.max(...pts.map(height));
    for (const [k, p] of pts.entries()) if (height(p) > top - cloth.h * 0.5) pinned.add(k);
    if (o.gather < 100 && pinned.size > 1) gatherAll(cloth, pinned, o.gather / 100);
  }
  return pinned;
}

/**
 * Pull the cloth in along the pinned edge to `g` of its length about its middle, waved in and out of its face, so it
 * falls into folds.
 */
function gatherAll(cloth, pinned, g) {
  // the way the pinned edge runs: the face's U or W, whichever its points spread along
  const spread = (d) => {
    const v = [...pinned].map((k) => cloth.points[k].uv[d]);
    return [Math.min(...v), Math.max(...v)];
  };
  const d = spread(0)[1] - spread(0)[0] >= spread(1)[1] - spread(1)[0] ? 0 : 1;
  const along = d === 0 ? cloth.U : cloth.W;
  const [lo, hi] = spread(d);
  const mid = (lo + hi) / 2;
  // a fold every four points, as deep as the gathering takes up
  const wave = 4 * cloth.h;
  const depth = (wave / Math.PI) * Math.sqrt(Math.max(0, 1 / (g * g) - 1)) * 0.5;
  for (const p of cloth.points) {
    const u = p.uv[d] - mid;
    p.p = add(p.p, add(mul(along, u * (g - 1)), mul(cloth.N, depth * Math.sin((Math.PI * u) / wave))));
  }
}

// ---- the result ---------------------------------------------------------------------------------------------------

/** draw the cloth as it is now, in place of `old` (a group id); answers the new group */
async function draw(ctx, cloth, x, name, paint, old) {
  if (old) await ctx.run({ cmd: "delete", ids: [old] });
  const g = await ctx.run({ cmd: "begin_group", name });
  const r = await ctx.run({ cmd: "polygons", exact: true, items: cloth.tris.map((t) => t.map((k) => x[k])) });
  await ctx.run({ cmd: "end_group" });
  if (!g || g.ok === false || !r || r.ok === false) throw new Error((r && r.error) || (g && g.error) || "couldn't draw it");
  await ctx.run({ cmd: "soften", ids: [g.group] });
  await paint(g.group);
  return g.group;
}

/**
 * Drape a face's cloth over the colliders: simulate in rounds, drawing it after each, until it settles or its time is
 * up; then, unless it settled, ask whether to carry on. Answers { group, points, seconds, settled }.
 */
async function drape(ctx, face, colliders, o, edges, name, ask) {
  const cloth = weave(face, DETAIL[o.detail]);
  if (cloth.tris.length === 0) throw new Error("that face is too small to make a cloth from");
  const flat = colliders.length ? await ctx.run({ cmd: "triangles", ids: colliders }) : { triangles: [] };
  if (!flat || flat.ok === false) throw new Error((flat && flat.error) || "couldn't read what it falls on");
  if (flat.triangles.length > MAX_COLLIDER_TRIANGLES) throw new Error(`what it falls on has ${plural(flat.triangles.length, "triangle", "triangles")}; the most is ${MAX_COLLIDER_TRIANGLES.toLocaleString("en-US")}. Pick less, or simplify it`);
  const world = obstacles(flat.triangles, o.thickness);
  const pinned = await pin(ctx, cloth, o, edges);
  const clothLow = Math.min(...cloth.points.map((p) => p.p[2]));
  // the ground (the lowest thing it falls on, or z = 0), unless the cloth starts below it
  const ground = Math.min(0, world.lowest);
  const sim = simulator(cloth, world, o, pinned, clothLow >= ground ? ground : null);
  const material = face.material || "Cloth";
  const paint = async (g) => {
    if (!face.material) await ctx.run({ cmd: "material", name: material, color: CLOTH_COLOUR, roughness: 0.95, metalness: 0 });
    await ctx.run({ cmd: "paint", ids: [g], material });
  };
  let group = null;
  let seconds = 0;
  let settled = false;
  let target = o.seconds;
  for (;;) {
    while (seconds < target - 1e-9 && !settled) {
      const t = Math.min(ROUND, target - seconds);
      const fastest = sim.step(t);
      seconds += t;
      settled = seconds >= 1 && fastest < SETTLED;
      group = await draw(ctx, cloth, sim.points(), name, paint, group);
      ctx.progress(`Draping… ${+seconds.toFixed(1)} s`, Math.min(1, seconds / target));
    }
    if (settled || seconds >= MAX_SECONDS) break;
    const more = Math.min(o.seconds, MAX_SECONDS - seconds);
    const a = await ask({
      title: "Cloth drape",
      text: `After ${+seconds.toFixed(1)} s it is still moving.`,
      ok: "Done",
      fields: [{ id: "then", label: "Then", type: "choice", options: [KEEP, `${CARRY_ON} ${+more.toFixed(1)} s more`], value: KEEP }],
    });
    if (!a || !String(a.then).startsWith(CARRY_ON)) break;
    target = seconds + more;
  }
  return { group, points: cloth.points.length, seconds, settled };
}

function settingsFrom(a) {
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Math.min(hi, Math.max(lo, Number(v))) : d);
  return {
    stiffness: num(a.stiffness, 0, 100, DEFAULTS.stiffness),
    weight: num(a.weight, 20, 2000, DEFAULTS.weight),
    friction: num(a.friction, 0, 1, DEFAULTS.friction),
    thickness: num(a.thickness, 0.001, 0.05, DEFAULTS.thickness),
    pin: [NOTHING, TOP_EDGE, CORNERS, PICKED_EDGES].includes(a.pin) ? a.pin : NOTHING,
    gather: num(a.gather, 20, 100, DEFAULTS.gather),
    detail: DETAIL[a.detail] ? a.detail : DEFAULTS.detail,
    seconds: num(a.seconds, 0.5, MAX_SECONDS, DEFAULTS.seconds),
  };
}

function said(r, fmt, o) {
  const how = r.settled ? `settled in ${+r.seconds.toFixed(1)} s` : `after ${+r.seconds.toFixed(1)} s`;
  return `Draped: ${plural(r.points, "point", "points")}, ${fmt(o.thickness)} off what it falls on, ${how}. The face is hidden; one Undo puts it back.`;
}

// ---- commands ----------------------------------------------------------------------------------------------------

sketchcraft.command("cloth-drape", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const sel = ctx.selection || {};
  if ((sel.faces || []).length !== 1) return ctx.toast("Pick one face (the cloth) and what it falls on (groups or components), then try again.");
  const id = sel.faces[0];
  const face = (((await ctx.run({ cmd: "faces", outlines: true })) || {}).faces || []).find((f) => f.id === id);
  if (!face) return ctx.toast("Couldn't read that face. Open the group it's in, then try again.");
  const colliders = [...(sel.groups || []), ...(sel.instances || [])].filter((g) => g !== face.group);
  const edges = sel.edges || [];
  const a = await ctx.ask({
    title: "Cloth drape",
    text: `The face falls as cloth onto ${colliders.length ? plural(colliders.length, "thing", "things") : "the ground"}, a thickness off it. Pin it to hang it (a curtain's top edge gathers into folds).`,
    ok: "Drape",
    fields: [
      { id: "stiffness", label: "Stiffness (%)", type: "number", value: DEFAULTS.stiffness, min: 0, max: 100, hint: "0 is silk, 100 is canvas" },
      { id: "weight", label: "Weight (g/m²)", type: "number", value: DEFAULTS.weight, min: 20, max: 2000, hint: "linen 200, velvet 400" },
      { id: "friction", label: "Friction (0–1)", type: "number", value: DEFAULTS.friction, min: 0, max: 1 },
      { id: "thickness", label: "Thickness", type: "length", value: DEFAULTS.thickness, min: 0.001, max: 0.05 },
      { id: "pin", label: "Pin", type: "choice", options: edges.length ? [NOTHING, TOP_EDGE, CORNERS, PICKED_EDGES] : [NOTHING, TOP_EDGE, CORNERS], value: edges.length ? PICKED_EDGES : NOTHING },
      { id: "gather", label: "Gather a pinned top edge to (%)", type: "number", value: DEFAULTS.gather, min: 20, max: 100, hint: "100 hangs flat" },
      { id: "detail", label: "Detail", type: "choice", options: Object.keys(DETAIL), value: DEFAULTS.detail },
      { id: "seconds", label: "Run for (s)", type: "number", value: DEFAULTS.seconds, min: 0.5, max: MAX_SECONDS, hint: "it stops sooner when it settles" },
    ],
  });
  if (!a) return;
  const o = settingsFrom(a);
  try {
    const r = await drape(ctx, face, colliders, o, edges, "Cloth", (form) => ctx.ask(form));
    await ctx.run({ cmd: "hide", ids: [id] });
    ctx.select({ groups: [r.group] });
    ctx.toast(said(r, fmt, o));
  } catch (e) {
    ctx.toast("Couldn't drape it: " + e.message);
  }
});

// a box's faces (outward) from corner a to corner b
const box = ([x0, y0, z0], [x1, y1, z1]) => [
  [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]],
  [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
  [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
  [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]],
  [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]],
  [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]],
];

sketchcraft.command("cloth-drape-sample", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  const material = async (name, color) => run({ cmd: "material", name, color, roughness: 0.85, metalness: 0 });
  /** a group of boxes, painted */
  const solid = async (name, boxes, paint) => {
    const g = await run({ cmd: "begin_group", name });
    await run({ cmd: "polygons", exact: true, items: boxes.flatMap(([a, b]) => box(a, b)) });
    await run({ cmd: "end_group" });
    await run({ cmd: "paint", ids: [g.group], material: paint });
    return g.group;
  };
  /** a loose face from its outline, with its own material */
  const sheet = async (points, paint) => {
    const f = await run({ cmd: "polygon", points });
    await run({ cmd: "paint", ids: [f.face], material: paint });
    const face = (((await run({ cmd: "faces", outlines: true })).faces || []).find((x) => x.id === f.face));
    return { id: f.face, face };
  };
  try {
    await material("Oak", [0.55, 0.38, 0.22]);
    await material("Wall white", [0.93, 0.92, 0.89]);
    await material("Brass", [0.72, 0.58, 0.3]);
    await material("Linen", [0.88, 0.86, 0.8]);
    await material("Velvet red", [0.55, 0.12, 0.14]);
    // a round table: a 16-sided top on four legs
    const top = [];
    for (let i = 0; i < 16; i++) top.push([0.55 * Math.cos((i * Math.PI) / 8), 0.55 * Math.sin((i * Math.PI) / 8)]);
    const table = await run({ cmd: "begin_group", name: "Table" });
    await run({ cmd: "polygons", exact: true, items: [top.map(([x, y]) => [x, y, 0.72]).reverse(), top.map(([x, y]) => [x, y, 0.75])] });
    for (let i = 0; i < 16; i++) {
      const [a, b] = [top[i], top[(i + 1) % 16]];
      await run({ cmd: "polygons", exact: true, items: [[[a[0], a[1], 0.72], [b[0], b[1], 0.72], [b[0], b[1], 0.75], [a[0], a[1], 0.75]]] });
    }
    await run({ cmd: "polygons", exact: true, items: [[-0.3, -0.3], [0.26, -0.3], [-0.3, 0.26], [0.26, 0.26]].flatMap(([x, y]) => box([x, y, 0], [x + 0.04, y + 0.04, 0.72])) });
    await run({ cmd: "end_group" });
    await run({ cmd: "paint", ids: [table.group], material: "Oak" });
    // a wall with a window, and a rod above it
    await solid("Wall", [[[-1.5, 1.2, 0], [-0.6, 1.3, 2.4]], [[0.6, 1.2, 0], [1.5, 1.3, 2.4]], [[-0.6, 1.2, 0], [0.6, 1.3, 0.9]], [[-0.6, 1.2, 2.1], [0.6, 1.3, 2.4]]], "Wall white");
    const rod = await solid("Curtain rod", [[[-0.75, 1.08, 2.2], [0.75, 1.1, 2.22]]], "Brass");
    // the cloths: a square tablecloth over the table, and a curtain hanging under the rod
    const cloth = await sheet([[-0.75, -0.75, 1.1], [0.75, -0.75, 1.1], [0.75, 0.75, 1.1], [-0.75, 0.75, 1.1]], "Linen");
    const curtain = await sheet([[-0.7, 1.06, 0.15], [0.7, 1.06, 0.15], [0.7, 1.06, 2.19], [-0.7, 1.06, 2.19]], "Velvet red");
    const keep = async () => ({ then: KEEP });
    const t = await drape(ctx, cloth.face, [table.group], { ...DEFAULTS, seconds: 4 }, [], "Tablecloth", keep);
    const c = await drape(ctx, curtain.face, [rod], { ...DEFAULTS, pin: TOP_EDGE, gather: 55, stiffness: 30, weight: 350, seconds: 3 }, [], "Curtain", keep);
    await run({ cmd: "hide", ids: [cloth.id, curtain.id] });
    ctx.toast(`A tablecloth (${said(t, fmt, DEFAULTS).replace(/^Draped: /, "").replace(/\. The face.*$/, "")}) and a gathered curtain.`);
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});
