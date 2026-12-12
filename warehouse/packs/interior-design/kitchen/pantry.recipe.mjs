import { assemble } from "../../../kit/model.mjs";
import { cabinet } from "../../../kit/fixtures.mjs";
import { BASE_CABINET_DEPTH } from "../../../kit/dimensions.mjs";
import { HANDLE_PROTRUSION } from "../../../kit/shapes.mjs";

const LOWER_SHARE = 0.4;
const DOOR_TARGET_WIDTH = 0.5;

export const meta = {
  id: "pantry",
  name: "Pantry cabinet",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "pantry", "tall cabinet", "storage", "cabinet", "furniture"],
  description: "A tall kitchen pantry cabinet: a white box on a toe kick with a lower and an upper tier of oak doors and chrome pulls. 60 cm wide, 60 cm deep and 2.1 m tall by default.",
  params: {
    width: { default: 0.6, min: 0.45, max: 1.2, unit: "m" },
    depth: { default: BASE_CABINET_DEPTH, min: 0.4, max: 0.7, unit: "m" },
    height: { default: 2.1, min: 1.8, max: 2.4, unit: "m" },
  },
  size: (p) => [p.width, p.depth + HANDLE_PROTRUSION, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a kitchen pantry cabinet", "a tall 60 cm pantry with doors", "a 2.1 m tall kitchen storage cabinet"] },
  wide: { params: { width: 0.9 }, requests: ["a wide 90 cm pantry with double doors", "a large kitchen pantry cabinet with four doors"] },
  slim: { params: { width: 0.45, depth: 0.5 }, requests: ["a slim 45 cm pantry cabinet", "a narrow tall kitchen cabinet"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height }) => {
  const count = Math.max(1, Math.round(width / DOOR_TARGET_WIDTH));
  return [cabinet(k, { at: [0, 0, 0], w: width, d: depth, h: height, rows: [{ type: "doors", share: LOWER_SHARE, count }, { type: "doors", share: 1 - LOWER_SHARE, count }] })];
});
