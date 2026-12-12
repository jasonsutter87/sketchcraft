// What every recipe shares: parameter checking and the one-top-level-group wrapper.
import { makeKit } from "./shapes.mjs";

/** the params a recipe runs with: its defaults plus the overrides, every value checked against meta.params */
export function resolveParams(meta, overrides = {}) {
  const out = {};
  for (const [key, spec] of Object.entries(meta.params)) out[key] = spec.default;
  for (const [key, value] of Object.entries(overrides)) {
    const spec = meta.params[key];
    if (!spec) throw new Error(`${meta.id}: unknown param "${key}"`);
    out[key] = value;
  }
  for (const [key, value] of Object.entries(out)) checkParam(meta, key, meta.params[key], value);
  return out;
}

function checkParam(meta, key, spec, value) {
  if (spec.options) { if (!spec.options.includes(value)) throw new Error(`${meta.id}: ${key}=${value} is not one of ${spec.options}`); return; }
  if (typeof value !== "number" || !Number.isFinite(value) || value < spec.min || value > spec.max) {
    throw new Error(`${meta.id}: ${key}=${value} is outside ${spec.min}..${spec.max}`);
  }
}

/**
 * The commands for one model: its materials, then ONE group named after the model with the recipe's parts inside.
 * `parts(k, p)` gets the kit and the resolved params and returns lists of commands (arrays may nest).
 */
export function assemble(meta, overrides, parts) {
  const p = resolveParams(meta, overrides);
  const k = makeKit();
  const body = parts(k, p).flat();
  return [...k.materials(), { cmd: "begin_group", name: meta.name, as: "model" }, ...body, { cmd: "end_group" }];
}

/** a param that picks a rectangular or a round plan (the width is then the diameter) */
export const SHAPE_PARAM = Object.freeze({ default: "rect", options: ["rect", "round"] });
