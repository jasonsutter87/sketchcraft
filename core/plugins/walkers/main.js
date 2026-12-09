// Walkers (#593): people (or anything) walking a path, with animation keys.
//
// "Walkers: walk a path…" takes the picked walkers (groups or components) and the picked path (a chain of edges, open
// or closed, flat or not) and keys each walker along it: its feet on the path at an even walking speed, turned to face
// the way it goes, easing round each corner. A closed path loops, the walkers spaced round it; an open one ends with
// them walking back (a loop too) or stopping, the walkers setting off one after another. Keys already on a walker's
// move and spin are replaced. Then Play on the time bar shows them, and Render… › Render video… makes the .mp4.
//
// "Walkers: sample" builds a plaza with a loop path and three figures walking it.

const MAX_POINTS = 4000;
const MAX_WALKERS = 50;
const TURN = 0.3; // seconds either side of a corner to turn in
const CORNER = 1; // degrees: a smaller change of heading isn't a corner
const NUDGE = 0.01; // a walker doesn't start on a corner: this far past it
const FPS = 24;
// the way a walker faces now, as a heading (degrees from +X toward +Y)
const FACING = { "Front (−Y)": -90, "Back (+Y)": 90, "Right (+X)": 0, "Left (−X)": 180 };
const WALK_BACK = "Walk back the way they came";
const STOP = "Stop";
const SAMPLE = { speed: 1.4, gap: 4, facing: "Right (+X)", end: WALK_BACK };

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") {
    const i = Math.round((m / 0.0254) * 8) / 8;
    return `${Math.floor(i / 12)}' ${+(i % 12).toFixed(3)}"`;
  }
  return units === "m" ? `${+m.toFixed(3)} m` : `${Math.round(m * 1000)} mm`;
};
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const deg = (r) => (r * 180) / Math.PI;

// ---- the path ----------------------------------------------------------------------------------------------------

/** a path's points (closed: the last joins the first), with each point's distance along it, and its length */
function measure(points, closed) {
  const pts = closed ? [...points, points[0]] : points;
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + dist(pts[i - 1], pts[i]));
  return { pts, at, length: at[at.length - 1] };
}

/** the same closed path, starting `d` along it (never on a corner): its points from there round and back to there */
function startingAt(path, d) {
  const L = path.length;
  let s = ((d % L) + L) % L;
  if (path.at.some((a) => Math.abs(a - s) < NUDGE / 2)) s = (s + NUDGE) % L;
  const i = path.at.findIndex((a, k) => k > 0 && a > s) - 1;
  const p = lerp(path.pts[i], path.pts[i + 1], (s - path.at[i]) / (path.at[i + 1] - path.at[i]));
  const ring = path.pts.slice(0, -1);
  const rest = [...ring.slice(i + 1), ...ring.slice(0, i + 1)];
  return measure([p, ...rest], true);
}

/**
 * The keys for a walk along `path` (measured) at `speed`, from time `t0`: [{ t, p }] for its feet, and [{ t, h }] for
 * its heading (degrees, unwound so it never jumps a turn), turning round each corner over 2 × TURN (less on a short
 * leg). The heading at the end of a loop is the start's plus whole turns, so the loop joins up.
 */
function walk(path, speed, t0 = 0) {
  const { pts, at } = path;
  const moves = pts.map((p, i) => ({ t: t0 + at[i] / speed, p }));
  const heads = [];
  for (let i = 0; i + 1 < pts.length; i++) heads.push(deg(Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])));
  // unwound: each heading within half a turn of the one before
  for (let i = 1; i < heads.length; i++) heads[i] -= 360 * Math.round((heads[i] - heads[i - 1]) / 360);
  const spins = [{ t: moves[0].t, h: heads[0] }];
  for (let i = 1; i < heads.length; i++) {
    if (Math.abs(heads[i] - heads[i - 1]) < CORNER) continue;
    const tau = Math.min(TURN, (moves[i].t - moves[i - 1].t) / 2, (moves[i + 1].t - moves[i].t) / 2);
    spins.push({ t: moves[i].t - tau, h: heads[i - 1] }, { t: moves[i].t + tau, h: heads[i] });
  }
  spins.push({ t: moves[moves.length - 1].t, h: heads[heads.length - 1] });
  return { moves, spins, end: moves[moves.length - 1].t };
}

// ---- keying ------------------------------------------------------------------------------------------------------

/** where a walker stands now (its feet: a group's middle at its lowest point, a component's origin) */
async function feetOf(ctx, id, isGroup) {
  await ctx.run({ cmd: "anim_clear", ids: [id], channels: ["px", "py", "pz", "rz"] });
  // a key puts it on the timeline; its pose then says what it turns about
  await ctx.run({ cmd: "anim_key", ids: [id], time: 0, channels: ["px"], values: { px: 0 } });
  const pose = (((await ctx.run({ cmd: "anim_eval", time: 0 })) || {}).poses || []).find((p) => p.id === id);
  // and goes again: a walker that sets off later holds its first key until then, not this one
  await ctx.run({ cmd: "anim_clear", ids: [id], channels: ["px"] });
  if (!pose) throw new Error("the walker can't be animated");
  if (!isGroup) return pose.pivot;
  const g = (((await ctx.run({ cmd: "check" })) || {}).groups || []).find((x) => x.id === id);
  return [pose.pivot[0], pose.pivot[1], g ? g.min[2] : pose.pivot[2]];
}

/** key one walker: its feet from `feet` onto the walk, facing the way it goes (it faces `facing` degrees now) */
async function keyWalker(ctx, id, feet, w, facing) {
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  for (const m of w.moves) {
    const values = { px: m.p[0] - feet[0], py: m.p[1] - feet[1], pz: m.p[2] - feet[2] };
    await run({ cmd: "anim_key", ids: [id], time: m.t, channels: ["px", "py", "pz"], values, interp: "linear", ease: "none" });
  }
  for (const s of w.spins) await run({ cmd: "anim_key", ids: [id], time: s.t, channels: ["rz"], values: { rz: s.h - facing }, interp: "linear", ease: "in_out" });
}

/** walk them all: { length, closed, cycle (seconds, a loop's), end (seconds, the last one's stop) } */
async function walkAll(ctx, walkers, raw, o) {
  const closed = raw.closed;
  const there = measure(raw.points, closed);
  // walking back: out and back again is a loop
  const loop = closed || o.end === WALK_BACK;
  const path = loop && !closed ? measure([...raw.points, ...raw.points.slice(1, -1).reverse()], true) : there;
  const facing = FACING[o.facing] ?? 0;
  let end = 0;
  for (const [k, { id, isGroup }] of walkers.entries()) {
    const feet = await feetOf(ctx, id, isGroup);
    // spaced round a loop; one after another on an open path
    const w = loop ? walk(startingAt(path, k * o.gap), o.speed) : walk(there, o.speed, (k * o.gap) / o.speed);
    await keyWalker(ctx, id, feet, w, facing);
    end = Math.max(end, w.end);
  }
  const cycle = loop ? path.length / o.speed : null;
  // a loop's last frame is its first again: stop one short so a looped video doesn't stutter
  await ctx.run({ cmd: "anim_range", fps: FPS, start: 0, end: loop ? cycle - 1 / FPS : end });
  return { length: there.length, closed, loop, cycle, end };
}

function said(n, r, o, fmt) {
  const who = n === 1 ? "1 walker walks" : `${n} walkers walk`;
  const what = `the ${fmt(r.length)} ${r.closed ? "loop" : "path"} at ${o.speed} m/s`;
  const how = r.loop ? `round in ${+r.cycle.toFixed(1)} s, looping${n > 1 ? `, ${fmt(o.gap)} apart` : ""}` : `to its end by ${+r.end.toFixed(1)} s${n > 1 ? `, setting off ${+(o.gap / o.speed).toFixed(1)} s apart` : ""}`;
  return `${who} ${what}: ${how}. Play on the time bar shows them; Render… › Render video… makes the .mp4.`;
}

// ---- commands ----------------------------------------------------------------------------------------------------

sketchcraft.command("walkers-walk", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const sel = ctx.selection || {};
  const walkers = [...(sel.groups || []).map((id) => ({ id, isGroup: true })), ...(sel.instances || []).map((id) => ({ id, isGroup: false }))];
  if (!walkers.length || !(sel.edges || []).length) return ctx.toast("Pick the walkers (groups or components) and the path's edges together, then try again.");
  if (walkers.length > MAX_WALKERS) return ctx.toast(`That's ${walkers.length} walkers; the most at once is ${MAX_WALKERS}.`);
  const raw = await ctx.run({ cmd: "path_points", path: sel.edges });
  if (!raw || raw.ok === false || !(raw.points || []).length) return ctx.toast("Those edges aren't one path: pick a single chain of connected edges.");
  if (raw.points.length > MAX_POINTS) return ctx.toast(`That path has ${raw.points.length} points; the most is ${MAX_POINTS}. Draw it with fewer segments.`);
  const length = measure(raw.points, raw.closed).length;
  if (length < 0.5) return ctx.toast("That path is too short to walk.");
  const a = await ctx.ask({
    title: "Walkers: walk a path",
    text: `${walkers.length === 1 ? "The walker walks" : `The ${walkers.length} walkers walk`} the ${fmt(length)} ${raw.closed ? "loop" : "path"}, facing the way they go. Their feet follow it, up slopes and stairs too.`,
    ok: "Walk",
    fields: [
      { id: "speed", label: "Speed (m/s)", type: "number", value: SAMPLE.speed, min: 0.1, max: 30, hint: "1.4 is a stroll, 3 a jog" },
      { id: "facing", label: "They face now", type: "choice", options: Object.keys(FACING), value: Object.keys(FACING)[0] },
      { id: "gap", label: walkers.length > 1 ? "Space between them" : "Space between them (with more than one)", type: "length", value: SAMPLE.gap, min: 0, max: 1000 },
      ...(raw.closed ? [] : [{ id: "end", label: "At the end", type: "choice", options: [WALK_BACK, STOP], value: WALK_BACK }]),
    ],
  });
  if (!a) return;
  const o = { speed: Math.min(30, Math.max(0.1, Number(a.speed) || SAMPLE.speed)), facing: FACING[a.facing] != null ? a.facing : Object.keys(FACING)[0], gap: Math.max(0, Number(a.gap) || 0), end: a.end === STOP ? STOP : WALK_BACK };
  try {
    ctx.progress("Keying the walk…");
    const r = await walkAll(ctx, walkers, raw, o);
    ctx.toast(said(walkers.length, r, o, fmt));
  } catch (e) {
    ctx.toast("Couldn't key the walk: " + e.message);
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

sketchcraft.command("walkers-sample", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  const paint = async (ids, name, color) => {
    await run({ cmd: "material", name, color, roughness: 0.9, metalness: 0 });
    await run({ cmd: "paint", ids, material: name });
  };
  try {
    const plaza = await run({ cmd: "begin_group", name: "Plaza" });
    await run({ cmd: "polygons", exact: true, items: [[[-9, -7, 0], [9, -7, 0], [9, 7, 0], [-9, 7, 0]]] });
    await run({ cmd: "end_group" });
    await paint([plaza.group], "Paving", [0.6, 0.55, 0.47]);
    // the path: a loop with rounded corners, a hair above the paving
    const pts = [];
    const corner = (cx, cy, a0) => {
      for (let i = 0; i <= 4; i++) pts.push([cx + 2 * Math.cos(a0 + (i * Math.PI) / 8), cy + 2 * Math.sin(a0 + (i * Math.PI) / 8), 0.005]);
    };
    corner(5, -3, -Math.PI / 2);
    corner(5, 3, 0);
    corner(-5, 3, Math.PI / 2);
    corner(-5, -3, Math.PI);
    const path = await run({ cmd: "begin_group", name: "Path" });
    const line = await run({ cmd: "line", points: [...pts, pts[0]] });
    await run({ cmd: "end_group" });
    await paint([path.group], "Path sand", [0.86, 0.78, 0.6]);
    // three figures facing +X: a body and a head, each a different colour
    const people = [];
    for (const [k, [name, color]] of [["Walker red", [0.72, 0.22, 0.2]], ["Walker blue", [0.22, 0.38, 0.66]], ["Walker green", [0.28, 0.55, 0.3]]].entries()) {
      const x = -6 + 3 * k;
      const g = await run({ cmd: "begin_group", name: `Walker ${k + 1}` });
      await run({ cmd: "polygons", exact: true, items: [...box([x - 0.2, 10 - 0.15, 0], [x + 0.2, 10 + 0.15, 1.45]), ...box([x - 0.12, 10 - 0.12, 1.5], [x + 0.12, 10 + 0.12, 1.75])] });
      await run({ cmd: "end_group" });
      await paint([g.group], name, color);
      people.push({ id: g.group, isGroup: true });
    }
    const raw = await run({ cmd: "path_points", path: line.edges });
    const r = await walkAll(ctx, people, raw, SAMPLE);
    await run({ cmd: "anim_show", time: 0 });
    ctx.toast(said(people.length, r, SAMPLE, fmt));
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});
