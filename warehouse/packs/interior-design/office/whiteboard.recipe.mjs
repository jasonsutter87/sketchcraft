import { assemble } from "../../../kit/model.mjs";
import { casters, CASTER } from "../../../kit/fixtures.mjs";

const FRAME = { width: 0.03, depth: 0.03 };
const FACE = { depth: 0.01 };
const TRAY = { depth: 0.07, height: 0.03 };
const UPRIGHT = { width: 0.04, depth: 0.04, gap: 0.01 };
const FOOT = { length: 0.7, width: 0.05, height: 0.05 };
const BOARD_BOTTOM = 0.9;

export const meta = {
  id: "whiteboard",
  name: "Whiteboard on stand",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "whiteboard", "presentation", "meeting", "stand", "mobile"],
  description: "A mobile whiteboard: a white writing surface in an aluminium frame with a marker tray, held between two uprights on T feet with casters. The board's bottom edge is 90 cm up. 1.2 x 0.9 m board by default (1.8 m tall overall).",
  params: {
    boardWidth: { default: 1.2, min: 0.6, max: 2.4, unit: "m" },
    boardHeight: { default: 0.9, min: 0.45, max: 1.2, unit: "m" },
  },
  size: (p) => [p.boardWidth + 2 * (UPRIGHT.gap + (UPRIGHT.width + FOOT.width) / 2), FOOT.length, BOARD_BOTTOM + p.boardHeight],
};

export const variants = {
  default: { params: {}, requests: ["a whiteboard on a stand", "a mobile 1.2 m whiteboard with casters", "a rolling office whiteboard"] },
  large: { params: { boardWidth: 1.8, boardHeight: 1.2 }, requests: ["a large 1.8 m rolling whiteboard", "a big mobile presentation whiteboard"] },
  small: { params: { boardWidth: 0.9, boardHeight: 0.6 }, requests: ["a small 90 cm whiteboard on a stand", "a compact mobile whiteboard"] },
};

export const build = (input) => assemble(meta, input, (k, { boardWidth: W, boardHeight: H }) => {
  const top = BOARD_BOTTOM + H, uprightX = W / 2 + UPRIGHT.gap + UPRIGHT.width / 2, f = FRAME.width;
  const frameBar = (name, at, size) => k.box(name, { at, size, mat: "steel" });
  return [
    k.group("Board",
      k.box("Face", { at: [0, 0, BOARD_BOTTOM + f], size: [W - 2 * f, FACE.depth, H - 2 * f], mat: "white" }),
      k.group("Frame",
        frameBar("Top", [0, 0, top - f], [W, FRAME.depth, f]), frameBar("Bottom", [0, 0, BOARD_BOTTOM], [W, FRAME.depth, f]),
        frameBar("Left", [-W / 2 + f / 2, 0, BOARD_BOTTOM + f], [f, FRAME.depth, H - 2 * f]), frameBar("Right", [W / 2 - f / 2, 0, BOARD_BOTTOM + f], [f, FRAME.depth, H - 2 * f])),
      k.box("Tray", { at: [0, FRAME.depth / 2 - TRAY.depth / 2, BOARD_BOTTOM - TRAY.height], size: [W, TRAY.depth, TRAY.height], mat: "steel" })),
    k.group("Stand", ...[-1, 1].map((s) => k.group("Side",
      k.box("Upright", { at: [s * uprightX, 0, FOOT.height + CASTER.height], size: [UPRIGHT.width, UPRIGHT.depth, top - 0.1 - FOOT.height - CASTER.height], mat: "steel" }),
      k.box("Foot", { at: [s * uprightX, 0, CASTER.height], size: [FOOT.width, FOOT.length, FOOT.height], mat: "steel" })))),
    casters(k, { positions: [-1, 1].flatMap((s) => [-1, 1].map((e) => [s * uprightX, e * (FOOT.length / 2 - 0.05)])) }),
  ];
});
