// Turntable (#593): spin the picked model round once (or more) on a loop, ready to render as a video.
//
// "Turntable…" keys a full turn on the picked group or component: its spin (rz) from 0° at the start to 360° at the
// end, at an even speed, about its own middle. Several picked are grouped first, so they turn together. The animation's
// range ends a frame before the last key, so the video loops with no repeated frame. Then Play on the time bar shows
// it, and Render… › Render video… makes the .mp4. Keys already on its spin are replaced; its other keys stay.
//
// "Turntable: sample" builds a little house on a plinth and sets it turning.

const FPS = ["24", "30", "60"];
const DIRECTIONS = ["Anticlockwise", "Clockwise"];
const MAX_SECONDS = 600;
const MAX_TURNS = 20;
const SAMPLE = { seconds: 8, turns: 1, direction: "Anticlockwise", fps: "24" };

/** spin `id` per `o`: { frames } */
async function spin(ctx, id, o) {
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  const fps = Number(o.fps);
  const end = o.seconds * o.turns;
  const sign = o.direction === "Clockwise" ? -1 : 1;
  await run({ cmd: "anim_clear", ids: [id], channels: ["rz"] });
  await run({ cmd: "anim_key", ids: [id], time: 0, channels: ["rz"], values: { rz: 0 }, interp: "linear", ease: "none" });
  await run({ cmd: "anim_key", ids: [id], time: end, channels: ["rz"], values: { rz: sign * 360 * o.turns }, interp: "linear", ease: "none" });
  // the last frame is the first again: stop one short, so a looped video doesn't stutter
  await run({ cmd: "anim_range", fps, start: 0, end: end - 1 / fps });
  return { frames: Math.round(end * fps) };
}

const say = (name, o, r) =>
  `${name} turns ${o.turns === 1 ? "once" : `${o.turns} times`} in ${o.seconds * o.turns} s, ${o.direction.toLowerCase()}: ${r.frames} frames at ${o.fps} fps, looping. Play on the time bar shows it; Render… › Render video… makes the .mp4.`;

/** the form's answers, checked */
function settingsFrom(a) {
  const n = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
  return {
    seconds: n(a.seconds, 1, MAX_SECONDS, SAMPLE.seconds),
    turns: Math.round(n(a.turns, 1, MAX_TURNS, SAMPLE.turns)),
    direction: DIRECTIONS.includes(a.direction) ? a.direction : SAMPLE.direction,
    fps: FPS.includes(String(a.fps)) ? String(a.fps) : SAMPLE.fps,
  };
}

sketchcraft.command("turntable", async (ctx) => {
  const sel = ctx.selection || {};
  const picked = [...(sel.groups || []), ...(sel.instances || [])];
  if (!picked.length) return ctx.toast("Pick what to turn: a group or a component (or several, to turn together).");
  const info = await ctx.run({ cmd: "info" });
  const names = new Map([...((info && info.groups) || []), ...((info && info.instances) || [])].map((x) => [x.id, x.name]));
  const what = picked.length === 1 ? `“${names.get(picked[0]) || "the pick"}”` : `the ${picked.length} picked, grouped as “Turntable”`;
  const a = await ctx.ask({
    title: "Turntable",
    text: `Spin ${what} round its middle, at an even speed, on a loop. The camera stays where it is: set the view first.`,
    ok: "Spin",
    fields: [
      { id: "seconds", label: "Seconds a turn", type: "number", value: SAMPLE.seconds, min: 1, max: MAX_SECONDS },
      { id: "turns", label: "Turns", type: "number", value: SAMPLE.turns, min: 1, max: MAX_TURNS },
      { id: "direction", label: "Direction (seen from above)", type: "choice", options: DIRECTIONS, value: SAMPLE.direction },
      { id: "fps", label: "Frames a second", type: "choice", options: FPS, value: SAMPLE.fps },
    ],
  });
  if (!a) return;
  const o = settingsFrom(a);
  try {
    let id = picked[0];
    let name = names.get(id) || "It";
    if (picked.length > 1) {
      const g = await ctx.run({ cmd: "group", ids: picked, name: "Turntable" });
      if (!g || g.ok === false) return ctx.toast("Couldn't group them to turn together: " + ((g && g.error) || "the engine said no") + ".");
      id = g.group;
      name = "Turntable";
    }
    const r = await spin(ctx, id, o);
    ctx.select((sel.instances || []).includes(id) ? { instances: [id] } : { groups: [id] });
    ctx.toast(say(name, o, r));
  } catch (e) {
    ctx.toast("Couldn't set it turning: " + e.message);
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

sketchcraft.command("turntable-sample", async (ctx) => {
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
    return r;
  };
  const paint = async (id, name, color) => {
    await run({ cmd: "material", name, color, roughness: 0.85, metalness: 0 });
    await run({ cmd: "paint", ids: [id], material: name });
  };
  try {
    // a plinth that stays put, and a little house on it that turns
    const plinth = await run({ cmd: "begin_group", name: "Plinth" });
    const n = 32;
    const ring = (z) => Array.from({ length: n }, (_, i) => [2.4 * Math.cos((2 * Math.PI * i) / n), 2.4 * Math.sin((2 * Math.PI * i) / n), z]);
    const [lo, hi] = [ring(-0.3), ring(0)];
    await run({ cmd: "polygons", exact: true, items: [[...lo].reverse(), hi, ...lo.map((p, i) => [p, lo[(i + 1) % n], hi[(i + 1) % n], hi[i]])] });
    await run({ cmd: "end_group" });
    await paint(plinth.group, "Plinth grey", [0.32, 0.33, 0.36]);
    const house = await run({ cmd: "begin_group", name: "Little house" });
    const walls = await run({ cmd: "begin_group", name: "Walls" });
    await run({ cmd: "polygons", exact: true, items: box([-1.5, -1, 0], [1.5, 1, 1.8]) });
    await run({ cmd: "end_group" });
    const roof = await run({ cmd: "begin_group", name: "Roof" });
    const [a, b, c, d, e, f] = [[-1.7, -1.2, 1.8], [1.7, -1.2, 1.8], [1.7, 1.2, 1.8], [-1.7, 1.2, 1.8], [-1.7, 0, 2.9], [1.7, 0, 2.9]];
    await run({ cmd: "polygons", exact: true, items: [[a, d, c, b], [a, b, f, e], [c, d, e, f], [b, c, f], [d, a, e]] });
    await run({ cmd: "end_group" });
    const door = await run({ cmd: "begin_group", name: "Door" });
    await run({ cmd: "polygons", exact: true, items: box([-0.35, -1.04, 0], [0.35, -1, 1.2]) });
    await run({ cmd: "end_group" });
    await run({ cmd: "end_group" });
    await paint(walls.group, "Cream render", [0.93, 0.88, 0.76]);
    await paint(roof.group, "Roof red", [0.66, 0.2, 0.16]);
    await paint(door.group, "Door blue", [0.2, 0.34, 0.55]);
    const r = await spin(ctx, house.group, SAMPLE);
    ctx.select({ groups: [house.group] });
    ctx.toast(say("The little house", SAMPLE, r));
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});
