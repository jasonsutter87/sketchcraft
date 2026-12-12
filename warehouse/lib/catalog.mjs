// Finds every recipe under warehouse/packs/<category>/<pack>/<model>.recipe.mjs.
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const WAREHOUSE = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PACKS = join(WAREHOUSE, "packs");
const SUFFIX = ".recipe.mjs";

/** every recipe module, sorted by category, pack and model: [{ file, categoryDir, packDir, modelId, recipe }] */
export async function loadRecipes(root = PACKS) {
  const found = [];
  for (const category of readdirSync(root).sort()) {
    for (const pack of readdirSync(join(root, category)).sort()) {
      for (const file of readdirSync(join(root, category, pack)).sort()) {
        if (!file.endsWith(SUFFIX)) continue;
        const recipe = await import(pathToFileURL(join(root, category, pack, file)).href);
        found.push({ categoryDir: category, packDir: pack, modelId: file.slice(0, -SUFFIX.length), recipe });
      }
    }
  }
  return found;
}

/** the file stem for one variant: "vanity" for the default, "vanity--double" for a named one */
export const variantStem = (modelId, variant) => (variant === "default" ? modelId : `${modelId}--${variant}`);

/** a name as a folder or id: lower case, each run of other characters one dash */
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
