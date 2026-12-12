import { assemble } from "../../../kit/model.mjs";
import { HANDRAIL_HEIGHT } from "../../../kit/dimensions.mjs";
import { WOOD_PARAM } from "../../../kit/fixtures.mjs";

const RAIL_RADIUS = 0.0225; // a 45 mm round handrail
const WALL_GAP = 0.05; // clear space between the wall and the rail: the code minimum is 38 mm
const PLATE = [0.06, 0.014, 0.05];
const ARM = [0.02, 0.025];
const BRACKET_PITCH = 0.9;
const END_MARGIN = 0.15;

export const meta = {
  id: "handrail-section",
  name: "Handrail section",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "handrail", "stair rail", "wall rail", "grab rail", "railing", "wall unit"],
  description: "A wall-mounted round handrail on brackets: a 45 mm wood rail held 5 cm off the wall by arms screwed to wall plates every 90 cm, level for a hall or pitched to follow a stair (32.6 degrees is 18 cm over 28 cm). The wall is the plane y = 0; 1.5 m level by default, the low end at 90 cm.",
  params: {
    length: { default: 1.5, min: 0.6, max: 4, unit: "m" },
    pitch: { default: 0, min: 0, max: 40, unit: "deg" },
    wood: WOOD_PARAM,
  },
  size: (p) => {
    const a = (p.pitch * Math.PI) / 180;
    return [p.length * Math.cos(a) + 2 * RAIL_RADIUS * Math.sin(a), WALL_GAP + 2 * RAIL_RADIUS, p.length * Math.sin(a) + 2 * RAIL_RADIUS * Math.cos(a)];
  },
};

export const variants = {
  default: { params: {}, requests: ["a handrail section", "a level wall-mounted handrail, 1.5 m", "a round wooden hall handrail on brackets"] },
  stair: { params: { length: 2, pitch: 32.6, wood: "walnut" }, requests: ["a pitched stair handrail on wall brackets, 2 m", "a walnut stair handrail at 32.6 degrees"] },
  long: { params: { length: 3.6, wood: "paintedWhite" }, requests: ["a long white hall handrail, 3.6 m", "a long wall rail with four brackets"] },
};

export const build = (input) => assemble(meta, input, (k, { length, pitch, wood }) => {
  const a = (pitch * Math.PI) / 180, startX = RAIL_RADIUS * Math.sin(a), railY = -(WALL_GAP + RAIL_RADIUS), armLength = -railY - PLATE[1];
  const brackets = Math.ceil((length - 2 * END_MARGIN) / BRACKET_PITCH) + 1;
  return [
    k.cyl("Rail", { at: [startX, railY, HANDRAIL_HEIGHT], r: RAIL_RADIUS, h: length, axis: "x", mat: wood, rot: { center: [startX, railY, HANDRAIL_HEIGHT], axis: [0, 1, 0], angle: -pitch } }),
    k.group("Brackets", ...Array.from({ length: brackets }, (_, i) => {
      const s = END_MARGIN + (i * (length - 2 * END_MARGIN)) / (brackets - 1), x = startX + s * Math.cos(a), z = HANDRAIL_HEIGHT + s * Math.sin(a);
      return k.group(`Bracket ${i + 1}`,
        k.box("Plate", { at: [x, -PLATE[1] / 2, z - PLATE[2] / 2], size: PLATE, mat: "black" }),
        k.box("Arm", { at: [x, -PLATE[1] - armLength / 2, z - ARM[1] / 2], size: [ARM[0], armLength, ARM[1]], mat: "black" }));
    })),
  ];
});
