import { describe, expect, it } from "vitest";
import { clampCount, clampSweep, limitTube, parseTorusTyped, torusCommand, TORUS_MAX_SEGMENTS, TORUS_MAX_TUBE_SEGMENTS } from "../src/torus";
import { TOOL_INFO } from "../src/workspace";
import { guide } from "../src/guide";
import { leaves } from "../src/menumodel";

describe("Ring / Torus typed values", () => {
  it("reads the ring radius, then the tube radius", () => {
    expect(parseTorusTyped("0.5", "m").radii).toEqual([0.5]);
    expect(parseTorusTyped("0.5, 0.1", "m").radii).toEqual([0.5, 0.1]);
    expect(parseTorusTyped("50cm 10cm", "m").radii).toEqual([0.5, 0.1]);
  });

  it("reads pieces around the ring, and around the tube", () => {
    expect(parseTorusTyped("48s", "m")).toEqual({ radii: [], around: 48, tube: undefined });
    expect(parseTorusTyped("48, 16s", "m")).toEqual({ radii: [], around: 48, tube: 16 });
    expect(parseTorusTyped("48x16 s", "m").tube).toBe(16);
  });

  it("keeps the pieces and the sweep inside what the engine takes", () => {
    expect(parseTorusTyped("2s", "m").around).toBe(3);
    expect(parseTorusTyped("9999, 9999s", "m")).toMatchObject({ around: TORUS_MAX_SEGMENTS, tube: TORUS_MAX_TUBE_SEGMENTS });
    expect(parseTorusTyped("270°", "m").sweep).toBe(270);
    expect(parseTorusTyped("90deg", "m").sweep).toBe(90);
    expect(parseTorusTyped("45d", "m").sweep).toBe(45);
    expect(parseTorusTyped("720°", "m").sweep).toBe(360);
    expect(parseTorusTyped("0°", "m").sweep).toBe(1);
    expect(clampCount(7.6, 3, 10)).toBe(8);
    expect(clampSweep(-5)).toBe(1);
  });

  it("keeps the tube narrower than the ring", () => {
    expect(limitTube(1, 0.2)).toBe(0.2);
    expect(limitTube(1, 5)).toBeLessThan(1);
  });
});

describe("Ring / Torus command", () => {
  it("is the engine's torus command with the settings clamped", () => {
    const op = { c: [1, 2, 0], n: [0, 0, 1], major: 0.5, minor: 0.1 };
    expect(torusCommand(op, { torusAround: 48, torusTube: 12, torusSweep: 270 })).toEqual({ cmd: "torus", center: [1, 2, 0], normal: [0, 0, 1], major: 0.5, minor: 0.1, segments: 48, tube_segments: 12, sweep: 270 });
    expect(torusCommand(op, { torusAround: 1e6, torusTube: 0, torusSweep: 1e6 })).toMatchObject({ segments: TORUS_MAX_SEGMENTS, tube_segments: 3, sweep: 360 });
  });
});

describe("Ring / Torus tool", () => {
  it("is a toolbar tool, in the Draw menu and with a guide", () => {
    expect(TOOL_INFO.torus.name).toMatch(/Torus/);
    expect(leaves().some((l) => l.id === "tool:torus")).toBe(true);
    expect(guide("torus", { op: null, selected: 0 }).step).toMatch(/center/);
    expect(guide("torus", { op: "torus", stage: 2, selected: 0 }).step).toMatch(/tube/);
  });
});
