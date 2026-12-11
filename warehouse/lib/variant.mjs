// Builds one recipe variant on the engine and checks it. The build script and the test share this.
import { resolveParams } from "../kit/model.mjs";
import { runCommands } from "./engine.mjs";
import { verify } from "./verify.mjs";

/** @returns {{commands, params, built, problems}}; problems is empty when the variant passed every check */
export async function buildVariant(recipe, variantName, { thumbnail = false, view = false } = {}) {
  const variant = recipe.variants[variantName];
  const params = resolveParams(recipe.meta, variant.params);
  const commands = recipe.build(variant.params);
  const built = await runCommands(commands, { thumbnail, view });
  return { commands, params, built, problems: verify(recipe.meta, params, { commands, ...built }) };
}
