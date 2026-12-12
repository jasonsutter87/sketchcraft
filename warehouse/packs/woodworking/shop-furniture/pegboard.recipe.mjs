import { assemble } from "../../../kit/model.mjs";

const PANEL = 0.006;
const FURRING = { thickness: 0.019, width: 0.038 };
const HOOK = { reach: 0.08, size: 0.008 };
const HOOK_Z_FROM_TOP = 0.15;
const HOOK_ROW_GAP = 0.5;
const HOOK_X = [-0.35, -0.15, 0.05, 0.12, 0.19]; // as fractions of the width; the tools hang from these
const SHELF = { x: 0.33, width: 0.3, depth: HOOK.reach, thickness: 0.019, bracket: 0.02, drop: 0.07, heightShare: 0.35 };
const TOOL_THICKNESS = 0.02;
const TOOL_RISE = 0.02; // a tool's top stands this far above its hook: the hook goes through its hole
const FRONT = FURRING.thickness + PANEL; // how far the board stands out from the wall

export const meta = {
  id: "pegboard",
  name: "Pegboard tool wall",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "pegboard", "tool wall", "storage", "hooks", "shop"],
  description: "A hardboard pegboard on furring strips with a row of hooks, a hammer, a handsaw, wrenches and a small shelf hung on it. 1.2 m wide and 1.2 m tall by default; the back is on the wall plane (y = 0).",
  params: {
    width: { default: 1.2, min: 0.6, max: 2.4, unit: "m" },
    height: { default: 1.2, min: 0.6, max: 2.4, unit: "m" },
    tools: { default: 1, options: [0, 1] },
  },
  size: (p) => [p.width, FRONT + HOOK.reach, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a pegboard", "a 1.2 m pegboard tool wall with tools hung on it", "a workshop pegboard with hooks and a shelf"] },
  empty: { params: { tools: 0 }, requests: ["an empty pegboard with hooks", "a bare 1.2 m pegboard panel"] },
  long: { params: { width: 2.4, height: 0.9 }, requests: ["a long 2.4 m pegboard tool wall", "a wide shop pegboard over the bench"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, tools }) => {
  const boardY = -FRONT, hookY = boardY - HOOK.reach / 2, toolY = boardY - HOOK.reach + TOOL_THICKNESS / 2;
  const rows = [H - HOOK_Z_FROM_TOP, ...(H - HOOK_Z_FROM_TOP - HOOK_ROW_GAP > HOOK_ROW_GAP / 2 ? [H - HOOK_Z_FROM_TOP - HOOK_ROW_GAP] : [])];
  const hang = (name, x, ...parts) => k.group(name, ...parts.map(([w, len, drop, mat]) => k.box("Part", { at: [x, toolY, rows[0] + TOOL_RISE - drop - len], size: [w, TOOL_THICKNESS, len], mat })));
  const hammer = (x) => hang("Hammer", x, [0.14, 0.04, 0, "steel"], [0.03, 0.3, 0.04, "walnut"]);
  const saw = (x) => hang("Handsaw", x, [0.1, 0.1, 0, "walnut"], [0.1, 0.45, 0.1, "steel"]);
  const wrench = (x, len) => hang("Wrench", x, [0.05, 0.04, 0, "chrome"], [0.022, len, 0.04, "chrome"]);
  return [
    k.group("Furring", ...[0.1, 0.5, 0.9].map((f) => k.box("Strip", { at: [-W / 2 + W * f, -FURRING.thickness / 2, 0], size: [FURRING.width, FURRING.thickness, H], mat: "pine" }))),
    k.box("Board", { at: [0, boardY + PANEL / 2, 0], size: [W, PANEL, H], mat: "hardboard" }),
    k.group("Hooks", ...rows.flatMap((z, r) => HOOK_X.map((f, i) => k.box(`Hook ${r * HOOK_X.length + i + 1}`, { at: [f * W, hookY, z], size: [HOOK.size, HOOK.reach, HOOK.size], mat: "steel" })))),
    k.group("Shelf",
      k.box("Board", { at: [SHELF.x * W, boardY - SHELF.depth / 2, H * SHELF.heightShare], size: [SHELF.width, SHELF.depth, SHELF.thickness], mat: "pine" }),
      ...[-1, 1].map((s) => k.beam("Bracket", { c: SHELF.x * W + s * (SHELF.width / 2 - SHELF.bracket), width: SHELF.bracket, from: [boardY, H * SHELF.heightShare - SHELF.drop], to: [boardY - SHELF.depth + SHELF.bracket, H * SHELF.heightShare], t: SHELF.bracket, mat: "steel" }))),
    ...(tools ? [k.group("Tools", hammer(HOOK_X[0] * W), saw(HOOK_X[1] * W), wrench(HOOK_X[2] * W, 0.22), wrench(HOOK_X[3] * W, 0.18), wrench(HOOK_X[4] * W, 0.15))] : []),
  ];
});
