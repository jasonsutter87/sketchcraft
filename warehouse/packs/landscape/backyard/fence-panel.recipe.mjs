import { assemble } from "../../../kit/model.mjs";
import { OUTDOOR_WOOD_PARAM, fenceDepth, fencePanel } from "../../../kit/fixtures.mjs";

export const meta = {
  id: "fence-panel",
  name: "Fence panel",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "fence", "panel", "privacy", "picket", "garden", "boundary"],
  description: "A section of timber fence between two posts: boards on two rails, edge to edge for privacy or spaced as pickets. 1.83 m long and 1.83 m tall (a 6 x 6 ft privacy panel) by default.",
  params: {
    width: { default: 1.83, min: 0.9, max: 2.6, unit: "m" },
    height: { default: 1.83, min: 0.6, max: 2.4, unit: "m" },
    style: { default: "privacy", options: ["privacy", "picket"] },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => [p.width, fenceDepth(true), p.height],
};

export const variants = {
  default: { params: {}, requests: ["a fence panel", "a 6 foot privacy fence section", "a cedar privacy fence panel, 1.83 m"] },
  picket: { params: { height: 0.95, style: "picket", wood: "paintedWhite" }, requests: ["a white picket fence section", "a 95 cm picket fence panel"] },
  wide: { params: { width: 2.44, wood: "pine" }, requests: ["an 8 foot wide privacy fence panel", "a 2.44 m pine fence section"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, style, wood }) => [
  fencePanel(k, { width, height, style, boardMat: wood, postMat: wood }),
]);
