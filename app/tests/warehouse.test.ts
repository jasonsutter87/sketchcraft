import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs from the warehouse (no types)
import { loadRecipes } from "../../warehouse/lib/catalog.mjs";
// @ts-expect-error plain .mjs from the warehouse (no types)
import { lintRecipe } from "../../warehouse/lib/lint.mjs";
// @ts-expect-error plain .mjs from the warehouse (no types)
import { checkAgainstSpec } from "../../warehouse/lib/spec_check.mjs";
// @ts-expect-error plain .mjs from the warehouse (no types)
import { buildVariant } from "../../warehouse/lib/variant.mjs";
// @ts-expect-error plain .mjs from the warehouse (no types)
import { resolveParams } from "../../warehouse/kit/model.mjs";

// Seconds one variant may take on the engine, and the engine the full run needs (see warehouse/README.md).
const ENGINE_TIMEOUT_MS = 60_000;
const hasEngine = Boolean((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MINIMODEL_WASM);

interface Recipe { meta: { id: string }; variants: Record<string, { params: object }>; build: (p: object) => object[] }
const entries = (await loadRecipes()) as { modelId: string; recipe: Recipe }[];

describe("warehouse recipes (no engine)", () => {
  it("finds both first packs", () => {
    expect(entries.length).toBeGreaterThanOrEqual(20);
  });
  for (const entry of entries) {
    it(`${entry.modelId}: exports are well formed and its commands fit the training table`, () => {
      expect(lintRecipe(entry)).toEqual([]);
      for (const name of Object.keys(entry.recipe.variants)) {
        expect(checkAgainstSpec(entry.recipe.build(entry.recipe.variants[name].params)), name).toEqual([]);
      }
    });
  }
  it("refuses a param outside its range or one that does not exist", () => {
    const { meta } = entries[0].recipe as unknown as { meta: object };
    expect(() => resolveParams(meta, { nonsense: 1 })).toThrow(/unknown param/);
    expect(() => resolveParams(meta, { height: 99 })).toThrow(/outside/);
  });
});

// The same checks the build runs: ok, one top-level group, none left open, size as declared, nothing below z=0, face cap.
describe.skipIf(!hasEngine)("warehouse recipes on the engine (set MINIMODEL_WASM)", () => {
  for (const entry of entries) {
    for (const name of Object.keys(entry.recipe.variants)) {
      it(`${entry.modelId} (${name}) passes every check`, async () => {
        const { problems } = await buildVariant(entry.recipe, name);
        expect(problems).toEqual([]);
      }, ENGINE_TIMEOUT_MS);
    }
  }
});
