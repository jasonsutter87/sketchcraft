import { assemble } from "../../../kit/model.mjs";

const CAP_HEIGHT = 0.04;
const CAP_TAPER = 0.75; // the cap's top radius as a fraction of the body's
const BAND_HEIGHT = 0.1;
const BAND_FROM_TOP = 0.2;
const BAND_FLARE = 0.005; // the reflective band is a hair wider than the post

export const meta = {
  id: "bollard",
  name: "Bollard",
  category: "Urban",
  pack: "Street",
  tags: ["street", "post", "safety", "barrier", "parking"],
  description: "A short round street post with a domed cap and a reflective band, in steel or concrete. 90 cm tall and 20 cm across by default.",
  params: {
    diameter: { default: 0.2, min: 0.1, max: 0.5, unit: "m" },
    height: { default: 0.9, min: 0.5, max: 1.3, unit: "m" },
    finish: { default: "steel", options: ["steel", "concrete"] },
  },
  size: (p) => [p.diameter + 2 * BAND_FLARE, p.diameter + 2 * BAND_FLARE, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a bollard", "a steel street bollard, 90 cm tall", "a round safety post 20 cm across"] },
  concrete: { params: { finish: "concrete", diameter: 0.3, height: 0.8 }, requests: ["a concrete bollard", "a 30 cm wide concrete street post, 80 cm high"] },
  slim: { params: { diameter: 0.12, height: 1 }, requests: ["a slim 1 m bollard", "a thin steel post, 12 cm across and a meter tall"] },
};

export const build = (input) => assemble(meta, input, (k, { diameter, height, finish }) => {
  const r = diameter / 2, bodyH = height - CAP_HEIGHT;
  return [
    k.cyl("Post", { at: [0, 0, 0], r, h: bodyH, mat: finish }),
    k.frustum("Cap", { at: [0, 0, bodyH], r1: r, r2: r * CAP_TAPER, h: CAP_HEIGHT, mat: finish }),
    k.cyl("Reflective band", { at: [0, 0, height - BAND_FROM_TOP - BAND_HEIGHT], r: r + BAND_FLARE, h: BAND_HEIGHT, mat: "safetyOrange" }),
  ];
});
