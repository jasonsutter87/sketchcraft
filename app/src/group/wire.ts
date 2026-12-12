// Build with friends: what goes over the wire. Everything rides partyparrot's protocol v1 (docs/protocol/v1.md in
// https://github.com/jasonsutter87/partyparrot): an envelope around every message, `hello` first, `cursor` for presence,
// and `nudge` ({object, prop, value}) for the room's own messages. This file builds and checks envelopes and decides
// what each of this app's messages must look like. Nothing that arrives is trusted: every field is checked here, before
// anything else sees it, and what does not fit is dropped.
import { cleanLabel } from "../pluginclean";
import { encodeUlidBytes } from "./code";

export const PROTO = "partyparrot";
export const PROTO_VERSION = 1;
/** Sent in `hello`, so the server's logs say what is talking. */
export const CLIENT_VERSION = "sketchcraft-group/2";
/** The server closes a socket that sends a frame bigger than this (4001); nothing we send or accept is bigger. */
export const MAX_FRAME_BYTES = 64 * 1024;
/** `from` of what the server itself says (welcome, presence). */
export const SERVER_SENTINEL = "0".repeat(26);

/** Longest name shown; a longer one is cut. */
export const MAX_NAME = 24;
export const DEFAULT_NAME = "Builder";
/** Longest room name shown; a longer one is cut. */
export const MAX_ROOM_NAME = 48;
/** A command a guest asks the host to run, or the host sends on: how big one may be (JSON bytes). */
export const MAX_CMD_BYTES = 24 * 1024;
/** Most commands, and most answers, in one `op` message. */
export const MAX_CMDS_PER_OP = 40;
export const MAX_RESULTS_PER_OP = 20;
/** The part of one `op` message's commands that may fill a frame (the rest of the 64 KB is the envelope and the answers). */
export const OP_FRAME_BYTES = 40 * 1024;
/** What an answer to a guest's command may carry back (bigger replies are cut to "it worked"). */
export const MAX_REPLY_BYTES = 4 * 1024;
export const MAX_ERROR_CHARS = 300;
/** Most ids one person's selection sends. */
export const MAX_SELECTED = 200;
/** Deepest and widest a command may be (a hand-made message must not make the checker do more work than a frame). */
const MAX_DEPTH = 12;
const MAX_KEYS = 64;
/** Where in space a cursor may be (metres): anything further is a mistake or an attack. */
const MAX_COORD = 1e6;
/** Longest cursor label shown. */
export const MAX_CURSOR_LABEL = 40;

export const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;
export const COLOR_RE = /^#[0-9A-F]{6}$/;
/** partyparrot's standard palette (protocol v1 §6): the colours a person may pick; the server hands out the next free one. */
export const PALETTE = ["#3D8AFF", "#FF8A3D", "#2EB872", "#C04CDB", "#E84545", "#F0C419", "#00B5C0", "#8A6FE8", "#FF6B9D", "#5A8F2E", "#B5651D", "#6E7681"] as const;

/** The room's own messages: the `prop` of a nudge. */
export const PROPS = ["req", "op", "snap", "need", "head", "deny", "end"] as const;
export type Prop = (typeof PROPS)[number];
/** What only the host says, and signs (hostkey.ts): a guest drops any of these that is not signed by the host's key. */
export const HOST_PROPS: readonly Prop[] = ["op", "snap", "head", "deny", "end"];

export type Cmd = Record<string, unknown>;
export type Ulid = string;

export interface Envelope {
  proto: typeof PROTO;
  v: typeof PROTO_VERSION;
  type: string;
  id: Ulid;
  room: Ulid;
  from: Ulid;
  t: [number, string];
  payload: Record<string, unknown>;
}

export const newUlid = (random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)), now: number = Date.now()): Ulid => {
  const bytes = new Uint8Array(16);
  let t = now;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = t % 256;
    t = Math.floor(t / 256);
  }
  bytes.set(random(10), 6);
  return encodeUlidBytes(bytes);
};

/** A private value a session sends with its hello and keeps: a relay that supports it gives the seat back only to a hello that carries it. */
export const newSecret = (random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string => btoa(String.fromCharCode(...random(16))).replace(/=+$/, "");

/** The hybrid logical clock (protocol §4): its counter moves on every message sent or received. */
export class Clock {
  private lamport = 0;
  send(): number {
    this.lamport += 1;
    return this.lamport;
  }
  receive(seen: number): void {
    this.lamport = Math.max(this.lamport, Number.isFinite(seen) ? seen : 0) + 1;
  }
}

/** `lamport`: given for `hello` only, which is always 0 (protocol §4.1); every other message takes the clock's next. */
export function envelope(clock: Clock, type: string, room: Ulid, from: Ulid, payload: Record<string, unknown>, lamport?: number): Envelope {
  return { proto: PROTO, v: PROTO_VERSION, type, id: newUlid(), room, from, t: [lamport ?? clock.send(), new Date().toISOString()], payload };
}

/**
 * A nudge carrying one of the room's messages: partyparrot relays it to everyone else in the room. Its `object` is new
 * every time, so there is nothing for a member to lock that would make the relay drop the room's messages.
 */
export const nudge = (clock: Clock, room: Ulid, from: Ulid, prop: Prop, value: unknown): Envelope => envelope(clock, "nudge", room, from, { object: newUlid(), prop, value });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One frame off the socket, as an envelope: null for anything that is not one for this room. */
export function parseEnvelope(raw: unknown, room: Ulid): Envelope | null {
  if (typeof raw !== "string" || raw.length > MAX_FRAME_BYTES) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(m) || m.proto !== PROTO || m.v !== PROTO_VERSION || typeof m.type !== "string" || m.type.length > 32) return null;
  if (m.room !== room || typeof m.id !== "string" || !ULID_RE.test(m.id) || typeof m.from !== "string" || !ULID_RE.test(m.from)) return null;
  if (!Array.isArray(m.t) || typeof m.t[0] !== "number" || !Number.isFinite(m.t[0]) || typeof m.t[1] !== "string" || !isObj(m.payload)) return null;
  return m as unknown as Envelope;
}

/** A name as it may be shown anywhere: no hidden or direction-turning characters, one line, cut short. */
export const cleanName = (v: unknown): string => cleanLabel(v, MAX_NAME) || DEFAULT_NAME;
/** A colour as the protocol writes it; anything else (it ends up in a style) is replaced by the palette's first. */
export const cleanColor = (v: unknown): string => (typeof v === "string" && COLOR_RE.test(v.toUpperCase()) ? v.toUpperCase() : PALETTE[0]);

/** What a cursor says beside the name tag: cleaned like a name. */
export const cleanCursorLabel = (v: unknown): string => cleanLabel(v, MAX_CURSOR_LABEL);

/** A room name as it may be shown: same cleaning as a person's name, but empty stays empty (the bar then shows its default). */
export const cleanRoomName = (v: unknown): string => cleanLabel(v, MAX_ROOM_NAME);

export interface Person {
  userId: Ulid;
  name: string;
  color: string;
}

/** A person from the server's welcome or presence message. The server's own id is never a person (partyparrot lets a client pick any id, and the id marks what the server itself says). */
export function parsePerson(v: unknown): Person | null {
  if (!isObj(v) || typeof v.userId !== "string" || !ULID_RE.test(v.userId) || v.userId === SERVER_SENTINEL) return null;
  return { userId: v.userId, name: cleanName(v.displayName), color: cleanColor(v.color) };
}

/** How big a value is once sent, and whether it stays inside what a command may be: plain data, not deep, not wide. */
function plain(v: unknown, depth = 0, budget = { n: 0 }): boolean {
  if (++budget.n > 200_000 || depth > MAX_DEPTH) return false;
  if (v === null || typeof v === "string" || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v);
  if (Array.isArray(v)) return v.every((x) => plain(x, depth + 1, budget));
  if (!isObj(v)) return false;
  const keys = Object.keys(v);
  if (keys.length > MAX_KEYS || keys.some((k) => k === "__proto__")) return false;
  return keys.every((k) => plain(v[k], depth + 1, budget));
}

/** Keys that name a file on the sender's machine: a command with one never crosses the wire (see filter.ts). */
export const PATH_KEYS = ["path", "out", "dir", "file", "folder"] as const;
export const hasFilePath = (cmd: Cmd): boolean => PATH_KEYS.some((k) => typeof cmd[k] === "string");

/** A command from the wire, if it is one: an object named by a plain lowercase word, plain data, and at most `maxBytes` long. */
export function parseCmd(v: unknown, maxBytes = MAX_CMD_BYTES): Cmd | null {
  if (!isObj(v) || typeof v.cmd !== "string" || !/^[a-z0-9_]{1,48}$/.test(v.cmd) || !plain(v)) return null;
  if (hasFilePath(v)) return null;
  return JSON.stringify(v).length <= maxBytes ? v : null;
}

/** A whole number from the wire within bounds. */
const int = (v: unknown, min: number, max: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null);
const MAX_SEQ = 2 ** 40;

export interface Answer {
  /** the guest it is for, and which of their requests */
  to: Ulid;
  rid: number;
  ok: boolean;
  /** the model's sequence number once the command was applied (0 when it wasn't) */
  seq: number;
  error?: string;
  /** what the engine answered (small), for tools that read it (a new face's id) */
  data?: Record<string, unknown>;
}

export type AppMsg =
  | { kind: "req"; rid: number; cmd: Cmd }
  | { kind: "op"; seq: number; cmds: Cmd[]; res: Answer[] }
  | { kind: "snap"; to: Ulid; sid: string; i: number; n: number; data: string; seq: number; room: string; key: string }
  | { kind: "need"; why: string }
  | { kind: "head"; seq: number }
  | { kind: "deny"; to: Ulid; reason: string }
  | { kind: "end" };

const WHY_RE = /^[a-z-]{1,16}$/;
const SID_RE = /^[0-9a-z]{4,32}$/;

function parseAnswer(v: unknown): Answer | null {
  if (!isObj(v) || typeof v.to !== "string" || !ULID_RE.test(v.to) || typeof v.ok !== "boolean") return null;
  const rid = int(v.rid, 0, 2 ** 31);
  const seq = int(v.seq, 0, MAX_SEQ);
  if (rid == null || seq == null) return null;
  const a: Answer = { to: v.to, rid, ok: v.ok, seq };
  if (typeof v.error === "string") a.error = cleanLabel(v.error, MAX_ERROR_CHARS);
  if (isObj(v.data) && plain(v.data) && JSON.stringify(v.data).length <= MAX_REPLY_BYTES) a.data = v.data;
  return a;
}

/** One of the room's messages with what it was signed over: `value` (all of it) and `sig` ("" when it has none). */
export type SignedApp = AppMsg & { prop: Prop; value: Record<string, unknown>; sig: string };

/** The room's own message in a nudge, checked field by field; null when it is not one of ours or does not fit. */
export function parseApp(env: Envelope): SignedApp | null {
  if (env.type !== "nudge" || typeof env.payload.object !== "string" || typeof env.payload.prop !== "string") return null;
  const value = env.payload.value;
  if (!isObj(value)) return null;
  const msg = parseBody(env.payload.prop as Prop, value);
  return msg ? { ...msg, prop: env.payload.prop as Prop, value, sig: typeof value.sig === "string" ? value.sig : "" } : null;
}

function parseBody(prop: Prop, value: Record<string, unknown>): AppMsg | null {
  switch (prop) {
    case "req": {
      const rid = int(value.rid, 0, 2 ** 31);
      const cmd = parseCmd(value.cmd);
      return rid != null && cmd ? { kind: "req", rid, cmd } : null;
    }
    case "op": {
      const seq = int(value.seq, 1, MAX_SEQ);
      if (seq == null || !Array.isArray(value.cmds) || value.cmds.length > MAX_CMDS_PER_OP) return null;
      const cmds = value.cmds.map((c) => parseCmd(c, OP_FRAME_BYTES));
      if (cmds.some((c) => !c)) return null;
      const rawRes = Array.isArray(value.res) ? value.res : [];
      if (rawRes.length > MAX_RESULTS_PER_OP) return null;
      const res = rawRes.map(parseAnswer);
      if (res.some((a) => !a)) return null;
      return { kind: "op", seq, cmds: cmds as Cmd[], res: res as Answer[] };
    }
    case "snap": {
      const i = int(value.i, 0, 10_000);
      const n = int(value.n, 1, 10_000);
      const seq = int(value.seq, 0, MAX_SEQ);
      if (i == null || n == null || seq == null || i >= n || typeof value.to !== "string" || !ULID_RE.test(value.to)) return null;
      if (typeof value.sid !== "string" || !SID_RE.test(value.sid) || typeof value.data !== "string") return null;
      return { kind: "snap", to: value.to, sid: value.sid, i, n, data: value.data, seq, room: cleanRoomName(value.room), key: typeof value.key === "string" ? value.key : "" };
    }
    case "need":
      return typeof value.why === "string" && WHY_RE.test(value.why) ? { kind: "need", why: value.why } : null;
    case "head": {
      const seq = int(value.seq, 0, MAX_SEQ);
      return seq == null ? null : { kind: "head", seq };
    }
    case "deny":
      return typeof value.to === "string" && ULID_RE.test(value.to) && typeof value.reason === "string" && WHY_RE.test(value.reason) ? { kind: "deny", to: value.to, reason: value.reason } : null;
    case "end":
      return { kind: "end" };
    default:
      return null;
  }
}

/** What a person is looking at, as ids (what Selection holds). */
export interface PeerSelection {
  faces: number[];
  edges: number[];
  groups: number[];
  instances: number[];
}
/** One person's cursor in the room: world metres, and what they have selected. `off`: the pointer is not over the model. */
export interface CursorState {
  /** a few words beside the name tag ("pointing at the roof"); only the AI peer sends one */
  label?: string;
  x: number;
  y: number;
  z: number;
  off: boolean;
  sel: PeerSelection | null;
}

const ids = (v: unknown): number[] | null => {
  if (!Array.isArray(v) || v.length > MAX_SELECTED) return null;
  // the same id twice is one id: each costs a scan of the model when it is drawn
  return v.every((x) => Number.isInteger(x) && x >= 0 && x < 2 ** 32) ? [...new Set(v as number[])] : null;
};
const coord = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_COORD ? v : null);

/** A `cursor` message's payload (partyparrot relays any extra field, so the selection rides along). */
export function parseCursor(payload: Record<string, unknown>): CursorState | null {
  const x = coord(payload.x), y = coord(payload.y), z = coord(payload.z ?? 0);
  if (x == null || y == null || z == null) return null;
  let sel: PeerSelection | null = null;
  const s = payload.sel;
  if (isObj(s)) {
    const [faces, edges, groups, instances] = [ids(s.f), ids(s.e), ids(s.g), ids(s.i)];
    if (faces && edges && groups && instances && faces.length + edges.length + groups.length + instances.length <= MAX_SELECTED) sel = { faces, edges, groups, instances };
  }
  const label = cleanCursorLabel(payload.label);
  return { x, y, z, off: payload.off === true, sel, ...(label ? { label } : {}) };
}

/** The selection as a cursor message writes it (the longest lists are cut, so a select-all stays one small frame). */
export function selectionPayload(sel: PeerSelection | null): Record<string, number[]> | null {
  if (!sel) return null;
  let room = MAX_SELECTED;
  const take = (list: number[]) => {
    const part = list.slice(0, room);
    room -= part.length;
    return part;
  };
  return { f: take(sel.faces), e: take(sel.edges), g: take(sel.groups), i: take(sel.instances) };
}
