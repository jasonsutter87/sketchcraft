import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";
import { spanOf, turnPoint } from "../../../kit/shapes.mjs";

const ARM = { width: 0.075, thickness: BOARD.thin };
const HINGE = { x: 0.05, plate: [0.08, 0.1], thickness: 0.004 }; // the hinge's centre, along the arm
const STOP = [0.04, 0.03, 0.025]; // a block on the moving arm that the workpiece's end rests on
const STAY = { width: 0.02, height: 0.012, at: 0.75 }; // the locking bar across the arms, at this share of their length

export const meta = {
  id: "tapering-jig",
  name: "Tapering jig",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "tapering jig", "taper", "table saw", "shop"],
  description: "A table-saw tapering jig: two arms hinged at one end and held open at the angle you want by a locking stay bar, with a stop block on the moving arm. Cuts tapered legs and wedges. 60 cm long, 5 degrees open by default.",
  params: {
    length: { default: 0.6, min: 0.3, max: 1, unit: "m" },
    angle: { default: 5, min: 1, max: 20, unit: "deg" },
  },
  size: (p) => {
    const { moving } = layout(p);
    const [dx, dy] = spanOf([[0, 0], [p.length, 0], [0, -ARM.width], [p.length, -ARM.width], ...moving]);
    return [dx, dy, ARM.thickness + STOP[2]];
  },
};

export const variants = {
  default: { params: {}, requests: ["a tapering jig", "a table saw tapering jig, 60 cm", "a woodworking taper jig for table legs"] },
  long: { params: { length: 0.9, angle: 8 }, requests: ["a long 90 cm tapering jig", "a tapering jig opened to 8 degrees"] },
  steep: { params: { length: 0.45, angle: 12 }, requests: ["a short steep tapering jig, 12 degrees", "a 45 cm taper jig for wedges"] },
};

/** the moving arm's outline after it swings open by `angle` about the hinge, and the hinge point */
function layout({ length, angle }) {
  const hinge = [HINGE.x, 0], corners = [[0, 0], [length, 0], [length, ARM.width], [0, ARM.width]];
  return { hinge, moving: corners.map((c) => turnPoint(c, hinge, angle)) };
}

export const build = (input) => assemble(meta, input, (k, { length, angle }) => {
  const { hinge, moving } = layout({ length, angle });
  const rot = { center: [...hinge, 0], axis: [0, 0, 1], angle };
  const stayFrom = [STAY.at * length, -ARM.width / 2], stayTo = turnPoint([STAY.at * length, ARM.width / 2], hinge, angle);
  const stayLength = Math.hypot(stayTo[0] - stayFrom[0], stayTo[1] - stayFrom[1]);
  const stayAngle = (Math.atan2(stayTo[1] - stayFrom[1], stayTo[0] - stayFrom[0]) * 180) / Math.PI;
  const mid = [(stayFrom[0] + stayTo[0]) / 2, (stayFrom[1] + stayTo[1]) / 2];
  return [
    k.box("Fixed arm", { at: [length / 2, -ARM.width / 2, 0], size: [length, ARM.width, ARM.thickness], mat: "birchPly" }),
    k.turned("Moving arm", rot,
      k.box("Arm", { at: [length / 2, ARM.width / 2, 0], size: [length, ARM.width, ARM.thickness], mat: "birchPly" }),
      k.box("Stop block", { at: [length - STOP[0] / 2, ARM.width / 2, ARM.thickness], size: STOP, mat: "oak" })),
    k.box("Hinge plate", { at: [HINGE.x, 0, ARM.thickness], size: [...HINGE.plate, HINGE.thickness], mat: "steel" }),
    k.box("Stay bar", { at: [mid[0], mid[1], ARM.thickness], size: [stayLength, STAY.width, STAY.height], mat: "steel", rot: { center: [...mid, 0], axis: [0, 0, 1], angle: stayAngle } }),
  ];
});
