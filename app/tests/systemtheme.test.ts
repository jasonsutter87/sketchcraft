import { afterEach, describe, expect, it, vi } from "vitest";
import { followsSystem, loadFollow, systemIsDark, systemSkinId, watchSystemDark } from "../src/systemtheme";
import { SKINS } from "../src/skins";

/** a stand-in matchMedia whose answer the test can flip, firing change events like the OS does */
function fakeScheme(dark: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>();
  const mql = {
    matches: dark,
    addEventListener: (_: string, f: (e: { matches: boolean }) => void) => listeners.add(f),
    removeEventListener: (_: string, f: (e: { matches: boolean }) => void) => listeners.delete(f),
  };
  vi.stubGlobal("window", { matchMedia: () => mql });
  return {
    set(next: boolean) {
      mql.matches = next;
      for (const f of [...listeners]) f({ matches: next });
    },
    count: () => listeners.size,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("follow system: which skin", () => {
  it("maps light to Classic and dark to Midnight, both real built-ins", () => {
    expect(systemSkinId(false)).toBe("classic");
    expect(systemSkinId(true)).toBe("midnight");
    expect(SKINS.find((s) => s.id === systemSkinId(false))!.dark).toBe(false);
    expect(SKINS.find((s) => s.id === systemSkinId(true))!.dark).toBe(true);
  });
});

describe("follow system: the default", () => {
  it("a new install (nothing saved) follows the system", () => {
    expect(followsSystem(null, null)).toBe(true);
  });
  it("anyone who already picked a skin keeps it", () => {
    expect(followsSystem(null, "synthwave")).toBe(false);
    expect(followsSystem(null, "classic")).toBe(false);
  });
  it("a saved choice wins either way", () => {
    expect(followsSystem("system", "midnight")).toBe(true);
    expect(followsSystem("manual", null)).toBe(false);
  });
  it("reads storage through the keys", () => {
    expect(loadFollow(() => null)).toBe(true);
    expect(loadFollow((k) => (k === "sketchcraft.skin" ? "studio" : null))).toBe(false);
  });
});

describe("follow system: the OS setting, live", () => {
  it("reads the current scheme, light where it cannot tell", () => {
    fakeScheme(true);
    expect(systemIsDark()).toBe(true);
    vi.stubGlobal("window", {});
    expect(systemIsDark()).toBe(false);
  });
  it("reports each change and stops when asked", () => {
    const os = fakeScheme(false);
    const seen: boolean[] = [];
    const stop = watchSystemDark((d) => seen.push(d));
    os.set(true);
    os.set(false);
    expect(seen).toEqual([true, false]);
    stop();
    os.set(true);
    expect(seen).toEqual([true, false]);
    expect(os.count()).toBe(0);
  });
});
