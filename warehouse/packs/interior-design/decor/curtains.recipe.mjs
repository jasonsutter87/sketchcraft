import { assemble } from "../../../kit/model.mjs";

const FABRICS = ["linen", "sage", "charcoal", "fabric"];
const ROD = { radius: 0.012, y: -0.07, overhang: 0.05, drop: 0.03 }; // overhang: the rod runs this far past each side of the window; drop: the rod is this far above the curtain's top
const FINIAL = { radius: 0.02, length: 0.03 };
const BRACKET = { size: 0.015, fromEnd: 0.1 };
const PLEAT = { target: 0.09, depth: 0.02, swing: 0.03 }; // swing: alternate pleats stand this far apart in y
const PANEL_SHARE = 0.35; // each panel of a pair covers this share of the window's width; a single panel covers the share below
const SINGLE_SHARE = 0.6;
const DEPTH = Math.max(-ROD.y + FINIAL.radius, -ROD.y + (PLEAT.swing + PLEAT.depth) / 2);

export const meta = {
  id: "curtains",
  name: "Curtains",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "curtains", "drapes", "window", "rod", "textile"],
  description: "Floor-length pleated curtains on a brass rod with finials and wall brackets: a pair drawn to either side of a 1.8 m window, or a single panel. 2.4 m long. Choose the fabric. The back is on the wall plane (y = 0) and the curtains face the room (-Y).",
  params: {
    width: { default: 1.8, min: 0.8, max: 3.2, unit: "m" },
    height: { default: 2.4, min: 1.5, max: 3, unit: "m" },
    panels: { default: 2, options: [1, 2] },
    fabric: { default: "linen", options: FABRICS },
  },
  size: (p) => [p.width + 2 * (ROD.overhang + FINIAL.length), DEPTH, p.height + ROD.drop + FINIAL.radius],
};

export const variants = {
  default: { params: {}, requests: ["curtains", "a pair of floor length linen curtains on a brass rod", "pleated drapes for a window"] },
  sage: { params: { fabric: "sage", width: 2.4 }, requests: ["sage green curtains for a wide window", "a pair of 2.4 m wide green drapes"] },
  single: { params: { panels: 1, fabric: "charcoal", width: 1.2, height: 2.1 }, requests: ["a single charcoal curtain panel", "one dark curtain on a short rod"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, panels, fabric }) => {
  const rodZ = H + ROD.drop, panelW = W * (panels === 2 ? PANEL_SHARE : SINGLE_SHARE), pleats = Math.max(2, Math.round(panelW / PLEAT.target)), pleatW = panelW / pleats;
  const panelX = panels === 2 ? [-1, 1].map((s) => s * (W / 2 - panelW / 2)) : [W / 2 - panelW / 2];
  const rodEnd = W / 2 + ROD.overhang;
  const pleat = (cx) => Array.from({ length: pleats }, (_, i) => k.box(`Pleat ${i + 1}`, {
    at: [cx - panelW / 2 + pleatW * (i + 0.5), ROD.y + ((i % 2 ? 1 : -1) * PLEAT.swing) / 2, 0], size: [pleatW, PLEAT.depth, H], mat: fabric,
  }));
  return [
    k.group("Rod",
      k.cyl("Rod", { at: [-rodEnd, ROD.y, rodZ], r: ROD.radius, h: 2 * rodEnd, axis: "x", mat: "brass" }),
      ...[-1, 1].map((s) => k.cyl("Finial", { at: [s < 0 ? -rodEnd - FINIAL.length : rodEnd, ROD.y, rodZ], r: FINIAL.radius, h: FINIAL.length, axis: "x", mat: "brass" })),
      ...[-1, 1].map((s) => k.box("Bracket", { at: [s * (rodEnd - BRACKET.fromEnd), ROD.y / 2, rodZ - BRACKET.size / 2], size: [BRACKET.size, -ROD.y, BRACKET.size], mat: "brass" }))),
    k.group("Panels", ...panelX.map((cx) => k.group("Panel", ...pleat(cx)))),
  ];
});
