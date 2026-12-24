// Build with friends: one person's side of a room. It speaks partyparrot (wire.ts), keeps who is here, and runs the
// room's one rule: the HOST's engine is the truth.
//
//   host   runs every command that changes the model (its own, and a guest's after the engine's plugin checks), numbers
//          it, and tells everyone (`op`). It sends the whole model (`snap`) to a joiner, and to everyone after a step it
//          cannot send as a command (Undo, opening a file).
//   guest  does not run a model-changing command itself: it asks the host (`req`), and applies what the host says, in
//          order. A copy that misses one asks for the whole model again (`need`).
//
// The engine, the socket and the clock are handed in (`Deps`), so tests drive the whole thing with fakes.
import { ChatLimiter, historyLine, MAX_CHAT_LINES, parseChatText, type ChatLine } from "./chat";
import { decide, type Role } from "./filter";
import { OpBatcher, OpSequencer, type OpFrame } from "./ops";
import { Outbox, type Priority } from "./outbox";
import { packSnapshot, Reassembler, SnapshotTooBig, unpackSnapshot } from "./snapshot";
import { Clock, CLIENT_VERSION, HOST_PROPS, MAX_REPLY_BYTES, MAX_SELECTED, SERVER_SENTINEL, type Prop, cleanCursorLabel, cleanName, cleanRoomName, envelope, newUlid, newSecret, nudge, parseApp, parseCmd, parseCursor, parseEnvelope, parsePerson, selectionPayload, type Answer, type SignedApp, type Cmd, type CursorState, type PeerSelection, type Person, type Ulid } from "./wire";
import { MAX_BUILDERS } from "./code";
import { makeHostKey, pinKey, readStamp, signedText, Stamper, StampLedger, type HostKey, type PinnedKey } from "./hostkey";
import { Scratchpad, type PadLink, type PadOut } from "../scratchpad/pad";

export type Phase = "connecting" | "loading" | "live" | "reconnecting" | "host-left" | "closed";
export type RoomErrorReason = "unreachable" | "no-room" | "full" | "taken" | "closed";

export class RoomError extends Error {
  constructor(readonly reason: RoomErrorReason) {
    super(reason);
  }
}

export interface Peer extends Person {
  host: boolean;
  you: boolean;
}

export interface RoomView {
  phase: Phase;
  role: Role;
  code: string;
  roomName: string;
  people: Peer[];
  /** while the model arrives: 0 to 1 */
  progress: number;
  /** the host's key in short, to read out and compare ("A1B2 C3D4 E5F6 0718"); null until a guest has the host's first model */
  fingerprint: string | null;
  /** a guest has heard nothing from the host for a while although the host has been busy: this copy may be behind */
  behind: boolean;
}

export interface Remote {
  person: Peer;
  cursor: CursorState | null;
}

export interface SocketLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code?: number }) => void) | null;
  onerror: (() => void) | null;
}

export interface Timers {
  every(fn: () => void, ms: number): () => void;
  after(fn: () => void, ms: number): () => void;
}

export interface ReplyLike {
  ok: boolean;
  error?: string;
  [k: string]: unknown;
}

export interface Deps {
  open(url: string): SocketLike;
  now(): number;
  timers: Timers;
  /** run a command as a plugin would (the engine's own filter); `label` names who asked, for Undo's "made by" */
  runShared(cmd: Cmd, label: string): Promise<ReplyLike>;
  /** the model as a saved file's text (null: could not) */
  modelText(): Promise<string | null>;
  /** replace the model with a saved file's text */
  openModel(text: string): Promise<ReplyLike>;
  /** the model on screen should be redrawn */
  changed(): void;
  /** a word in this person's language (the key is in locale-en.ts) */
  t(key: string): string;
  /** tell the person (a toast); `vars` fill {name}-style holes */
  notify(key: string, bad?: boolean, vars?: Record<string, string>): void;
  /** the scratchpad this person draws on (the page's own); without one the session keeps its own (the AI peer's) */
  pad?: Scratchpad;
}

export interface SessionOptions {
  server: string;
  code: string;
  roomId: Ulid;
  /** the host's id in the room (code.ts `hostIdFor`): the host takes it, and a guest takes as the host only the one who holds it */
  hostId: Ulid;
  role: Role;
  name: string;
  color: string;
  roomName: string;
  userId?: Ulid;
}

export const CONNECT_TIMEOUT_MS = 8000;
export const FLUSH_MS = 80;
export const HEAD_MS = 3000;
/** a guest that has heard nothing from a busy host for this long says its copy may be behind (the host's `head` comes every HEAD_MS) */
export const STALE_MS = 3 * HEAD_MS + 1000;
/** At most 5 cursor sends a second (and none while it is still): each message counts against the free relay's daily quota. */
export const CURSOR_MS = 200;
export const FORWARD_TIMEOUT_MS = 15000;
export const MAX_PENDING_FORWARDS = 50;
/** a guest may have this many commands waiting at the host */
export const MAX_QUEUED_PER_GUEST = 30;
/** The longest the host's preview window holds guests' steps back: less than the time a guest waits for an answer. */
export const HOLD_MAX_MS = 10_000;
/** the host sends a model to the same person at most this often */
export const SNAP_COOLDOWN_MS = 3000;
export const LOAD_SILENCE_MS = 20000;
/** a copy that has to ask for the model more than this many times in this long leaves the room */
export const MAX_RESYNCS = 5;
export const RESYNC_WINDOW_MS = 60_000;
/** partyparrot's close code for a room at its size cap (the free relay is set to MAX_BUILDERS). */
export const CLOSE_ROOM_FULL = 4001;
/** and for an id already held in the room (the host's id is the same for a code, so a second host for one code lands here) */
export const CLOSE_ID_IN_USE = 4005;
/** the wait before each new try to get back into the room; the last one repeats until RECONNECT_GIVE_UP_MS */
export const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000];
/** a copy that cannot get back into the room for this long since the line dropped leaves it (a relay that restarts takes seconds) */
export const RECONNECT_GIVE_UP_MS = 60_000;
/** a guest whose host has gone waits this long for the same host (the one holding the pinned key) to come back before it says the host left */
export const HOST_RETURN_GRACE_MS = 30_000;
/** while a guest waits for the model it asks again after each of these (the last repeats): the host may not be back on the line yet */
export const NEED_RESEND_MS = [1000, 2000, 4000];

const ALL = SERVER_SENTINEL;

/** the `i`th wait of a schedule whose last wait repeats */
const backoff = (waits: readonly number[], i: number): number => waits[Math.min(i, waits.length - 1)];

/** What the engine said, trimmed to what goes back to a guest (small, plain). */
export function smallReply(r: ReplyLike): Record<string, unknown> | undefined {
  const rest: Record<string, unknown> = { ...r };
  for (const k of ["ok", "error", "rev", "files"]) delete rest[k];
  const text = JSON.stringify(rest);
  return text.length <= MAX_REPLY_BYTES && text !== "{}" ? rest : undefined;
}

export class GroupSession {
  readonly role: Role;
  readonly code: string;
  private readonly roomId: Ulid;
  private readonly me: Person;
  private readonly secret = newSecret();
  private roomName: string;
  private readonly url: string;
  private readonly clock = new Clock();
  private readonly out: Outbox;
  private socket: SocketLike | null = null;
  private phase: Phase = "connecting";
  private people: Peer[] = [];
  private readonly hostId: Ulid;
  private left = false;
  private running = false;
  private tries = 0;
  /** when this line dropped (null while it is up), and whether a new try is waiting or under way */
  private droppedAt: number | null = null;
  private retrying = false;
  private stops: (() => void)[] = [];
  private view_: RoomView;
  private viewers = new Set<(v: RoomView) => void>();
  private watchers = new Set<(r: Remote[]) => void>();
  private cursors = new Map<Ulid, CursorState>();
  private chat_: ChatLine[] = [];
  private chatWatchers = new Set<(l: ChatLine[]) => void>();
  private readonly chatLimit = new ChatLimiter();
  /** the scratchpad of the room (scratchpad/pad.ts): this session gives it the room's link and hands it every stroke message */
  readonly pad: Scratchpad;
  private remotes_: Remote[] = [];
  private lastCursor = { at: -Infinity, text: "" };
  private cursorWait: (() => void) | null = null;
  private nextCursor: CursorState | null | undefined;
  private progress = 0;
  // host
  private readonly batcher = new OpBatcher();
  private chain: Promise<unknown> = Promise.resolve();
  /** previews the host's windows are showing (see `hold`) */
  private holds = new Set<Promise<void>>();
  private snapWanted = new Set<Ulid>();
  private snapBusy = false;
  private lastSnap = new Map<Ulid, number>();
  private deferred = new Set<Ulid>();
  private queued = new Map<Ulid, number>();
  private lastHead = -1;
  private hostKey: HostKey | null = null;
  private readonly stamper = new Stamper();
  private signChain: Promise<unknown> = Promise.resolve();
  // guest
  private pinned: PinnedKey | null = null;
  private readonly ledger = new StampLedger();
  private verifyChain: Promise<unknown> = Promise.resolve();
  private lastHeard = 0;
  private hostBusy = false;
  private behind = false;
  private keyWarned = false;
  private readonly seqr = new OpSequencer();
  private readonly pieces = new Reassembler();
  private applyChain: Promise<unknown> = Promise.resolve();
  private forwards = new Map<number, { done: (r: ReplyLike) => void; answer?: Answer; stop: () => void }>();
  private rid = 0;
  private needOpen = false;
  private asked: number[] = [];
  private loadWatch: (() => void) | null = null;
  /** the wait for the next repeat of `need`, what it says, and whether any of the model has come yet */
  private stopAsk: (() => void) | null = null;
  private askWhy = "join";
  private heardPiece = false;
  /** the host's line has gone: how long the guest still waits for it */
  private stopHostWait: (() => void) | null = null;
  private applied = 0;

  constructor(o: SessionOptions, private readonly deps: Deps) {
    this.role = o.role;
    this.code = o.code;
    this.roomId = o.roomId;
    this.roomName = cleanRoomName(o.roomName);
    this.url = `${o.server.replace(/\/+$/, "")}/p/${o.roomId}`;
    this.hostId = o.hostId;
    this.me = { userId: o.role === "host" ? o.hostId : (o.userId ?? newUlid()), name: cleanName(o.name), color: o.color };
    this.out = new Outbox(deps.now());
    this.pad = deps.pad ?? new Scratchpad(() => deps.now());
    this.view_ = this.makeView();
  }

  // ---- what the page reads ----
  view(): RoomView {
    return this.view_;
  }
  onView(cb: (v: RoomView) => void): () => void {
    this.viewers.add(cb);
    return () => this.viewers.delete(cb);
  }
  remotes(): Remote[] {
    return this.remotes_;
  }
  onRemotes(cb: (r: Remote[]) => void): () => void {
    this.watchers.add(cb);
    return () => this.watchers.delete(cb);
  }
  get selfId(): Ulid {
    return this.me.userId;
  }
  /** The room's chat, oldest first. */
  chatLines(): ChatLine[] {
    return this.chat_;
  }
  onChat(cb: (l: ChatLine[]) => void): () => void {
    this.chatWatchers.add(cb);
    return () => this.chatWatchers.delete(cb);
  }
  /** Say a line to the room. False when it is empty, or this person is sending too fast. The line shows here at once. */
  say(text: string): boolean {
    const clean = parseChatText({ text });
    if (!clean || !this.active || this.phase === "reconnecting" || !this.chatLimit.allow(this.me.userId, this.deps.now())) return false;
    const env = envelope(this.clock, "chat", this.roomId, this.me.userId, { text: clean });
    this.sendRaw(env);
    this.addChat({ id: env.id, from: this.me.userId, name: this.me.name, color: this.me.color, text: clean, at: this.deps.now() });
    return true;
  }
  private addChat(line: ChatLine): void {
    if (this.chat_.some((l) => l.id === line.id)) return;
    this.chat_ = [...this.chat_, line].slice(-MAX_CHAT_LINES);
    for (const cb of this.chatWatchers) cb(this.chat_);
  }
  /** The room is running (the model is the shared one). */
  get active(): boolean {
    return this.phase === "live" || this.phase === "loading" || this.phase === "reconnecting";
  }

  private makeView(): RoomView {
    return { phase: this.phase, role: this.role, code: this.code, roomName: this.roomName, people: this.people, progress: this.progress, fingerprint: (this.hostKey ?? this.pinned)?.fingerprint ?? null, behind: this.behind };
  }
  private publish(): void {
    this.view_ = this.makeView();
    for (const cb of this.viewers) cb(this.view_);
  }
  private publishRemotes(): void {
    this.remotes_ = this.people.filter((p) => !p.you).map((person) => ({ person, cursor: this.cursors.get(person.userId) ?? null }));
    for (const cb of this.watchers) cb(this.remotes_);
  }
  private setPhase(p: Phase): void {
    this.phase = p;
    this.publish();
  }

  // ---- connecting ----
  /** Open the socket, say hello, and check the room is as the person expects. Rejects with a `RoomError`. */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (reason: RoomErrorReason) => {
        if (settled) return;
        settled = true;
        this.shutSocket();
        this.setPhase("closed");
        reject(new RoomError(reason));
      };
      const stopTimer = this.deps.timers.after(() => fail("unreachable"), CONNECT_TIMEOUT_MS);
      const ok = () => {
        if (settled) return;
        settled = true;
        stopTimer();
        resolve();
      };
      // the host's signing key is made before the room is opened (it never leaves this window)
      const keyed = this.role === "host" && !this.hostKey ? makeHostKey().then((k) => void (this.hostKey = k)) : Promise.resolve();
      keyed.then(
        () =>
          !settled &&
          this.attach(
            (reason) => (stopTimer(), fail(reason)),
            ok,
          ),
        () => (stopTimer(), fail("unreachable")),
      );
    });
  }

  /** One socket: hello, then welcome decides. `bad` / `good` report the first answer. */
  private attach(bad: (r: RoomErrorReason) => void, good: () => void, resuming = false): void {
    let welcomed = false;
    let socket: SocketLike;
    try {
      socket = this.deps.open(this.url);
    } catch {
      return bad("unreachable");
    }
    this.socket = socket;
    // a try that gets no answer is a failed try (a connection that hangs would otherwise hold the room for ever)
    const stopAnswerWait = resuming ? this.deps.timers.after(() => !welcomed && this.socket === socket && bad("unreachable"), CONNECT_TIMEOUT_MS) : () => {};
    socket.onopen = () => this.sendRaw(envelope(this.clock, "hello", this.roomId, this.me.userId, { userId: this.me.userId, displayName: this.me.name, color: this.me.color, clientVersion: CLIENT_VERSION, secret: this.secret }, 0));
    socket.onerror = () => {};
    socket.onclose = (ev) => {
      if (this.socket !== socket) return;
      this.socket = null;
      stopAnswerWait();
      if (!welcomed) return bad(ev?.code === CLOSE_ROOM_FULL ? "full" : ev?.code === CLOSE_ID_IN_USE && this.role === "host" ? "taken" : "unreachable");
      if (!this.left) this.dropped();
    };
    socket.onmessage = (ev) => {
      const env = parseEnvelope(ev.data, this.roomId);
      if (!env) return;
      this.clock.receive(env.t[0]);
      if (!welcomed) {
        // only the server says welcome: a person's frame of that type is not it
        if (env.type !== "welcome" || env.from !== SERVER_SENTINEL) return;
        const verdict = this.welcome(env.payload, resuming);
        if (verdict) return bad(verdict);
        welcomed = true;
        stopAnswerWait();
        this.tries = 0;
        this.droppedAt = null;
        good();
        return;
      }
      this.onFrame(env);
    };
  }

  /** The server's welcome: who is here already. Returns why this room is not for us, or null. */
  private welcome(payload: Record<string, unknown>, resuming: boolean): RoomErrorReason | null {
    const self = parsePerson(payload.self);
    if (self) this.me.color = self.color;
    const others = (Array.isArray(payload.users) ? payload.users : []).map(parsePerson).filter((p): p is Person => !!p && p.userId !== this.me.userId);
    if (this.role === "host") {
      if (others.length > 0 && !resuming) return "taken";
    } else {
      if (others.length === 0) return "no-room";
      if (others.length >= MAX_BUILDERS && !resuming) return "full";
      // the host is the one holding the host's id (worked out from the code), wherever the server lists it: no one else is taken for it
      if (!others.some((p) => p.userId === this.hostId)) return "no-room";
    }
    const you: Peer = { ...this.me, host: this.role === "host", you: true };
    const list: Peer[] = others.map((p) => ({ ...p, host: p.userId === this.hostId, you: false }));
    this.people = this.role === "host" ? [you, ...list] : [...list, you];
    if (!resuming && Array.isArray(payload.chat)) {
      const who = (id: Ulid) => this.people.find((p) => p.userId === id);
      for (const entry of payload.chat.slice(-MAX_CHAT_LINES)) {
        const line = historyLine(entry, who, this.deps.now());
        if (line) this.addChat(line);
      }
    }
    if (!resuming) this.pad.attach(this.padLink());
    if (!this.running) {
      this.running = true;
      this.stops.push(this.deps.timers.every(() => this.pump(), FLUSH_MS));
      this.stops.push(this.deps.timers.every(() => (this.role === "host" ? this.head() : this.checkBehind()), HEAD_MS));
    }
    if (this.role === "host") {
      this.phase = "live";
      this.publish();
      this.publishRemotes();
    } else {
      this.phase = "loading";
      this.publish();
      this.publishRemotes();
      this.seqr.reset();
      this.stopHostWait?.();
      this.stopHostWait = null;
      this.need(resuming ? "rejoin" : "join", true);
    }
    return null;
  }

  /** The line is gone: try again after a growing wait until it is back or RECONNECT_GIVE_UP_MS has passed. One try at a time, however many ways it reports failing. */
  private dropped(): void {
    if (this.phase === "closed" || this.phase === "host-left" || this.retrying || this.left) return;
    this.shutSocket();
    this.setPhase("reconnecting");
    const now = this.deps.now();
    this.droppedAt ??= now;
    if (now - this.droppedAt >= RECONNECT_GIVE_UP_MS) return this.end("closed");
    this.retrying = true;
    this.stops.push(
      this.deps.timers.after(() => {
        if (this.left) return;
        const failed = () => ((this.retrying = false), this.dropped());
        this.tries++;
        this.attach(failed, () => {
          this.retrying = false;
          this.setPhase(this.role === "host" ? "live" : "loading");
          this.publishRemotes();
          // the host's copy is the room's truth: whoever kept editing on a lost line gets it whole
          if (this.role === "host" && this.people.length > 1) this.shareWhole();
        }, true);
      }, backoff(RECONNECT_DELAYS_MS, this.tries)),
    );
  }

  // ---- leaving ----
  /** Leave the room: the others see this person go. */
  leave(): void {
    if (this.left) return;
    this.left = true;
    const goodbye = () => (this.sendRaw(envelope(this.clock, "bye", this.roomId, this.me.userId, { reason: "user-quit" })), this.end("closed"));
    const key = this.hostKey;
    if (!key || !this.socket) return goodbye();
    // the host says it is over before it goes, signed: a guest otherwise waits a while for a host that may only have lost its line
    const value = this.stamper.next(0);
    key.sign(signedText(this.roomId, "end", value)).then(
      (sig) => (this.sendRaw(nudge(this.clock, this.roomId, this.me.userId, "end", { ...value, sig })), goodbye()),
      goodbye,
    );
  }

  private end(phase: "closed" | "host-left"): void {
    this.left = this.left || phase === "closed";
    this.pad.detach();
    for (const stop of this.stops.splice(0)) stop();
    this.loadWatch?.();
    this.stopAsk?.();
    this.stopHostWait?.();
    this.cursorWait?.();
    this.out.clear();
    this.shutSocket();
    for (const [rid, f] of this.forwards) (f.stop(), f.done({ ok: false, error: this.deps.t("group.err.left") }), this.forwards.delete(rid));
    this.cursors.clear();
    this.setPhase(phase);
    this.publishRemotes();
  }

  private shutSocket(): void {
    const s = this.socket;
    this.socket = null;
    if (s) {
      s.onclose = s.onmessage = s.onerror = s.onopen = null;
      try {
        s.close(4000, "bye");
      } catch {
        /* already closed */
      }
    }
  }

  // ---- sending ----
  private sendRaw(env: object): void {
    try {
      this.socket?.send(JSON.stringify(env));
    } catch {
      /* the close handler reports it */
    }
  }
  private queue(prop: Prop, value: Record<string, unknown>, priority: Priority = 0): boolean {
    const key = this.hostKey;
    if (!key || !HOST_PROPS.includes(prop)) return this.out.push(priority, JSON.stringify(nudge(this.clock, this.roomId, this.me.userId, prop, value)));
    // the host signs what only it may say, with the next number of its lane; one at a time, so the order they were queued in is the order they go out in
    const stamped = { ...value, ...this.stamper.next(priority) };
    this.signChain = this.signChain
      .then(async () => {
        const sig = await key.sign(signedText(this.roomId, prop, stamped));
        if (!this.left) this.out.push(priority, JSON.stringify(nudge(this.clock, this.roomId, this.me.userId, prop, { ...stamped, sig })));
      })
      .catch(() => undefined);
    return true;
  }
  private pump(): void {
    if (this.role === "host") this.flush();
    this.pad.flush(this.deps.now());
    for (const frame of this.out.drain(this.deps.now())) {
      try {
        this.socket?.send(frame);
      } catch {
        /* the close handler reports it */
      }
    }
  }
  /** What the scratchpad needs of the room: who this person is, the colours people have, and the way to send. */
  private padLink(): PadLink {
    return {
      self: this.me.userId,
      host: this.role === "host",
      colorOf: (id) => this.people.find((p) => p.userId === id)?.color,
      send: (m: PadOut) => void (this.active && this.phase !== "reconnecting" && this.queue(m.prop, m.value, 2)),
    };
  }
  private flush(): void {
    for (let f = this.batcher.take(); f; f = this.batcher.take()) this.queue("op", f);
  }
  private head(): void {
    if (this.batcher.seq === this.lastHead && this.batcher.seq === 0) return;
    this.lastHead = this.batcher.seq;
    this.queue("head", { seq: this.batcher.seq });
  }

  // ---- what comes in ----
  private onFrame(env: ReturnType<typeof parseEnvelope> & object): void {
    switch (env.type) {
      case "presence":
        // who is here is the server's word alone
        if (env.from !== SERVER_SENTINEL) return;
        return this.presence(env.payload);
      case "cursor": {
        const c = parseCursor(env.payload);
        if (c && env.from !== this.me.userId && this.people.some((p) => p.userId === env.from)) {
          this.cursors.set(env.from, c);
          this.publishRemotes();
        }
        return;
      }
      case "chat": {
        const text = parseChatText(env.payload);
        const from = this.people.find((p) => p.userId === env.from);
        // only someone in the room, not this person's own echo, and not faster than a person may type
        if (text && from && !from.you && this.chatLimit.allow(from.userId, this.deps.now())) this.addChat({ id: env.id, from: from.userId, name: from.name, color: from.color, text, at: this.deps.now() });
        return;
      }
      case "nudge": {
        const m = parseApp(env);
        if (m) this.app(env.from, m);
        return;
      }
      case "bye":
        // the server shutting down says so itself; a person leaving shows as presence
        if (env.from === SERVER_SENTINEL) this.dropped();
        return;
    }
  }

  private presence(payload: Record<string, unknown>): void {
    const p = parsePerson(payload);
    if (!p || p.userId === this.me.userId) return;
    if (payload.joined === false) {
      const was = this.people.find((x) => x.userId === p.userId);
      this.people = this.people.filter((x) => x.userId !== p.userId);
      this.cursors.delete(p.userId);
      this.queued.delete(p.userId);
      this.chatLimit.forget(p.userId);
      if (was?.host) return this.role === "guest" && this.pinned ? this.waitForHost() : this.end("host-left");
      if (was) this.deps.notify("group.left", false, { name: was.name });
      this.publish();
      return this.publishRemotes();
    }
    const known = this.people.find((x) => x.userId === p.userId);
    if (payload.joined === true && p.userId === this.hostId) this.hostBack();
    if (known) {
      known.name = p.name;
      known.color = p.color;
    } else {
      this.people = [...this.people, { ...p, host: p.userId === this.hostId, you: false }];
      if (this.role === "host" && this.people.length > MAX_BUILDERS) this.queue("deny", { to: p.userId, reason: "full" });
      else if (payload.joined === true) this.deps.notify("group.joined", false, { name: p.name });
    }
    this.publish();
    this.publishRemotes();
  }

  /** (guest) The host's line has gone. It may come back: wait for the one that holds the pinned key (only its signature is taken), then ask it for the model again. */
  private waitForHost(): void {
    this.stopAsk?.();
    this.loadWatch?.();
    this.loadWatch = null;
    this.stopHostWait?.();
    this.setPhase("reconnecting");
    this.stopHostWait = this.deps.timers.after(() => ((this.stopHostWait = null), this.end("host-left")), HOST_RETURN_GRACE_MS);
    this.publishRemotes();
  }

  /** (guest) The host is on the line again (or never answered because it was not yet): ask for the model now, and then as before. */
  private hostBack(): void {
    if (this.role !== "guest") return;
    if (this.stopHostWait) {
      this.stopHostWait();
      this.stopHostWait = null;
      this.need("rejoin", true);
    } else if (this.needOpen && !this.heardPiece && this.phase === "loading") {
      this.askAgain(this.askWhy, 0, true);
    }
  }

  /** May this person ask the host for things: one of the first six in the room. */
  private admitted(id: Ulid): boolean {
    const at = this.people.findIndex((p) => p.userId === id);
    return at >= 0 && at < MAX_BUILDERS;
  }

  private app(from: Ulid, m: SignedApp): void {
    // strokes come from anyone in the room, and belong to whoever the relay says sent them
    if (m.kind === "stroke" || m.kind === "erase") {
      if (this.admitted(from) && from !== this.me.userId) this.pad.receive(from, m, this.deps.now());
      return;
    }
    if (this.role === "host") {
      if (m.kind === "req" && this.admitted(from)) this.request(from, m.rid, m.cmd);
      else if (m.kind === "need" && this.admitted(from)) this.wantSnapshot(from);
      return;
    }
    // a guest believes the host, and only the host: what is signed by the key it has pinned, in the order it came
    if (!HOST_PROPS.includes(m.prop)) return;
    this.verifyChain = this.verifyChain.then(() => this.fromHost(from, m)).catch(() => undefined);
  }

  /** (guest) Is this the host's? Only the one holding the host's id counts. The first model (and only a model) it sends names the key; after that only that key counts, and each message must be newer than the last. */
  private async trusted(from: Ulid, m: SignedApp): Promise<boolean> {
    if (from !== this.hostId) return false;
    const text = signedText(this.roomId, m.prop, m.value);
    const stamp = readStamp(m.value);
    if (this.pinned) {
      if (m.kind === "snap" && m.key && m.key !== this.pinned.pub) {
        if (!this.keyWarned) (this.keyWarned = true), this.deps.notify("group.err.hostKey", true);
        return false;
      }
      if (!stamp || !this.ledger.isNew(stamp) || !m.sig || !(await this.pinned.verify(text, m.sig))) return false;
      this.ledger.take(stamp);
      return true;
    }
    if (m.kind !== "snap") return false;
    if (!m.key || !stamp) {
      // a host from before the signing key or the numbers: it can be neither trusted nor spoken to
      this.deps.notify("group.err.oldHost", true);
      this.end("closed");
      return false;
    }
    const key = await pinKey(m.key);
    if (!key || !m.sig || !(await key.verify(text, m.sig))) return false;
    this.pinned = key;
    this.ledger.take(stamp);
    this.publish();
    return true;
  }

  private async fromHost(from: Ulid, m: SignedApp): Promise<void> {
    if (this.phase === "closed" || this.phase === "host-left" || !(await this.trusted(from, m))) return;
    this.lastHeard = this.deps.now();
    if (m.kind === "op" || (m.kind === "head" && m.seq > 0)) this.hostBusy = true;
    this.setBehind(false);
    this.fromTrustedHost(m);
  }

  private fromTrustedHost(m: SignedApp): void {
    switch (m.kind) {
      case "op":
        return this.operations({ seq: m.seq, cmds: m.cmds, res: m.res });
      case "snap":
        if (m.to === this.me.userId || m.to === ALL) {
          // the host names the room; a guest has no name of its own to show until it hears it
          if (m.room && m.room !== this.roomName) {
            this.roomName = m.room;
            this.publish();
          }
          void this.piece(m);
        }
        return;
      case "head":
        if (this.phase === "live" && this.seqr.behind(m.seq)) this.need("behind");
        return;
      case "end":
        return this.end("host-left");
      case "wipe":
        return this.pad.receiveWipe(m.ids);
      case "pad":
        if (m.to === this.me.userId) this.pad.receivePad(m);
        return;
      case "deny":
        if (m.to === this.me.userId) {
          this.deps.notify("group.err.full", true);
          this.end("closed");
        }
        return;
    }
  }

  /** (guest) The host is busy but has said nothing for a while: say this copy may be behind. */
  private checkBehind(): void {
    this.setBehind(this.phase === "live" && this.hostBusy && this.deps.now() - this.lastHeard > STALE_MS);
  }
  private setBehind(on: boolean): void {
    if (on === this.behind) return;
    this.behind = on;
    this.publish();
  }

  // ---- host: running what guests ask ----
  private request(from: Ulid, rid: number, cmd: Cmd): void {
    const who = this.people.find((p) => p.userId === from);
    // the guest's own check (`gate`) is only a courtesy: the host decides again, so a hand-made request for Undo, a file or a look is refused here
    if (decide("guest", cmd).route !== "forward") {
      this.batcher.answer({ to: from, rid, ok: false, seq: 0, error: this.deps.t("group.err.refused") });
      return;
    }
    const waiting = this.queued.get(from) ?? 0;
    if (!who || waiting >= MAX_QUEUED_PER_GUEST) {
      this.batcher.answer({ to: from, rid, ok: false, seq: 0, error: this.deps.t("group.err.busy") });
      return;
    }
    this.queued.set(from, waiting + 1);
    // while the host's own window holds a preview (see `hold`), a guest's step waits its turn: it would land between the preview and its take-back
    void this.whenFree().then(() => this.serial(async () => {
      let r: ReplyLike;
      try {
        r = await this.deps.runShared(cmd, `${who.name} (room)`);
      } catch {
        r = { ok: false };
      }
      this.queued.set(from, Math.max(0, (this.queued.get(from) ?? 1) - 1));
      const seq = r.ok ? this.batcher.add(cmd) : 0;
      // what went wrong stays on the host's machine: the guest is told only that it was not accepted
      this.batcher.answer({ to: from, rid, ok: !!r.ok, seq, ...(r.ok ? { data: smallReply(r) } : {}) });
      this.deps.changed();
    }));
  }

  /** The host's window shows a preview (a step taken back before the next): guests' steps wait until it is let go of, so
   *  the preview stays the newest step and its take-back removes it and nothing else. Not the host's own steps. Let go
   *  after `HOLD_MAX_MS` at the latest, so a window left open cannot stop the room (after that the take-back is still checked by revision). Returns the release (safe to call twice). */
  hold(): () => void {
    if (!this.active || this.role !== "host") return () => {};
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    this.holds.add(gate);
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      stop();
      open();
      this.holds.delete(gate);
    };
    const stop = this.deps.timers.after(release, HOLD_MAX_MS);
    return release;
  }

  /** Wait for the host's preview windows to let go, but never longer than `HOLD_MAX_MS` from now: a window that keeps taking
   *  fresh holds cannot keep a guest waiting past the time the guest itself waits. */
  private whenFree(): Promise<void> {
    if (this.holds.size === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let over = false;
      const finish = () => {
        if (over) return;
        over = true;
        stop();
        resolve();
      };
      const stop = this.deps.timers.after(finish, HOLD_MAX_MS);
      void (async () => {
        while (!over && this.holds.size > 0) await Promise.all([...this.holds]);
        finish();
      })();
    });
  }

  /** The host's own steps (and each guest's), one at a time, so the order they ran in is the order they are numbered in. */
  private serial<T>(job: () => Promise<T>): Promise<T> {
    const next = this.chain.then(job, job);
    this.chain = next.catch(() => undefined);
    return next;
  }

  // ---- the model, whole ----
  /** Someone needs the model. A person gets one at most every few seconds (a copy that keeps asking cannot flood the room): a sooner ask waits its turn. */
  private wantSnapshot(to: Ulid): void {
    // a model still being sent is not queued again (a copy that keeps asking would fill the queue, and with it lose the commands behind it)
    const sending = this.out.waiting(1) > 0 ? SNAP_COOLDOWN_MS : 0;
    const wait = Math.max(sending, SNAP_COOLDOWN_MS - (this.deps.now() - (this.lastSnap.get(to) ?? -Infinity)));
    if (wait > 0) {
      if (!this.deferred.has(to)) {
        this.deferred.add(to);
        this.stops.push(this.deps.timers.after(() => (this.deferred.delete(to), this.wantSnapshot(to)), wait));
      }
      return;
    }
    this.lastSnap.set(to, this.deps.now());
    this.snapWanted.add(to);
    void this.sendSnapshots();
  }

  private async sendSnapshots(): Promise<void> {
    if (this.snapBusy) return;
    this.snapBusy = true;
    try {
      while (this.snapWanted.size) {
        const targets = [...this.snapWanted];
        this.snapWanted.clear();
        // the model and its sequence number are read between two commands: nothing runs in between
        const taken = await this.serial(async () => ({ seq: this.batcher.seq, text: await this.deps.modelText() }));
        if (taken.text == null) {
          this.deps.notify("group.err.snapshot", true);
          continue;
        }
        let pieces: string[];
        try {
          pieces = await packSnapshot(taken.text);
        } catch (e) {
          this.deps.notify(e instanceof SnapshotTooBig ? "group.err.tooBig" : "group.err.snapshot", true);
          continue;
        }
        const sid = newUlid().slice(-12).toLowerCase();
        const to = targets.length === 1 ? targets[0] : ALL;
        pieces.forEach((data, i) => this.queue("snap", { to, sid, i, n: pieces.length, data, seq: taken.seq, room: this.roomName, key: this.hostKey?.pub }, 1));
        // a joiner gets the scratchpad with the model (the others have it already)
        for (const who of targets) if (who !== ALL) for (const piece of this.pad.snapshotFor(who)) this.queue("pad", piece, 1);
      }
    } finally {
      this.snapBusy = false;
    }
  }

  /** (host) A step that cannot be sent as a command has run: everyone gets the model. */
  private shareWhole(): void {
    this.batcher.clear();
    this.snapWanted.add(ALL);
    void this.sendSnapshots();
  }

  // ---- guest: taking in the model, then the commands after it ----
  /** (guest) Ask the host for the model: to join, or because this copy can no longer be trusted to match. One ask at a time. */
  private need(why: string, join = false): void {
    if (this.needOpen && !join) return;
    const now = this.deps.now();
    this.asked = this.asked.filter((t) => now - t < RESYNC_WINDOW_MS);
    // a copy that keeps going wrong is better out of the room than asking for ever
    if (!join && this.asked.push(now) > MAX_RESYNCS) {
      this.deps.notify("group.err.sync", true);
      return this.end("closed");
    }
    this.needOpen = true;
    this.heardPiece = false;
    this.seqr.reset();
    this.progress = 0;
    this.setPhase("loading");
    this.askAgain(why, 0, true);
    this.loadWatch?.();
    this.loadWatch = this.deps.timers.after(() => {
      this.deps.notify("group.err.silent", true);
      this.end("closed");
    }, LOAD_SILENCE_MS);
  }

  /** (guest) Ask for the model (now if `now`), and again after a growing wait until some of it comes: an ask sent before the host is back on the line reaches no one. */
  private askAgain(why: string, i: number, now = false): void {
    this.stopAsk?.();
    this.askWhy = why;
    if (now) this.queue("need", { why });
    this.stopAsk = this.deps.timers.after(() => {
      this.stopAsk = null;
      if (this.needOpen && !this.heardPiece && this.phase === "loading") this.askAgain(why, i + 1, true);
    }, backoff(NEED_RESEND_MS, i));
  }

  private async piece(m: { sid: string; i: number; n: number; data: string; seq: number }): Promise<void> {
    let whole: { seq: number; b64: string } | null;
    try {
      whole = this.pieces.accept(m);
    } catch {
      return this.need("decode");
    }
    this.progress = this.pieces.progress;
    this.heardPiece = true;
    this.stopAsk?.();
    this.stopAsk = null;
    this.loadWatch?.();
    this.loadWatch = this.deps.timers.after(() => (this.deps.notify("group.err.silent", true), this.end("closed")), LOAD_SILENCE_MS);
    if (!whole) return this.publish();
    this.loadWatch();
    this.loadWatch = null;
    try {
      const text = await unpackSnapshot(whole.b64);
      await this.applyChain;
      const r = await this.deps.openModel(text);
      if (!r.ok) throw new Error(String(r.error));
    } catch {
      return this.need("decode");
    }
    this.applied = whole.seq;
    this.lastHeard = this.deps.now();
    this.needOpen = false;
    const { ready, gap } = this.seqr.start(whole.seq);
    this.progress = 1;
    this.setPhase("live");
    this.deps.changed();
    if (gap) return this.need("gap");
    for (const f of ready) this.operations(f, true);
  }

  /** (guest) frames from the host go in one at a time, in order. */
  private operations(frame: OpFrame, ordered = false): void {
    const taken = ordered ? { ready: [frame], gap: false, overflow: false } : this.seqr.accept(frame);
    if (taken.gap || taken.overflow) return this.need(taken.gap ? "gap" : "overflow");
    for (const f of taken.ready) {
      this.applyChain = this.applyChain.then(async () => {
        for (const cmd of f.cmds) {
          const r = await this.deps.runShared(cmd, "room").catch((e) => ({ ok: false, error: String(e) }) as ReplyLike);
          // a copy that cannot do what the host did is no longer the same model
          if (!r.ok) return void this.need("refused");
        }
        if (f.cmds.length) this.applied = f.seq + f.cmds.length - 1;
        this.settle(f);
        if (f.cmds.length) this.deps.changed();
      });
    }
  }

  /** The host's answers to this person's requests: given back once the command they are for is in this copy too. */
  private settle(f: OpFrame): void {
    for (const a of f.res) {
      const w = a.to === this.me.userId ? this.forwards.get(a.rid) : undefined;
      if (w) w.answer = a;
    }
    for (const [rid, w] of this.forwards) {
      const a = w.answer;
      if (!a || a.seq > this.applied) continue;
      this.forwards.delete(rid);
      w.stop();
      w.done(a.ok ? { ok: true, ...(a.data ?? {}), seq: a.seq } : { ok: false, error: a.error || this.deps.t("group.err.refused") });
    }
  }

  // ---- the engine's gate (see engine.ts `setRoomGate`) ----
  /**
   * Called for every engine command the page runs. null: run it here as always. Else the command's answer.
   * `real` runs it on this machine's engine.
   */
  gate(cmd: Cmd, real: () => Promise<ReplyLike>): Promise<ReplyLike> | null {
    if (!this.active) return null;
    const d = decide(this.role, cmd);
    if (d.route === "local") return null;
    if (d.route === "refuse") return Promise.resolve({ ok: false, error: this.deps.t(`group.refuse.${d.why}`) });
    if (this.role === "host") {
      return this.serial(async () => {
        const r = await real();
        if (r.ok) {
          if (d.route === "share" && d.how === "op") this.batcher.add(cmd);
          else this.shareWhole();
        }
        return r;
      });
    }
    return this.forward(cmd);
  }

  private forward(cmd: Cmd): Promise<ReplyLike> {
    if (this.phase !== "live") return Promise.resolve({ ok: false, error: this.deps.t("group.err.loading") });
    if (this.forwards.size >= MAX_PENDING_FORWARDS || parseCmd(cmd) == null) return Promise.resolve({ ok: false, error: this.deps.t("group.err.busy") });
    const rid = ++this.rid;
    return new Promise<ReplyLike>((done) => {
      const stop = this.deps.timers.after(() => {
        this.forwards.delete(rid);
        done({ ok: false, error: this.deps.t("group.err.hostSilent") });
      }, FORWARD_TIMEOUT_MS);
      this.forwards.set(rid, { done, stop });
      if (!this.queue("req", { rid, cmd })) {
        this.forwards.delete(rid);
        stop();
        done({ ok: false, error: this.deps.t("group.err.busy") });
      }
    });
  }

  // ---- presence: where I am and what I have selected ----
  /** The pointer's place in the model (metres; null: not over it) and what is selected. Sent at most every 100 ms. */
  setCursor(at: [number, number, number] | null, sel: PeerSelection | null, label?: string): void {
    if (!this.active || this.phase === "reconnecting") return;
    const list = sel && sel.faces.length + sel.edges.length + sel.groups.length + sel.instances.length <= MAX_SELECTED * 4 ? sel : null;
    const tag = label ? cleanCursorLabel(label) : undefined;
    this.nextCursor = at ? { x: at[0], y: at[1], z: at[2], off: false, sel: list, ...(tag ? { label: tag } : {}) } : { x: 0, y: 0, z: 0, off: true, sel: list };
    const wait = this.lastCursor.at + CURSOR_MS - this.deps.now();
    if (wait <= 0) return this.sendCursor();
    if (!this.cursorWait) this.cursorWait = this.deps.timers.after(() => ((this.cursorWait = null), this.sendCursor()), wait);
  }

  private sendCursor(): void {
    const c = this.nextCursor;
    this.nextCursor = undefined;
    if (!c || !this.socket) return;
    const payload = { x: c.x, y: c.y, z: c.z, ...(c.off ? { off: true } : {}), ...(c.sel ? { sel: selectionPayload(c.sel) } : {}), ...(c.label ? { label: c.label } : {}) };
    const text = JSON.stringify(payload);
    if (text === this.lastCursor.text) return;
    this.lastCursor = { at: this.deps.now(), text };
    this.sendRaw(envelope(this.clock, "cursor", this.roomId, this.me.userId, payload));
  }
}
