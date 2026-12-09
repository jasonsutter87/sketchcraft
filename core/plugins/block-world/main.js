// Block world (#593): a seeded world of 1 m blocks in one click, to walk with Play mode or to start a level from.
//
// "Block world…" asks for a seed, a size, a biome (meadow, desert or snow), how hilly, how much water and how many
// trees, and builds it: a heightmap from layered value noise; columns of grass (or sand, or snow) over dirt over
// stone, sand on the beaches, snow on the peaks; water up to the sea level; oaks, pines or cacti. The same seed and
// settings build the same world every time. Every block is a voxel; only the faces that touch the air are drawn,
// each material its own group (so Paint and the Outliner see "Grass", "Water"...), all in one "Block world" group.
// A spawn point marker goes on dry land near the middle, facing the highest peak, so Play mode starts you there.
//
// Meters, Z up, the world centred on the origin. All arithmetic: no Math.random once the seed is known.

const MAX_FACES = 40000;
const BATCH = 1500; // quads a `polygons` call
const SIZES = ["24", "32", "48", "64"];
const BIOMES = ["Meadow", "Desert", "Snow"];
const HILLS = {
  Gentle: { base: 2, amp: 5, scale: 18, power: 1 },
  Rolling: { base: 2, amp: 11, scale: 14, power: 1.2 },
  Mountains: { base: 2, amp: 22, scale: 12, power: 1.8 },
};
const WATER = { None: 0, Lakes: 0.3, Islands: 0.55 }; // the share of the ground under the sea
const TREES = { None: 0, Few: 0.025, Many: 0.07 }; // a land cell's chance of a tree
const TREE_GAP = 3; // trunks at least this many blocks apart
const SNOW_LINE = 0.75; // a meadow's peaks are snow above this share of the way from the sea to the top
const SAMPLE = { seed: "2026", size: "32", biome: "Meadow", hills: "Rolling", water: "Lakes", trees: "Few", spawn: true };

// the materials, by index (0 is air)
const MATERIALS = [
  null,
  ["Grass", [0.42, 0.6, 0.3]],
  ["Dirt", [0.5, 0.36, 0.24]],
  ["Stone", [0.5, 0.5, 0.52]],
  ["Sand", [0.86, 0.78, 0.55]],
  ["Sandstone", [0.8, 0.66, 0.45]],
  ["Snow", [0.94, 0.95, 0.97]],
  ["Water", [0.2, 0.45, 0.72]],
  ["Wood", [0.45, 0.3, 0.17]],
  ["Leaves", [0.2, 0.42, 0.2]],
  ["Pine needles", [0.16, 0.32, 0.22]],
  ["Cactus", [0.3, 0.55, 0.25]],
];
const M = Object.fromEntries(MATERIALS.map((m, i) => [m ? m[0] : "Air", i]));
// what a column is made of, top down: its top block, the two under it, and the rest
const LAYERS = {
  Meadow: { top: M.Grass, under: M.Dirt, deep: M.Stone },
  Desert: { top: M.Sand, under: M.Sand, deep: M.Sandstone },
  Snow: { top: M.Snow, under: M.Dirt, deep: M.Stone },
};

// ---- the seed and the noise --------------------------------------------------------------------------------------

/** a seed (any text) as a 32-bit number: FNV-1a */
function seedOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** a number in [0, 1) for these whole numbers and the seed: the same every time */
function hash(seed, ...ns) {
  let h = seed ^ 0x9e3779b9;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

/** smooth value noise in [0, 1): random values on a lattice `scale` blocks apart, blended between */
function valueNoise(seed, x, y, scale) {
  const fx = x / scale;
  const fy = y / scale;
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const ease = (t) => t * t * (3 - 2 * t);
  const [tx, ty] = [ease(fx - x0), ease(fy - y0)];
  const v = (a, b) => hash(seed, x0 + a, y0 + b);
  const top = v(0, 0) + (v(1, 0) - v(0, 0)) * tx;
  const bot = v(0, 1) + (v(1, 1) - v(0, 1)) * tx;
  return top + (bot - top) * ty;
}

/** four octaves of noise, each half the size and half the weight of the last: in [0, 1) */
function fractal(seed, x, y, scale) {
  let sum = 0;
  let weight = 0;
  for (let o = 0, w = 1, s = scale; o < 4; o++, w /= 2, s /= 2) {
    sum += w * valueNoise(seed + o * 101, x, y, Math.max(s, 1));
    weight += w;
  }
  return sum / weight;
}

// ---- the world ---------------------------------------------------------------------------------------------------

/**
 * The world as voxels: { n (cells a side), height (the voxel stack's height), at(i, j, k) (a material index or 0),
 * ground (each cell's height in blocks), sea (the sea level in blocks, 0 for none), trees, spawn }.
 */
function makeWorld(o) {
  const seed = seedOf(o.seed);
  const n = Number(o.size);
  const hills = HILLS[o.hills];
  const layers = LAYERS[o.biome];
  // the ground: noise stretched to its full range (layered noise bunches round the middle), sharpened into peaks by
  // the power, pulled down to the sea at the edge for islands
  const raw = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) raw[i + n * j] = fractal(seed, i, j, hills.scale);
  const [lo, hi] = [Math.min(...raw), Math.max(...raw)];
  const ground = new Int32Array(n * n);
  const c = (n - 1) / 2;
  for (let x = 0; x < n * n; x++) {
    let v = ((raw[x] - lo) / (hi - lo || 1)) ** hills.power;
    if (o.water === "Islands") v *= Math.max(0, 1 - (Math.hypot((x % n) - c, Math.floor(x / n) - c) / (n / 2)) ** 2);
    ground[x] = hills.base + Math.round(v * hills.amp);
  }
  // the sea level: the one that puts nearest the share of the ground asked for under water (a cell below it is wet;
  // one at it is the beach)
  const share = WATER[o.water];
  const levels = [...new Set(ground)].map((h) => h + 1);
  const wetShare = (level) => ground.filter((h) => h < level).length / ground.length;
  const sea = share > 0 ? levels.reduce((a, b) => (Math.abs(wetShare(b) - share) < Math.abs(wetShare(a) - share) ? b : a)) : 0;
  const peak = Math.max(...ground);
  const height = peak + 10; // room for a tree on the peak
  const vox = new Uint8Array(n * n * height);
  const idx = (i, j, k) => i + n * (j + n * k);
  const inside = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < n && j < n && k < height;
  const at = (i, j, k) => (inside(i, j, k) ? vox[idx(i, j, k)] : 0);
  const put = (i, j, k, m) => {
    if (inside(i, j, k) && !vox[idx(i, j, k)]) vox[idx(i, j, k)] = m;
  };
  const wet = (i, j) => ground[i + n * j] < sea;
  const shore = (i, j) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => i + a >= 0 && j + b >= 0 && i + a < n && j + b < n && wet(i + a, j + b));
  const snowLine = sea + SNOW_LINE * (peak - sea);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h = ground[i + n * j];
      let top = layers.top;
      if (wet(i, j) || (ground[i + n * j] <= sea + 1 && shore(i, j))) top = o.biome === "Snow" ? M.Stone : M.Sand;
      else if (o.biome === "Meadow" && o.hills === "Mountains" && h > snowLine) top = M.Snow;
      for (let k = 0; k < h; k++) put(i, j, k, k === h - 1 ? top : k >= h - 3 ? layers.under : layers.deep);
      for (let k = h; k < sea; k++) put(i, j, k, M.Water);
    }
  }
  // trees: on dry land off the beach, a few blocks apart, each its own throw of the seed
  const trees = [];
  const chance = TREES[o.trees];
  for (let j = 1; j < n - 1 && chance > 0; j++) {
    for (let i = 1; i < n - 1; i++) {
      if (wet(i, j) || shore(i, j) || hash(seed, i, j, 7) >= chance) continue;
      if (trees.some(([a, b]) => Math.max(Math.abs(a - i), Math.abs(b - j)) < TREE_GAP)) continue;
      const h = ground[i + n * j];
      if (vox[idx(i, j, h - 1)] === M.Snow && o.biome === "Meadow") continue;
      const r = hash(seed, i, j, 11);
      if (o.biome === "Desert") {
        for (let k = 0; k < 2 + Math.floor(r * 3); k++) put(i, j, h + k, M.Cactus);
      } else if (o.biome === "Snow") {
        const t = 4 + Math.floor(r * 3);
        for (let k = 0; k < t; k++) put(i, j, h + k, M.Wood);
        // a pine: a cone of square and cross-shaped layers up the trunk
        const top = h + t;
        const square = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
        const cross = [[0, -1], [-1, 0], [1, 0], [0, 1]];
        [square, cross, square, cross].forEach((ring, l) => ring.forEach(([a, b]) => put(i + a, j + b, top - 4 + l, M["Pine needles"])));
        put(i, j, top, M["Pine needles"]);
      } else {
        const t = 3 + Math.floor(r * 3);
        for (let k = 0; k < t; k++) put(i, j, h + k, M.Wood);
        // an oak: a clump round and over the top of the trunk
        const top = h + t;
        for (let a = -1; a <= 1; a++) {
          for (let b = -1; b <= 1; b++) {
            put(i + a, j + b, top - 1, M.Leaves);
            put(i + a, j + b, top, M.Leaves);
          }
        }
        put(i, j, top + 1, M.Leaves);
      }
      trees.push([i, j]);
    }
  }
  // the spawn: the dry cell nearest the middle with nothing on it, facing the highest ground
  let spawn = null;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h = ground[i + n * j];
      if (wet(i, j) || at(i, j, h) || at(i, j, h + 1)) continue;
      const d = Math.hypot(i - c, j - c);
      if (!spawn || d < spawn.d) spawn = { i, j, k: h, d };
    }
  }
  if (spawn) {
    let best = 0;
    ground.forEach((h, x) => (h > ground[best] ? (best = x) : 0));
    const [pi, pj] = [best % n, Math.floor(best / n)];
    spawn.yaw = pi === spawn.i && pj === spawn.j ? 90 : Math.round((Math.atan2(pj - spawn.j, pi - spawn.i) * 180) / Math.PI);
  }
  return { n, height, at, ground, sea, trees, spawn };
}

// the faces of a voxel that can show, each [neighbour step, the corners (outward, counter-clockwise) of a unit cube]
const SIDES = [
  [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]],
  [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];

/** the faces touching air, as quads by material index: { [m]: quads }, and how many in all. The floor isn't drawn. */
function facesOf(w) {
  const out = {};
  let count = 0;
  const off = -w.n / 2;
  for (let k = 0; k < w.height; k++) {
    for (let j = 0; j < w.n; j++) {
      for (let i = 0; i < w.n; i++) {
        const m = w.at(i, j, k);
        if (!m) continue;
        for (const [[a, b, c], corners] of SIDES) {
          if (k + c < 0 || w.at(i + a, j + b, k + c)) continue;
          (out[m] = out[m] || []).push(corners.map(([x, y, z]) => [off + i + x, off + j + y, k + z]));
          count++;
        }
      }
    }
  }
  return { byMaterial: out, count };
}

// ---- building --------------------------------------------------------------------------------------------------

async function build(ctx, o) {
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  const w = makeWorld(o);
  const faces = facesOf(w);
  if (faces.count > MAX_FACES) return { error: `That world has ${faces.count} faces to draw; the most is ${MAX_FACES}. Make it smaller or less hilly.` };
  const top = await run({ cmd: "begin_group", name: `Block world (seed ${o.seed})` });
  try {
    for (const m of Object.keys(faces.byMaterial).map(Number).sort((a, b) => a - b)) {
      const [name, color] = MATERIALS[m];
      const g = await run({ cmd: "begin_group", name });
      const quads = faces.byMaterial[m];
      for (let at = 0; at < quads.length; at += BATCH) await run({ cmd: "polygons", items: quads.slice(at, at + BATCH), exact: true });
      await run({ cmd: "end_group" });
      await run({ cmd: "material", name, color, roughness: 1, metalness: 0 });
      await run({ cmd: "paint", ids: [g.group], material: name });
    }
  } finally {
    await run({ cmd: "end_group" });
  }
  if (o.spawn && w.spawn) {
    // Play mode starts at the one spawn point: an earlier one goes
    const info = await ctx.run({ cmd: "info" });
    const old = ((info && info.ok && info.groups) || []).filter((x) => /^\s*spawn\s*point\b/i.test(x.name || "")).map((x) => x.id);
    if (old.length) await run({ cmd: "delete", ids: old });
    const [x, y, z] = [w.spawn.i - w.n / 2 + 0.1, w.spawn.j - w.n / 2 + 0.1, w.spawn.k];
    await run({ cmd: "begin_group", name: `Spawn point ${w.spawn.yaw}` });
    await run({ cmd: "polygons", exact: true, items: SIDES.map(([, cs]) => cs.map(([a, b, c]) => [x + a * 0.8, y + b * 0.8, z + c * 0.03])) });
    await run({ cmd: "end_group" });
  }
  const land = Array.from(w.ground).filter((h) => h >= w.sea).length;
  return { group: top.group, faces: faces.count, trees: w.trees.length, sea: w.sea, land, spawn: !!(o.spawn && w.spawn) };
}

function said(o, r) {
  const [one, many] = o.biome === "Desert" ? ["cactus", "cacti"] : ["tree", "trees"];
  const n = Number(o.size);
  const parts = [`${r.land} of its ${n * n} columns dry land`, `${r.trees} ${r.trees === 1 ? one : many}`];
  if (r.sea) parts.push(`water up to ${r.sea} m`);
  return `Built a ${n} × ${n} ${o.biome.toLowerCase()} block world (seed ${o.seed}): ${parts.join(", ")}.${r.spawn ? " With Play mode installed, press Play to walk it." : ""}`;
}

function fields(o) {
  return [
    { id: "seed", label: "Seed", type: "text", value: o.seed, hint: "The same seed and settings build the same world" },
    { id: "size", label: "Size (blocks a side)", type: "choice", options: SIZES, value: o.size },
    { id: "biome", label: "Biome", type: "choice", options: BIOMES, value: o.biome },
    { id: "hills", label: "Hills", type: "choice", options: Object.keys(HILLS), value: o.hills },
    { id: "water", label: "Water", type: "choice", options: Object.keys(WATER), value: o.water },
    { id: "trees", label: "Trees", type: "choice", options: Object.keys(TREES), value: o.trees },
    { id: "spawn", label: "A spawn point for Play mode", type: "check", value: o.spawn },
  ];
}

/** the form's answers, each checked against its list */
function settingsFrom(a) {
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  return {
    seed: String(a.seed ?? "").trim().slice(0, 40) || SAMPLE.seed,
    size: pick(String(a.size), SIZES, SAMPLE.size),
    biome: pick(a.biome, BIOMES, SAMPLE.biome),
    hills: pick(a.hills, Object.keys(HILLS), SAMPLE.hills),
    water: pick(a.water, Object.keys(WATER), SAMPLE.water),
    trees: pick(a.trees, Object.keys(TREES), SAMPLE.trees),
    spawn: !!a.spawn,
  };
}

async function buildAndSay(ctx, o) {
  try {
    ctx.progress("Building the world…");
    const r = await build(ctx, o);
    if (r.error) return ctx.toast(r.error);
    ctx.select({ groups: [r.group] });
    ctx.toast(said(o, r));
  } catch (e) {
    ctx.toast("Couldn't build the world: " + e.message);
  }
}

// ---- commands ----------------------------------------------------------------------------------------------------

sketchcraft.command("block-world", async (ctx) => {
  // a new seed each time the form opens: keep it (or type one) to build the same world again
  const fresh = { ...SAMPLE, seed: String(1000 + Math.floor(Math.random() * 9000)) };
  const a = await ctx.ask({
    title: "Block world",
    text: "A world of 1 m blocks: grass, sand or snow over dirt and stone, water, and trees. Each material is its own group.",
    ok: "Build",
    fields: fields(fresh),
  });
  if (!a) return;
  await buildAndSay(ctx, settingsFrom(a));
});

sketchcraft.command("block-world-sample", (ctx) => buildAndSay(ctx, SAMPLE));
