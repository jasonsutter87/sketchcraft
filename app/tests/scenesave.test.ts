// Saving the view as a scene (scenesave.ts): the name, the question before one is saved over, what is saved, and that
// "Scene saved" is said only when it was, once.
import { describe, expect, it, vi } from "vitest";
import type { Reply } from "../src/engine";
import { nextSceneName, saveScene, scrollNeeded, showSceneTab, type SceneSaver } from "../src/scenesave";

const words: Record<string, string> = { "wsstrip.nameScene": "Name this scene", "wsstrip.sceneDefault": "Scene {n}", "save.overwrite": "Save over it", "menu.save": "Save" };
const tr = (id: string) => words[id] ?? id;
const SHOT = { eye: [1, 2, 3], target: [0, 0, 0], fov: 45, style: { xray: true }, section: null };

function io(over: Partial<SceneSaver> = {}) {
  return {
    names: vi.fn(() => ["Street"]),
    shot: vi.fn((): Record<string, unknown> | null => SHOT),
    ask: vi.fn(async (): Promise<string | null> => "Garden"),
    confirm: vi.fn(async () => true),
    run: vi.fn(async (): Promise<Reply> => ({ ok: true })),
    saved: vi.fn(),
    tr,
    ...over,
  };
}

describe("saving the view as a scene", () => {
  it("asks for a name, saves the camera and the look, and says so once", async () => {
    const s = io({ ask: vi.fn(async () => "  Garden ") });
    expect(await saveScene(s)).toBe("Garden");
    expect(s.ask).toHaveBeenCalledWith("Name this scene", "Scene 2");
    expect(s.confirm).not.toHaveBeenCalled();
    expect(s.run).toHaveBeenCalledTimes(1);
    expect(s.run).toHaveBeenCalledWith({ cmd: "save_view", name: "Garden", ...SHOT });
    expect(s.saved).toHaveBeenCalledTimes(1);
    expect(s.saved).toHaveBeenCalledWith("Garden");
  });

  it("takes a name already typed, and what the scene shows", async () => {
    const s = io();
    expect(await saveScene(s, " Attic ", [4, 5])).toBe("Attic");
    expect(s.ask).not.toHaveBeenCalled();
    expect(s.run).toHaveBeenCalledWith({ cmd: "save_view", name: "Attic", ...SHOT, only: [4, 5] });
  });

  it.each([null, "", "   "])("saves nothing when the name is cancelled or blank (%j)", async (answer) => {
    const s = io({ ask: vi.fn(async () => answer) });
    expect(await saveScene(s, "  ")).toBeNull();
    expect(s.run).not.toHaveBeenCalled();
    expect(s.saved).not.toHaveBeenCalled();
  });

  it("asks before saving over a scene, and leaves it alone on no", async () => {
    const no = io({ confirm: vi.fn(async () => false) });
    expect(await saveScene(no, "Street")).toBeNull();
    expect(no.confirm).toHaveBeenCalledWith("Street", "Save over it", "Save");
    expect(no.run).not.toHaveBeenCalled();
    const yes = io();
    expect(await saveScene(yes, "Street")).toBe("Street");
    expect(yes.saved).toHaveBeenCalledTimes(1);
  });

  it("looks at the scenes there are after the name is given, not before", async () => {
    const names = ["Street"];
    const s = io({ names: () => names, ask: vi.fn(async () => (names.push("Garden"), "Garden")) });
    await saveScene(s);
    expect(s.confirm).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Reply]>([
    ["the engine refused it", { ok: false, error: "no" }],
    ["the file couldn't be written", { ok: true, save_error: "disk full" }],
  ])("doesn't say it is saved when %s", async (_why, reply) => {
    const s = io({ run: vi.fn(async () => reply) });
    expect(await saveScene(s, "Attic")).toBeNull();
    expect(s.saved).not.toHaveBeenCalled();
  });

  it("saves nothing without a view", async () => {
    const s = io({ shot: () => null });
    expect(await saveScene(s, "Attic")).toBeNull();
    expect(s.run).not.toHaveBeenCalled();
  });

  it("offers a number no scene has", () => {
    expect(nextSceneName([], tr)).toBe("Scene 1");
    expect(nextSceneName(["Street", "Scene 3"], tr)).toBe("Scene 4");
  });
});

describe("bringing the saved scene's tab into sight", () => {
  it("scrolls only as far as needed", () => {
    expect(scrollNeeded(100, 500, 200, 260)).toBe(0);
    expect(scrollNeeded(100, 500, 480, 560)).toBe(60);
    expect(scrollNeeded(100, 500, 40, 90)).toBe(-60);
    expect(scrollNeeded(100, 200, 150, 400)).toBe(50); // wider than the bar: its start
  });

  const rect = (left: number, right: number, top = 0, bottom = 26) => ({ left, right, top, bottom, width: right - left, height: bottom - top });
  const tabIn = (bar: ReturnType<typeof rect>, tab: ReturnType<typeof rect>) => {
    const scrollBy = vi.fn();
    const el = { closest: () => ({ getBoundingClientRect: () => bar, scrollBy }), getBoundingClientRect: () => tab } as unknown as HTMLElement;
    return { el, scrollBy };
  };

  it("glides, or jumps where motion is reduced", () => {
    const { el, scrollBy } = tabIn(rect(0, 300), rect(350, 400));
    showSceneTab(el, false);
    showSceneTab(el, true);
    expect(scrollBy.mock.calls).toEqual([[{ left: 100, top: 0, behavior: "smooth" }], [{ left: 100, top: 0, behavior: "auto" }]]);
  });

  it("leaves a bar alone that shows the tab, or that is put away", () => {
    const seen = tabIn(rect(0, 300), rect(10, 60));
    showSceneTab(seen.el, false);
    expect(seen.scrollBy).not.toHaveBeenCalled();
    const away = tabIn(rect(0, 0, 0, 0), rect(0, 0, 0, 0));
    showSceneTab(away.el, false);
    expect(away.scrollBy).not.toHaveBeenCalled();
    showSceneTab(null, false);
  });
});
