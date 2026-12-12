import { assemble } from "../../../kit/model.mjs";
import { cabinet } from "../../../kit/fixtures.mjs";
import { HANDLE_PROTRUSION } from "../../../kit/shapes.mjs";

const FINISHES = ["steel", "black", "paintedWhite"];
const PLINTH = 0.04;
const BASE_HEIGHT = 0.12; // a cabinet's height is this plus the drawers' share
const DRAWER_HEIGHT = 0.3;

export const meta = {
  id: "filing-cabinet",
  name: "Filing cabinet",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "filing cabinet", "file drawers", "storage", "drawers", "steel"],
  description: "A vertical file cabinet: stacked file drawers with bar pulls in a steel box on a low plinth. Two drawers (72 cm tall) by default; four make it 1.32 m. 46 cm wide and 62 cm deep. Choose the finish.",
  params: {
    drawers: { default: 2, min: 2, max: 5, unit: "count" },
    width: { default: 0.46, min: 0.38, max: 0.95, unit: "m" },
    finish: { default: "steel", options: FINISHES },
  },
  size: (p) => [p.width, 0.62 + HANDLE_PROTRUSION, BASE_HEIGHT + p.drawers * DRAWER_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a filing cabinet", "a two drawer steel file cabinet", "a vertical file cabinet for the office"] },
  tall: { params: { drawers: 4, finish: "black" }, requests: ["a four drawer filing cabinet, black", "a tall 1.32 m file cabinet"] },
  lateral: { params: { drawers: 3, width: 0.9, finish: "paintedWhite" }, requests: ["a three drawer lateral file cabinet, white", "a wide 90 cm lateral filing cabinet"] },
};

export const build = (input) => assemble(meta, input, (k, { drawers, width, finish }) => [
  cabinet(k, { at: [0, 0, 0], w: width, d: 0.62, h: BASE_HEIGHT + drawers * DRAWER_HEIGHT, toe: PLINTH, rows: [{ type: "drawers", share: 1, count: drawers }], mat: finish, frontMat: finish }),
]);
