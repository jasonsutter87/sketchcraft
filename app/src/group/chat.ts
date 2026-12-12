// Build with friends: the room's chat. It rides partyparrot's own `chat` message (protocol v1 §7.5), which the server
// keeps the last 100 of and sends to a joiner. A line is text only: cleaned like a name (no hidden or direction-turning
// characters, one line), cut to a cap, and drawn as React text. A sender may send only so fast, checked on the way in too,
// so a hand-made client cannot flood a window.
import { cleanLabel } from "../pluginclean";
import { cleanColor, cleanName, PALETTE, ULID_RE, type Ulid } from "./wire";

/** Longest line shown; a longer one is cut. */
export const MAX_CHAT_CHARS = 300;
/** Most lines kept (the server keeps 100 too). */
export const MAX_CHAT_LINES = 100;
/** A sender may send this many lines at once, then one every `CHAT_REFILL_MS` (the server's own limit is 5 a second). */
export const CHAT_BURST = 4;
export const CHAT_REFILL_MS = 1500;

export interface ChatLine {
  id: Ulid;
  from: Ulid;
  name: string;
  color: string;
  text: string;
  /** when it was said (ms since 1970, the sender's clock, clamped to now at the latest) */
  at: number;
}

/** A line's text as it may be shown; "" when nothing is left of it. */
export const cleanChat = (v: unknown): string => cleanLabel(v, MAX_CHAT_CHARS);

/** A `chat` message's payload, or a welcome's history entry, as text: null when it is empty or not text. */
export function parseChatText(payload: Record<string, unknown>): string | null {
  const text = typeof payload.text === "string" ? cleanChat(payload.text) : "";
  return text || null;
}

/** One token bucket per sender: `allow` says whether this sender may say one more line now. */
export class ChatLimiter {
  private buckets = new Map<Ulid, { tokens: number; at: number }>();
  allow(from: Ulid, now: number): boolean {
    const b = this.buckets.get(from) ?? { tokens: CHAT_BURST, at: now };
    b.tokens = Math.min(CHAT_BURST, b.tokens + Math.max(0, now - b.at) / CHAT_REFILL_MS);
    b.at = now;
    this.buckets.set(from, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }
  forget(from: Ulid): void {
    this.buckets.delete(from);
  }
}

/** A history entry from the server's welcome (`{id, from, text, t}`), for someone who may have left since: their name is then unknown. */
export function historyLine(entry: unknown, who: (id: Ulid) => { name: string; color: string } | undefined, now: number): ChatLine | null {
  if (typeof entry !== "object" || entry === null) return null;
  const e = entry as Record<string, unknown>;
  const text = parseChatText(e);
  if (!text || typeof e.id !== "string" || !ULID_RE.test(e.id) || typeof e.from !== "string" || !ULID_RE.test(e.from)) return null;
  const person = who(e.from);
  const stamp = Array.isArray(e.t) && typeof e.t[1] === "string" ? Date.parse(e.t[1]) : NaN;
  return { id: e.id, from: e.from, name: person?.name ?? cleanName(undefined), color: person?.color ?? cleanColor(PALETTE[PALETTE.length - 1]), text, at: Number.isFinite(stamp) ? Math.min(stamp, now) : now };
}
