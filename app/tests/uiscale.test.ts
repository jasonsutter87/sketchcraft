// Interface size on phones (uiscale.ts): only the offered sizes are kept, the designed size leaves index.html's
// viewport exactly as it is, and a smaller one widens the layout and holds the scale.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanUiSize, DESIGNED_VIEWPORT, UI_SIZES, viewportFor } from "../src/uiscale";

describe("interface size", () => {
  it("keeps only the sizes it offers", () => {
    expect(cleanUiSize("0.75")).toBe(0.75);
    expect(cleanUiSize(null)).toBe(1);
    expect(cleanUiSize("0.5")).toBe(1);
    expect(cleanUiSize("nonsense")).toBe(1);
  });

  it("leaves the page's own viewport alone at the designed size", () => {
    const html = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf8");
    expect(html).toContain(`<meta name="viewport" content="${DESIGNED_VIEWPORT}" />`);
    expect(viewportFor(1)).toBe(DESIGNED_VIEWPORT);
  });

  it("shows a smaller size scaled down and held there", () => {
    for (const s of UI_SIZES.filter((x) => x !== 1)) expect(viewportFor(s)).toBe(`width=device-width, initial-scale=${s}, minimum-scale=${s}, maximum-scale=${s}, viewport-fit=cover`);
  });
});
