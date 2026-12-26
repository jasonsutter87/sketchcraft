import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { oneAtATime, watchLibrary } from "../src/librarywatch";

describe("the Library panel's own files", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("reads the library again, once, when the window comes back", () => {
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { hidden: false });
    const reload = vi.fn();
    const stop = watchLibrary(win, doc, reload);
    const later = () => vi.advanceTimersByTime(1000);

    win.dispatchEvent(new Event("focus"));
    doc.dispatchEvent(new Event("visibilitychange"));
    later();
    expect(reload).toHaveBeenCalledTimes(1);

    win.dispatchEvent(new Event("focus"));
    later();
    expect(reload).toHaveBeenCalledTimes(2);

    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    later();
    expect(reload).toHaveBeenCalledTimes(2);

    doc.hidden = false;
    win.dispatchEvent(new Event("focus"));
    stop();
    doc.dispatchEvent(new Event("visibilitychange"));
    later();
    expect(reload).toHaveBeenCalledTimes(2);
  });
});

describe("oneAtATime", () => {
  it("never runs twice at once, and runs again for what was asked meanwhile", async () => {
    const ends: (() => void)[] = [];
    const job = vi.fn(() => new Promise<void>((r) => void ends.push(r)));
    const go = oneAtATime(job);
    const all = [go(), go(), go()];
    expect(job).toHaveBeenCalledTimes(1);
    ends[0]();
    await vi.waitFor(() => expect(job).toHaveBeenCalledTimes(2));
    ends[1]();
    await Promise.all(all);
    expect(job).toHaveBeenCalledTimes(2);
    const next = go();
    expect(job).toHaveBeenCalledTimes(3);
    ends[2]();
    await next;
  });
  it("goes on after a failure", async () => {
    const job = vi.fn().mockRejectedValueOnce(new Error("no")).mockResolvedValue(undefined);
    const go = oneAtATime(job);
    await expect(go()).rejects.toThrow("no");
    await go();
    expect(job).toHaveBeenCalledTimes(2);
  });
});
