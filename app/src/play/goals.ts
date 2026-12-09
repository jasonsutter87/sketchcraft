// Play mode's game (#593): what's been picked up, the checkpoint R brings you back to, the finish, and the time. The
// session moves the body; this says what walking into things does. No DOM, so the tests drive it as it is.
import { triggersAt, type Collectible, type Markers, type Vec3 } from "./markers";
import { RADIUS } from "./world";

export interface PlayGame {
  got: number;
  total: number;
  /** since Play started, in tenths of a second; it stops at the finish */
  tenths: number;
  done: boolean;
  /** a checkpoint has been reached: R goes back to it (else to where Play started) */
  checkpoint: boolean;
}

export type PlayNotice =
  | { kind: "got"; name: string; got: number; total: number }
  | { kind: "checkpoint" }
  | { kind: "finish"; tenths: number; got: number; total: number };

/** how long a notice stays up */
export const NOTICE_MS = 4000;

export class PlayGoals {
  /** the collectibles picked up (their marker groups) */
  readonly collected = new Set<number>();
  /** what happened, oldest first (the tests read this) */
  readonly log: string[] = [];
  notice: PlayNotice | null = null;
  private noticeUntil = 0;
  /** the checkpoints and finish the body is in, so only walking in counts */
  private inside = new Set<number>();
  private respawn: { at: Vec3; yaw: number; checkpoint: boolean } = { at: [0, 0, 0], yaw: 0, checkpoint: false };
  /** the clock (s): the sum of the steps, so a test's steps time it exactly */
  private clockS = 0;
  private done = false;

  constructor(private markers: () => Markers) {}

  /** Play starts with the feet at `at`, facing `yaw`: standing in a checkpoint or the finish then isn't walking in */
  start(at: Vec3, yaw: number) {
    this.collected.clear();
    this.log.length = 0;
    this.notice = null;
    this.clockS = 0;
    this.done = false;
    this.respawn = { at: [...at], yaw, checkpoint: false };
    this.cameBack(at);
  }

  /** where R brings you back to: the last checkpoint reached, else where Play started */
  get back(): { at: Vec3; yaw: number } {
    return this.respawn;
  }

  /** the body was put back at `at`: being put inside something isn't walking into it */
  cameBack(at: Vec3) {
    this.inside = new Set(this.places(at).map((v) => v.group));
  }

  /** one step of `dt` seconds, ending with the feet at `at` and facing `yaw` */
  step(at: Vec3, yaw: number, dt: number, now: number) {
    if (!this.done) this.clockS += dt;
    const m = this.markers();
    const total = m.collectibles.length;
    // a collectible is small: it's picked up within reach of the body, not only by walking through its middle
    const reach = (c: Collectible): Collectible => ({ ...c, min: [c.min[0] - RADIUS, c.min[1] - RADIUS, c.min[2]], max: [c.max[0] + RADIUS, c.max[1] + RADIUS, c.max[2]] });
    for (const c of triggersAt(m.collectibles.map(reach), ...at))
      if (!this.collected.has(c.group)) {
        this.collected.add(c.group);
        const got = this.collected.size;
        this.say({ kind: "got", name: c.name, got, total }, now, `got ${c.name} ${got}/${total}`);
        // with no finish, the last one is the end
        if (!m.finish && got === total) this.finish(now);
      }
    const here = this.places(at);
    for (const v of here) {
      if (this.inside.has(v.group)) continue;
      if (v === m.finish) this.finish(now);
      else {
        this.respawn = { at: [(v.min[0] + v.max[0]) / 2, (v.min[1] + v.max[1]) / 2, Math.max(v.min[2], at[2])], yaw, checkpoint: true };
        this.say({ kind: "checkpoint" }, now, "checkpoint");
      }
    }
    this.inside = new Set(here.map((v) => v.group));
    if (this.notice && now > this.noticeUntil) this.notice = null;
  }

  /** the game for the heads-up display; null when the model has no collectibles and no finish */
  game(): PlayGame | null {
    const m = this.markers();
    if (!m.collectibles.length && !m.finish) return null;
    return { got: this.collected.size, total: m.collectibles.length, tenths: this.tenths(), done: this.done, checkpoint: this.respawn.checkpoint };
  }

  /** the marker groups the view leaves out: every marker but the collectibles, and those once picked up */
  hidden(): Set<number> {
    const m = this.markers();
    if (!this.collected.size) return m.hidden;
    const out = new Set(m.hidden);
    for (const c of m.collectibles) if (this.collected.has(c.group)) for (const id of c.parts) out.add(id);
    return out;
  }

  /** the checkpoints and the finish at `at` */
  private places(at: Vec3) {
    const m = this.markers();
    return triggersAt([...m.checkpoints, ...(m.finish ? [m.finish] : [])], ...at);
  }

  private finish(now: number) {
    if (this.done) return;
    this.done = true;
    const tenths = this.tenths();
    const got = this.collected.size;
    const total = this.markers().collectibles.length;
    this.say({ kind: "finish", tenths, got, total }, now, `finish ${(tenths / 10).toFixed(1)} ${got}/${total}`);
  }

  private say(n: PlayNotice, now: number, log: string) {
    this.notice = n;
    this.noticeUntil = now + NOTICE_MS;
    this.log.push(log);
  }

  private tenths() {
    return Math.floor(this.clockS * 10 + 1e-6);
  }
}
