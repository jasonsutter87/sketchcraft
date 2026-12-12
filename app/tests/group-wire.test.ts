import { describe, expect, it } from "vitest";
import { Clock, MAX_CMD_BYTES, MAX_FRAME_BYTES, cleanColor, cleanName, envelope, newUlid, nudge, parseApp, parseCmd, parseCursor, parseEnvelope, parsePerson, selectionPayload, SERVER_SENTINEL, ULID_RE } from "../src/group/wire";

const room = newUlid();
const me = newUlid();
const wrap = (payload: Record<string, unknown>, extra: Record<string, unknown> = {}) => JSON.stringify({ ...envelope(new Clock(), "nudge", room, me, payload), ...extra });
const app = (prop: string, value: unknown) => {
  const env = parseEnvelope(JSON.stringify(nudge(new Clock(), room, me, prop as never, value)), room);
  return env ? parseApp(env) : null;
};

describe("envelopes", () => {
  it("builds what partyparrot v1 expects", () => {
    const e = envelope(new Clock(), "cursor", room, me, { x: 1 });
    expect(e).toMatchObject({ proto: "partyparrot", v: 1, type: "cursor", room, from: me, payload: { x: 1 } });
    expect(e.id).toMatch(ULID_RE);
    expect(e.t[0]).toBe(1);
    expect(typeof e.t[1]).toBe("string");
  });

  it("starts hello at lamport 0 and counts every later message", () => {
    const c = new Clock();
    expect(envelope(c, "hello", room, me, {}, 0).t[0]).toBe(0);
    c.receive(10);
    expect(envelope(c, "nudge", room, me, {}).t[0]).toBe(12);
  });

  it("accepts a good frame and refuses everything else", () => {
    const good = wrap({ object: room, prop: "head", value: { seq: 1 } });
    expect(parseEnvelope(good, room)).not.toBeNull();
    expect(parseEnvelope(good, newUlid())).toBeNull(); // another room
    expect(parseEnvelope("not json", room)).toBeNull();
    expect(parseEnvelope(42, room)).toBeNull();
    expect(parseEnvelope(wrap({}, { proto: "other" }), room)).toBeNull();
    expect(parseEnvelope(wrap({}, { v: 2 }), room)).toBeNull();
    expect(parseEnvelope(wrap({}, { from: "nope" }), room)).toBeNull();
    expect(parseEnvelope(wrap({}, { id: "x" }), room)).toBeNull();
    expect(parseEnvelope(wrap({}, { t: ["a", "b"] }), room)).toBeNull();
    expect(parseEnvelope(wrap({}, { payload: [1] }), room)).toBeNull();
    expect(parseEnvelope(wrap({}, { type: "x".repeat(40) }), room)).toBeNull();
    expect(parseEnvelope("x".repeat(MAX_FRAME_BYTES + 1), room)).toBeNull();
  });
});

describe("the room's own messages", () => {
  const cmd = { cmd: "rect", from: [0, 0, 0], to: [2, 3, 0] };

  it("reads a request, an op, a snapshot piece, a head, a need and a deny", () => {
    expect(app("req", { rid: 3, cmd })).toMatchObject({ kind: "req", rid: 3, cmd });
    expect(app("op", { seq: 5, cmds: [cmd], res: [{ to: me, rid: 3, ok: true, seq: 5, data: { face: 1 } }] })).toMatchObject({ kind: "op", seq: 5 });
    expect(app("snap", { to: me, sid: "abcd1234", i: 0, n: 2, data: "QUJD", seq: 7 })).toMatchObject({ kind: "snap", i: 0, n: 2, seq: 7, room: "" });
    expect(app("snap", { to: me, sid: "abcd1234", i: 0, n: 2, data: "QUJD", seq: 7, room: "Our\u0000 room" })).toMatchObject({ room: "Our room" });
    expect(app("head", { seq: 9 })).toMatchObject({ kind: "head", seq: 9 });
    expect(app("need", { why: "gap" })).toMatchObject({ kind: "need", why: "gap" });
    expect(app("deny", { to: me, reason: "full" })).toMatchObject({ kind: "deny", to: me, reason: "full" });
  });

  it("drops what does not fit, field by field", () => {
    expect(app("req", { rid: -1, cmd })).toBeNull();
    expect(app("req", { rid: 1.5, cmd })).toBeNull();
    expect(app("req", { rid: 1 })).toBeNull();
    expect(app("op", { seq: 0, cmds: [cmd] })).toBeNull();
    expect(app("op", { seq: 1, cmds: "x" })).toBeNull();
    expect(app("op", { seq: 1, cmds: Array(41).fill(cmd) })).toBeNull();
    expect(app("op", { seq: 1, cmds: [{ cmd: "Save As" }] })).toBeNull();
    expect(app("op", { seq: 1, cmds: [cmd], res: [{ to: "x", rid: 1, ok: true, seq: 1 }] })).toBeNull();
    expect(app("snap", { to: me, sid: "abcd1234", i: 2, n: 2, data: "", seq: 0 })).toBeNull();
    expect(app("snap", { to: me, sid: "../x", i: 0, n: 1, data: "", seq: 0 })).toBeNull();
    expect(app("head", { seq: "9" })).toBeNull();
    expect(app("need", { why: "<script>" })).toBeNull();
    expect(app("mystery", { a: 1 })).toBeNull();
  });

  it("carries each message on an object of its own, so nothing the room says can be silenced by locking one", () => {
    const objects = new Set(Array.from({ length: 20 }, () => (nudge(new Clock(), room, me, "head", { seq: 1 }).payload as { object: string }).object));
    expect(objects.size).toBe(20);
    for (const o of objects) expect(ULID_RE.test(o)).toBe(true);
    expect(objects.has(room)).toBe(false);
  });

  it("accepts a nudge on any object, and drops one with no object", () => {
    const on = (payload: Record<string, unknown>) => parseApp(parseEnvelope(wrap(payload), room)!);
    expect(on({ object: newUlid(), prop: "head", value: { seq: 1 } })).toMatchObject({ kind: "head", seq: 1, sig: "" });
    expect(on({ object: room, prop: "head", value: { seq: 1, sig: "abc" } })).toMatchObject({ kind: "head", sig: "abc" });
    expect(on({ prop: "head", value: { seq: 1 } })).toBeNull();
  });

  it("keeps a command to plain data of a sane size, with no file path", () => {
    expect(parseCmd(cmd)).toEqual(cmd);
    expect(parseCmd({ cmd: "save", path: "/etc/x" })).toBeNull();
    for (const key of ["path", "out", "dir", "file", "folder"]) expect(parseCmd({ cmd: "rect", [key]: "x" }), key).toBeNull();
    // a list of points named `path` is data, not a file
    expect(parseCmd({ cmd: "railing", path: [[0, 0, 0], [1, 0, 0]] })).not.toBeNull();
    expect(parseCmd({ cmd: "x".repeat(60) })).toBeNull();
    expect(parseCmd({ cmd: "rect", big: "x".repeat(MAX_CMD_BYTES) })).toBeNull();
    expect(parseCmd({ cmd: "rect", n: Infinity })).toBeNull();
    expect(parseCmd(JSON.parse('{"cmd":"rect","__proto__":{"a":1}}'))).toBeNull();
    let deep: unknown = 1;
    for (let i = 0; i < 20; i++) deep = [deep];
    expect(parseCmd({ cmd: "rect", deep })).toBeNull();
    expect(parseCmd("rect")).toBeNull();
    expect(parseCmd(null)).toBeNull();
  });
});

describe("presence on the wire", () => {
  it("cleans a name and a colour before anything shows them", () => {
    expect(cleanName("  Ana‮  <b>x</b> ")).toBe("Ana <b>x</b>");
    expect(cleanName("x".repeat(100))).toHaveLength(24);
    expect(cleanName("")).toBe("Builder");
    expect(cleanName(null)).toBe("Builder");
    expect(cleanColor("#ff8a3d")).toBe("#FF8A3D");
    expect(cleanColor("red; background:url(x)")).toBe("#3D8AFF");
    expect(cleanColor(5)).toBe("#3D8AFF");
  });

  it("reads a person, or nobody", () => {
    expect(parsePerson({ userId: me, displayName: "Ana", color: "#FF8A3D" })).toEqual({ userId: me, name: "Ana", color: "#FF8A3D" });
    expect(parsePerson({ userId: "nope", displayName: "Ana" })).toBeNull();
    // the server's own id marks what the server says: no person may wear it (partyparrot lets a client choose any id)
    expect(parsePerson({ userId: SERVER_SENTINEL, displayName: "Server" })).toBeNull();
    expect(parsePerson(null)).toBeNull();
  });

  it("reads a cursor in metres with its selection, and refuses nonsense", () => {
    expect(parseCursor({ x: 1.5, y: -2, z: 3, sel: { f: [1, 2], e: [], g: [3], i: [] } })).toEqual({ x: 1.5, y: -2, z: 3, off: false, sel: { faces: [1, 2], edges: [], groups: [3], instances: [] } });
    expect(parseCursor({ x: 1, y: 2 })).toMatchObject({ z: 0, sel: null });
    expect(parseCursor({ x: 1, y: 2, off: true })).toMatchObject({ off: true });
    expect(parseCursor({ x: "1", y: 2 })).toBeNull();
    expect(parseCursor({ x: 1e9, y: 2 })).toBeNull();
    expect(parseCursor({ x: NaN, y: 2 })).toBeNull();
    expect(parseCursor({ x: 1, y: 2, sel: { f: Array.from({ length: 300 }, (_, i) => i), e: [], g: [], i: [] } })?.sel).toBeNull();
    expect(parseCursor({ x: 1, y: 2, sel: { f: [-1], e: [], g: [], i: [] } })?.sel).toBeNull();
  });

  it("cuts a very long selection so it stays one small message", () => {
    const sel = { faces: Array.from({ length: 150 }, (_, i) => i), edges: Array.from({ length: 150 }, (_, i) => i), groups: [], instances: [] };
    const p = selectionPayload(sel)!;
    expect(p.f.length + p.e.length + p.g.length + p.i.length).toBe(200);
    expect(selectionPayload(null)).toBeNull();
  });
});

describe("a cursor's selection", () => {
  it("counts the same id once, however often it is sent", () => {
    const c = parseCursor({ x: 1, y: 2, sel: { f: [], e: [], g: Array(200).fill(7), i: [3, 3, 4] } });
    expect(c?.sel).toEqual({ faces: [], edges: [], groups: [7], instances: [3, 4] });
  });
});
