import { assemble } from "../../../kit/model.mjs";

const DOOR_THICKNESS = 0.02;
const MIRROR = { thickness: 0.004, border: 0.015 };
const PULL = { radius: 0.01, length: 0.014, fromEdge: 0.03 };
const EXTRA_DEPTH = MIRROR.thickness + PULL.length;

export const meta = {
  id: "medicine-cabinet",
  name: "Medicine cabinet",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "cabinet", "medicine", "mirror", "storage", "wall"],
  description: "A surface-mounted bathroom medicine cabinet with a white box, a mirrored door and a small chrome pull, hung with its bottom 1.1 m up. 40 x 65 cm and 12 cm deep by default. The back is the wall plane (y = 0).",
  params: {
    width: { default: 0.4, min: 0.3, max: 0.9, unit: "m" },
    height: { default: 0.65, min: 0.4, max: 1, unit: "m" },
    depth: { default: 0.12, min: 0.1, max: 0.2, unit: "m" },
    hangHeight: { default: 1.1, min: 0.9, max: 1.4, unit: "m" },
  },
  size: (p) => [p.width, p.depth + EXTRA_DEPTH, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a medicine cabinet", "a 40 by 65 cm bathroom medicine cabinet with a mirror door", "a wall mounted mirrored bathroom cabinet"] },
  wide: { params: { width: 0.6, height: 0.7 }, requests: ["a wide 60 cm medicine cabinet", "a large mirrored bathroom cabinet, 60 by 70 cm"] },
  slim: { params: { width: 0.3, height: 0.8, depth: 0.1 }, requests: ["a slim tall medicine cabinet, 30 cm wide", "a narrow mirrored bathroom wall cabinet"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, depth, hangHeight: z }) => {
  const bodyDepth = depth - DOOR_THICKNESS, doorY = -bodyDepth - DOOR_THICKNESS / 2;
  return [
    k.box("Box", { at: [0, -bodyDepth / 2, z], size: [width, bodyDepth, height], mat: "paintedWhite" }),
    k.group("Door",
      k.box("Frame", { at: [0, doorY, z], size: [width, DOOR_THICKNESS, height], mat: "paintedWhite" }),
      k.box("Mirror", { at: [0, -depth - MIRROR.thickness / 2, z + MIRROR.border], size: [width - 2 * MIRROR.border, MIRROR.thickness, height - 2 * MIRROR.border], mat: "mirror" }),
      k.cyl("Pull", { at: [width / 2 - PULL.fromEdge, -depth - MIRROR.thickness - PULL.length, z + height / 2], r: PULL.radius, h: PULL.length, axis: "y", mat: "chrome" })),
  ];
});
