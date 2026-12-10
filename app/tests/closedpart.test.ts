import { describe, expect, it } from "vitest";
import { closedPartOf, FACE_TOOLS } from "../src/viewport/closedpart";

const scene = {
  instances: [
    { id: 7, name: "Nightstand", component: 2 },
    { id: 8, name: "", component: 3 },
    { id: 9, name: "", component: 99 },
  ],
  components: [
    { id: 2, name: "Nightstand def" },
    { id: 3, name: "Lamp" },
  ],
} as never;

describe("a face tool landing on a closed component (#562)", () => {
  it("names the placement the pick hit", () => {
    expect(closedPartOf(scene, { face: null, owner: 7 })).toEqual({ id: 7, name: "Nightstand" });
  });
  it("falls back to the component's name, then to nothing", () => {
    expect(closedPartOf(scene, { face: null, owner: 8 })?.name).toBe("Lamp");
    expect(closedPartOf(scene, { face: null, owner: 9 })?.name).toBe("");
  });
  it("says nothing when the pick has a face, or is not a placement", () => {
    expect(closedPartOf(scene, { face: {}, owner: 7 })).toBeNull();
    expect(closedPartOf(scene, { face: null, owner: 1234 })).toBeNull();
  });
  it("covers the tools that need raw geometry, not Select", () => {
    expect(FACE_TOOLS.has("push")).toBe(true);
    expect(FACE_TOOLS.has("select")).toBe(false);
  });
});
