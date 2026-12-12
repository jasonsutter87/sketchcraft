// An AI in the room (#685): a headless guest of Build with friends. It is the app's own group code (session, wire,
// snapshot, filter) with a browser-free engine behind it (the same WebAssembly engine the /try page runs), so it joins by
// code, gets the model and every command after it, and asks the host for what it wants to change like any other guest:
// the host's checks apply, and there is no way around them here. A small HTTP API on this computer drives it (control.ts).
//
//   bun tools/group/peer.ts --code ABCD2345 [--server wss://… (default: the free relay)] [--name Claude] [--color "#8A6FE8"] [--port 8797]
import fs from "node:fs";
import path from "node:path";
import { WasmEngine } from "../../app/src/wasmengine.ts";
import en from "../../app/src/locale-en.ts";
import { roomIdFor, normalizeCode } from "../../app/src/group/code";
import { GroupSession, type Deps, type ReplyLike, type SocketLike } from "../../app/src/group/session";
import { cleanColor, PALETTE, type Cmd } from "../../app/src/group/wire";
import { cleanServer, DEFAULT_SERVER } from "../../app/src/group/prefs";
import { handle, type PeerApi } from "./control";

const DEFAULT_PORT = 8797;
const DEFAULT_NAME = "Claude";
/** The AI's own colour when none is given: the palette's purple. */
const DEFAULT_COLOR = PALETTE[7];
const ENGINE_FILE = path.resolve(import.meta.dir, "../../app/public/engine/sketchcraft_web.wasm");
/** The room's notices (someone joined or left, an error) kept for /state. */
const MAX_EVENTS = 30;
/** Who the engine says asked, for the host's Undo list. */
const PLUGIN_NAME = "AI peer";
const LIVE_WAIT_MS = 20_000;

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const strings = en as Record<string, string>;
const events: { at: string; text: string }[] = [];
const note = (text: string) => {
  events.push({ at: new Date().toISOString(), text });
  if (events.length > MAX_EVENTS) events.shift();
};

const code = normalizeCode(arg("code", ""));
if (!code) {
  console.error("usage: bun tools/group/peer.ts --code ABCD2345 [--server wss://… (default: the free relay)] [--name Claude] [--color #8A6FE8] [--port 8797]");
  process.exit(2);
}
const port = Number(arg("port", String(DEFAULT_PORT)));
// the same rule as the app: wss:// across a network, plain ws:// for this computer only
const server = cleanServer(arg("server", DEFAULT_SERVER)) ?? (console.error("the server must be wss:// (ws:// only for this computer)"), process.exit(2));
const name = arg("name", DEFAULT_NAME);
const color = cleanColor(arg("color", DEFAULT_COLOR));

const engine = await WasmEngine.create(await WebAssembly.compile(fs.readFileSync(arg("engine", ENGINE_FILE))));

const deps: Deps = {
  open: (url) => new WebSocket(url) as unknown as SocketLike,
  now: () => Date.now(),
  timers: {
    every: (fn, ms) => {
      const id = setInterval(fn, ms);
      return () => clearInterval(id);
    },
    after: (fn, ms) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    },
  },
  // what the room tells this copy to do goes in the way a plugin's commands do: the engine's allowlist and checks
  runShared: (cmd, label) => engine.exec(cmd, "plugin", label),
  modelText: () => engine.snapshot(),
  openModel: (text) => engine.exec({ cmd: "open", data: text }, "ui"),
  changed: () => {},
  t: (key) => strings[key] ?? key,
  notify: (key, bad, vars) => note(`${bad ? "problem: " : ""}${(strings[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => vars?.[k] ?? "")}`),
};

const session = new GroupSession({ server, code, roomId: await roomIdFor(code), role: "guest", name, color, roomName: "" }, deps);
await session.connect().catch((e: Error) => {
  console.error(`could not join ${code} at ${server}: ${e.message}`);
  process.exit(1);
});

let myCursor: { x: number; y: number; z: number; label?: string } | null = null;

async function summary(): Promise<Record<string, unknown> | null> {
  const r = await engine.exec({ cmd: "info" }, "plugin", PLUGIN_NAME);
  if (!r.ok) return null;
  const { ok: _ok, ...rest } = r;
  return rest;
}

const api: PeerApi = {
  state(chatLines) {
    const view = session.view();
    return {
      phase: view.phase,
      room: { code: view.code, name: view.roomName },
      me: { name, color: view.people.find((p) => p.you)?.color ?? color, cursor: myCursor },
      people: view.people.map((p) => {
        const c = session.remotes().find((r) => r.person.userId === p.userId)?.cursor ?? null;
        return { name: p.name, color: p.color, host: p.host, you: p.you, cursor: c && { x: c.x, y: c.y, z: c.z, off: c.off, ...(c.label ? { label: c.label } : {}) }, selection: c?.sel ?? null };
      }),
      chat: session.chatLines().slice(-chatLines).map((l) => ({ from: l.name, mine: l.from === session.selfId, text: l.text, at: new Date(l.at).toISOString() })),
      events,
      model: modelSummary,
    };
  },
  model: () => engine.snapshot(),
  say: (text) => session.say(text),
  cursor(at, label) {
    if (!session.active) return false;
    myCursor = { x: at[0], y: at[1], z: at[2], ...(label ? { label } : {}) };
    session.setCursor(at, null, label);
    return true;
  },
  async cmd(cmd: Cmd): Promise<ReplyLike> {
    if (!session.active) return { ok: false, error: "not in the room" };
    // a command that changes the model goes to the host, which runs it through its own checks and answers (with the seq);
    // one that only looks runs on this copy
    const sent = session.gate(cmd, () => Promise.resolve({ ok: false, error: "the host runs it" }));
    const reply = await (sent ?? engine.exec(cmd, "plugin", PLUGIN_NAME));
    await refreshSummary();
    return reply;
  },
  leave() {
    session.leave();
    setTimeout(() => process.exit(0), 200);
  },
};

// the model's counts, groups and size: read from this copy after every change (not on each /state)
let modelSummary: Record<string, unknown> | null = null;
const refreshSummary = async () => void (modelSummary = await summary());
setInterval(() => void refreshSummary(), 1000).unref();

const http = Bun.serve({ hostname: "127.0.0.1", port, fetch: (req) => handle(api, req, http.port as number) });
console.log(`ai peer "${name}" in room ${code} (${server}); control API on http://127.0.0.1:${http.port}`);
for (let waited = 0; session.view().phase !== "live" && waited < LIVE_WAIT_MS; waited += 100) await new Promise((r) => setTimeout(r, 100));
await refreshSummary();
console.log(`ready: phase ${session.view().phase}`);
