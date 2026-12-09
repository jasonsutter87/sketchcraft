// Drawings of one thing (#593, "Section & elevation sheet helpers"). The building set (Layout › Permit set) draws a
// whole building; this draws one thing: a cabinet, a chair, a part, a room.
//
// "Elevations & sections sheet…" takes the picked group or component (or the whole model) and makes a new sheet with
// its front, right, back and left elevations, a top view, and sections through its middle both ways, at one standard
// scale that fits them all on the paper (or the scale typed), each labelled, with its overall width, depth and height
// dimensioned (dimensions that follow the model when it changes). The sheet is an ordinary one: open it in Layout,
// move things, add more. One Undo.
//
// "Elevations & sections: sample" builds a small bookcase and draws it.

const PAPERS = { A3: [420, 297], A4: [297, 210], A2: [594, 420], Letter: [279.4, 215.9], Tabloid: [431.8, 279.4] };
const SECTIONS = ["Both ways", "Front to back", "Side to side", "None"];
const DEFAULTS = { paper: "A3", scale: "", sections: SECTIONS[0], dims: true };
// standard scales, 1:N
const SCALES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 200, 250, 500, 1000, 1250, 2500, 5000, 10000];
const MARGIN = 15; // mm round the paper
const HEADER = 14; // mm for the title along the top
const LABEL = 9; // mm under each view for its label
const GAP = 6; // mm between views
const FILL = 0.8; // a view fills at most this much of its cell (room for its dimensions)
const DIM_OFFSET = -7; // mm from the drawing to a dimension line: negative puts it below and left, outside the drawing

/** the views, from the thing's box: each a viewport's view, its size on paper (m across, m up) and its label */
function views(b, sections) {
  const c = [0, 1, 2].map((d) => (b.min[d] + b.max[d]) / 2);
  const [w, dep, h] = [0, 1, 2].map((d) => b.max[d] - b.min[d]);
  const list = [
    { label: "Front", view: { type: "elevation", dir: [0, -1, 0] }, size: [w, h] },
    { label: "Right", view: { type: "elevation", dir: [1, 0, 0] }, size: [dep, h] },
    { label: "Back", view: { type: "elevation", dir: [0, 1, 0] }, size: [w, h] },
    { label: "Left", view: { type: "elevation", dir: [-1, 0, 0] }, size: [dep, h] },
    // seen from above, parallel at the sheet's scale (a plan cut above the top would cut nothing)
    { label: "Top", from: "top", size: [w, dep] },
  ];
  // a section looks along its normal: A–A as the front does, B–B as the right does
  if (sections === SECTIONS[0] || sections === SECTIONS[2]) list.push({ label: "Section A–A", view: { type: "section", origin: c, normal: [0, 1, 0] }, size: [w, h] });
  if (sections === SECTIONS[0] || sections === SECTIONS[1]) list.push({ label: "Section B–B", view: { type: "section", origin: c, normal: [-1, 0, 0] }, size: [dep, h] });
  return { list, centre: c };
}

/** the page's title block (the engine's): min(110 mm, 40% of the width) by 32, 10 mm in from the bottom right */
const TITLE_BLOCK = { w: 110, share: 0.4, h: 32, inset: 10 };

/**
 * The cells on the paper for `n` views, x, y, width and height in mm: two rows, the bottom one stopping short of the
 * title block.
 */
function grid(n, [pw, ph]) {
  const top = Math.ceil(n / 2);
  const ch = (ph - 2 * MARGIN - HEADER - GAP) / 2 - LABEL;
  const titleW = Math.min(TITLE_BLOCK.w, pw * TITLE_BLOCK.share) + TITLE_BLOCK.inset - MARGIN + GAP;
  const row = (count, width, y) =>
    Array.from({ length: count }, (_, i) => {
      const cw = (width - (count - 1) * GAP) / count;
      return [MARGIN + i * (cw + GAP), y, cw, ch];
    });
  return [
    ...row(top, pw - 2 * MARGIN, MARGIN + HEADER),
    ...row(n - top, pw - 2 * MARGIN - titleW, MARGIN + HEADER + ch + LABEL + GAP),
  ];
}

/** the largest standard scale every view fits its cell at; null if none does */
function fitScale(list, cells) {
  const need = Math.max(...list.map(({ size: [a, u] }, i) => Math.max((a * 1000) / (cells[i][2] * FILL), (u * 1000) / (cells[i][3] * FILL))));
  return SCALES.find((n) => n >= need) ?? null;
}

/** "1:20", "20" or "1/20" → 20; "" → null (fit it) */
function scaleFrom(text) {
  const m = /^\s*(?:1\s*[:/]\s*)?(\d+(?:\.\d+)?)\s*$/.exec(String(text ?? ""));
  return m ? Math.max(1, Math.min(100000, Number(m[1]))) : null;
}

/** run an engine command; a refusal becomes an error */
const must = (ctx) => async (cmd) => {
  const r = await ctx.run(cmd);
  if (!r || r.ok === false) throw new Error((r && r.error) || cmd.cmd);
  return r;
};

const EPS = 1e-9;

/**
 * The thing to draw, from what's picked or the whole model: its box, a name and its corner points (from its
 * triangles; a point inside a component finds its own way in when a dimension is pinned to it).
 */
async function subject(ctx, sel) {
  const info = (await ctx.run({ cmd: "info" })) || {};
  const things = [...(info.groups || []), ...(info.instances || [])];
  const picked = [...(sel.groups || []), ...(sel.instances || [])];
  const ids = picked.length ? picked : things.map((x) => x.id);
  const r = ids.length ? await ctx.run({ cmd: "triangles", ids }) : null;
  const pts = [];
  for (const t of (r && r.ok !== false && r.triangles) || []) pts.push(t.slice(0, 3), t.slice(3, 6), t.slice(6, 9));
  if (!picked.length) return info.faces || things.length ? { box: info.bounds, name: "Model", pts } : null;
  if (!pts.length) return null;
  const box = { min: [...pts[0]], max: [...pts[0]] };
  for (const q of pts)
    for (const d of [0, 1, 2]) {
      box.min[d] = Math.min(box.min[d], q[d]);
      box.max[d] = Math.max(box.max[d], q[d]);
    }
  const name = picked.length === 1 ? things.find((x) => x.id === picked[0])?.name || "Drawing" : `${picked.length} things`;
  return { box, name, pts };
}

/** the points furthest each way along axis `d` (ties: the lowest, then the nearest the front); null with none */
function extremes(pts, d) {
  if (!pts.length) return null;
  const further = (sign) => (a, b) => {
    if (sign * (b[d] - a[d]) > EPS) return b;
    if (Math.abs(b[d] - a[d]) > EPS) return a;
    return b[2] < a[2] - EPS || (Math.abs(b[2] - a[2]) <= EPS && b[1] < a[1]) ? b : a;
  };
  return [pts.reduce(further(-1)), pts.reduce(further(1))];
}

async function draw(ctx, o, sel) {
  const run = must(ctx);
  const s = await subject(ctx, sel || {});
  if (!s) return null;
  const { list, centre } = views(s.box, o.sections);
  const cells = grid(list.length, PAPERS[o.paper]);
  const scale = o.scale ?? fitScale(list, cells);
  if (!scale) throw new Error("it's too big for any standard scale on that paper");
  const sheet = await run({ cmd: "sheet_add", name: `Drawings: ${s.name}`, paper: o.paper.toLowerCase() });
  const vp = await run({
    cmd: "viewport_add",
    sheet: sheet.sheet,
    viewports: list.map((v, i) => ({ rect_mm: cells[i], scale, anchor: centre, ...(v.from ? { from_view: v.from } : { view: v.view }), label: v.label })),
  });
  await run({ cmd: "sheet_text", sheet: sheet.sheet, at_mm: [MARGIN, MARGIN + 6], text: `${s.name}: elevations and sections, 1:${scale}` });
  // the overall sizes: width and height on the front, depth on the right (one that can't attach is left off)
  let dims = 0;
  if (o.dims) {
    const [front, right] = vp.viewports;
    for (const [d, mode, viewport] of [[0, "horizontal", front], [2, "vertical", front], [1, "horizontal", right]]) {
      const pair = extremes(s.pts, d);
      if (!pair) continue;
      const r = await ctx.run({ cmd: "sheet_dim", sheet: sheet.sheet, anchors: pair.map((q) => ({ point: q })), mode, viewport, offset_mm: DIM_OFFSET });
      if (r && r.ok !== false) dims++;
    }
  }
  return { sheet: sheet.sheet, scale, views: list.length, dims, name: s.name };
}

function settingsFrom(a) {
  return {
    paper: PAPERS[a.paper] ? a.paper : DEFAULTS.paper,
    scale: scaleFrom(a.scale),
    sections: SECTIONS.includes(a.sections) ? a.sections : DEFAULTS.sections,
    dims: a.dims !== false,
  };
}

const said = (d) =>
  `"Drawings: ${d.name}": ${d.views} views at 1:${d.scale}${d.dims ? `, ${d.dims === 1 ? "1 dimension" : `${d.dims} dimensions`}` : ""}. Open it in Layout.`;

sketchcraft.command("object-drawings", async (ctx) => {
  const a = await ctx.ask({
    title: "Elevations & sections sheet",
    text: "A new sheet with the picked thing (or the whole model) from the front, right, back, left and top, and cut through its middle.",
    ok: "Draw",
    fields: [
      { id: "paper", label: "Paper", type: "choice", options: Object.keys(PAPERS), value: DEFAULTS.paper },
      { id: "scale", label: "Scale (empty: the largest that fits)", type: "text", value: DEFAULTS.scale, hint: "e.g. 1:20" },
      { id: "sections", label: "Sections", type: "choice", options: SECTIONS, value: DEFAULTS.sections },
      { id: "dims", label: "Overall dimensions", type: "check", value: DEFAULTS.dims },
    ],
  });
  if (!a) return;
  try {
    const d = await draw(ctx, settingsFrom(a), ctx.selection);
    if (!d) return ctx.toast("There's nothing to draw: pick a group or component, or draw something first.");
    ctx.toast(said(d));
  } catch (e) {
    ctx.toast("Couldn't make the sheet: " + e.message);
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

sketchcraft.command("object-drawings-sample", async (ctx) => {
  const run = must(ctx);
  try {
    // a bookcase: 0.8 wide, 0.3 deep, 1.8 tall, 18 mm boards, a 6 mm back, four shelves
    const [W, D, H, T, B] = [0.8, 0.3, 1.8, 0.018, 0.006];
    const g = await run({ cmd: "begin_group", name: "Bookcase" });
    const boards = [
      [[0, 0, 0], [T, D, H]],
      [[W - T, 0, 0], [W, D, H]],
      [[T, 0, H - T], [W - T, D, H]],
      [[T, 0, 0.06], [W - T, D, 0.06 + T]],
      [[T, D - B, 0.06 + T], [W - T, D, H - T]],
      [[T, 0.02, 0], [W - T, 0.02 + T, 0.06]],
    ];
    for (let k = 1; k <= 4; k++) {
      const z = 0.06 + T + (k * (H - T - 0.06 - T)) / 5;
      boards.push([[T, 0, z], [W - T, D - B, z + T]]);
    }
    await run({ cmd: "polygons", exact: true, items: boards.flatMap(([a, b]) => box(a, b)) });
    await run({ cmd: "end_group" });
    await run({ cmd: "material", name: "Birch ply", color: [0.85, 0.74, 0.56], roughness: 0.7, metalness: 0 });
    await run({ cmd: "paint", ids: [g.group], material: "Birch ply" });
    // the bookcase, whatever is picked
    const d = await draw(ctx, { ...DEFAULTS, scale: null }, { groups: [g.group] });
    ctx.toast(said(d));
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});
