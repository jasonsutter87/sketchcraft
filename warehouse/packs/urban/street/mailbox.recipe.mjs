import { assemble } from "../../../kit/model.mjs";

const POST = 0.1;
const PLATFORM = { size: [0.25, 0.55], thickness: 0.03 };
const BODY = { width: 0.2, length: 0.45, boxHeight: 0.15 };
const DOOR_THICKNESS = 0.01;
const LATCH = { radius: 0.01, length: 0.014 };
const LATCH_HEIGHT = 0.1; // above the platform
const FLAG = { pole: 0.015, poleHeight: 0.12, plate: [0.012, 0.1, 0.06], poleZ: 0.02, plateZ: 0.09 };

export const meta = {
  id: "mailbox",
  name: "Mailbox",
  category: "Urban",
  pack: "Street",
  tags: ["street", "mailbox", "post", "mail", "residential", "curb"],
  description: "A curbside mailbox: an arch-topped metal box with a latch and a red flag on a platform on a wooden post, box floor 1 m up by default.",
  params: {
    floorHeight: { default: 1, min: 0.9, max: 1.2, unit: "m" },
    finish: { default: "postalBlue", options: ["postalBlue", "black", "steel"] },
  },
  size: (p) => [PLATFORM.size[0], PLATFORM.size[1], p.floorHeight + PLATFORM.thickness + BODY.boxHeight + BODY.width / 2],
};

export const variants = {
  default: { params: {}, requests: ["a mailbox", "a blue curbside mailbox on a wooden post", "a street mailbox with a red flag"] },
  black: { params: { finish: "black" }, requests: ["a black mailbox on a post", "a black curbside mailbox, box 1 m up"] },
  steel: { params: { finish: "steel", floorHeight: 1.1 }, requests: ["a galvanized steel mailbox, 1.1 m high", "a silver curbside mailbox on a post"] },
};

export const build = (input) => assemble(meta, input, (k, { floorHeight, finish }) => {
  const bodyZ = floorHeight + PLATFORM.thickness, archZ = bodyZ + BODY.boxHeight;
  const flagX = PLATFORM.size[0] / 2 - FLAG.plate[0] / 2;
  return [
    k.box("Post", { at: [0, 0, 0], size: [POST, POST, floorHeight], mat: "walnut" }),
    k.box("Platform", { at: [0, 0, floorHeight], size: [...PLATFORM.size, PLATFORM.thickness], mat: "walnut" }),
    k.group("Box",
      k.box("Lower body", { at: [0, 0, bodyZ], size: [BODY.width, BODY.length, BODY.boxHeight], mat: finish }),
      k.cyl("Arched top", { at: [0, -BODY.length / 2, archZ], r: BODY.width / 2, h: BODY.length, axis: "y", mat: finish }),
      k.cyl("Door", { at: [0, -BODY.length / 2 - DOOR_THICKNESS, archZ], r: BODY.width / 2, h: DOOR_THICKNESS, axis: "y", mat: finish }),
      k.cyl("Latch", { at: [0, -BODY.length / 2 - DOOR_THICKNESS - LATCH.length, floorHeight + LATCH_HEIGHT + PLATFORM.thickness], r: LATCH.radius, h: LATCH.length, axis: "y", mat: "chrome" })),
    k.group("Flag",
      k.box("Pole", { at: [flagX, 0, bodyZ + FLAG.poleZ], size: [FLAG.pole, FLAG.pole, FLAG.poleHeight], mat: "steel" }),
      k.box("Plate", { at: [flagX, 0, bodyZ + FLAG.plateZ], size: FLAG.plate, mat: "signalRed" })),
  ];
});
