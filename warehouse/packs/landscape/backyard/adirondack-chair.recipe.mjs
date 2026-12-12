import { assemble } from "../../../kit/model.mjs";
import { OUTDOOR_WOOD_PARAM } from "../../../kit/fixtures.mjs";

// side-view points are [y, z]; y runs front (-) to back (+)
const FRONT_LEG_Y = -0.4, REAR_LEG = { foot: 0.45, top: 0.15, height: 0.32 };
const SEAT_RAIL = { width: 0.04, drop: 0.03, end: [0.245, 0.2] }; // the rail runs back to meet the rear leg, so the leg is joined to the frame
const SEAT = { front: [-0.42, 0.4], back: [0.12, 0.28], boards: 5, boardWidth: 0.07, thickness: 0.022 };
const BACK = { bottom: [0.12, 0.28], top: [0.42, 0.95], boards: 7, boardWidth: 0.07, thickness: 0.022, supportOffset: 0.025 };
const ARM = { height: 0.62, width: 0.1, thickness: 0.03, front: -0.42, back: 0.3 };
const POST = 0.05;
const DEPTH = 0.89;
const HEIGHT = 0.96;

export const meta = {
  id: "adirondack-chair",
  name: "Adirondack chair",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "adirondack", "chair", "outdoor", "seating", "garden", "furniture"],
  description: "An Adirondack chair: a deep reclined seat of slats, a tall fan-style slatted back and wide flat armrests on front posts, in painted or natural timber. 73 cm wide, 89 cm deep and 96 cm tall by default.",
  params: {
    width: { default: 0.73, min: 0.6, max: 1.3, unit: "m" },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => [p.width, DEPTH, HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["an Adirondack chair", "a reclined slatted garden chair with wide arms", "a cedar Adirondack chair for the patio"] },
  white: { params: { wood: "paintedWhite" }, requests: ["a white Adirondack chair", "a painted white Adirondack lounge chair"] },
  loveseat: { params: { width: 1.3, wood: "pine" }, requests: ["an Adirondack loveseat, 1.3 m", "a wide two person Adirondack bench"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, wood }) => {
  const armX = W / 2 - ARM.width / 2, slatSpan = W - 2 * ARM.width;
  const across = (count, boardW) => Array.from({ length: count }, (_, i) => -slatSpan / 2 + boardW / 2 + i * ((slatSpan - boardW) / (count - 1)));
  const railX = (side) => side * (W / 2 - ARM.width - SEAT_RAIL.width / 2);
  const sideFrame = (side) => k.group("Side frame",
    k.beam("Front post", { c: side * armX, width: POST, from: [FRONT_LEG_Y, 0], to: [FRONT_LEG_Y, ARM.height], t: POST, mat: wood }),
    k.beam("Rear leg", { c: railX(side), width: SEAT_RAIL.width, from: [REAR_LEG.foot, 0], to: [REAR_LEG.top, REAR_LEG.height], t: POST, mat: wood, grounded: true }),
    k.beam("Seat rail", { c: railX(side), width: SEAT_RAIL.width, from: [FRONT_LEG_Y, SEAT.front[1] - SEAT_RAIL.drop], to: SEAT_RAIL.end, t: SEAT_RAIL.width, mat: wood }),
    k.beam("Arm", { c: side * armX, width: ARM.width, from: [ARM.front, ARM.height + ARM.thickness / 2], to: [ARM.back, ARM.height + ARM.thickness / 2], t: ARM.thickness, mat: wood }));
  return [
    sideFrame(-1), sideFrame(1),
    k.group("Seat", ...across(SEAT.boards, SEAT.boardWidth).map((x, i) => k.beam(`Slat ${i + 1}`, { c: x, width: SEAT.boardWidth, from: SEAT.front, to: SEAT.back, t: SEAT.thickness, mat: wood }))),
    k.group("Back", ...across(BACK.boards, BACK.boardWidth).map((x, i) => k.beam(`Slat ${i + 1}`, { c: x, width: BACK.boardWidth, from: BACK.bottom, to: BACK.top, t: BACK.thickness, mat: wood })),
      ...[-1, 1].map((side) => k.beam("Support", { c: side * (slatSpan / 2 - 0.05), width: 0.04, from: [BACK.bottom[0] + BACK.supportOffset, BACK.bottom[1]], to: [BACK.top[0] + BACK.supportOffset, BACK.top[1]], t: 0.03, mat: wood }))),
  ];
});
