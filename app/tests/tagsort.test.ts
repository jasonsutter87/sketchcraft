import { describe, expect, it } from "vitest";
import { hueOf, rememberTags, sortTags } from "../src/tagsort";

const colors: Record<string, number[]> = { Walls: [0.2, 0.3, 0.9], Floors: [0.9, 0.2, 0.2], Roof: [0.2, 0.9, 0.2], Grey: [0.5, 0.5, 0.5] };
const hidden = new Set(["Floors"]);
const input = { created: ["Walls", "Roof", "Floors", "Grey"], color: (t: string) => colors[t], visible: (t: string) => !hidden.has(t) };
const all = ["Floors", "Grey", "Roof", "Walls"];

describe("the Tags panel order (#558)", () => {
  it("creation order is the default, oldest first", () => {
    expect(sortTags(all, "created", input)).toEqual(["Walls", "Roof", "Floors", "Grey"]);
  });
  it("by name, with numbers in order", () => {
    expect(sortTags(["T10", "T2", "A"], "name", input)).toEqual(["A", "T2", "T10"]);
  });
  it("by colour goes round the hues, greys last", () => {
    expect(sortTags(all, "color", input)).toEqual(["Floors", "Roof", "Walls", "Grey"]);
  });
  it("by visibility puts hidden tags at the bottom, each group by name", () => {
    expect(sortTags(all, "visible", input)).toEqual(["Grey", "Roof", "Walls", "Floors"]);
  });
  it("the other orders leave hidden tags where they are", () => {
    expect(sortTags(all, "created", input).indexOf("Floors")).toBe(2);
  });
  it("tags never seen go after the known ones", () => {
    expect(sortTags(["New", "Walls"], "created", input)).toEqual(["Walls", "New"]);
  });
  it("hue is 2 for a grey and in 0..1 otherwise", () => {
    expect(hueOf([0.4, 0.4, 0.4])).toBe(2);
    expect(hueOf([1, 0, 0])).toBe(0);
    expect(hueOf([0, 0, 1])).toBeCloseTo(2 / 3);
  });
  it("remembers first sight: old tags keep their place, new ones join the end, gone ones leave", () => {
    expect(rememberTags(["B", "A"], ["A", "C", "B"])).toEqual(["B", "A", "C"]);
    expect(rememberTags(["B", "A"], ["A"])).toEqual(["A"]);
  });
});
