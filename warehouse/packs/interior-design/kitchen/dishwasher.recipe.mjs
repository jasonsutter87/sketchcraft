import { assemble } from "../../../kit/model.mjs";
import { APPLIANCE_FINISH, PULL_BAR_REACH, pullBar } from "../../../kit/fixtures.mjs";

const HEIGHT = 0.84;
const DEPTH = 0.6;
const DOOR = { thickness: 0.03, inset: 0.01 };
const CONTROL = { height: 0.08, thickness: 0.005 }; // the dark control strip along the top of the door
const PLINTH = { height: 0.08, inset: 0.02 };
const HANDLE_LENGTH_SHARE = 0.75;

export const meta = {
  id: "dishwasher",
  name: "Dishwasher",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "dishwasher", "appliance", "built-in", "stainless", "fixture"],
  description: "A built-in dishwasher: a front-loading door with a dark control strip along the top and a chrome bar handle. 60 cm wide, 60 cm deep and 84 cm tall by default, to fit under a counter. Choose the finish.",
  params: {
    width: { default: 0.6, min: 0.45, max: 0.65, unit: "m" },
    finish: APPLIANCE_FINISH,
  },
  size: (p) => [p.width, DEPTH + PULL_BAR_REACH, HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a dishwasher", "a stainless steel built-in dishwasher, 60 cm", "a kitchen dishwasher with a handle"] },
  slim: { params: { width: 0.45 }, requests: ["a slim 45 cm dishwasher", "a narrow built-in dishwasher"] },
  black: { params: { finish: "black" }, requests: ["a black dishwasher", "a 60 cm dishwasher in black"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, finish }) => {
  const doorW = W - 2 * DOOR.inset, doorH = HEIGHT - PLINTH.height - DOOR.inset, frontY = -DEPTH / 2;
  return [
    k.box("Plinth", { at: [0, 0, 0], size: [W - 2 * PLINTH.inset, DEPTH - 2 * PLINTH.inset, PLINTH.height], mat: "castIron" }),
    k.box("Body", { at: [0, DOOR.thickness / 2, PLINTH.height], size: [W, DEPTH - DOOR.thickness, HEIGHT - PLINTH.height], mat: finish }),
    k.box("Door", { at: [0, frontY + DOOR.thickness / 2, PLINTH.height], size: [doorW, DOOR.thickness, doorH], mat: finish }),
    k.box("Controls", { at: [0, frontY - CONTROL.thickness / 2, HEIGHT - DOOR.inset - CONTROL.height], size: [doorW, CONTROL.thickness, CONTROL.height], mat: "black" }),
    pullBar(k, { at: [0, frontY, HEIGHT - DOOR.inset - CONTROL.height - 0.06], length: doorW * HANDLE_LENGTH_SHARE }),
  ];
});
