// Image to shape (#546): trace a logo, a silhouette, a stencil or a scanned drawing into flat faces, ready to push/pull
// into a sign, a cutout or a CNC part.
//
// The picture is read by the engine (image_heights: grey, 0 black to 1 white, at most 1025 samples a side; a see-through
// background reads as white), the outline is traced here: a threshold, then marching squares with the crossings placed
// between samples by their grey, so edges come out smooth rather than in pixel steps; specks are dropped and each
// outline is simplified to as few points as keep it within the smoothing. Outlines inside outlines are holes (an "O"
// keeps its middle); a shape inside a hole is a shape again. Each shape is a group: its outline drawn as a face, its
// holes drawn on it and taken out, and, with a depth, pushed up into a solid (push/pull softens the curved sides).
//
// It is a tool: pick the picture and the settings, the outline follows the cursor, a click puts it down there.

const SAMPLES = 1025; // the most image_heights reads on a side
const MAX_POINTS = 20000; // in all the outlines of one trace
const MAX_SHAPES = 400;
const SMOOTHING = { None: 0.3, Light: 0.7, Strong: 1.5 }; // how far (in samples) a simplified outline may stray
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Bytes (a Uint8Array) as base64: the worker has no Buffer, and btoa on a big string is slow. (As Blueprint trace.) */
function toBase64(bytes) {
  const parts = [];
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0;
    parts.push(B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < n ? B64[((b & 15) << 2) | (c >> 6)] : "=") + (i + 2 < n ? B64[c & 63] : "="));
  }
  return parts.join("");
}

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") {
    const i = Math.round((m / 0.0254) * 8) / 8;
    return `${Math.floor(i / 12)}' ${+(i % 12).toFixed(3)}"`;
  }
  return units === "m" ? `${+m.toFixed(3)} m` : `${Math.round(m * 1000)} mm`;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// ---- tracing -----------------------------------------------------------------------------------------------------

/**
 * Closed outlines where `f` (w x h values, rows from the top) crosses 0, inside where it's above: marching squares on
 * the samples, the picture's surroundings counted as outside so every outline closes. Points are [x, y] in samples.
 */
function marchingSquares(f, w, h) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : f[y * w + x]);
  const W = w + 2; // the padded grid's row length
  // a crossing is on the edge from corner (x, y) to its right (h) or down (v) neighbour: one number per edge
  const key = (x, y, down) => ((y + 1) * W + (x + 1)) * 2 + (down ? 1 : 0);
  const points = new Map();
  const place = (x, y, down) => {
    const k = key(x, y, down);
    if (!points.has(k)) {
      const [x1, y1] = down ? [x, y + 1] : [x + 1, y];
      const a = at(x, y);
      const b = at(x1, y1);
      const t = a / (a - b);
      points.set(k, [x + (x1 - x) * t, y + (y1 - y) * t]);
    }
    return k;
  };
  const links = new Map(); // crossing -> the crossings it joins
  const join = (p, q) => {
    (links.get(p) || links.set(p, []).get(p)).push(q);
    (links.get(q) || links.set(q, []).get(q)).push(p);
  };
  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const tl = at(x, y) > 0, tr = at(x + 1, y) > 0, br = at(x + 1, y + 1) > 0, bl = at(x, y + 1) > 0;
      const c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (c === 0 || c === 15) continue;
      const T = () => place(x, y, false), R = () => place(x + 1, y, true), B = () => place(x, y + 1, false), L = () => place(x, y, true);
      const centre = () => at(x, y) + at(x + 1, y) + at(x + 1, y + 1) + at(x, y + 1) > 0;
      switch (c) {
        case 1: case 14: join(L(), B()); break;
        case 2: case 13: join(B(), R()); break;
        case 3: case 12: join(L(), R()); break;
        case 4: case 11: join(T(), R()); break;
        case 6: case 9: join(T(), B()); break;
        case 7: case 8: join(L(), T()); break;
        // two opposite corners in: the cell's middle says whether they join up
        case 5: if (centre()) { join(L(), T()); join(B(), R()); } else { join(T(), R()); join(L(), B()); } break;
        case 10: if (centre()) { join(T(), R()); join(L(), B()); } else { join(L(), T()); join(B(), R()); } break;
      }
    }
  }
  const loops = [];
  const seen = new Set();
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let prev = -1;
    let cur = start;
    while (!seen.has(cur)) {
      seen.add(cur);
      loop.push(points.get(cur));
      const [a, b] = links.get(cur);
      const next = a !== prev && !seen.has(a) ? a : b;
      prev = cur;
      cur = next;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

function area(loop) {
  let s = 0;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) s += (loop[j][0] - loop[i][0]) * (loop[j][1] + loop[i][1]);
  return s / 2;
}

function bounds(loop) {
  const xs = loop.map((p) => p[0]);
  const ys = loop.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Douglas–Peucker on an open run of points: the fewest that stay within `tol` of it */
function simplifyRun(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  const len = Math.hypot(bx - ax, by - ay) || 1e-12;
  let far = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tol) return [pts[0], pts[pts.length - 1]];
  return [...simplifyRun(pts.slice(0, at + 1), tol).slice(0, -1), ...simplifyRun(pts.slice(at), tol)];
}

/** a closed outline simplified: split at its first point and the point farthest from it, each half simplified */
function simplify(loop, tol) {
  let far = 0;
  let at = 0;
  loop.forEach((p, i) => {
    const d = Math.hypot(p[0] - loop[0][0], p[1] - loop[0][1]);
    if (d > far) [far, at] = [d, i];
  });
  const a = simplifyRun(loop.slice(0, at + 1), tol);
  const b = simplifyRun([...loop.slice(at), loop[0]], tol);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/** an outline's points each moved halfway to their neighbours' middle: the stair steps of a jagged scan ironed out */
const relax = (loop) => loop.map((p, i) => {
  const a = loop[(i + loop.length - 1) % loop.length];
  const b = loop[(i + 1) % loop.length];
  return [(p[0] * 2 + a[0] + b[0]) / 4, (p[1] * 2 + a[1] + b[1]) / 4];
});

/**
 * The shapes in a grey picture: [{ outer, holes }] in samples (y down), outlines that stay within `smoothing`, specks
 * narrower than `speck` samples dropped. `dark`: trace what's darker than `threshold` (0–1), else what's lighter.
 */
function traceShapes(grey, w, h, { dark, threshold, smoothing, speck }) {
  const f = new Float64Array(w * h);
  for (let i = 0; i < f.length; i++) {
    const v = dark ? threshold - grey[i] : grey[i] - threshold;
    f[i] = v === 0 ? -1e-6 : v; // a sample right on the threshold is outside, so no crossing lands on a corner
  }
  const tol = SMOOTHING[smoothing] ?? SMOOTHING.Light;
  const loops = marchingSquares(f, w, h)
    .map((l) => ({ raw: l, box: bounds(l) }))
    .filter((l) => Math.max(l.box.x1 - l.box.x0, l.box.y1 - l.box.y0) >= speck)
    .map((l) => {
      const pts = simplify(smoothing === "Strong" ? relax(l.raw) : l.raw, tol);
      return { pts, box: l.box, size: Math.abs(area(pts)) };
    })
    .filter((l) => l.pts.length >= 3 && l.size > 0);
  // how deep each outline sits: even is a shape, odd a hole in the smallest outline round it
  for (const l of loops) {
    const round = loops.filter((o) => o !== l && o.size > l.size && o.box.x0 <= l.box.x0 && o.box.x1 >= l.box.x1 && o.box.y0 <= l.box.y0 && o.box.y1 >= l.box.y1 && inside(l.pts[0], o.pts));
    l.depth = round.length;
    l.parent = round.sort((a, b) => a.size - b.size)[0] || null;
  }
  const shapes = loops.filter((l) => l.depth % 2 === 0).map((l) => ({ src: l, outer: l.pts, holes: [] }));
  for (const l of loops) if (l.depth % 2 === 1 && l.parent) shapes.find((s) => s.src === l.parent)?.holes.push(l.pts);
  return shapes.map(({ outer, holes }) => ({ outer, holes }));
}

/**
 * Shapes in samples (y down) as shapes in metres on the ground, `width` across (and `tall` along green), their
 * bounding box's lower left at the origin: outer outlines counter-clockwise looking down, so their faces look up.
 */
function toModel(shapes, width) {
  const all = shapes.flatMap((s) => s.outer);
  const x0 = Math.min(...all.map((p) => p[0]));
  const x1 = Math.max(...all.map((p) => p[0]));
  const y1 = Math.max(...all.map((p) => p[1]));
  const k = width / (x1 - x0);
  const m = (loop) => loop.map(([x, y]) => [(x - x0) * k, (y1 - y) * k]);
  const ccw = (loop) => (area(loop) > 0 ? loop : [...loop].reverse()); // area() is positive counter-clockwise, y up
  const out = shapes.map((s) => ({ outer: ccw(m(s.outer)), holes: s.holes.map(m) }));
  const tall = (Math.max(...all.map((p) => p[1])) - Math.min(...all.map((p) => p[1]))) * k;
  return { shapes: out, width, tall };
}

const countPoints = (shapes) => shapes.reduce((n, s) => n + s.outer.length + s.holes.reduce((m, h) => m + h.length, 0), 0);

/** the outlines as preview lines, their lower left at `at` */
function previewLines(model, at) {
  const lines = [];
  const p = ([x, y]) => [at[0] + x, at[1] + y, at[2]];
  for (const s of model.shapes) {
    for (const loop of [s.outer, ...s.holes]) for (let i = 0; i < loop.length; i++) lines.push([p(loop[i]), p(loop[(i + 1) % loop.length])]);
  }
  return lines;
}

// ---- building ----------------------------------------------------------------------------------------------------

/** the traced shapes as faces at `at` (each shape a group inside one group named `name`), pushed up `depth` if more than 0 */
async function build(ctx, model, at, depth, name) {
  const run = async (cmd) => {
    const r = await ctx.run(cmd);
    if (!r || r.ok === false) throw new Error((r && r.error) || `${cmd.cmd} failed`);
    return r;
  };
  const p = ([x, y]) => [at[0] + x, at[1] + y, at[2]];
  const top = await run({ cmd: "begin_group", name });
  let made = 0;
  let holes = 0;
  for (const [i, s] of model.shapes.entries()) {
    await run({ cmd: "begin_group", name: `${name} ${i + 1}` });
    const face = await run({ cmd: "polygon", points: s.outer.map(p) });
    // a hole is drawn on the face, which splits it off; taking that piece out leaves the hole
    for (const h of s.holes) {
      const piece = await ctx.run({ cmd: "polygon", points: h.map(p) });
      if (piece && piece.ok !== false && piece.face !== face.face) {
        await run({ cmd: "delete", ids: [piece.face] });
        holes++;
      }
    }
    if (depth > 0) await run({ cmd: "pushpull", face: face.face, distance: depth });
    await run({ cmd: "end_group" });
    made++;
  }
  await run({ cmd: "end_group" });
  return { group: top.group, made, holes };
}

// ---- the tool ----------------------------------------------------------------------------------------------------

let st = null; // { model, depth, name, busy }

function settingsFields() {
  return [
    { id: "width", label: "Width of the traced shapes", type: "length", value: 1, min: 0.005, max: 200, section: "Size" },
    { id: "depth", label: "Push up into a solid (0: flat faces)", type: "length", value: 0, min: 0, max: 20 },
    { id: "trace", label: "Trace", type: "choice", options: ["Dark parts", "Light parts"], value: "Dark parts", section: "What to trace" },
    { id: "threshold", label: "Threshold (% grey)", type: "number", value: 50, min: 5, max: 95, hint: "Higher takes in lighter greys as dark" },
    { id: "smoothing", label: "Smoothing", type: "choice", options: Object.keys(SMOOTHING), value: "Light", hint: "Strong irons out a jagged scan" },
    { id: "speck", label: "Drop specks smaller than (% of the picture's width)", type: "number", value: 1, min: 0, max: 20 },
  ];
}

/** read and trace a picture with the form's answers: { model, said } or { error } */
async function traceFile(ctx, file, a, fmt) {
  const hm = await ctx.run({ cmd: "image_heights", data: toBase64(file.bytes), size: SAMPLES });
  if (!hm || hm.ok === false) {
    const why = String((hm && hm.error) || "");
    // the engine's reader is shared with Blueprint trace and says so: put it in this plugin's words
    if (/PNG and JPEG|isn't a picture/.test(why)) return { error: "That file isn't a PNG or JPEG picture." };
    return { error: why ? `Couldn't read that picture: ${why.replace(/trace_plan/g, "SketchCraft")}` : "Couldn't read that picture." };
  }
  const shapes = traceShapes(hm.heights, hm.width, hm.height, { dark: a.trace !== "Light parts", threshold: a.threshold / 100, smoothing: a.smoothing, speck: (a.speck / 100) * hm.width });
  if (!shapes.length) return { error: `Nothing to trace: no ${a.trace === "Light parts" ? "light" : "dark"} parts at ${a.threshold}% grey. Try the other choice under Trace, or move the threshold.` };
  if (shapes.length > MAX_SHAPES) return { error: `That's ${shapes.length} shapes; the most in one trace is ${MAX_SHAPES}. Raise "Drop specks" or the smoothing.` };
  const n = countPoints(shapes);
  if (n > MAX_POINTS) return { error: `The outlines have ${n} points; the most is ${MAX_POINTS}. Raise the smoothing.` };
  const model = toModel(shapes, a.width);
  const holes = shapes.reduce((s, x) => s + x.holes.length, 0);
  return { model, said: `${plural(shapes.length, "shape")}, ${plural(holes, "hole")}, ${n} points, ${fmt(model.width)} by ${fmt(model.tall)}` };
}

sketchcraft.tool("image-to-shape", {
  async start(ctx) {
    st = null;
    const fmt = lengthFormatter(ctx.units);
    const a = await ctx.ask({
      title: "Image to shape",
      text: "Pick a picture (PNG or JPEG) of a logo, a silhouette, a stencil or a drawing. Its outline becomes flat faces you can push/pull; holes stay holes. A see-through background counts as white.",
      ok: "Next",
      fields: [{ id: "file", label: "Picture", type: "file", accept: ["png", "jpg", "jpeg"], sample: "sample-logo.png" }, ...settingsFields()],
    });
    if (!a || !a.file) return ctx.finish();
    ctx.hint("Tracing " + a.file.name + "…");
    const r = await traceFile(ctx, a.file, a, fmt);
    if (r.error) {
      ctx.toast(r.error);
      return ctx.finish();
    }
    const name = String(a.file.name || "Shape").replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9 _-]/g, "").slice(0, 30) || "Shape";
    st = { model: r.model, depth: a.depth, name, busy: false };
    ctx.hint(`${r.said}. Click where its lower-left corner goes. Esc to stop.`);
  },

  move(ctx, at) {
    if (st && !st.busy) ctx.preview(previewLines(st.model, at.point));
  },

  async click(ctx, at) {
    if (!st || st.busy) return;
    st.busy = true;
    ctx.preview([]);
    try {
      const r = await build(ctx, st.model, at.point, st.depth, st.name);
      ctx.toast(`Built ${plural(r.made, "shape")} with ${plural(r.holes, "hole")}${st.depth > 0 ? ", pushed up into solids" : ""}. Push/Pull a face to give it depth, or Undo to take it all back.`);
    } catch (e) {
      ctx.toast("Couldn't build the shapes: " + e.message);
    }
    st = null;
    ctx.finish();
  },

  stop(ctx) {
    ctx.preview([]);
    st = null;
  },
});
