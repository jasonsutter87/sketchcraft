// Small fixtures several packs share. Each takes the model's kit and returns commands.

/** height of a faucet above the surface it stands on */
export const FAUCET_RISE = 0.12;
const FAUCET_POST_RADIUS = 0.014;
const FAUCET_BASE_RADIUS = 0.022;
const FAUCET_BASE_HEIGHT = 0.012;
const SPOUT_THICKNESS = 0.022;
const SPOUT_WIDTH = 0.02;

/**
 * A single-post faucet standing on a surface at `at` ([x, y, z], z = the surface), its spout reaching `reach` m toward -Y
 * (or toward -X with `along: "x"`).
 */
export function faucet(k, { at: [x, y, z], reach = 0.12, along = "y", mat = "chrome" }) {
  const spoutZ = z + FAUCET_RISE - SPOUT_THICKNESS;
  const spout = along === "y"
    ? k.box("Spout", { at: [x, y - reach / 2 + FAUCET_POST_RADIUS, spoutZ], size: [SPOUT_WIDTH, reach, SPOUT_THICKNESS], mat })
    : k.box("Spout", { at: [x - reach / 2 + FAUCET_POST_RADIUS, y, spoutZ], size: [reach, SPOUT_WIDTH, SPOUT_THICKNESS], mat });
  return k.group("Faucet",
    k.cyl("Base", { at: [x, y, z], r: FAUCET_BASE_RADIUS, h: FAUCET_BASE_HEIGHT, mat }),
    k.cyl("Post", { at: [x, y, z + FAUCET_BASE_HEIGHT], r: FAUCET_POST_RADIUS, h: FAUCET_RISE - FAUCET_BASE_HEIGHT - SPOUT_THICKNESS, mat }),
    spout);
}
