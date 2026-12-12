import { describe, expect, it } from "vitest";
import { MAX_HELD_FRAMES, OpBatcher, OpSequencer } from "../src/group/ops";
import { Outbox, OUT_BURST, OUT_QUEUE_MAX, OUT_RATE_PER_SEC } from "../src/group/outbox";
import { MAX_CMDS_PER_OP, OP_FRAME_BYTES } from "../src/group/wire";

const f = (seq: number, n = 1) => ({ seq, cmds: Array.from({ length: n }, (_, i) => ({ cmd: "rect", at: seq + i })), res: [] });
const seqs = (r: { ready: { seq: number; cmds: unknown[] }[] }) => r.ready.flatMap((x) => x.cmds.map((c) => (c as { at: number }).at));

describe("applying commands in order", () => {
  it("applies what follows the model, and nothing twice", () => {
    const s = new OpSequencer();
    s.start(4);
    expect(seqs(s.accept(f(5)))).toEqual([5]);
    expect(seqs(s.accept(f(6, 2)))).toEqual([6, 7]);
    expect(seqs(s.accept(f(6, 2)))).toEqual([]); // a repeat
    expect(seqs(s.accept(f(7, 3)))).toEqual([8, 9]); // overlaps: only what is new
    expect(s.at).toBe(9);
  });

  it("sees a gap and stops: a lost message means a different model", () => {
    const s = new OpSequencer();
    s.start(0);
    expect(s.accept(f(1)).gap).toBe(false);
    const r = s.accept(f(3)); // 2 never came
    expect(r.gap).toBe(true);
    expect(r.ready).toEqual([]);
    expect(s.at).toBeNull(); // holds again until a model comes
    expect(s.accept(f(4)).ready).toEqual([]);
  });

  it("holds what arrives while the model is still coming, then applies what is after it", () => {
    const s = new OpSequencer();
    expect(s.accept(f(8)).ready).toEqual([]);
    expect(s.accept(f(9)).ready).toEqual([]);
    expect(s.accept(f(7)).ready).toEqual([]);
    const r = s.start(7); // the model is at 7: 7 is in it, 8 and 9 follow
    expect(r.gap).toBe(false);
    expect(seqs(r)).toEqual([8, 9]);
    expect(s.at).toBe(9);
  });

  it("drops what the model already holds, and calls a hole after it a gap", () => {
    const a = new OpSequencer();
    a.accept(f(3));
    a.accept(f(4));
    expect(seqs(a.start(10))).toEqual([]);
    const b = new OpSequencer();
    b.accept(f(12));
    expect(b.start(10).gap).toBe(true);
  });

  it("asks again when too much piles up before the model", () => {
    const s = new OpSequencer();
    let overflow = false;
    for (let i = 1; i <= MAX_HELD_FRAMES + 1; i++) overflow = s.accept(f(i)).overflow;
    expect(overflow).toBe(true);
  });

  it("knows it is behind when the host says it is further on", () => {
    const s = new OpSequencer();
    expect(s.behind(3)).toBe(false); // no model yet: nothing to be behind
    s.start(2);
    expect(s.behind(2)).toBe(false);
    expect(s.behind(3)).toBe(true);
  });

  it("passes an answer that came without a command", () => {
    const s = new OpSequencer();
    s.start(5);
    const answer = { to: "x".repeat(26), rid: 1, ok: false, seq: 0, error: "no" };
    expect(s.accept({ seq: 6, cmds: [], res: [answer] }).ready).toHaveLength(1);
  });
});

describe("the host's numbering", () => {
  it("numbers commands one after another and sends them together", () => {
    const b = new OpBatcher();
    expect([b.add({ cmd: "a" }), b.add({ cmd: "b" }), b.add({ cmd: "c" })]).toEqual([1, 2, 3]);
    const frame = b.take()!;
    expect(frame.seq).toBe(1);
    expect(frame.cmds).toHaveLength(3);
    expect(b.take()).toBeNull();
    b.add({ cmd: "d" });
    expect(b.take()!.seq).toBe(4);
  });

  it("splits a lot of commands into messages that fit a frame, in order", () => {
    const b = new OpBatcher();
    for (let i = 0; i < 100; i++) b.add({ cmd: "x", pad: "y".repeat(2000), i });
    const frames = [];
    for (let fr = b.take(); fr; fr = b.take()) frames.push(fr);
    expect(frames.length).toBeGreaterThan(1);
    let next = 1;
    for (const fr of frames) {
      expect(fr.seq).toBe(next);
      expect(fr.cmds.length).toBeLessThanOrEqual(MAX_CMDS_PER_OP);
      expect(JSON.stringify(fr.cmds).length).toBeLessThanOrEqual(OP_FRAME_BYTES + 2100);
      next += fr.cmds.length;
    }
    expect(next).toBe(101);
  });

  it("carries answers, even with no command", () => {
    const b = new OpBatcher();
    b.answer({ to: "x".repeat(26), rid: 1, ok: false, seq: 0, error: "no" });
    const fr = b.take()!;
    expect(fr.cmds).toEqual([]);
    expect(fr.res).toHaveLength(1);
    expect(fr.seq).toBe(1);
  });

  it("forgets what waits once the whole model was sent", () => {
    const b = new OpBatcher();
    b.add({ cmd: "a" });
    b.clear();
    expect(b.take()).toBeNull();
    expect(b.add({ cmd: "b" })).toBe(2);
    expect(b.take()!.seq).toBe(2);
  });
});

describe("staying under the server's rate", () => {
  it("lets a burst through, then a steady rate; commands before pieces of the model", () => {
    const o = new Outbox(0);
    for (let i = 0; i < 40; i++) o.push(1, `piece${i}`);
    o.push(0, "command");
    const first = o.drain(0);
    expect(first).toHaveLength(OUT_BURST);
    expect(first[0]).toBe("command");
    expect(o.drain(0)).toEqual([]);
    expect(o.drain(1000)).toHaveLength(OUT_RATE_PER_SEC);
    expect(OUT_RATE_PER_SEC).toBeLessThan(20); // the server's own rate (and its burst is 40)
    expect(OUT_BURST).toBeLessThanOrEqual(40);
  });

  it("says how many frames of each kind wait", () => {
    const o = new Outbox(0);
    o.push(1, "piece");
    o.push(1, "piece");
    o.push(0, "command");
    expect([o.waiting(0), o.waiting(1)]).toEqual([1, 2]);
    o.drain(0);
    expect([o.waiting(0), o.waiting(1)]).toEqual([0, 0]);
  });

  it("refuses more when the line is too long", () => {
    const o = new Outbox(0);
    for (let i = 0; i < OUT_QUEUE_MAX; i++) expect(o.push(1, "x")).toBe(true);
    expect(o.push(0, "x")).toBe(false);
    o.clear();
    expect(o.length).toBe(0);
  });
});
