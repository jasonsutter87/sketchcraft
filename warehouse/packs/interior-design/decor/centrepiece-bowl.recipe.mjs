import { assemble } from "../../../kit/model.mjs";
import { orb } from "../../../kit/fixtures.mjs";

const GLAZES = ["paintedWhite", "glazeBlue", "terracotta", "black"];
const FOOT = { radius: 0.06, height: 0.015 };
const BODY = { height: 0.075, wall: 0.015, floor: 0.015 };
const BOWL_HEIGHT = FOOT.height + BODY.height;
const FLOOR_Z = BOWL_HEIGHT - BODY.height + BODY.floor; // top of the bowl's floor: where the contents rest
// the contents: [x, y, layer] in units of the orb radius; the second layer sits in the dips of the first
const FRUIT = { radius: 0.04, layout: [[0, 0, 0], [1.6, 0, 0], [-1.6, 0, 0], [0, 1.6, 0], [0, -1.6, 0], [0.8, 0.8, 1], [-0.8, -0.8, 1]], mats: ["signalRed", "leaf", "terracotta", "leaf", "signalRed", "terracotta", "signalRed"] };
const ORBS = { radius: 0.05, layout: [[0, 0, 0], [1.7, 0.5, 0], [-0.4, 1.6, 0]], mats: ["white", "white", "white"] };
const CONTENTS = { fruit: FRUIT, orbs: ORBS };
const LAYER_RISE = 1.2; // a second-layer orb sits this many radii above the first layer's base
const contentsTop = (kind) => (kind === "none" ? 0 : FLOOR_Z + (CONTENTS[kind].layout.some(([, , layer]) => layer) ? LAYER_RISE : 0) * CONTENTS[kind].radius + 2 * CONTENTS[kind].radius);

export const meta = {
  id: "centrepiece-bowl",
  name: "Centrepiece bowl",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "bowl", "centrepiece", "fruit bowl", "table decor", "ceramic"],
  description: "A ceramic bowl on a small foot for the middle of a table, filled with fruit or decorative white spheres or left empty. 32 cm across and 9 cm tall by default (fruit stands higher). Choose the glaze.",
  params: {
    diameter: { default: 0.32, min: 0.2, max: 0.6, unit: "m" },
    contents: { default: "fruit", options: ["fruit", "orbs", "none"] },
    glaze: { default: "paintedWhite", options: GLAZES },
  },
  size: (p) => [p.diameter, p.diameter, Math.max(BOWL_HEIGHT, contentsTop(p.contents))],
};

export const variants = {
  default: { params: {}, requests: ["a centrepiece bowl", "a white fruit bowl for the dining table", "a 32 cm ceramic bowl full of fruit"] },
  orbs: { params: { contents: "orbs", glaze: "black", diameter: 0.4 }, requests: ["a black bowl of white decorative spheres", "a 40 cm decor bowl with orbs"] },
  empty: { params: { contents: "none", glaze: "glazeBlue", diameter: 0.26 }, requests: ["an empty blue ceramic bowl", "a small 26 cm decorative bowl"] },
};

export const build = (input) => assemble(meta, input, (k, { diameter, contents, glaze }) => {
  const r = diameter / 2;
  const fill = contents === "none" ? [] : (() => {
    const { radius, layout, mats } = CONTENTS[contents];
    return [k.group("Contents", ...layout.map(([x, y, layer], i) => orb(k, { name: contents === "fruit" ? "Fruit" : "Sphere", at: [x * radius, y * radius, FLOOR_Z + layer * LAYER_RISE * radius], r: radius, mat: mats[i] })))];
  })();
  return [
    k.cyl("Foot", { at: [0, 0, 0], r: FOOT.radius, h: FOOT.height, mat: glaze }),
    k.cyl("Bowl", { at: [0, 0, FOOT.height], r, h: BODY.height, mat: glaze, top: [{ type: "basin", x: 0, y: 0, r: r - BODY.wall, depth: BODY.height - BODY.floor, floor: glaze }] }),
    ...fill,
  ];
});
