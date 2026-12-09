// A focused field is scrolled into view once the on-screen keyboard is up (keyboard.ts); other things focused are left alone.
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepFocusedFieldInView } from "../src/keyboard";

function fakeDocument() {
  let handler: ((e: unknown) => void) | undefined;
  vi.stubGlobal("document", {
    addEventListener: (_: string, h: (e: unknown) => void) => (handler = h),
    removeEventListener: () => (handler = undefined),
  });
  return { focus: (target: unknown) => handler?.({ target }), listening: () => !!handler };
}
const field = (isField: boolean) => ({ matches: () => isField, scrollIntoView: vi.fn() });

describe("keepFocusedFieldInView", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("scrolls a typed-into field to the middle once the keyboard has settled", () => {
    vi.useFakeTimers();
    const doc = fakeDocument();
    keepFocusedFieldInView();
    const input = field(true);
    doc.focus(input);
    expect(input.scrollIntoView).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(input.scrollIntoView).toHaveBeenCalledWith({ block: "center", inline: "nearest" });
  });

  it("leaves buttons and other focus alone, and stops when asked", () => {
    vi.useFakeTimers();
    const doc = fakeDocument();
    const stop = keepFocusedFieldInView();
    const button = field(false);
    doc.focus(button);
    vi.advanceTimersByTime(400);
    expect(button.scrollIntoView).not.toHaveBeenCalled();
    stop();
    expect(doc.listening()).toBe(false);
  });
});
