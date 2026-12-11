// The AI peer's control channel (#685): a small HTTP API on this computer only, for whatever drives the peer (a Claude
// session, a script). Standard Request/Response, so a test can call `handle` without a server. The peer itself
// (peer.ts) is a guest like any other: nothing here runs a command; /cmd hands it to the room, which asks the host.
import { MAX_CHAT_CHARS } from "../../app/src/group/chat";
import { MAX_CMD_BYTES, type Cmd } from "../../app/src/group/wire";

/** The most a request body may be (a command, at most `MAX_CMD_BYTES`, in its envelope). */
export const MAX_BODY_BYTES = MAX_CMD_BYTES + 1024;
/** How many chat lines /state gives when `?chat=N` is not asked. */
export const DEFAULT_CHAT_LINES = 20;
export const MAX_CHAT_ASKED = 100;
/** Furthest a cursor may be placed (metres), the same as the wire's. */
const MAX_COORD = 1e6;

export interface PeerApi {
  state(chatLines: number): unknown;
  model(): Promise<string | null>;
  say(text: string): boolean;
  cursor(at: [number, number, number], label?: string): boolean;
  cmd(cmd: Cmd): Promise<Record<string, unknown>>;
  leave(): void;
}

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const bad = (status: number, error: string): Response => json(status, { ok: false, error });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const coord = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_COORD;

/** `host` as the browser would send it for this computer: only these may talk to the peer (a web page cannot reach it by another name). */
export const allowedHost = (host: string | null, port: number): boolean => host === `127.0.0.1:${port}` || host === `localhost:${port}`;

async function body(req: Request): Promise<Record<string, unknown> | Response> {
  if (!(req.headers.get("content-type") ?? "").startsWith("application/json")) return bad(415, "send application/json");
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return bad(413, "too big");
  try {
    const v: unknown = JSON.parse(text);
    return isObj(v) ? v : bad(400, "send a JSON object");
  } catch {
    return bad(400, "not JSON");
  }
}

export async function handle(api: PeerApi, req: Request, port: number): Promise<Response> {
  // a web page in a browser must not be able to drive the peer: no cross-origin caller, and only this computer's own name
  if (req.headers.has("origin") || !allowedHost(req.headers.get("host"), port)) return bad(403, "forbidden");
  const url = new URL(req.url);
  const route = `${req.method} ${url.pathname}`;
  try {
    if (route === "GET /state") {
      const asked = Number(url.searchParams.get("chat") ?? DEFAULT_CHAT_LINES);
      return json(200, api.state(Number.isInteger(asked) ? Math.min(MAX_CHAT_ASKED, Math.max(0, asked)) : DEFAULT_CHAT_LINES));
    }
    if (route === "GET /model") {
      const text = await api.model();
      return text == null ? bad(503, "no model yet") : new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (req.method !== "POST") return bad(url.pathname === "/state" || url.pathname === "/model" ? 405 : 404, "no such endpoint");
    const b = await body(req);
    if (b instanceof Response) return b;
    switch (url.pathname) {
      case "/say":
        if (typeof b.text !== "string" || b.text.length > MAX_CHAT_CHARS * 4) return bad(400, `text: a string, at most ${MAX_CHAT_CHARS} characters`);
        return api.say(b.text) ? json(200, { ok: true }) : bad(429, "not sent (empty, too fast, or not in the room)");
      case "/cursor":
        if (!coord(b.x) || !coord(b.y) || !(b.z === undefined || coord(b.z)) || !(b.label === undefined || typeof b.label === "string")) return bad(400, "x, y (and z) are numbers; label is a string");
        return api.cursor([b.x, b.y, b.z ?? 0], b.label as string | undefined) ? json(200, { ok: true }) : bad(409, "not in the room");
      case "/cmd":
        if (!isObj(b.cmd) || typeof b.cmd.cmd !== "string") return bad(400, 'cmd: an engine command, {"cmd":"rect",...}');
        return json(200, await api.cmd(b.cmd as Cmd));
      case "/leave":
        api.leave();
        return json(200, { ok: true });
      default:
        return bad(404, "no such endpoint");
    }
  } catch {
    return bad(500, "the peer failed on that");
  }
}
