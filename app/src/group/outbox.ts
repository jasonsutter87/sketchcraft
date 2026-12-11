// Build with friends: a token bucket in front of the socket. partyparrot drops a person's messages past 20 a second
// (burst 40) without a word, and a dropped command would leave copies different, so everything this app sends as a nudge
// goes through here at a steady 12 a second (burst 20). Commands and answers go before the pieces of a model.

export const OUT_RATE_PER_SEC = 12;
export const OUT_BURST = 20;
/** Most frames waiting: past this the sender is told, instead of the queue growing without end. */
export const OUT_QUEUE_MAX = 600;

export type Priority = 0 | 1;

export class Outbox {
  private tokens = OUT_BURST;
  private last: number;
  private queues: [string[], string[]] = [[], []];

  constructor(now: number) {
    this.last = now;
  }

  get length(): number {
    return this.queues[0].length + this.queues[1].length;
  }

  /** How many frames of this priority wait. */
  waiting(priority: Priority): number {
    return this.queues[priority].length;
  }

  /** Queue a frame (`0` before `1`). false when the queue is full. */
  push(priority: Priority, frame: string): boolean {
    if (this.length >= OUT_QUEUE_MAX) return false;
    this.queues[priority].push(frame);
    return true;
  }

  /** The frames that may go now, given the time. */
  drain(now: number): string[] {
    this.tokens = Math.min(OUT_BURST, this.tokens + ((now - this.last) / 1000) * OUT_RATE_PER_SEC);
    this.last = now;
    const out: string[] = [];
    while (this.tokens >= 1 && this.length > 0) {
      out.push((this.queues[0].length ? this.queues[0] : this.queues[1]).shift() as string);
      this.tokens -= 1;
    }
    return out;
  }

  /** Drop what waits (the room ended). */
  clear(): void {
    this.queues = [[], []];
  }
}
