// Plugin updates (#590): the daily check, who is offered an update, and what updates by itself.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { exec, wasm } = vi.hoisted(() => ({ exec: vi.fn(), wasm: { on: false } }));
vi.mock("../src/engine", () => ({
  exec,
  inTauri: false,
  get inWasm() {
    return wasm.on;
  },
}));

import { cleanEntry } from "../src/pluginlibrary";
import { autoEnabled, checkDue, checkEnabled, checkNow, dailyCheck, markChecked, mayAutoUpdate, setAutoEnabled, setCheckEnabled, tooNewIn, updatesIn } from "../src/pluginupdates";

const DAY = 24 * 60 * 60 * 1000;
const raw = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, version: "1.1.0", tier: "official", installed: "1.0.0", update: true, from_library: true, fits: true, new_hosts: [], ...over });
const steps = () => ({ ask: vi.fn(async () => false), reload: vi.fn(async () => {}), toast: vi.fn(), t: (k: string) => k });
/** the engine: the library listing, then each install (preview, then the real one) */
const library = (plugins: unknown[], over: Record<string, unknown> = {}) => exec.mockImplementation(async (c: Record<string, unknown>) => (c.cmd === "plugin_library" ? { ok: true, plugins, offline: false, error: null, ...over } : { ok: true, id: c.id, sha256: "aa" }));

beforeEach(() => {
  exec.mockReset();
  wasm.on = false;
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});

describe("who is offered an update", () => {
  it("only plugins from the library, newer, and runnable by this app", () => {
    const lib = { offline: false, error: null, plugins: [raw("a"), raw("b", { from_library: false }), raw("c", { update: false }), raw("d", { fits: false, why: "needs SketchCraft 9.0.0" })].map((r) => cleanEntry(r)!) };
    expect(updatesIn(lib).map((e) => e.id)).toEqual(["a"]);
    expect(tooNewIn(lib).map((e) => e.id)).toEqual(["d"]);
  });
  it("updates by itself only when no web address is added", () => {
    expect(mayAutoUpdate(cleanEntry(raw("a"))!)).toBe(true);
    expect(mayAutoUpdate(cleanEntry(raw("a", { new_hosts: ["x.example.org"] }))!)).toBe(false);
  });
});

describe("the settings", () => {
  it("checks daily unless turned off; updates by itself only when turned on", () => {
    expect([checkEnabled(), autoEnabled()]).toEqual([true, false]);
    setCheckEnabled(false);
    setAutoEnabled(true);
    expect([checkEnabled(), autoEnabled()]).toEqual([false, true]);
  });
  it("is due once a day", () => {
    expect(checkDue()).toBe(true);
    markChecked(1_000_000);
    expect(checkDue(1_000_000 + DAY - 1)).toBe(false);
    expect(checkDue(1_000_000 + DAY)).toBe(true);
  });
  it("the browser version never checks", async () => {
    wasm.on = true;
    expect(checkEnabled()).toBe(false);
    expect(await checkNow()).toBeNull();
    expect(await dailyCheck(steps())).toBeNull();
    expect(exec).not.toHaveBeenCalled();
  });
});

describe("the daily check", () => {
  it("leaves the updates waiting, and doesn't look again the same day", async () => {
    library([raw("a"), raw("b", { from_library: false })]);
    const r = await dailyCheck(steps());
    expect(r?.waiting.map((e) => e.id)).toEqual(["a"]);
    expect(r?.done).toBe(0);
    expect(await dailyCheck(steps())).toBeNull();
    expect(exec).toHaveBeenCalledTimes(1);
  });
  it("does nothing when turned off", async () => {
    setCheckEnabled(false);
    expect(await dailyCheck(steps())).toBeNull();
    expect(exec).not.toHaveBeenCalled();
  });
  it("says nothing when the library can't be reached, and tries again next time", async () => {
    library([raw("a")], { offline: true, error: "no network" });
    expect(await dailyCheck(steps())).toBeNull();
    expect(checkDue()).toBe(true);
    exec.mockRejectedValue(new Error("boom"));
    expect(await dailyCheck(steps())).toBeNull();
  });
  it("updates by itself what adds no hosts, and leaves the rest waiting", async () => {
    setAutoEnabled(true);
    library([raw("a", { tier: "community" }), raw("b", { new_hosts: ["x.example.org"] })]);
    const s = steps();
    const r = await dailyCheck(s);
    expect(r?.done).toBe(1);
    expect(r?.waiting.map((e) => e.id)).toEqual(["b"]);
    expect(s.ask).not.toHaveBeenCalled();
    expect(exec.mock.calls.filter((c) => c[0].cmd === "plugin_library_install").map((c) => c[0].id)).toEqual(["a", "a"]);
  });
});
