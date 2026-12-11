import { describe, expect, it } from "vitest";
import { CHAT_BURST, CHAT_REFILL_MS, ChatLimiter, cleanChat, historyLine, MAX_CHAT_CHARS, parseChatText } from "../src/group/chat";
import { newUlid } from "../src/group/wire";

describe("chat text", () => {
  it("is one clean line, cut to the cap", () => {
    expect(cleanChat("  a\n\tb  ")).toBe("a b");
    expect(cleanChat("x".repeat(MAX_CHAT_CHARS * 2))).toHaveLength(MAX_CHAT_CHARS);
    expect(cleanChat("evil‮txt​")).toBe("eviltxt");
    expect(cleanChat(42)).toBe("42");
  });

  it("is nothing when it is empty or not text", () => {
    expect(parseChatText({ text: "  " })).toBeNull();
    expect(parseChatText({ text: 5 })).toBeNull();
    expect(parseChatText({})).toBeNull();
    expect(parseChatText({ text: "hi" })).toBe("hi");
  });

  it("keeps markup as plain characters (it is drawn as text)", () => {
    expect(cleanChat("<img src=x onerror=alert(1)>")).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("the chat rate limit", () => {
  it("lets a burst through, then one line per refill, for each sender on their own", () => {
    const limit = new ChatLimiter();
    const a = newUlid(), b = newUlid();
    const first = Array.from({ length: CHAT_BURST + 2 }, () => limit.allow(a, 0));
    expect(first.filter(Boolean)).toHaveLength(CHAT_BURST);
    expect(limit.allow(b, 0)).toBe(true);
    expect(limit.allow(a, CHAT_REFILL_MS)).toBe(true);
    expect(limit.allow(a, CHAT_REFILL_MS)).toBe(false);
  });

  it("starts over for someone who left", () => {
    const limit = new ChatLimiter();
    const a = newUlid();
    for (let i = 0; i < CHAT_BURST; i++) limit.allow(a, 0);
    expect(limit.allow(a, 0)).toBe(false);
    limit.forget(a);
    expect(limit.allow(a, 0)).toBe(true);
  });
});

describe("the chat history in a welcome", () => {
  const from = newUlid();
  const entry = { id: newUlid(), from, text: " hi ", t: [3, "2026-12-11T10:00:00.000Z"] };
  it("names who said it, when they are still here, and is the default name otherwise", () => {
    const now = Date.parse("2026-12-11T11:00:00.000Z");
    expect(historyLine(entry, () => ({ name: "Ana", color: "#FF8A3D" }), now)).toMatchObject({ name: "Ana", color: "#FF8A3D", text: "hi", at: Date.parse("2026-12-11T10:00:00.000Z") });
    expect(historyLine(entry, () => undefined, now)?.name).toBe("Builder");
  });
  it("is nothing for an entry that is not one", () => {
    expect(historyLine(null, () => undefined, 0)).toBeNull();
    expect(historyLine({ ...entry, id: "nope" }, () => undefined, 0)).toBeNull();
    expect(historyLine({ ...entry, text: "" }, () => undefined, 0)).toBeNull();
  });
  it("never dates a line in the future", () => {
    expect(historyLine({ ...entry, t: [1, "2999-01-01T00:00:00Z"] }, () => undefined, 5)?.at).toBe(5);
  });
});
