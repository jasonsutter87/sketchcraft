// Roof framing (#545): frame a roof with rafters or trusses.
//
// "Roof framing…" takes a picked roof (one the Roof tool built: gable, hip or shed), or, with nothing picked, a span,
// a length and a pitch, and builds its framing:
// - Rafters: common rafters with a birdsmouth on the wall plate and a plumb cut at each end, a ridge board, hip and
//   jack rafters on a hip roof (the hips one size deeper), and ceiling joists beside the rafters.
// - Trusses (gable roofs): Fink, Howe, King post or Scissor, with their chords and webs cut to meet.
// Every member is its own named group, so Cut list and Quantities count the lumber. The framing remembers what it
// was built from (plugin_data, saved with the model): pick it and run the command again to change the pitch, the
// spacing or the system, and it's rebuilt in place. One Undo takes it all back.
//
// A roof is worked in its own frame: u along the ridge, v across it (up the slope of a shed), z up from the top of
// the wall plate, the footprint's corner at the origin. A member is a profile drawn in a vertical plane (s along its
// run, z up) given its thickness across that plane.

const PLUGIN = "roof-framing";
const MAX_MEMBERS = 1500;
const EPS = 1e-6;
const THICK = 0.0381; // 1½": every member's thickness
const SIZES = { "2x4": 0.0889, "2x6": 0.1397, "2x8": 0.1842, "2x10": 0.235, "2x12": 0.2858 };
const SIZE_NAMES = Object.keys(SIZES);
const PLATE = 0.0889; // the wall's top plate (a 2x4 laid flat): the birdsmouth's seat
const JOIST = "2x6";
const MIN_SHORT = 0.05; // a jack rafter shorter than this past its seat isn't worth cutting
const MIN_INSIDE = 0.3; // the least room under a truss's apex for its webs
const MAX_TRUSS_SPAN = 15;
const MATERIAL = ["Framing lumber", [0.82, 0.68, 0.47]];
const RAFTERS = "Rafters";
const TRUSSES = "Trusses";
const TRUSS_TYPES = ["Fink", "Howe", "King post", "Scissor"];
const STYLE_NAME = { gable: "Gable", hip: "Hip", shed: "Shed" };
const STYLE_OF = { Gable: "gable", Hip: "hip", Shed: "shed" };
const MIN_PITCH = 5;
const MAX_PITCH = 70;
const SPACING = { imperial: 0.4064, metric: 0.6 }; // 16" or 600 mm on centre
// the sample: a gable on rafters, a hip on rafters and a gable on Fink trusses, each over walls 2.7 m tall
const SAMPLE = { height: 2.7, wall: 0.2, pitch: 30, overhang: 0.4, length: 7, span: 5, gap: 3 };

// ---- numbers -----------------------------------------------------------------------------------------------------

const lengthFormatter = (units) => (m) => {
  if (units === "ft" || units === "in") {
    const i = Math.round((m / 0.0254) * 8) / 8;
    return `${Math.floor(i / 12)}' ${+(i % 12).toFixed(3)}"`;
  }
  return units === "m" ? `${+m.toFixed(3)} m` : `${Math.round(m * 1000)} mm`;
};
const imperial = (units) => units === "ft" || units === "in";
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (...vs) => vs.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
/** twice the signed area of a profile: positive when it runs counter-clockwise (s right, z up) */
const area2 = (pts) => pts.reduce((a, [s, z], i) => a + s * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * z, 0);
const ccw = (pts) => (area2(pts) < 0 ? [...pts].reverse() : pts);
/** a board's depth measured plumb, on a slope of rise k a unit run */
const plumb = (d, k) => d * Math.sqrt(1 + k * k);
const nextSize = (name) => SIZE_NAMES[Math.min(SIZE_NAMES.indexOf(name) + 1, SIZE_NAMES.length - 1)];

/** where members go along a run from a to b, each THICK wide, at spacing s: the centres, both ends included, and any `keep` */
function centres(a, b, s, keep = []) {
  const xs = [];
  for (let x = a; x <= b - THICK + 1e-9; x += s) xs.push(x + THICK / 2);
  if (b - THICK / 2 - xs[xs.length - 1] > 1e-6) xs.push(b - THICK / 2);
  const kept = keep.filter((k) => k >= a + THICK / 2 - 1e-9 && k <= b - THICK / 2 + 1e-9);
  return [...xs.filter((x) => kept.every((k) => Math.abs(x - k) >= THICK - 1e-9)), ...kept].sort((p, q) => p - q);
}

// ---- the roof ----------------------------------------------------------------------------------------------------

/**
 * The frame a roof sits in: { o (the footprint's corner on the plate), U (along the ridge), V (across, up a shed's
 * slope; V = Z × U), L, S (the footprint along U and V), style, pitch, overhang }, or { error }.
 */
async function roofFrame(ctx, group) {
  const part = await ctx.run({ cmd: "part_info", group });
  if (!part || part.ok === false || part.kind !== "roof") return { error: "That isn't a roof. Pick a roof the Roof tool built (Arch › Roof), or pick nothing to frame one by its span." };
  const st = part.settings || {};
  if (!STYLE_NAME[st.style]) return { error: "Roof framing frames gable, hip and shed roofs." };
  const pitch = Number(st.pitch);
  const overhang = Math.max(0, Number(st.overhang) || 0);
  if (!(pitch >= MIN_PITCH && pitch <= MAX_PITCH)) return { error: `That roof's pitch is ${pitch}°. Roof framing frames pitches from ${MIN_PITCH}° to ${MAX_PITCH}°.` };
  const faces = ((await ctx.run({ cmd: "faces", group, outlines: true })).faces || []).filter((f) => f.outer && f.outer.length);
  const slopes = faces.filter((f) => Math.abs(f.normal[2]) > 0.1 && Math.abs(f.normal[2]) < 0.99);
  if (!slopes.length) return { error: "That roof has no slopes to frame." };
  // the biggest slope faces across the ridge; its underside looks uphill, its top downhill
  const big = slopes.reduce((a, b) => (b.area > a.area ? b : a));
  const h = unit([big.normal[0], big.normal[1], 0]);
  const V = big.normal[2] < 0 ? h : mul(h, -1);
  const U = [V[1], -V[0], 0];
  // the eaves: the underside (gable and shed) or the top (hip, a block) crosses the plate at the wall line
  const under = faces.filter((f) => f.normal[2] < -0.1);
  const pts = (under.length ? under : faces.filter((f) => f.normal[2] > 0.1)).flatMap((f) => f.outer);
  const us = pts.map((p) => dot(p, U));
  const vs = pts.map((p) => dot(p, V));
  const k = Math.tan((pitch * Math.PI) / 180);
  const [u0, v0] = [Math.min(...us) + overhang, Math.min(...vs) + overhang];
  const L = Math.max(...us) - overhang - u0;
  const S = Math.max(...vs) - overhang - v0;
  if (!(L > 0.3 && S > 0.3)) return { error: "That roof is too small to frame." };
  const plate = Math.min(...pts.map((p) => p[2])) + overhang * k;
  return { o: add(mul(U, u0), mul(V, v0), [0, 0, plate]), U, V, L, S, style: st.style, pitch, overhang, roof: group };
}

/** a frame at the origin from a span (v), a length (u) and a plate height: framing with no roof picked */
const frameFromSizes = (a) => ({ o: [0, 0, a.plate], U: [1, 0, 0], V: [0, 1, 0], L: a.length, S: a.span, style: a.style, pitch: a.pitch, overhang: a.overhang });

// ---- the plan: members, in the roof's frame ----------------------------------------------------------------------

/** a member: its profile ([s, z] points) in the vertical plane through plan point `at` ([u, v]) along `dir` */
const member = (name, at, dir, profile, thick = THICK) => ({ name, at, dir, profile: ccw(profile), thick });

/**
 * A rafter's profile, s from its tail to its head: its bottom edge rises k a unit run and crosses the plate at `seat`
 * (the birdsmouth: a level cut on the plate from s = 0 to seat, and a plumb cut at s = 0), its depth `D` measured plumb.
 */
function rafterProfile(tail, head, k, D, seat) {
  const bot = (s) => (s - seat) * k;
  const top = (s) => bot(s) + D;
  const pts = [];
  if (seat > EPS && tail < -EPS) pts.push([tail, bot(tail)], [0, bot(0)], [0, 0], [seat, 0]);
  else if (seat > EPS) pts.push([0, 0], [seat, 0]);
  else pts.push([tail, bot(tail)]);
  pts.push([head, bot(head)], [head, top(head)], [tail, top(tail)]);
  return pts;
}

/** a ceiling joist across the span at u, its top corners cut where the roof comes down to meet it */
function joist(u, S, d, heel, k) {
  const cut = heel >= d ? 0 : (d - heel) / k;
  const profile = cut > 0 ? [[0, 0], [S, 0], [S, heel], [S - cut, d], [cut, d], [0, heel]] : [[0, 0], [S, 0], [S, d], [0, d]];
  return member("Ceiling joist", [u, 0], [0, 1], profile);
}

/**
 * Rafter framing for a gable, hip or shed: [members], or { error }. a: { size, spacing, joists }.
 * Common rafters sit on the plate with a birdsmouth one plate wide; a hip's hips are one size deeper, and its jacks
 * run from the wall to the hip.
 */
function planRafters(F, a) {
  const k = Math.tan((F.pitch * Math.PI) / 180);
  const d = SIZES[a.size];
  const D = plumb(d, k);
  const seat = PLATE;
  const heel = D - seat * k; // the rafter's top, plumb over the wall's outside face
  if (heel < d / 3) return { error: `At ${F.pitch}° a ${a.size} rafter's birdsmouth would cut away too much of it. Use a deeper rafter.` };
  const R = F.S / 2;
  const tail = -F.overhang;
  const out = [];
  const rafter = (name, at, dir, head) => out.push(member(name, at, dir, rafterProfile(tail, head, k, D, seat)));
  const jd = SIZES[JOIST];
  // a ceiling joist beside each rafter in [a, b] along u, on the side away from the nearer end
  const joists = (us, ok = () => true) => {
    for (const c of us) {
      const u = c + THICK <= F.L - THICK / 2 ? c + THICK : c - THICK;
      if (ok(u)) out.push(joist(u, F.S, jd, heel, k));
    }
  };

  if (F.style === "shed") {
    if (F.S + F.overhang > 12) return { error: "A shed rafter that long needs a beam partway; frame it as a gable or frame it by hand." };
    for (const c of centres(0, F.L, a.spacing)) rafter("Rafter", [c, 0], [0, 1], F.S + F.overhang);
    return out;
  }
  const rb = THICK; // the ridge board's thickness
  const head = R - rb / 2;
  const ridge = (u0, u1) => out.push(member("Ridge board", [u0, R], [1, 0], [[0, head * k - seat * k], [u1 - u0, head * k - seat * k], [u1 - u0, head * k - seat * k + D], [0, head * k - seat * k + D]], rb));

  if (F.style === "gable") {
    const us = centres(0, F.L, a.spacing);
    for (const c of us) {
      rafter("Rafter", [c, 0], [0, 1], head);
      rafter("Rafter", [c, F.S], [0, -1], head);
    }
    ridge(0, F.L);
    if (a.joists) joists(us);
    return out;
  }

  // a hip: the ridge between the hips (none on a square: the hips meet in the middle)
  const r0 = R;
  const r1 = F.L - R;
  if (r1 - r0 > THICK) ridge(r0, r1);
  // the long sides: commons under the ridge (the king commons at its ends), jacks out to the hips
  const along = centres(0, F.L, a.spacing, r1 - r0 > THICK ? [r0, r1] : [F.L / 2]);
  for (const c of along) {
    const toEnd = Math.min(c, F.L - c);
    const common = toEnd >= R - THICK / 2 - 1e-9;
    const run = common ? head : toEnd - THICK;
    if (run < seat + MIN_SHORT) continue;
    rafter(common ? "Rafter" : "Jack rafter", [c, 0], [0, 1], run);
    rafter(common ? "Rafter" : "Jack rafter", [c, F.S], [0, -1], run);
  }
  // the ends: a king common up the middle to the ridge's end, jacks either side out to the hips
  for (const c of centres(0, F.S, a.spacing, [R])) {
    const king = Math.abs(c - R) < 1e-6;
    const run = king ? R - (r1 - r0 > THICK ? 0 : THICK / 2) : Math.min(c, F.S - c) - THICK;
    if (run < seat + MIN_SHORT) continue;
    rafter(king ? "Rafter" : "Jack rafter", [0, c], [1, 0], run);
    rafter(king ? "Rafter" : "Jack rafter", [F.L, c], [-1, 0], run);
  }
  // the hips, one size deeper, along the diagonals: their tops on the line where the slopes meet
  const hipSize = nextSize(a.size);
  const kh = k / Math.SQRT2;
  const Dh = plumb(SIZES[hipSize], kh);
  const hipSeat = (Dh - heel) / kh; // where the hip's bottom edge comes down to the plate
  const hipRun = R * Math.SQRT2 - THICK;
  const hipProfile = rafterProfile(tail * Math.SQRT2, hipRun, kh, Dh, hipSeat);
  const s = Math.SQRT1_2;
  for (const [at, dir] of [[[0, 0], [s, s]], [[F.L, 0], [-s, s]], [[F.L, F.S], [-s, -s]], [[0, F.S], [s, -s]]]) out.push(member(`Hip rafter (${hipSize})`, at, dir, hipProfile));
  // joists where the hip ends leave room over them
  if (a.joists) joists(along, (u) => heel + Math.min(u, F.L - u) * k >= jd);
  return out;
}

/**
 * Trusses over a gable: [members], or { error }. a: { truss, chord, web, spacing }. The top chords' undersides run
 * from the heels (on the plate at the wall's outside face) to the apex; the webs are cut to meet the chords.
 */
function planTrusses(F, a) {
  if (F.style !== "gable") return { error: "Trusses frame gable roofs. Frame a hip or a shed with rafters." };
  const k = Math.tan((F.pitch * Math.PI) / 180);
  const S = F.S;
  const R = S / 2;
  const dc = SIZES[a.chord];
  const Dc = plumb(dc, k);
  const ww = SIZES[a.web];
  const scissor = a.truss === "Scissor";
  const k2 = k / 2; // a scissor's bottom chords rise at half the pitch
  const Dbc = scissor ? plumb(dc, k2) : dc;
  // the chords' inner edges, as lines { p, d } in the truss's plane
  const TL = { p: [0, 0], d: [1, k] };
  const TR = { p: [S, 0], d: [-1, k] };
  const BOT = scissor ? [{ p: [0, Dbc], d: [1, k2] }, { p: [S, Dbc], d: [-1, k2] }] : [{ p: [0, dc], d: [1, 0] }];
  const inner = scissor ? R * (k - k2) - Dbc : R * k - dc; // the room under the apex
  if (inner < MIN_INSIDE) return { error: `At ${F.pitch}° there's no room inside a ${a.truss} truss this narrow for its webs. Use a steeper pitch, or rafters.` };
  if (S > MAX_TRUSS_SPAN) return { error: `Trusses that long are engineered to order. Frame up to a ${MAX_TRUSS_SPAN} m span here.` };

  // both chord edges are a peak (the lower of two lines, or one line): a point on one is on the lower line there
  const on = (line, s) => [s, line.p[1] + ((s - line.p[0]) / line.d[0]) * line.d[1]];
  const lowest = (pts) => pts.reduce((a, b) => (b[1] < a[1] ? b : a));
  const bottomAt = (s) => lowest(BOT.map((l) => on(l, s)));
  const topAt = (s) => lowest([on(TL, s), on(TR, s)]);
  // how far along p + t·d the line is (null if they run side by side)
  const along = (p, d, line) => {
    const den = d[0] * line.d[1] - d[1] * line.d[0];
    return Math.abs(den) < 1e-9 ? null : ((line.p[0] - p[0]) * line.d[1] - (line.p[1] - p[1]) * line.d[0]) / den;
  };
  // a web from A (on the bottom chord's top) to B (under the top chord), ww deep: each edge runs from the bottom
  // chord (the nearest line to its start) up to the first top chord line it meets
  const web = (A, B) => {
    const d = unit([B[0] - A[0], B[1] - A[1], 0]);
    const n = [-d[1], d[0]];
    const edge = (sign) => {
      const p = [A[0] + (sign * n[0] * ww) / 2, A[1] + (sign * n[1] * ww) / 2];
      const at = (t) => [p[0] + d[0] * t, p[1] + d[1] * t];
      const ts = (lines) => lines.map((l) => along(p, d, l)).filter((t) => t != null);
      const lo = ts(BOT).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
      const hi = Math.min(...ts([TL, TR]).filter((t) => t > 0));
      return [at(lo), at(hi)];
    };
    const [a, b] = [edge(-1), edge(1)];
    return [a[0], a[1], b[1], b[0]];
  };
  const webs = {
    Fink: [[S / 3, S / 4], [S / 3, R], [(2 * S) / 3, R], [(2 * S) / 3, (3 * S) / 4]],
    Howe: [[S / 4, S / 4], [R, R], [(3 * S) / 4, (3 * S) / 4], [R, S / 4], [R, (3 * S) / 4]],
    "King post": [[R, R]],
    Scissor: [[R, R], [R, S / 4], [R, (3 * S) / 4]],
  }[a.truss];

  const tail = -F.overhang;
  const left = [[tail, tail * k], [R, R * k], [R, R * k + Dc], [tail, tail * k + Dc]];
  const right = left.map(([s, z]) => [S - s, z]);
  const bottom = scissor
    ? [[[0, 0], [R, R * k2], [R, R * k2 + Dbc], [Dbc / (k - k2), (Dbc / (k - k2)) * k]], null]
    : [[[0, 0], [S, 0], [S - dc / k, dc], [dc / k, dc]]];
  if (scissor) bottom[1] = bottom[0].map(([s, z]) => [S - s, z]);
  const out = [];
  for (const c of centres(0, F.L, a.spacing)) {
    const at = [c, 0];
    out.push(member("Top chord", at, [0, 1], left), member("Top chord", at, [0, 1], right));
    for (const b of bottom) out.push(member("Bottom chord", at, [0, 1], b));
    for (const [sa, sb] of webs) out.push(member("Web", at, [0, 1], web(bottomAt(sa), topAt(sb))));
  }
  return out;
}

/** the framing's top, plumb over the wall's outside face: how far the roof would sit above the plate on it */
function heelOf(F, a) {
  const k = Math.tan((F.pitch * Math.PI) / 180);
  return a.system === TRUSSES ? plumb(SIZES[a.chord], k) : plumb(SIZES[a.size], k) - PLATE * k;
}

// ---- building --------------------------------------------------------------------------------------------------

/** the six (or more) faces of a member, outward, in the model */
function memberFaces(F, m) {
  // the member's plane: along dir, across it n = Z × dir (so dir, Z, n turn left-handed: a counter-clockwise profile
  // faces -n, outward on the near side)
  const dir = add(mul(F.U, m.dir[0]), mul(F.V, m.dir[1]));
  const n = [-dir[1], dir[0], 0];
  const base = add(F.o, mul(F.U, m.at[0]), mul(F.V, m.at[1]));
  const P = (s, z, w) => add(base, mul(dir, s), mul(n, w), [0, 0, z]);
  const f = m.profile.map(([s, z]) => P(s, z, -m.thick / 2));
  const b = m.profile.map(([s, z]) => P(s, z, m.thick / 2));
  const items = [f, [...b].reverse()];
  for (let i = 0; i < f.length; i++) {
    const j = (i + 1) % f.length;
    items.push([f[i], b[i], b[j], f[j]]);
  }
  return items;
}

/** builds the plan as one "Roof framing" group of named member groups: { group, members } */
async function build(ctx, F, plan) {
  await ctx.run({ cmd: "material", name: MATERIAL[0], color: MATERIAL[1], roughness: 0.8 });
  const g = await ctx.run({ cmd: "begin_group", name: "Roof framing" });
  const ids = [];
  try {
    for (const m of plan) {
      const r = await ctx.run({ cmd: "begin_group", name: m.name });
      await ctx.run({ cmd: "polygons", exact: true, items: memberFaces(F, m) });
      await ctx.run({ cmd: "end_group" });
      ids.push(r.group);
    }
    await ctx.run({ cmd: "paint", ids, material: MATERIAL[0] });
  } finally {
    await ctx.run({ cmd: "end_group" });
  }
  return { group: g.group, members: plan.length };
}

// what each framing was built from, by its group: { [group]: { F, a } }
async function remembered(ctx) {
  const r = await ctx.run({ cmd: "plugin_data", plugin: PLUGIN });
  try {
    const all = JSON.parse((r && r.value) || "{}");
    return all && typeof all === "object" ? all : {};
  } catch {
    return {};
  }
}
const remember = (ctx, all) => ctx.run({ cmd: "plugin_data", plugin: PLUGIN, value: JSON.stringify(all) });

/** frames F with settings a, in place of `old` (a framing group) if given: { group, members, counts } or { error } */
async function frame(ctx, F, a, old) {
  const plan = a.system === TRUSSES ? planTrusses(F, a) : planRafters(F, a);
  if (plan.error) return plan;
  if (plan.length > MAX_MEMBERS) return { error: `That's ${plan.length} members; the most in one roof is ${MAX_MEMBERS}. Use a wider spacing.` };
  const all = await remembered(ctx);
  if (old != null) {
    await ctx.run({ cmd: "delete", ids: [old] });
    delete all[old];
  }
  const r = await build(ctx, F, plan);
  if (F.roof != null) {
    if (a.hide) await ctx.run({ cmd: "hide", ids: [F.roof] });
    else await ctx.run({ cmd: "unhide", ids: [F.roof] });
  }
  all[r.group] = { F, a };
  await remember(ctx, all);
  const counts = {};
  for (const m of plan) counts[m.name] = (counts[m.name] || 0) + 1;
  return { ...r, counts, heel: heelOf(F, a) };
}

// ---- the form ----------------------------------------------------------------------------------------------------

function defaults(units) {
  return { system: RAFTERS, size: "2x8", spacing: imperial(units) ? SPACING.imperial : SPACING.metric, joists: true, truss: "Fink", chord: "2x4", web: "2x4", hide: true };
}

function fields(a, F) {
  const sizes = [];
  if (!F) {
    sizes.push(
      { id: "style", label: "Roof", type: "choice", options: Object.keys(STYLE_OF), value: "Gable", section: "The roof" },
      { id: "span", label: "Span (wall to wall, across the ridge)", type: "length", value: 6, min: 1, max: 30 },
      { id: "length", label: "Length (along the ridge)", type: "length", value: 8, min: 1, max: 60 },
      { id: "pitch", label: "Pitch (degrees)", type: "number", value: 30, min: MIN_PITCH, max: MAX_PITCH },
      { id: "overhang", label: "Overhang", type: "length", value: 0.4, min: 0, max: 1.5 },
      { id: "plate", label: "Top of the walls", type: "length", value: 2.7, min: 0, max: 50 },
    );
  }
  return [
    ...sizes,
    { id: "system", label: "Frame it with", type: "choice", options: [RAFTERS, TRUSSES], value: a.system, section: "Framing" },
    { id: "spacing", label: "Spacing (on centre)", type: "length", value: a.spacing, min: 0.2, max: 1.2 },
    { id: "size", label: "Rafters", type: "choice", options: SIZE_NAMES.slice(1), value: a.size, section: "Rafters", hint: "Hip rafters are one size deeper" },
    { id: "joists", label: `Ceiling joists (${JOIST})`, type: "check", value: a.joists },
    { id: "truss", label: "Truss", type: "choice", options: TRUSS_TYPES, value: a.truss, section: "Trusses (gable roofs)" },
    { id: "chord", label: "Chords", type: "choice", options: SIZE_NAMES.slice(0, 3), value: a.chord },
    { id: "web", label: "Webs", type: "choice", options: SIZE_NAMES.slice(0, 2), value: a.web },
    ...(F && F.roof != null ? [{ id: "hide", label: "Hide the roof", type: "check", value: a.hide, section: "The roof" }] : []),
  ];
}

const settingsFrom = (r, a) => ({
  system: r.system === TRUSSES ? TRUSSES : RAFTERS,
  size: SIZES[r.size] ? r.size : a.size,
  spacing: r.spacing,
  joists: !!r.joists,
  truss: TRUSS_TYPES.includes(r.truss) ? r.truss : a.truss,
  chord: SIZES[r.chord] ? r.chord : a.chord,
  web: SIZES[r.web] ? r.web : a.web,
  hide: r.hide == null ? a.hide : !!r.hide,
});

function said(F, r, fmt) {
  const list = Object.entries(r.counts).map(([name, n]) => `${n} ${name.toLowerCase()}${n === 1 ? "" : "s"}`.replace(/(\w+) \((\w+)\)s$/, "$1s ($2)"));
  return `Framed the ${STYLE_NAME[F.style].toLowerCase()} roof, ${fmt(F.S)} by ${fmt(F.L)} at ${F.pitch}°: ${list.join(", ")}. Its top sits ${fmt(r.heel)} over the plate at the walls. File › Plugins › Cut list… lists the lumber.`;
}

// ---- commands ----------------------------------------------------------------------------------------------------

sketchcraft.command("roof-framing", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const picked = (ctx.selection && ctx.selection.groups) || [];
  if (picked.length > 1) return ctx.toast("Pick one roof (or one roof's framing) to frame.");
  let F = null;
  let old = null;
  let a = defaults(ctx.units);
  const all = await remembered(ctx);
  if (picked.length === 1) {
    const id = picked[0];
    const known = all[id] || Object.entries(all).map(([g, e]) => (e.F && e.F.roof === id ? { ...e, group: Number(g) } : null)).find(Boolean);
    if (known) {
      // framing built before: its roof and settings, rebuilt in place
      F = known.F;
      a = settingsFrom(known.a, a);
      old = all[id] ? id : known.group;
    } else {
      F = await roofFrame(ctx, id);
      if (F.error) return ctx.toast(F.error);
    }
  }
  const title = F ? `Frame the ${STYLE_NAME[F.style].toLowerCase()} roof, ${fmt(F.S)} by ${fmt(F.L)} at ${F.pitch}°` : "Frame a roof";
  const text = F
    ? old != null
      ? "Change what you like: the framing is built again in its place."
      : "Every member is its own part, so Cut list counts the lumber. The framing sits on the walls' top plate; a roof on it would sit a little higher than the Roof tool's (by the heel, said when it's built)."
    : "No roof picked: give its span, length and pitch, and the framing is built at the origin. Or pick a roof the Roof tool built, and frame that.";
  const r = await ctx.ask({ title, text, ok: "Frame", fields: fields(a, F) });
  if (!r) return;
  if (!F) {
    const pitch = Number(r.pitch);
    F = frameFromSizes({ style: STYLE_OF[r.style] || "gable", span: r.span, length: r.length, pitch, overhang: r.overhang, plate: r.plate });
    if (F.style === "hip" && F.L < F.S) return ctx.toast("A hip roof's length (along the ridge) is at least its span. Swap them.");
  }
  a = settingsFrom(r, a);
  try {
    ctx.progress("Framing the roof…");
    const done = await frame(ctx, F, a, old);
    if (done.error) return ctx.toast(done.error);
    ctx.select({ groups: [done.group] });
    ctx.toast(said(F, done, fmt));
  } catch (e) {
    ctx.toast("Couldn't frame the roof: " + e.message);
  }
});

// "Roof framing: sample": three small buildings, roofed by the Roof tool and framed: a gable on rafters, a hip on
// rafters and a gable on Fink trusses, the roofs hidden so the framing shows.
sketchcraft.command("roof-framing-sample", async (ctx) => {
  const fmt = lengthFormatter(ctx.units);
  const s = SAMPLE;
  const a = defaults(ctx.units);
  const builds = [
    ["gable", { ...a }],
    ["hip", { ...a }],
    ["gable", { ...a, system: TRUSSES, truss: "Fink", spacing: SPACING.metric }],
  ];
  try {
    const t0 = Date.now();
    const made = [];
    const counts = [];
    for (let i = 0; i < builds.length; i++) {
      const [style, settings] = builds[i];
      const x0 = i * (s.length + s.gap);
      const h = s.wall / 2; // the walls' centre lines, so the outside faces are the footprint
      const corners = [[x0 + h, h], [x0 + s.length - h, h], [x0 + s.length - h, s.span - h], [x0 + h, s.span - h]];
      const wall = await ctx.run({ cmd: "wall", points: corners.map(([x, y]) => [x, y, 0]), thickness: s.wall, height: s.height, closed: true });
      if (!wall || wall.ok === false) throw new Error((wall && wall.error) || "no walls");
      // the roof over a face on the walls, drawn in a group of its own and taken away again
      const scratch = await ctx.run({ cmd: "begin_group", name: "Roof outline" });
      const top = await ctx.run({ cmd: "rect", from: [x0, 0, s.height], to: [x0 + s.length, s.span, s.height] });
      await ctx.run({ cmd: "end_group" });
      const roof = await ctx.run({ cmd: "roof", face: top.face, kind: style, pitch: s.pitch, overhang: s.overhang });
      await ctx.run({ cmd: "delete", ids: [scratch.group] });
      if (!roof || roof.ok === false) throw new Error((roof && roof.error) || "no roof");
      const F = await roofFrame(ctx, roof.group);
      if (F.error) throw new Error(F.error);
      const r = await frame(ctx, F, settings, null);
      if (r.error) throw new Error(r.error);
      made.push(wall.group, r.group);
      counts.push(r.members);
    }
    ctx.select({ groups: made });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    ctx.toast(`Framed three roofs, each ${fmt(s.span)} by ${fmt(s.length)} at ${s.pitch}°: a gable on rafters (${counts[0]} members), a hip on rafters (${counts[1]}) and a gable on Fink trusses (${counts[2]}), in ${secs} s. Their roofs are hidden: Edit › Unhide all shows them.`);
  } catch (e) {
    ctx.toast("Couldn't build the sample: " + e.message);
  }
});

