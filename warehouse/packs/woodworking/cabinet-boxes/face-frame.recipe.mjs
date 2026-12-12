import { assemble } from "../../../kit/model.mjs";
import { FACE_FRAME_DEPTH, FACE_FRAME_WIDTH } from "../../../kit/fixtures.mjs";
import { BASE_BOX_HEIGHT, TOE_KICK } from "../../../kit/dimensions.mjs";

const LAYOUTS = ["door", "double-door", "drawer-door"];
const DRAWER_OPENING = 0.14; // clear height of the drawer opening in a drawer-over-door frame

export const meta = {
  id: "face-frame",
  name: "Face frame",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "face frame", "cabinet", "stile", "rail", "joinery"],
  description: "A cabinet face frame: two stiles and a top and bottom rail of 1.5 in (3.8 cm) hardwood, 3/4 in thick, with a centre stile for double doors or a mid rail for a drawer over a door. 60 cm wide and 87.6 cm tall by default, ready to glue to the front of a box.",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    height: { default: BASE_BOX_HEIGHT, min: 0.4, max: 2.2, unit: "m" },
    layout: { default: "door", options: LAYOUTS },
  },
  size: (p) => [p.width, FACE_FRAME_DEPTH, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a face frame", "a 60 cm cabinet face frame for one door", "an oak face frame with two stiles and two rails"] },
  double: { params: { width: 0.9, layout: "double-door" }, requests: ["a 90 cm face frame with a centre stile", "a face frame for double doors"] },
  drawer: { params: { layout: "drawer-door" }, requests: ["a face frame with a drawer opening over a door", "a base cabinet face frame with a mid rail"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, layout }) => {
  const f = FACE_FRAME_WIDTH, inner = width - 2 * f;
  const sizeFor = (w, h) => [w, FACE_FRAME_DEPTH, h];
  const rail = (name, z) => k.box(name, { at: [0, 0, z], size: sizeFor(inner, f), mat: "oak" });
  return [
    k.group("Stiles", ...[-1, 1].map((s) => k.box("Stile", { at: [s * (width / 2 - f / 2), 0, 0], size: sizeFor(f, height), mat: "oak" }))),
    k.group("Rails", rail("Bottom rail", TOE_KICK), rail("Top rail", height - f),
      ...(layout === "drawer-door" ? [rail("Mid rail", height - f - DRAWER_OPENING - f)] : [])),
    ...(layout === "double-door" ? [k.box("Centre stile", { at: [0, 0, TOE_KICK + f], size: sizeFor(f, height - TOE_KICK - 2 * f), mat: "oak" })] : []),
  ];
});
