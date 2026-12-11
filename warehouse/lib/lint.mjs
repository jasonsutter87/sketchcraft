// Checks on a recipe module itself (no engine needed): the shape every recipe must export.
import { slug, variantStem } from "./catalog.mjs";
import { resolveParams } from "../kit/model.mjs";

const REQUIRED_META = ["id", "name", "category", "pack", "description"];
const REQUESTS_PER_VARIANT = [2, 3];
const SAFE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/; // ids and variant names become file names: no dots, slashes or spaces

export function lintRecipe({ categoryDir, packDir, modelId, recipe }) {
  const problems = [];
  const { meta, variants, build } = recipe;
  if (!meta) return ["no `meta` export"];
  for (const key of REQUIRED_META) if (typeof meta[key] !== "string" || !meta[key]) problems.push(`meta.${key} missing`);
  if (!SAFE_NAME.test(modelId)) problems.push(`file name "${modelId}" must be lower-case words joined by dashes`);
  if (meta.id !== modelId) problems.push(`meta.id "${meta.id}" must match the file name "${modelId}"`);
  if (slug(meta.category ?? "") !== categoryDir) problems.push(`category "${meta.category}" is not folder "${categoryDir}"`);
  if (slug(meta.pack ?? "") !== packDir) problems.push(`pack "${meta.pack}" is not folder "${packDir}"`);
  if (!Array.isArray(meta.tags) || meta.tags.length < 3) problems.push("meta.tags needs at least 3 tags");
  if (typeof meta.size !== "function") problems.push("meta.size must be a function of the params");
  if (typeof build !== "function") problems.push("no `build` export");
  if (!variants?.default) problems.push("variants needs a `default`");
  for (const [name, variant] of Object.entries(variants ?? {})) {
    const n = variant.requests?.length ?? 0;
    if (n < REQUESTS_PER_VARIANT[0] || n > REQUESTS_PER_VARIANT[1]) problems.push(`variant "${name}" needs ${REQUESTS_PER_VARIANT.join("-")} requests, has ${n}`);
    try { resolveParams(meta, variant.params); } catch (e) { problems.push(e.message); }
    if (!SAFE_NAME.test(name)) problems.push(`variant name "${name}" must be lower-case words joined by dashes`);
    if (variantStem(modelId, name).length > 60) problems.push(`variant "${name}" makes a very long file name`);
  }
  return problems;
}
