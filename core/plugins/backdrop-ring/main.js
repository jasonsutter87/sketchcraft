// Backdrop ring (#593, "Backdrop ring / skyline generator"): a ring of skyline round the model, for renders and
// screenshots that would otherwise end at a bare horizon.
//
// "Backdrop ring…" rings the picked groups and components (or the whole model) with layers of silhouette: a city
// skyline, mountains, rolling hills or a forest edge, each layer further out, taller and paler, like distance. Each
// layer is a band of upright faces looking in toward the model, its top cut to the skyline; it's seeded, so the same
// seed makes the same ring. One group, "Backdrop", a group per layer inside it. One Undo.
//
// "Backdrop ring: sample" builds a little house on a green and rings it with a city.

const KINDS = ["City skyline", "Mountains", "Rolling hills", "Forest edge"];
const DEFAULTS = { kind: KINDS[0], layers: 3, radius: 0, height: 0, seed: 1 };
const MAX_LAYERS = 5;
const MAX_FACES = 6000;
const MIN_RADIUS = 30; // m: a ring closer than this crowds the model
const RADIUS_PER_SIZE = 4; // the ring's radius, in the model's own sizes (half its widest)
const HEIGHT_PER_RADIUS = 0.22; // the nearest layer's height, of its radius
const LAYER_STEP = 1.35; // each layer this much further out (and taller)
// the nearest layer's colour, the far haze it fades toward, and how far each layer fades
const NEAR = { "City skyline": [0.42, 0.45, 0.52], Mountains: [0.36, 0.42, 0.48], "Rolling hills": [0.36, 0.5, 0.36], "Forest edge": [0.2, 0.34, 0.24] };
const FAR = [0.76, 0.82, 0.9];
const FADE = 0.3;

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") return `${Math.round(m / 0.3048)}'`;
  return `${+m.toFixed(1)} m`;
};

/** a seeded random number generator (mulberry32) */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** smooth periodic noise round the ring: `at(u)` for u in [0, 1), from `octaves` of random phases */
function ridge(rand, octaves) {
  const waves = [];
  for (let o = 0; o < octaves; o++) waves.push({ k: 2 ** o * 3, amp: 0.5 ** o, phase: rand() * Math.PI * 2, phase2: rand() * Math.PI * 2 });
  const total = waves.reduce((s, w) => s + w.amp, 0);
  return (u) => {
    let v = 0;
    for (const w of waves) v += w.amp * (0.5 + 0.25 * Math.sin(2 * Math.PI * w.k * u + w.phase) + 0.25 * Math.sin(2 * Math.PI * (w.k + 1) * u + w.phase2));
    return v / total; // 0..1
  };
}

/**
 * One layer's skyline: [{ u0, u1, h0, h1 }] spans round the ring (u from 0 to 1), each an upright face from the ground
 * to heights h0 at its start and h1 at its end (a building's flat top has h0 = h1).
 */
function skyline(kind, rand, height, radius) {
  const spans = [];
  const around = 2 * Math.PI * radius;
  if (kind === "City skyline") {
    // buildings of random widths and heights, a few towers, small gaps
    let u = 0;
    while (u < 1) {
      const w = Math.min(1 - u, (8 + rand() * 22) / around);
      const tower = rand() < 0.12;
      const h = height * (tower ? 1.3 + rand() * 1.2 : 0.35 + rand() * 0.75);
      spans.push({ u0: u, u1: u + w, h0: h, h1: h });
      u += w;
    }
    return spans;
  }
  const octaves = kind === "Mountains" ? 5 : kind === "Rolling hills" ? 3 : 2;
  const shape = ridge(rand, octaves);
  const n = Math.max(48, Math.min(720, Math.round(around / (kind === "Forest edge" ? 3 : 8))));
  const at = (i) => {
    const u = i / n;
    const v = shape(u);
    if (kind === "Mountains") return height * (0.25 + 1.5 * v ** 2.2);
    if (kind === "Rolling hills") return height * (0.3 + 0.6 * v);
    // a forest: tree crowns, a point every other step
    return height * (0.45 + 0.35 * v + (i % 2 ? 0.25 * rand() : 0));
  };
  let prev = at(0);
  const first = prev;
  for (let i = 0; i < n; i++) {
    const next = i + 1 === n ? first : at(i + 1);
    spans.push({ u0: i / n, u1: (i + 1) / n, h0: prev, h1: next });
    prev = next;
  }
  return spans;
}

/** the faces of a layer round (cx, cy) at radius r, from z0 up: upright, looking in toward the middle */
function band(spans, [cx, cy], r, z0) {
  const p = (u, z) => [cx + r * Math.cos(2 * Math.PI * u), cy + r * Math.sin(2 * Math.PI * u), z];
  // going round anticlockwise, the face (bottom start, top start, top end, bottom end) looks in
  return spans.map(({ u0, u1, h0, h1 }) => [p(u0, z0), p(u0, z0 + h0), p(u1, z0 + h1), p(u1, z0)]);
}

/** what to ring: the picked groups' and components' bounds, or the whole model's */
async function extentOf(ctx) {
  const sel = ctx.selection || {};
  const ids = [...(sel.groups || []), ...(sel.instances || [])];
  if (ids.length) {
    const r = await ctx.run({ cmd: "triangles", ids });
    if (r && r.ok !== false && r.triangles && r.triangles.length) {
      const pts = r.triangles.flatMap((t) => [t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)]);
      return { min: [0, 1, 2].map((d) => Math.min(...pts.map((q) => q[d]))), max: [0, 1, 2].map((d) => Math.max(...pts.map((q) => q[d]))) };
    }
  }
  const info = await ctx.run({ cmd: "info" });
  return info && info.bounds && info.faces ? info.bounds : null;
}

async function ring(ctx, ext, o) {
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  const centre = [(ext.min[0] + ext.max[0]) / 2, (ext.min[1] + ext.max[1]) / 2];
  const size = Math.max(ext.max[0] - ext.min[0], ext.max[1] - ext.min[1]) / 2;
  const radius = o.radius > 0 ? o.radius : Math.max(MIN_RADIUS, size * RADIUS_PER_SIZE);
  const height = o.height > 0 ? o.height : radius * HEIGHT_PER_RADIUS;
  const z0 = ext.min[2];
  const rand = rng(o.seed);
  const layers = [];
  for (let k = 0; k < o.layers; k++) {
    const r = radius * LAYER_STEP ** k;
    layers.push({ r, faces: band(skyline(o.kind, rand, height * LAYER_STEP ** k, r), centre, r, z0) });
  }
  const count = layers.reduce((s, l) => s + l.faces.length, 0);
  if (count > MAX_FACES) throw new Error(`that ring would be ${count.toLocaleString("en-US")} faces; the most is ${MAX_FACES.toLocaleString("en-US")}. Make it smaller or use fewer layers`);
  const all = await run({ cmd: "begin_group", name: "Backdrop" });
  for (const [k, l] of layers.entries()) {
    const g = await run({ cmd: "begin_group", name: `${o.kind} ${k + 1}` });
    await run({ cmd: "polygons", exact: true, items: l.faces });
    await run({ cmd: "end_group" });
    // further layers fade toward the far haze
    const f = Math.min(1, k * FADE);
    const near = NEAR[o.kind];
    const name = `Backdrop ${o.kind.toLowerCase()} ${k + 1}`;
    await run({ cmd: "material", name, color: near.map((c, i) => c + (FAR[i] - c) * f), roughness: 1, metalness: 0 });
    await run({ cmd: "paint", ids: [g.group], material: name });
    if (o.kind !== "City skyline") await run({ cmd: "soften", ids: [g.group] });
  }
  await run({ cmd: "end_group" });
  return { group: all.group, radius, height, count, far: radius * LAYER_STEP ** (o.layers - 1) };
}

function settingsFrom(a) {
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Math.min(hi, Math.max(lo, Number(v))) : d);
  return {
    kind: KINDS.includes(a.kind) ? a.kind : DEFAULTS.kind,
    layers: Math.round(num(a.layers, 1, MAX_LAYERS, DEFAULTS.layers)),
    radius: num(a.radius, 0, 20000, 0),
    height: num(a.height, 0, 5000, 0),
    seed: Math.round(num(a.seed, 0, 1e9, DEFAULTS.seed)),
  };
}

const said = (b, o, fmt) =>
  `${o.kind}: ${o.layers === 1 ? "1 layer" : `${o.layers} layers`} from ${fmt(b.radius)} to ${fmt(b.far)} out, ${b.count.toLocaleString("en-US")} faces. Seed ${o.seed}: the same seed makes the same ring.`;

sketchcraft.command("backdrop-ring", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const ext = await extentOf(ctx);
  if (!ext) return ctx.toast("There's nothing to ring yet: draw something first.");
  const a = await ctx.ask({
    title: "Backdrop ring",
    text: "Layers of skyline round the model, each further out and paler. Leave the radius and height at 0 to size them to the model.",
    ok: "Build",
    fields: [
      { id: "kind", label: "Skyline", type: "choice", options: KINDS, value: DEFAULTS.kind },
      { id: "layers", label: "Layers", type: "number", value: DEFAULTS.layers, min: 1, max: MAX_LAYERS },
      { id: "radius", label: "Radius (0: sized to the model)", type: "length", value: 0, min: 0, max: 20000 },
      { id: "height", label: "Height (0: sized to the radius)", type: "length", value: 0, min: 0, max: 5000 },
      { id: "seed", label: "Seed", type: "number", value: DEFAULTS.seed, min: 0, max: 1e9, hint: "another number, another skyline" },
    ],
  });
  if (!a) return;
  const o = settingsFrom(a);
  try {
    const b = await ring(ctx, ext, o);
    ctx.select({ groups: [b.group] });
    ctx.toast(said(b, o, fmt));
  } catch (e) {
    ctx.toast("Couldn't build the ring: " + e.message);
  }
});

sketchcraft.command("backdrop-ring-sample", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  try {
    const green = await run({ cmd: "begin_group", name: "Green" });
    await run({ cmd: "polygons", exact: true, items: [[[-12, -12, 0], [12, -12, 0], [12, 12, 0], [-12, 12, 0]]] });
    await run({ cmd: "end_group" });
    await run({ cmd: "material", name: "Lawn", color: [0.42, 0.58, 0.3], roughness: 1, metalness: 0 });
    await run({ cmd: "paint", ids: [green.group], material: "Lawn" });
    const house = await run({ cmd: "begin_group", name: "House" });
    const f = await run({ cmd: "rect", from: [-3, -2.5, 0], to: [3, 2.5, 0] });
    await run({ cmd: "pushpull", face: f.face, distance: 3 });
    const top = await run({ cmd: "pick", at: [0, 0, 3], facing: [0, 0, 1] });
    await run({ cmd: "roof", face: top.face, kind: "gable", pitch: 35 });
    await run({ cmd: "end_group" });
    await run({ cmd: "material", name: "House white", color: [0.92, 0.9, 0.86], roughness: 0.8, metalness: 0 });
    await run({ cmd: "paint", ids: [house.group], material: "House white" });
    const o = { ...DEFAULTS };
    const b = await ring(ctx, { min: [-12, -12, 0], max: [12, 12, 6] }, o);
    ctx.toast(said(b, o, fmt));
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});
