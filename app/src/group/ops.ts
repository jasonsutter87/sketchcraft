// Build with friends: the commands everyone applies, in order. The host numbers each command it has run (1, 2, 3...);
// every copy applies them strictly in that order, so every copy is the same model. A copy that misses one (the server
// drops a message when it is sent too fast, silently) must not go on: it asks for the whole model again.
import { MAX_CMDS_PER_OP, OP_FRAME_BYTES, type Answer, type Cmd } from "./wire";

export interface OpFrame {
  /** the sequence number of the first command; the rest follow */
  seq: number;
  cmds: Cmd[];
  res: Answer[];
}

/** The most frames held while waiting for the model (a joiner) or for a gap to be filled: past this the copy asks again. */
export const MAX_HELD_FRAMES = 400;

/**
 * The guest's side: takes frames as they arrive and says what to apply now. Before it has a model it holds what comes
 * (the model arrives in pieces while the room goes on); `start` gives it the sequence number of the model it got.
 */
export class OpSequencer {
  /** the last sequence number applied; null until a model is loaded */
  private applied: number | null = null;
  private held: OpFrame[] = [];

  get at(): number | null {
    return this.applied;
  }

  /** Forget the model and hold frames again (after a gap, or when a new model was asked for). */
  reset(): void {
    this.applied = null;
    this.held = [];
  }

  /** The model at `seq` is loaded: what was held after it is next. `ready` are the frames to apply now, in order; `gap` when what was held does not follow `seq`. */
  start(seq: number): { ready: OpFrame[]; gap: boolean } {
    this.applied = seq;
    const held = this.held.sort((a, b) => a.seq - b.seq);
    this.held = [];
    const ready: OpFrame[] = [];
    for (const f of held) {
      const r = this.take(f);
      if (r === "gap") {
        this.applied = null;
        return { ready: [], gap: true };
      }
      if (r) ready.push(r);
    }
    return { ready, gap: false };
  }

  /** One frame from the host. `ready`: apply these now (in order). `gap`: a command is missing: ask for the model. */
  accept(frame: OpFrame): { ready: OpFrame[]; gap: boolean; overflow: boolean } {
    if (this.applied == null) {
      this.held.push(frame);
      const overflow = this.held.length > MAX_HELD_FRAMES;
      if (overflow) this.held = [];
      return { ready: [], gap: false, overflow };
    }
    const r = this.take(frame);
    if (r === "gap") {
      this.applied = null;
      this.held = [];
      return { ready: [], gap: true, overflow: false };
    }
    return { ready: r ? [r] : [], gap: false, overflow: false };
  }

  /** The frame's part that is new: all of it, none of it (already applied), or "gap" when it starts past the next one. */
  private take(f: OpFrame): OpFrame | null | "gap" {
    const next = (this.applied ?? 0) + 1;
    const last = f.seq + f.cmds.length - 1;
    if (f.cmds.length === 0) return f.res.length ? f : null;
    if (last < next) return f.res.length ? { seq: next, cmds: [], res: f.res } : null;
    if (f.seq > next) return "gap";
    const fresh = f.cmds.slice(next - f.seq);
    this.applied = last;
    return { seq: next, cmds: fresh, res: f.res };
  }

  /** The host says it is at `seq`: behind means a message was lost. */
  behind(seq: number): boolean {
    return this.applied != null && this.applied < seq;
  }
}

/**
 * The host's side: numbers the commands it ran and packs them into messages that stay inside one frame (and, with the
 * answers for the guests who asked, inside the server's rate).
 */
export class OpBatcher {
  /** the sequence number of the last command */
  seq = 0;
  private cmds: Cmd[] = [];
  private sizes: number[] = [];
  private first = 1;
  private answers: Answer[] = [];

  /** A command that has run: its sequence number. */
  add(cmd: Cmd): number {
    if (this.cmds.length === 0) this.first = this.seq + 1;
    this.cmds.push(cmd);
    this.sizes.push(JSON.stringify(cmd).length);
    return ++this.seq;
  }

  answer(a: Answer): void {
    this.answers.push(a);
  }

  get pending(): boolean {
    return this.cmds.length > 0 || this.answers.length > 0;
  }

  /** The next message to send, or null when nothing waits. Several come out of repeated calls when a lot is waiting. */
  take(): { seq: number; cmds: Cmd[]; res: Answer[] } | null {
    if (!this.pending) return null;
    let n = 0, bytes = 0;
    while (n < this.cmds.length && n < MAX_CMDS_PER_OP && (n === 0 || bytes + this.sizes[n] <= OP_FRAME_BYTES)) bytes += this.sizes[n++];
    const frame = { seq: this.first, cmds: this.cmds.splice(0, n), res: this.answers.splice(0, 20) };
    this.sizes.splice(0, n);
    this.first += n;
    return frame;
  }

  /** The model was sent whole: what was waiting is in it already. */
  clear(): void {
    this.cmds = [];
    this.sizes = [];
    this.first = this.seq + 1;
  }
}
