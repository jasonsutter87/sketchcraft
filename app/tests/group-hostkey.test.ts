import { describe, expect, it } from "vitest";
import { canonical, fingerprintOf, makeHostKey, pinKey, signedText } from "../src/group/hostkey";
import { MAX_REMOTE_GROUPS, cappedSelection, remoteSelectionKey } from "../src/group/remotesel";

describe("the host's key", () => {
  it("signs a message that the public key then verifies, and refuses it changed", async () => {
    const key = await makeHostKey();
    const pinned = (await pinKey(key.pub))!;
    const text = signedText("ROOM", "op", { seq: 1, cmds: [{ cmd: "rect" }] });
    const sig = await key.sign(text);
    expect(await pinned.verify(text, sig)).toBe(true);
    expect(await pinned.verify(signedText("ROOM", "op", { seq: 2, cmds: [{ cmd: "rect" }] }), sig)).toBe(false);
    expect(await pinned.verify(signedText("OTHER", "op", { seq: 1, cmds: [{ cmd: "rect" }] }), sig)).toBe(false);
    expect(await pinned.verify(signedText("ROOM", "head", { seq: 1, cmds: [{ cmd: "rect" }] }), sig)).toBe(false);
    expect(await (await pinKey((await makeHostKey()).pub))!.verify(text, sig)).toBe(false);
  });

  it("reads the same on both sides whatever order the keys came in, and leaves the signature out of what it signs", () => {
    expect(canonical({ b: 1, a: [2, { d: 1, c: undefined }] })).toBe(canonical({ a: [2, { d: 1 }], b: 1 }));
    expect(signedText("R", "head", { seq: 1, sig: "x" })).toBe(signedText("R", "head", { seq: 1 }));
  });

  it("refuses a key that is not a P-256 point, and a signature that is not base64", async () => {
    expect(await pinKey("")).toBeNull();
    expect(await pinKey("AAAA")).toBeNull();
    expect(await pinKey("<script>")).toBeNull();
    expect(await pinKey(42)).toBeNull();
    expect(await pinKey("A".repeat(500))).toBeNull();
    const key = await makeHostKey();
    const pinned = (await pinKey(key.pub))!;
    expect(await pinned.verify("x", "not base64!")).toBe(false);
    expect(await pinned.verify("x", "A".repeat(500))).toBe(false);
  });

  it("writes the fingerprint as four groups of four", async () => {
    const key = await makeHostKey();
    expect(key.fingerprint).toMatch(/^[0-9A-F]{4}( [0-9A-F]{4}){3}$/);
    expect(await fingerprintOf(key.pub)).toBe(key.fingerprint);
  });
});

describe("what a remote selection costs to draw", () => {
  const sel = (g: number[], i: number[] = []) => ({ faces: [1], edges: [], groups: g, instances: i });
  const remote = (id: string, s: ReturnType<typeof sel> | null) => ({ id, name: id, color: "#3D8AFF", cursor: s ? { x: 0, y: 0, z: 0, off: false, sel: s } : null });

  it("draws at most a few groups of one person's selection", () => {
    const c = cappedSelection(sel(Array.from({ length: 200 }, (_, i) => i), Array.from({ length: 200 }, (_, i) => i)));
    expect(c.groups).toHaveLength(MAX_REMOTE_GROUPS);
    expect(c.instances).toHaveLength(MAX_REMOTE_GROUPS);
    expect(c.faces).toEqual([1]);
  });

  it("tells a moved pointer from a changed selection", () => {
    const a = remoteSelectionKey([remote("a", sel([1]))]);
    expect(remoteSelectionKey([{ ...remote("a", sel([1])), cursor: { ...remote("a", sel([1])).cursor!, x: 5 } }])).toBe(a);
    expect(remoteSelectionKey([remote("a", sel([1, 2]))])).not.toBe(a);
    expect(remoteSelectionKey([remote("a", null)])).toBe("");
  });
});
