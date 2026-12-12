import { assemble } from "../../../kit/model.mjs";

const PLATE = { radius: 0.09, thickness: 0.006, bit: 0.02 }; // the router's sub-base and the hole for the bit
const ARM = { width: 0.05, thickness: 0.006, tail: 0.03 }; // the tail runs past the pivot
const PIN = { radius: 0.004, height: 0.03 };
const PIVOT_HOLES = { pitch: 0.025, radius: 0.004, depth: 0.003 };

export const meta = {
  id: "circle-jig",
  name: "Circle-cutting jig",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "circle jig", "router", "circle cutting", "trammel", "shop"],
  description: "A router circle-cutting jig: a white sub-base with the bit hole, a hardboard arm with a row of pivot dimples and a steel pivot pin. The pin sits one radius from the bit: 30 cm by default, so it cuts a 60 cm disc.",
  params: { radius: { default: 0.3, min: 0.1, max: 0.8, unit: "m" } },
  size: (p) => [PLATE.radius + p.radius + ARM.tail, 2 * PLATE.radius, ARM.thickness + PIN.height],
};

export const variants = {
  default: { params: {}, requests: ["a circle-cutting jig", "a router circle jig, 30 cm radius", "a woodworking trammel jig for a router"] },
  small: { params: { radius: 0.15 }, requests: ["a small circle jig, 15 cm radius", "a router jig for cutting a 30 cm disc"] },
  large: { params: { radius: 0.6 }, requests: ["a big circle-cutting jig, 60 cm radius", "a router trammel arm for a tabletop"] },
};

export const build = (input) => assemble(meta, input, (k, { radius }) => {
  const armLength = radius + ARM.tail, holes = [];
  for (let d = PIVOT_HOLES.pitch * 3; d < radius; d += PIVOT_HOLES.pitch) holes.push({ type: "basin", x: d, y: 0, r: PIVOT_HOLES.radius, depth: PIVOT_HOLES.depth, floor: "black" });
  return [
    k.box("Arm", { at: [armLength / 2, 0, 0], size: [armLength, ARM.width, ARM.thickness], mat: "hardboard", top: holes }),
    k.cyl("Sub-base", { at: [0, 0, ARM.thickness], r: PLATE.radius, h: PLATE.thickness, mat: "white", top: [{ type: "basin", x: 0, y: 0, r: PLATE.bit, depth: PLATE.thickness - 0.001, floor: "black" }] }),
    k.cyl("Pivot pin", { at: [radius, 0, 0], r: PIN.radius, h: ARM.thickness + PIN.height, mat: "steel" }),
  ];
});
