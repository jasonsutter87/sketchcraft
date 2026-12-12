import { assemble } from "../../../kit/model.mjs";
import { FACE_THICKNESS, SIGN_GAP } from "../../../kit/shapes.mjs";

const POST = 0.05;
const BOTTOM_CLEARANCE = 2.1; // the bottom edge of the sign, 7 ft above the sidewalk
const POST_ABOVE_SIGN = 0.05;
const PLATE_THICKNESS = 0.012;
const BORDER = 0.03;

export const meta = {
  id: "stop-sign",
  name: "Stop sign",
  category: "Urban",
  pack: "Street",
  tags: ["street", "sign", "stop", "traffic", "road", "post"],
  description: "A red octagonal stop sign with a white border on a square steel post, its bottom edge 2.1 m up. 75 cm across by default (the 30 in standard).",
  params: { width: { default: 0.75, min: 0.45, max: 1.2, unit: "m" } },
  size: (p) => [p.width, POST + SIGN_GAP + FACE_THICKNESS, BOTTOM_CLEARANCE + p.width + POST_ABOVE_SIGN],
};

export const variants = {
  default: { params: {}, requests: ["a stop sign", "a stop sign on a post, 75 cm across", "a red octagon stop sign on a steel pole"] },
  large: { params: { width: 0.9 }, requests: ["a large 90 cm stop sign", "a big highway stop sign on a post"] },
  small: { params: { width: 0.6 }, requests: ["a small 60 cm stop sign", "a compact stop sign on a short post"] },
};

export const build = (input) => assemble(meta, input, (k, { width }) => [
  k.postSign("Stop sign post", {
    at: [0, 0, 0],
    postSize: POST,
    postH: BOTTOM_CLEARANCE + width + POST_ABOVE_SIGN,
    sign: { width, z: BOTTOM_CLEARANCE + width / 2, mat: "white", t: PLATE_THICKNESS, border: { width: BORDER, mat: "signalRed" } },
  }),
]);
