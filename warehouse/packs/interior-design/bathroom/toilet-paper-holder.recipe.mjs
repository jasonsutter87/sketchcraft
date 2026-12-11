import { assemble } from "../../../kit/model.mjs";

const ROLL = { radius: 0.06, width: 0.11 };
const PAPER_MAT = "white";
const WALL_STYLE = { plate: [0.06, 0.012, 0.12], arm: [0.01, 0.1, 0.02], axle: 0.006, mountHeight: 0.6 };
const STAND_STYLE = { baseRadius: 0.11, baseHeight: 0.015, pole: 0.008, poleHeight: 0.7, knob: [0.018, 0.02], spareRolls: 3 };
const WALL_ROLL_Y = -0.07;
const WALL_ARM_X = ROLL.width / 2 + WALL_STYLE.arm[0] / 2; // the arms touch the roll's ends

export const meta = {
  id: "toilet-paper-holder",
  name: "Toilet paper holder",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "toilet paper", "holder", "accessory", "chrome", "wall"],
  description: "A toilet paper holder with a roll: chrome wall-mounted with two arms and an axle at 60 cm, or a free-standing chrome pole with three spare rolls. The wall style's back is the wall plane (y = 0).",
  params: { style: { default: "wall", options: ["wall", "stand"] } },
  size: (p) => p.style === "wall"
    ? [2 * (WALL_ARM_X + WALL_STYLE.arm[0] / 2), -WALL_ROLL_Y + ROLL.radius, 2 * ROLL.radius]
    : [2 * STAND_STYLE.baseRadius, 2 * STAND_STYLE.baseRadius, STAND_STYLE.poleHeight + STAND_STYLE.knob[1]],
};

export const variants = {
  default: { params: {}, requests: ["a toilet paper holder", "a chrome wall mounted toilet roll holder with a roll", "a bathroom tissue holder with two arms"] },
  stand: { params: { style: "stand" }, requests: ["a free standing toilet paper stand with spare rolls", "a chrome toilet roll stand holding three rolls"] },
};

export const build = (input) => assemble(meta, input, (k, { style }) => {
  if (style === "stand") {
    const s = STAND_STYLE;
    return [
      k.cyl("Base", { at: [0, 0, 0], r: s.baseRadius, h: s.baseHeight, mat: "chrome" }),
      k.cyl("Pole", { at: [0, 0, s.baseHeight], r: s.pole, h: s.poleHeight - s.baseHeight, mat: "chrome" }),
      k.cyl("Knob", { at: [0, 0, s.poleHeight], r: s.knob[0], h: s.knob[1], mat: "chrome" }),
      k.group("Spare rolls", ...Array.from({ length: s.spareRolls }, (_, i) => k.cyl(`Roll ${i + 1}`, { at: [0, 0, s.baseHeight + i * ROLL.width], r: ROLL.radius, h: ROLL.width, mat: PAPER_MAT }))),
    ];
  }
  const w = WALL_STYLE, z = w.mountHeight, armY = -w.arm[1] / 2; // the arms start at the wall and overlap the plate
  return [
    k.box("Wall plate", { at: [0, -w.plate[1] / 2, z - w.plate[2] / 2], size: w.plate, mat: "chrome" }),
    k.group("Arms", ...[-1, 1].map((side) => k.box("Arm", { at: [side * WALL_ARM_X, armY, z - w.arm[2] / 2], size: w.arm, mat: "chrome" }))),
    k.cyl("Axle", { at: [-WALL_ARM_X, WALL_ROLL_Y, z], r: w.axle, h: 2 * WALL_ARM_X, axis: "x", mat: "chrome" }),
    k.cyl("Roll", { at: [-ROLL.width / 2, WALL_ROLL_Y, z], r: ROLL.radius, h: ROLL.width, axis: "x", mat: PAPER_MAT }),
  ];
});
