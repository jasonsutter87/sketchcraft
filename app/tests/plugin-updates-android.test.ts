// Where plugin screens are hidden (Android), the daily library check never runs (security pass S6).
import { describe, expect, it, vi } from "vitest";

const { exec } = vi.hoisted(() => ({ exec: vi.fn() }));
vi.mock("../src/engine", () => ({ exec, inTauri: true, inWasm: false }));
vi.mock("../src/pluginsui", () => ({ PLUGINS_UI: false }));

import { checkEnabled, dailyCheck } from "../src/pluginupdates";

describe("plugin updates with plugin screens hidden", () => {
  it("never checks the library", async () => {
    expect(checkEnabled()).toBe(false);
    expect(await dailyCheck({} as never)).toBeNull();
    expect(exec).not.toHaveBeenCalled();
  });
});
