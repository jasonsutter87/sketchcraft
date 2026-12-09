// Play mode (#413): game pieces for walking a model. Pressing Play takes over the view, which a plugin can't do: the
// app does that when it sees this plugin's "play" command. What is here only makes the pieces, as ordinary groups
// the app finds by name, so they save with the model and need nothing from the plugin to stay:
//
//   a group named "Spawn point" (or "Spawn point 90": the way it faces, degrees from red toward green)
//   a group named "Trigger: <message>"
//   a group named "Collectible: <what>"  picked up by walking into it; a count and a timer show (0.3.18)
//   a group named "Checkpoint"           where R (back) brings you once you've walked into it (0.3.18)
//   a group named "Finish"               stops the timer (0.3.18); without one, the last collectible does
//
// A spawn point is a small pad; a trigger, a checkpoint and the finish are boxes. None of those is drawn or solid
// while Play runs (a checkpoint's flag and the finish's arch are ordinary groups beside them, so they show). A
// collectible is a gold gem, drawn until it's picked up, never solid.

/** where a picked face is (its middle), else null */
async function pickedFace(ctx) {
  const ids = (ctx.selection && ctx.selection.faces) || [];
  if (!ids.length) return null;
  const r = await ctx.run({ cmd: "faces" });
  if (!r.ok) return null;
  const f = r.faces.find((x) => x.id === ids[0]);
  return f ? f.center : null;
}

/** a flat-bottomed box from (x0, y0, z0) to (x1, y1, z1), as one group with this name */
async function box(ctx, name, [x0, y0, z0], [x1, y1, z1]) {
  const g = await ctx.run({ cmd: "begin_group", name });
  if (!g.ok) return g;
  const f = await ctx.run({ cmd: "polygon", points: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]] });
  if (f.ok) await ctx.run({ cmd: "pushpull", face: f.face, distance: z1 - z0 });
  await ctx.run({ cmd: "end_group" });
  return f.ok ? g : f;
}

const cleanMessage = (s) => String(s || "").trim().replace(/\s+/g, " ").slice(0, 200);

/** run an engine command; a refusal becomes an error */
const must = (ctx) => async (cmd) => {
  const r = await ctx.run(cmd);
  if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
  return r;
};

const GOLD = { name: "Collectible gold", color: [0.95, 0.74, 0.18], roughness: 0.3, metalness: 0.8 };
const FLAG = { name: "Checkpoint red", color: [0.86, 0.24, 0.2], roughness: 0.8, metalness: 0 };
const POST = { name: "Finish post grey", color: [0.35, 0.36, 0.4], roughness: 0.7, metalness: 0.2 };
const BANNER = { name: "Finish banner white", color: [0.96, 0.96, 0.94], roughness: 0.9, metalness: 0 };
/** a gem: half its width, and how high its middle floats over the floor (m) */
const GEM = 0.25;
const GEM_LIFT = 1;
/** a checkpoint flag's pole and cloth, and a finish arch's posts and banner (m) */
const POLE = { w: 0.08, h: 2.4 };
const CLOTH = { w: 0.7, t: 0.03, h: 0.45 };
const ARCH = { w: 0.2, h: 3, banner: 0.5 };
const FINISH = /^\s*finish(?:\s*line)?\s*$/i;
const BOX_FIELDS = (at, size) => [
  { id: "w", section: "Size", label: "Width (red)", type: "length", value: size[0], min: 0.1, max: 1000 },
  { id: "d", label: "Depth (green)", type: "length", value: size[1], min: 0.1, max: 1000 },
  { id: "h", label: "Height (blue)", type: "length", value: size[2], min: 0.1, max: 1000 },
  ...AT_FIELDS("Middle of its floor", at),
];
const AT_FIELDS = (section, at) => [
  { id: "x", section, label: "Along red", type: "length", value: at[0], min: -100000, max: 100000 },
  { id: "y", label: "Along green", type: "length", value: at[1], min: -100000, max: 100000 },
  { id: "z", label: "Along blue", type: "length", value: at[2], min: -100000, max: 100000 },
];

/** an upright gem round (x, y, z): 8 triangles, anticlockwise seen from outside */
function gemFaces([x, y, z], r) {
  const h = r * 1.4;
  const top = [x, y, z + h];
  const bottom = [x, y, z - h];
  const ring = [[x + r, y, z], [x, y + r, z], [x - r, y, z], [x, y - r, z]];
  const out = [];
  for (let k = 0; k < 4; k++) {
    const [a, b] = [ring[k], ring[(k + 1) % 4]];
    out.push([a, b, top], [b, a, bottom]);
  }
  return out;
}

/** a group of these boxes' outside faces ([x0, y0, z0, x1, y1, z1] each), painted; its id */
async function solid(run, name, boxes, paint) {
  const g = await run({ cmd: "begin_group", name });
  await run({ cmd: "polygons", items: shellOf(boxes), exact: true });
  await run({ cmd: "end_group" });
  await run({ cmd: "material", name: paint.name, color: paint.color, roughness: paint.roughness, metalness: paint.metalness });
  await run({ cmd: "paint", ids: [g.group], material: paint.name });
  return g.group;
}

/** gold gems floating over these floor points, each a collectible named for `what` */
async function gems(run, what, points) {
  const ids = [];
  for (const [x, y, z] of points) {
    const g = await run({ cmd: "begin_group", name: `Collectible: ${what}` });
    await run({ cmd: "polygons", items: gemFaces([x, y, z + GEM_LIFT], GEM), exact: true });
    await run({ cmd: "end_group" });
    ids.push(g.group);
  }
  await run({ cmd: "material", name: GOLD.name, color: GOLD.color, roughness: GOLD.roughness, metalness: GOLD.metalness });
  await run({ cmd: "paint", ids, material: GOLD.name });
}

/** a box volume with this name (a checkpoint or the finish), from its floor's corner and its size */
async function volume(run, name, [x, y, z], [w, d, h]) {
  await run({ cmd: "begin_group", name });
  await run({ cmd: "polygons", items: shellOf([[x, y, z, x + w, y + d, z + h]]), exact: true });
  await run({ cmd: "end_group" });
}

/** a checkpoint: the volume, and a red flag at its back-left corner so you can see it */
async function checkpoint(run, from, size) {
  await volume(run, "Checkpoint", from, size);
  const [x, y, z] = [from[0], from[1] + size[1] - POLE.w, from[2]];
  await solid(run, "Checkpoint flag", [
    [x, y, z, x + POLE.w, y + POLE.w, z + POLE.h],
    [x + POLE.w, y, z + POLE.h - CLOTH.h, x + POLE.w + CLOTH.w, y + CLOTH.t, z + POLE.h],
  ], FLAG);
}

/** the finish: the volume (an earlier one goes: there is one finish), and an arch over it along red */
async function finish(ctx, run, from, size) {
  const info = await ctx.run({ cmd: "info" });
  const old = ((info && info.ok && info.groups) || []).filter((x) => FINISH.test(x.name || "")).map((x) => x.id);
  if (old.length) await run({ cmd: "delete", ids: old });
  await volume(run, "Finish", from, size);
  // the arch spans the box's longer side, so you walk through it the short way; worked out along red, then turned
  const across = size[0] >= size[1] ? 0 : 1;
  const [a0, a1] = [from[across], from[across] + size[across]];
  const m = from[1 - across] + size[1 - across] / 2;
  const z = from[2];
  const [t, b] = [ARCH.w / 2, ARCH.w / 4];
  const turn = ([p0, q0, z0, p1, q1, z1]) => (across === 0 ? [p0, q0, z0, p1, q1, z1] : [q0, p0, z0, q1, p1, z1]);
  await solid(run, "Finish posts", [
    turn([a0 - ARCH.w, m - t, z, a0, m + t, z + ARCH.h]),
    turn([a1, m - t, z, a1 + ARCH.w, m + t, z + ARCH.h]),
  ], POST);
  await solid(run, "Finish banner", [turn([a0, m - b, z + ARCH.h - ARCH.banner, a1, m + b, z + ARCH.h])], BANNER);
}

sketchcraft.command("play", async (ctx) => {
  // the app starts Play itself; this runs only where there is no window to walk in
  ctx.toast("Play needs the SketchCraft window: pick Play from the Plugins menu there.");
});

sketchcraft.command("place-spawn", async (ctx) => {
  const at = (await pickedFace(ctx)) || [0, 0, 0];
  const a = await ctx.ask({
    title: "Spawn point",
    text: "Play starts you here, standing on this spot. Pick a face first to use its middle.",
    ok: "Place",
    fields: [
      { id: "x", section: "Where (the feet)", label: "Along red", type: "length", value: at[0], min: -100000, max: 100000 },
      { id: "y", label: "Along green", type: "length", value: at[1], min: -100000, max: 100000 },
      { id: "z", label: "Along blue", type: "length", value: at[2], min: -100000, max: 100000 },
      { id: "yaw", section: "Facing", label: "Degrees from red toward green", type: "number", value: 0 },
    ],
  });
  if (!a) return;
  // one spawn point: the old one goes
  const info = await ctx.run({ cmd: "info" });
  const old = ((info.ok && info.groups) || []).filter((g) => /^\s*spawn\s*point\b/i.test(g.name || "")).map((g) => g.id);
  if (old.length) await ctx.run({ cmd: "delete", ids: old });
  const deg = Math.round(((((Number(a.yaw) || 0) % 360) + 540) % 360) - 180);
  const h = 0.4;
  const r = await box(ctx, `Spawn point ${deg}`, [a.x - h, a.y - h, a.z], [a.x + h, a.y + h, a.z + 0.03]);
  if (!r.ok) return ctx.toast(r.error || "Couldn't place the spawn point.");
  ctx.toast("Spawn point placed. Play starts here.");
});

sketchcraft.command("add-trigger", async (ctx) => {
  const at = (await pickedFace(ctx)) || [0, 0, 0];
  const a = await ctx.ask({
    title: "Trigger",
    text: "A box that shows a message when you walk into it in Play. It is not drawn or solid there. Pick a face first to stand it on that face.",
    ok: "Add",
    fields: [
      { id: "msg", label: "Message", type: "text", value: "Welcome" },
      { id: "w", section: "Size", label: "Width (red)", type: "length", value: 2, min: 0.1, max: 1000 },
      { id: "d", label: "Depth (green)", type: "length", value: 2, min: 0.1, max: 1000 },
      { id: "h", label: "Height (blue)", type: "length", value: 2.5, min: 0.1, max: 1000 },
      { id: "x", section: "Middle of its floor", label: "Along red", type: "length", value: at[0], min: -100000, max: 100000 },
      { id: "y", label: "Along green", type: "length", value: at[1], min: -100000, max: 100000 },
      { id: "z", label: "Along blue", type: "length", value: at[2], min: -100000, max: 100000 },
    ],
  });
  if (!a) return;
  const msg = cleanMessage(a.msg);
  if (!msg) return ctx.toast("Type the message to show.");
  const r = await box(ctx, `Trigger: ${msg}`, [a.x - a.w / 2, a.y - a.d / 2, a.z], [a.x + a.w / 2, a.y + a.d / 2, a.z + a.h]);
  if (!r.ok) return ctx.toast(r.error || "Couldn't add the trigger.");
  ctx.toast(`Trigger added: walking into it shows “${msg}”.`);
});

sketchcraft.command("make-trigger", async (ctx) => {
  const ids = (ctx.selection && ctx.selection.groups) || [];
  if (!ids.length) return ctx.toast("Pick a group first: draw a box, make it a group, then pick it.");
  const a = await ctx.ask({
    title: "Make trigger",
    text: `Turns ${ids.length === 1 ? "the picked group" : `the ${ids.length} picked groups`} into a trigger volume: walking into it in Play shows the message. It is not drawn or solid there.`,
    ok: "Make trigger",
    fields: [{ id: "msg", label: "Message", type: "text", value: "Welcome" }],
  });
  if (!a) return;
  const msg = cleanMessage(a.msg);
  if (!msg) return ctx.toast("Type the message to show.");
  for (const id of ids) await ctx.run({ cmd: "rename", id, name: `Trigger: ${msg}` });
  ctx.toast(`Made ${ids.length} ${ids.length === 1 ? "trigger" : "triggers"}.`);
});

sketchcraft.command("add-collectible", async (ctx) => {
  const at = (await pickedFace(ctx)) || [0, 0, 0];
  const a = await ctx.ask({
    title: "Collectibles",
    text: "Gold gems to pick up in Play: walking into one picks it up, and a count and a timer show. With no finish, picking up the last one ends the run. Pick a face first to float them over that spot.",
    ok: "Add",
    fields: [
      { id: "what", label: "What they are", type: "text", value: "Coin" },
      { id: "count", label: "How many, in a row", type: "number", value: 1, min: 1, max: 50 },
      { id: "gap", label: "Gap between them", type: "length", value: 1.5, min: 0.5, max: 100 },
      { id: "along", label: "The row runs along", type: "choice", options: ["Red", "Green"], value: "Red" },
      ...AT_FIELDS("The first one's floor", at),
    ],
  });
  if (!a) return;
  const what = cleanMessage(a.what).slice(0, 60) || "Coin";
  const n = Math.max(1, Math.min(50, Math.round(Number(a.count) || 1)));
  const d = a.along === "Green" ? [0, 1] : [1, 0];
  const points = Array.from({ length: n }, (_, k) => [a.x + d[0] * k * a.gap, a.y + d[1] * k * a.gap, a.z]);
  try {
    await gems(must(ctx), what, points);
  } catch (e) {
    return ctx.toast("Couldn't add them: " + e.message);
  }
  ctx.toast(`${n === 1 ? `Added a ${what.toLowerCase()}` : `Added ${n} ${what.toLowerCase()}s`}: walking into one in Play picks it up.`);
});

sketchcraft.command("add-checkpoint", async (ctx) => {
  const at = (await pickedFace(ctx)) || [0, 0, 0];
  const a = await ctx.ask({
    title: "Checkpoint",
    text: "Walking into it in Play is where R brings you back to. The box isn't drawn or solid there; a red flag shows where it is. Pick a face first to stand it on that face.",
    ok: "Add",
    fields: BOX_FIELDS(at, [2, 2, 2.5]),
  });
  if (!a) return;
  try {
    await checkpoint(must(ctx), [a.x - a.w / 2, a.y - a.d / 2, a.z], [a.w, a.d, a.h]);
  } catch (e) {
    return ctx.toast("Couldn't add the checkpoint: " + e.message);
  }
  ctx.toast("Checkpoint added: once you walk into it, R brings you back there.");
});

sketchcraft.command("add-finish", async (ctx) => {
  const at = (await pickedFace(ctx)) || [0, 0, 0];
  const a = await ctx.ask({
    title: "Finish",
    text: "Walking into it in Play stops the timer and shows your time. There's one finish: an earlier one goes. An arch over its longer side shows where it is, so make it long across your path. Pick a face first to stand it on that face.",
    ok: "Add",
    fields: BOX_FIELDS(at, [3, 1, 2.5]),
  });
  if (!a) return;
  const run = must(ctx);
  try {
    await finish(ctx, run, [a.x - a.w / 2, a.y - a.d / 2, a.z], [a.w, a.d, a.h]);
  } catch (e) {
    return ctx.toast("Couldn't add the finish: " + e.message);
  }
  ctx.toast("Finish added: walking into it in Play stops the clock.");
});

// ---------------------------------------------------------------------------------------------------------------------
// "Play mode: sample block island": a small island made of 1 m cubes to walk and jump through (press Play afterwards).
// Everything is drawn as one closed shell of faces per group (`polygons`, exact), with the faces between two cubes
// left out, so the whole island is a few thousand faces and a handful of commands. Meters, Z up. It is all arithmetic
// (no random), so it comes out the same every time.

const ISLAND = {
  /** the tower's south-west corner cell, a 6 x 6 ring of steps round a 4 x 4 core */
  tower: [2, 1],
  /** how tall the tower is above the ground, and how tall each step is (the app's STEP is 0.45) */
  towerHeight: 8,
  stepRise: 0.4,
};

/** is the cell (i, j), 1 m wide with its corner at (i, j), land? A square with its corners cut off */
function isLand(i, j) {
  if (i < -12 || i > 11 || j < -12 || j > 11) return false;
  return Math.hypot(i + 0.5, j + 0.5) <= 15.2;
}

/** the cell is on the water's edge */
const isShore = (i, j) => isLand(i, j) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !isLand(i + a, j + b));

/** how many blocks the ground stands (1 to 4) at cell (i, j): two hills on a flat island, none by the tower */
function groundHeight(i, j) {
  const [tx, ty] = ISLAND.tower;
  if (i >= tx - 2 && i < tx + 8 && j >= ty - 2 && j < ty + 8) return 1;
  const x = i + 0.5, y = j + 0.5;
  const bump = (a, cx, cy, s) => a * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s));
  const h = 1 + bump(3.4, -5.5, 3.5, 3.2) + bump(1.8, -3.5, -4.5, 2.8) + bump(1.2, 6, -6.5, 2.2);
  return Math.max(1, Math.min(4, Math.round(h)));
}

/** the sand: the water's edge is a low slab, the next ring in a full block */
function sandHeight(i, j) {
  if (!isLand(i, j)) return 0;
  if (isShore(i, j)) return ISLAND.stepRise;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isShore(i + a, j + b)) ? 1 : 0;
}

/** cut the box into cubes at most 1 m a side, from its low corner */
function cubesOf([x0, y0, z0, x1, y1, z1]) {
  const cuts = (a, b) => {
    const out = [];
    for (let v = a; v < b - 1e-9; ) {
      const n = Math.min(b, v + 1);
      out.push([v, n]);
      v = n;
    }
    return out;
  };
  const out = [];
  for (const [a, b] of cuts(x0, x1)) for (const [c, d] of cuts(y0, y1)) for (const [e, f] of cuts(z0, z1)) out.push([a, c, e, b, d, f]);
  return out;
}

/**
 * The outside faces of these boxes as quads facing outward. A face two boxes share is dropped (it is inside), and the
 * faces on the floor (z = 0) are left out: nobody sees them.
 */
function shellOf(boxes) {
  const key = (axis, at, a0, a1, b0, b1) => [axis, at, a0, a1, b0, b1].map((v) => (typeof v === "number" ? Math.round(v * 1000) : v)).join(",");
  const faces = new Map();
  for (const [x0, y0, z0, x1, y1, z1] of boxes) {
    // [axis, where on it, the two ranges on the other axes, which way is out]
    const sides = [
      [0, x0, y0, y1, z0, z1, -1], [0, x1, y0, y1, z0, z1, 1],
      [1, y0, x0, x1, z0, z1, -1], [1, y1, x0, x1, z0, z1, 1],
      [2, z0, x0, x1, y0, y1, -1], [2, z1, x0, x1, y0, y1, 1],
    ];
    for (const [axis, at, a0, a1, b0, b1, out] of sides) {
      const k = key(axis, at, a0, a1, b0, b1);
      if (faces.has(k)) faces.set(k, null);
      else faces.set(k, [axis, at, a0, a1, b0, b1, out]);
    }
  }
  const quads = [];
  for (const f of faces.values()) {
    if (!f) continue;
    const [axis, at, a0, a1, b0, b1, out] = f;
    if (axis === 2 && out < 0 && Math.abs(at) < 1e-9) continue;
    const at3 = (a, b) => (axis === 0 ? [at, a, b] : axis === 1 ? [a, at, b] : [a, b, at]);
    const q = [at3(a0, b0), at3(a1, b0), at3(a1, b1), at3(a0, b1)];
    // wound counter-clockwise seen from outside: the corners as listed face +x, -y or +z for axis 0, 1 or 2
    quads.push((axis === 1 ? -1 : 1) === out ? q : q.reverse());
  }
  return quads;
}

/** every cube of a column of cells from z0 up to z1 */
const column = (i, j, z0, z1) => cubesOf([i, j, z0, i + 1, j + 1, z1]);

/** the whole island as data: nested groups with their boxes, their material, and the markers */
function buildIsland() {
  const [tx, ty] = ISLAND.tower;
  const ground = [], sand = [], trunks = [], leaves = [], core = [], steps = [], platforms = [];
  for (let i = -12; i < 12; i++) {
    for (let j = -12; j < 12; j++) {
      if (!isLand(i, j)) continue;
      const s = sandHeight(i, j);
      if (s) sand.push(...column(i, j, 0, s));
      else ground.push(...column(i, j, 0, groundHeight(i, j)));
    }
  }
  // the tower: a stone core, and a ring of steps climbing once round it, each one 0.4 m higher than the last
  const g = groundHeight(tx, ty);
  core.push(...cubesOf([tx + 1, ty + 1, g, tx + 5, ty + 5, g + ISLAND.towerHeight]));
  const ring = [];
  for (let i = 0; i < 6; i++) ring.push([tx + i, ty]);
  for (let j = 1; j < 6; j++) ring.push([tx + 5, ty + j]);
  for (let i = 4; i >= 0; i--) ring.push([tx + i, ty + 5]);
  for (let j = 4; j >= 1; j--) ring.push([tx, ty + j]);
  ring.forEach(([i, j], k) => steps.push(...column(i, j, g, g + ISLAND.stepRise * (k + 1))));
  // trees: a trunk 3 or 4 blocks high with a clump of leaves round and over its top
  for (const [i, j, t] of [[-8, -7, 3], [7, -7, 4], [-9, 7, 3], [-1, 8, 4]]) {
    const h = groundHeight(i, j);
    trunks.push(...column(i, j, h, h + t));
    const top = h + t;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (a || b) leaves.push([i + a, j + b, top - 1, i + a + 1, j + b + 1, top]);
      leaves.push([i + a, j + b, top, i + a + 1, j + b + 1, top + 1]);
    }
    leaves.push([i, j, top + 1, i + 1, j + 1, top + 2]);
  }
  // floating platforms from the tower's top, over the island, each a jump away and a little higher than the last
  const top = g + ISLAND.towerHeight;
  const slabs = [
    [9, 3, 11, 5, top],
    [9, 6.8, 11, 8.8, top + 0.5],
    [8, 10.6, 10, 12.6, top + 1],
    [3.2, 10.6, 6.2, 13.6, top + 1.5],
  ];
  for (const [x0, y0, x1, y1, z] of slabs) platforms.push(...cubesOf([x0, y0, z - 1, x1, y1, z]));
  const last = slabs[slabs.length - 1];
  const sandTop = 1;
  return {
    groups: [
      { name: "Ground", material: "Meadow green", color: [0.42, 0.55, 0.3], boxes: ground },
      { name: "Beach", material: "Sand", color: [0.85, 0.77, 0.55], boxes: sand },
      { name: "Water", material: "Water blue", color: [0.2, 0.45, 0.72], boxes: [[-16, -16, -0.3, 16, 16, 0]] },
      { name: "Trees", children: [
        { name: "Tree trunks", material: "Wood brown", color: [0.45, 0.3, 0.17], boxes: trunks },
        { name: "Tree leaves", material: "Leaf green", color: [0.2, 0.42, 0.2], boxes: leaves },
      ] },
      { name: "Tower", children: [
        { name: "Tower core", material: "Stone grey", color: [0.5, 0.5, 0.52], boxes: core },
        { name: "Tower steps", material: "Light stone grey", color: [0.68, 0.68, 0.7], boxes: steps },
      ] },
      { name: "Platforms", material: "Pale wood", color: [0.72, 0.58, 0.38], boxes: platforms },
    ],
    // the way a spawn point faces: from red toward green, here at the tower
    spawn: { at: [0.5, -10.5, sandTop], yaw: Math.round((Math.atan2(ty + 3 - -10.5, tx + 3 - 0.5) * 180) / Math.PI) },
    triggers: [
      { message: "Welcome to Block island. The tower is ahead.", from: [-0.5, -9, groundHeight(0, -9)], size: [2, 2, 2.5] },
      { message: "You made it to the lookout!", from: [tx + 2, ty + 2, top], size: [2, 2, 2.5] },
      { message: "You crossed the sky bridge!", from: [(last[0] + last[2]) / 2 - 1, (last[1] + last[3]) / 2 - 1, last[4]], size: [2, 2, 2.5] },
    ],
    // a run: coins on the way (the beach, the tower's foot, the lookout, two platforms), a checkpoint at the lookout
    // and the finish on the last platform
    coins: [
      [0.5, -7.5, groundHeight(0, -8)],
      [tx + 0.5, ty - 1.5, g],
      [tx + 3, ty + 3, top],
      [(slabs[1][0] + slabs[1][2]) / 2, (slabs[1][1] + slabs[1][3]) / 2, slabs[1][4]],
      [(slabs[2][0] + slabs[2][2]) / 2, (slabs[2][1] + slabs[2][3]) / 2, slabs[2][4]],
    ],
    checkpoint: { from: [tx + 2, ty + 2, top], size: [2, 2, 2.5] },
    // the last platform is reached going along red, so the finish is long along green: its arch spans the path
    finish: { from: [(last[0] + last[2]) / 2 - 0.5, (last[1] + last[3]) / 2 - 1, last[4]], size: [1, 2, 2.5] },
  };
}

sketchcraft.command("sample-island", async (ctx) => {
  const run = must(ctx);
  const island = buildIsland();
  /** a group of these boxes' outside faces, painted with its material */
  const draw = async (spec) => {
    const g = await run({ cmd: "begin_group", name: spec.name });
    if (spec.children) for (const c of spec.children) await draw(c);
    if (spec.boxes) {
      const quads = shellOf(spec.boxes);
      for (let n = 0; n < quads.length; n += 1500) await run({ cmd: "polygons", items: quads.slice(n, n + 1500), exact: true });
    }
    await run({ cmd: "end_group" });
    if (spec.material) {
      await run({ cmd: "material", name: spec.material, color: spec.color, roughness: 1, metalness: 0 });
      await run({ cmd: "paint", ids: [g.group], material: spec.material });
    }
    return g.group;
  };
  /** a closed box as a group with this name (a spawn point or a trigger) */
  const marker = async (name, [x, y, z], [w, d, h]) => {
    await run({ cmd: "begin_group", name });
    await run({ cmd: "polygons", items: shellOf([[x, y, z, x + w, y + d, z + h]]), exact: true });
    await run({ cmd: "end_group" });
  };
  try {
    // an earlier spawn point goes: Play has only one
    const info = await ctx.run({ cmd: "info" });
    const old = ((info && info.ok && info.groups) || []).filter((x) => /^\s*spawn\s*point\b/i.test(x.name || "")).map((x) => x.id);
    if (old.length) await run({ cmd: "delete", ids: old });
    for (const spec of island.groups) await draw(spec);
    const s = island.spawn;
    await marker(`Spawn point ${s.yaw}`, [s.at[0] - 0.4, s.at[1] - 0.4, s.at[2]], [0.8, 0.8, 0.03]);
    for (const t of island.triggers) await marker(`Trigger: ${t.message}`, t.from, t.size);
    await gems(run, "Coin", island.coins);
    await checkpoint(run, island.checkpoint.from, island.checkpoint.size);
    await finish(ctx, run, island.finish.from, island.finish.size);
  } catch (e) {
    return ctx.toast("Couldn't make the island: " + e.message);
  }
  ctx.toast(`Block island is ready. Press Play: you start on the beach, facing the tower. Pick up the ${island.coins.length} coins and reach the last platform against the clock.`);
});
