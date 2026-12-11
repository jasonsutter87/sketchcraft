import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, CODE_LENGTH, encodeUlidBytes, generateCode, normalizeCode, roomIdFor } from "../src/group/code";
import { ULID_RE } from "../src/group/wire";

describe("room codes", () => {
  it("uses eight letters and digits that cannot be mistaken for each other", () => {
    expect(CODE_LENGTH).toBe(8);
    for (const bad of "01OIL") expect(CODE_ALPHABET).not.toContain(bad);
    for (let i = 0; i < 200; i++) {
      const code = generateCode();
      expect(code).toHaveLength(8);
      expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    }
  });

  it("gives every letter the same chance: bytes that would favour some are thrown away", () => {
    // 255 would be a 32nd letter's worth of bias if it were taken modulo 31; it is skipped, then the next byte is used
    const bytes = [255, 254, 253, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const code = generateCode((n) => Uint8Array.from(bytes.slice(0, n)));
    expect(code).toBe([0, 1, 2, 3, 4, 5, 6, 7].map((i) => CODE_ALPHABET[i]).join(""));
  });

  it("reads what was typed: any case, spaces and dashes, and nothing else", () => {
    expect(normalizeCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(normalizeCode("ABC234")).toBeNull();
    expect(normalizeCode("ABCD23456")).toBeNull();
    expect(normalizeCode("ABCD0O1Z")).toBeNull();
    expect(normalizeCode("")).toBeNull();
  });

  it("finds the room from the code alone: the same address everywhere, shaped like a ULID", async () => {
    const a = await roomIdFor("ABC234");
    expect(a).toMatch(ULID_RE);
    expect(await roomIdFor("ABC234")).toBe(a);
    expect(await roomIdFor("ABC235")).not.toBe(a);
    expect(a).toMatch(/^[0-9A-Z]{26}$/); // what partyparrot's /p/<room> route accepts
  });

  it("writes 16 bytes as 26 ULID characters", () => {
    expect(encodeUlidBytes(new Uint8Array(16))).toBe("0".repeat(26));
    expect(encodeUlidBytes(new Uint8Array(16).fill(255))).toMatch(ULID_RE);
  });
});
