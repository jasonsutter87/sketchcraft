// Room from a 360° photo (#593): a room's walls, floor and height from one panorama, with no AI and nothing sent
// anywhere. The photo goes up on a sphere around where it was taken (the camera's height over the floor is the one
// thing to type); you click the corners where the walls meet the floor, then one point where a wall meets the
// ceiling. A click on the sphere is a direction from the camera, and a direction down meets the floor at one place:
// that's a corner. Up, it meets the ceiling over the wall it faces: that's the height.
//
// The sphere is a group named "360° photo" with its faces looking in. The engine's sphere projection lays the picture
// on anticlockwise (seen from above); a panorama turns clockwise as it goes right, so the sphere is mirrored along
// red after the projection and the photo reads the right way round from inside (its middle looks along -red).

const PHOTO = "360° photo";
const ROOM = "Room from 360° photo";
/** the sphere's facets, round and up */
const SPHERE = { round: 64, up: 32 };
/** the sphere's radius, at most, and as a share of the camera height (it stays clear of the floor) */
const RADIUS = { most: 1.2, share: 0.75 };
const DEFAULTS = { height: 1.6, thickness: 0.1 };
/** a click this close (degrees) to the first corner closes the floor */
const CLOSE_DEG = 3;
/** how far from the horizon (as the sine of the angle) a floor or ceiling click must be */
const OFF_HORIZON = 0.02;
/** a click counts as on the photo within these shares of the radius */
const ON_SPHERE = [0.9, 1.05];
/** the traced lines are drawn just inside the photo, in this many pieces per side */
const ARC = { inset: 0.995, pieces: 16 };
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Bytes (a Uint8Array) as base64: the worker has no Buffer, and btoa on a big string is slow. */
function toBase64(bytes) {
  const parts = [];
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0;
    parts.push(B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < n ? B64[((b & 15) << 2) | (c >> 6)] : "=") + (i + 2 < n ? B64[c & 63] : "="));
  }
  return parts.join("");
}

/** run an engine command; a refusal becomes an error */
const must = (ctx) => async (cmd) => {
  const r = await ctx.run(cmd);
  if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
  return r;
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const unit = (v) => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const along = (c, d, s) => [c[0] + d[0] * s, c[1] + d[1] * s, c[2] + d[2] * s];
const round = (v) => Math.round(v * 1e6) / 1e6;

/** the sphere's faces round `c`, looking in (clockwise seen from outside); triangles at the poles */
function sphereFaces(c, r) {
  const at = (i, j) => {
    const lon = (2 * Math.PI * i) / SPHERE.round;
    const lat = -Math.PI / 2 + (Math.PI * j) / SPHERE.up;
    return [c[0] + r * Math.cos(lat) * Math.cos(lon), c[1] + r * Math.cos(lat) * Math.sin(lon), c[2] + r * Math.sin(lat)].map(round);
  };
  const out = [];
  for (let j = 0; j < SPHERE.up; j++)
    for (let i = 0; i < SPHERE.round; i++) {
      const [a, b, cc, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (j === 0) out.push([a, d, cc]);
      else if (j === SPHERE.up - 1) out.push([a, d, b]);
      else out.push([a, d, cc, b]);
    }
  return out;
}

/** what was put up: the sphere's middle (the camera), its radius, the camera height and the group; null if none */
async function photoState(ctx) {
  const r = await ctx.run({ cmd: "plugin_data", plugin: "room-pano" });
  try {
    const s = JSON.parse((r && r.value) || "null");
    return s && Array.isArray(s.c) && s.r > 0 && s.h > 0 ? s : null;
  } catch {
    return null;
  }
}

/** put the photo up round a camera `h` over the floor at the origin, and stand in it */
async function putUp(ctx, f, h) {
  const run = must(ctx);
  const c = [0, 0, h];
  const r = Math.min(RADIUS.most, h * RADIUS.share);
  // an earlier photo goes (its picture stays in the model's materials until purged)
  const info = await ctx.run({ cmd: "info" });
  const old = ((info && info.ok && info.groups) || []).filter((g) => g.name === PHOTO).map((g) => g.id);
  if (old.length) await run({ cmd: "delete", ids: old });
  const kind = /\.png$/i.test(f.name) ? "png" : "jpeg";
  const material = `${PHOTO}: ${String(f.name).replace(/\.[a-z0-9]+$/i, "").slice(0, 60)}`;
  await run({ cmd: "texture", name: material, data: `data:image/${kind};base64,${toBase64(f.bytes)}` });
  const g = await run({ cmd: "begin_group", name: PHOTO });
  await run({ cmd: "polygons", items: sphereFaces(c, r), exact: true });
  await run({ cmd: "end_group" });
  // no facet lines over the photo
  await run({ cmd: "soften", ids: [g.group] });
  await run({ cmd: "texture_project", entity: g.group, mode: "sphere", material, origin: c, fit: true });
  // the picture reads the right way round from inside
  await run({ cmd: "scale", ids: [g.group], center: c, factor: [-1, 1, 1] });
  await run({ cmd: "plugin_data", plugin: "room-pano", value: JSON.stringify({ c, r, h, group: g.group }) });
  // a scene where the camera was, looking at the photo's middle (a plugin can't move the view: its tab does)
  await run({ cmd: "save_view", name: PHOTO, eye: c, target: [c[0] - r / 2, c[1], c[2]], fov: 75, camera_only: true });
  // nothing picked: a picked sphere would draw its facets over the photo
  ctx.select({});
  ctx.toast(`The photo is up. Click the ${PHOTO} tab over the view to stand inside it, then pick Trace the room from the photo and click the corners where the walls meet the floor.`);
}

const PUT_UP_FORM = (text) => ({
  title: "Room from a 360° photo",
  text,
  ok: "Put it up",
  fields: [
    { id: "photo", label: "360° photo (equirectangular, twice as wide as tall)", type: "file", accept: ["jpg", "jpeg", "png"], sample: "room-360.jpg" },
    { id: "height", label: "Camera height (the lens over the floor)", type: "length", value: DEFAULTS.height, min: 0.3, max: 5 },
  ],
});

async function photoCommand(ctx, text) {
  const a = await ctx.ask(PUT_UP_FORM(text));
  if (!a) return;
  if (!a.photo || !a.photo.bytes || !a.photo.bytes.length) return ctx.toast("Pick a 360° photo first.");
  try {
    await putUp(ctx, a.photo, Math.max(0.3, Math.min(5, Number(a.height) || DEFAULTS.height)));
  } catch (e) {
    ctx.toast("Couldn't put the photo up: " + e.message);
  }
}

sketchcraft.command("room-pano", (ctx) =>
  photoCommand(ctx, "A panorama from a phone's or a 360° camera's sphere mode. It goes up round you; then you click the room's corners on it. Nothing leaves your computer."),
);
sketchcraft.command("room-pano-sample", (ctx) =>
  photoCommand(ctx, "Click Use the sample: a 5 × 4 m room, 2.6 m high, photographed from 1.6 m. Then Trace the room from the photo."),
);

// ---- the tool

/** where a ray from `c` along the horizontal `d` first meets the floor outline (a loop of [x, y]); its distance, or null */
function hitOutline(c, d, loop) {
  let best = null;
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    const e = [b[0] - a[0], b[1] - a[1]];
    const den = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(den) < 1e-12) continue;
    const w = [a[0] - c[0], a[1] - c[1]];
    const t = (w[0] * e[1] - w[1] * e[0]) / den;
    const s = (w[0] * d[1] - w[1] * d[0]) / den;
    if (t > 1e-9 && s >= -1e-9 && s <= 1 + 1e-9 && (best == null || t < best)) best = t;
  }
  return best;
}

/** the wall centreline: the loop pushed out by `t` (half a wall), corners mitred */
function outward(loop, t) {
  const n = loop.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += loop[i][0] * loop[(i + 1) % n][1] - loop[(i + 1) % n][0] * loop[i][1];
  const sign = area > 0 ? 1 : -1; // anticlockwise: the outside is to the right
  const normal = (a, b) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    return [(sign * dy) / l, (-sign * dx) / l];
  };
  return loop.map((p, i) => {
    const [n0, n1] = [normal(loop[(i + n - 1) % n], p), normal(p, loop[(i + 1) % n])];
    const m = [n0[0] + n1[0], n0[1] + n1[1]];
    const k = 1 + n0[0] * n1[0] + n0[1] * n1[1];
    // a very sharp corner would mitre far out: keep it to four wall thicknesses
    const s = k > 0.125 ? t / k : t * 8;
    return [p[0] + m[0] * s, p[1] + m[1] * s];
  });
}

/** a great-circle arc on the sphere between two directions, as lines */
function arc(c, r, d0, d1) {
  const lines = [];
  let prev = along(c, d0, r * ARC.inset);
  for (let k = 1; k <= ARC.pieces; k++) {
    const t = k / ARC.pieces;
    const d = unit([d0[0] + (d1[0] - d0[0]) * t, d0[1] + (d1[1] - d0[1]) * t, d0[2] + (d1[2] - d0[2]) * t]);
    const p = along(c, d, r * ARC.inset);
    lines.push([prev, p]);
    prev = p;
  }
  return lines;
}

const angle = (a, b) => (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI;

let trace = null;

/** the direction from the camera to a click on the photo; null when the click isn't on it */
function directionOf(at) {
  const v = sub(at.point, trace.s.c);
  const l = len(v);
  return l > trace.s.r * ON_SPHERE[0] && l < trace.s.r * ON_SPHERE[1] ? unit(v) : null;
}

function draw(ctx, to) {
  const { s, dirs } = trace;
  const lines = [];
  for (let i = 1; i < dirs.length; i++) lines.push(...arc(s.c, s.r, dirs[i - 1], dirs[i]));
  if (trace.closed && dirs.length) lines.push(...arc(s.c, s.r, dirs[dirs.length - 1], dirs[0]));
  if (!trace.closed && to && dirs.length) lines.push(...arc(s.c, s.r, dirs[dirs.length - 1], to));
  ctx.preview(lines);
}

async function build(ctx, height) {
  const run = must(ctx);
  const { s, floor } = trace;
  const z = s.c[2] - s.h;
  const t = DEFAULTS.thickness;
  const g = await run({ cmd: "begin_group", name: ROOM });
  await run({ cmd: "wall", points: outward(floor, t / 2).map(([x, y]) => [round(x), round(y), z]), thickness: t, height: round(height), closed: true });
  await run({ cmd: "begin_group", name: "Floor" });
  await run({ cmd: "polygon", points: floor.map(([x, y]) => [round(x), round(y), z]) });
  await run({ cmd: "end_group" });
  await run({ cmd: "end_group" });
  let area = 0;
  for (let i = 0; i < floor.length; i++) area += floor[i][0] * floor[(i + 1) % floor.length][1] - floor[(i + 1) % floor.length][0] * floor[i][1];
  return { group: g.group, area: Math.abs(area) / 2 };
}

sketchcraft.tool("room-pano-trace", {
  async start(ctx) {
    const s = await photoState(ctx);
    if (!s) {
      ctx.toast("Put a 360° photo up first: Room from a 360° photo….");
      return ctx.finish();
    }
    trace = { s, dirs: [], floor: [], closed: false };
    ctx.hint("Click the corners where the walls meet the floor, going round the room. Click the first one again to close.");
  },
  move(ctx, at) {
    if (trace) draw(ctx, directionOf(at));
  },
  async click(ctx, at) {
    if (!trace) return;
    const d = directionOf(at);
    if (!d) return ctx.hint("Click on the photo, from inside it.");
    const { s } = trace;
    if (!trace.closed) {
      if (trace.dirs.length >= 3 && angle(d, trace.dirs[0]) < CLOSE_DEG) {
        trace.closed = true;
        draw(ctx, null);
        return ctx.hint("Now click where a wall meets the ceiling, anywhere along that line.");
      }
      if (d[2] > -OFF_HORIZON) return ctx.hint("That's above the floor: click where a wall meets the floor.");
      // down from the camera, `h` below it: the floor
      const k = s.h / -d[2];
      trace.dirs.push(d);
      trace.floor.push([s.c[0] + d[0] * k, s.c[1] + d[1] * k]);
      draw(ctx, null);
      return ctx.hint(trace.dirs.length < 3 ? "Click the next corner." : "Click the next corner, or the first one again to close.");
    }
    if (d[2] < OFF_HORIZON) return ctx.hint("That's below the ceiling: click where a wall meets the ceiling.");
    const flat = Math.hypot(d[0], d[1]);
    const far = hitOutline(s.c, [d[0] / flat, d[1] / flat], trace.floor);
    if (far == null) return ctx.hint("Click over one of the walls you traced.");
    const height = s.h + (far * d[2]) / flat;
    try {
      const r = await build(ctx, height);
      ctx.select({ groups: [r.group] });
      ctx.toast(`${ROOM}: ${trace.floor.length} walls, ${r.area.toFixed(1)} m² of floor, ${height.toFixed(2)} m high. Hide the ${PHOTO} group to see it.`);
    } catch (e) {
      ctx.toast("Couldn't build the room: " + e.message);
    }
    trace = null;
    ctx.preview([]);
    ctx.finish();
  },
  stop(ctx) {
    trace = null;
    ctx.preview([]);
  },
});
