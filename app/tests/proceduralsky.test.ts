import { expect, it } from "vitest";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { BLUE_HOUR, FEW_CLOUDS, skyHDR, skyPreview, skyRecipe } from "../src/proceduralsky";
import { HDRI_MAX_BYTES } from "../src/hdri";
import { checkHdrSize } from "../src/viewport/hdri";

it("generates a portable HDR panorama and recovers the editable settings", () => {
  const recipe = { ...FEW_CLOUDS, stars: 23, sky: "#325e99" };
  const bytes = skyHDR(recipe);
  expect(bytes.length).toBeLessThan(HDRI_MAX_BYTES);
  expect(skyRecipe(btoa(String.fromCharCode(...bytes.slice(0, 288))))).toEqual(recipe);
  checkHdrSize(bytes);
  const image = new HDRLoader().createDataTexture(bytes.buffer);
  expect([image.image.width, image.image.height]).toEqual([2048, 1024]);
  image.dispose();
}, 30000);

it("does not treat an ordinary or malformed HDRI as editable parameters", () => {
  for (const v of ["", "bad", '{"clouds":101}', JSON.stringify({ ...BLUE_HOUR, stars: -1 }),
    JSON.stringify({ ...BLUE_HOUR, sky: "#abcdef00" })]) {
    expect(skyRecipe(btoa("#?RADIANCE\n# SketchCraft sky v1 " + v + "\n"))).toBeNull();
  }
  expect(skyRecipe("not base64")).toBeNull();
});

it("previews each control independently, including clear skies and darkness", () => {
  const pixels = skyPreview(BLUE_HOUR, 1);
  const skyPreviewCopy = skyPreview(BLUE_HOUR, 1);
  expect(pixels.every((n, i) => skyPreviewCopy[i] === n)).toBe(true);
  for (const change of [FEW_CLOUDS, { clouds: 0 }, { stars: 0 }, { sky: "#331112" }, { horizon: "#3298bc" }]) {
    expect(skyPreview({ ...BLUE_HOUR, ...change }, 1).some((v, i) => pixels[i] !== v)).toBe(true);
  }
  expect(skyPreview(BLUE_HOUR, 0).every((n, i) => n === (i % 4 === 3 ? 255 : 0))).toBe(true);
});
