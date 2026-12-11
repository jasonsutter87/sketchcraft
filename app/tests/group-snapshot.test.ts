import { describe, expect, it } from "vitest";
import { CHUNK_CHARS, MAX_CHUNKS, packSnapshot, Reassembler, SNAPSHOT_MAX_BYTES, SnapshotTooBig, toBase64, fromBase64, unpackSnapshot } from "../src/group/snapshot";
import { MAX_FRAME_BYTES, envelope, Clock, newUlid, nudge } from "../src/group/wire";

/** Text that does not pack well, so a few pieces are needed. */
const noisy = (n: number) => {
  let x = 2463534242;
  const chars: string[] = [];
  for (let i = 0; i < n; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    chars.push(String.fromCharCode(33 + ((x >>> 0) % 90)));
  }
  return chars.join("");
};
const piece = (data: string, over: Partial<{ sid: string; i: number; n: number; seq: number }> = {}) => ({ sid: "abcd1234", i: 0, n: 1, seq: 3, data, ...over });

describe("sending the model whole", () => {
  it("packs, cuts into pieces that fit a frame, and puts the same text back", async () => {
    const text = noisy(300_000);
    const pieces = await packSnapshot(text);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) expect(p.length).toBeLessThanOrEqual(CHUNK_CHARS);
    // the biggest piece, in its message with its envelope, is inside the server's frame
    const msg = JSON.stringify(nudge(new Clock(), newUlid(), newUlid(), "snap", { to: newUlid(), sid: "abcd1234", i: 0, n: pieces.length, data: pieces[0], seq: 99 }));
    expect(msg.length).toBeLessThan(MAX_FRAME_BYTES);
    const r = new Reassembler();
    let whole: { seq: number; b64: string } | null = null;
    // out of order, and one twice
    const order = pieces.map((_, i) => i).reverse();
    for (const i of [...order, order[0]]) whole = r.accept(piece(pieces[i], { i, n: pieces.length, seq: 12 })) ?? whole;
    expect(whole?.seq).toBe(12);
    expect(await unpackSnapshot(whole!.b64)).toBe(text);
  });

  it("is one small piece for a small model", async () => {
    const pieces = await packSnapshot('{"model":1}');
    expect(pieces).toHaveLength(1);
    expect(await unpackSnapshot(pieces[0])).toBe('{"model":1}');
  });

  it("says so when the model is bigger than a room takes", async () => {
    await expect(packSnapshot(noisy(SNAPSHOT_MAX_BYTES * 2))).rejects.toBeInstanceOf(SnapshotTooBig);
  }, 30_000);

  it("refuses pieces that are not pieces", () => {
    const r = new Reassembler();
    expect(() => r.accept(piece("abc"))).toThrow(); // not a multiple of 4
    expect(() => r.accept(piece("a b!"))).toThrow(); // not base64
    expect(() => r.accept(piece("AAAA", { n: MAX_CHUNKS + 1 }))).toThrow();
    expect(() => r.accept(piece("A".repeat(CHUNK_CHARS + 4)))).toThrow();
  });

  it("starts again when a new model begins, and reports how far along it is", () => {
    const r = new Reassembler();
    expect(r.accept(piece("AAAA", { i: 0, n: 3 }))).toBeNull();
    expect(r.progress).toBeCloseTo(1 / 3);
    expect(r.accept(piece("AAAA", { sid: "newnew99", i: 0, n: 2 }))).toBeNull();
    expect(r.progress).toBeCloseTo(1 / 2);
    expect(r.accept(piece("AAAA", { sid: "newnew99", i: 1, n: 2 }))?.b64).toBe("AAAAAAAA");
  });

  it("will not unpack more than it should, however small the message", async () => {
    const bomb = await packSnapshot("0".repeat(5_000_000));
    expect(bomb.join("").length).toBeLessThan(20_000);
    await expect(unpackSnapshot(bomb.join(""), 1_000_000)).rejects.toThrow();
    await expect(unpackSnapshot("AAAA")).rejects.toThrow(); // not a packed model
  });

  it("round-trips bytes through base64", () => {
    const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
    expect(envelope(new Clock(), "x", newUlid(), newUlid(), {}).type).toBe("x");
  });
});
