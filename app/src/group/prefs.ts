// Build with friends: what the person chose last time (the server, their name, their colour), kept on this machine.
import { store } from "../skins";
import { cleanColor, cleanName, PALETTE } from "./wire";

export const DEFAULT_SERVER = "ws://localhost:8787";
const KEYS = { server: "sketchcraft.group.server", name: "sketchcraft.group.name", color: "sketchcraft.group.color" } as const;
const MAX_SERVER_CHARS = 200;
/** The only hosts a plain `ws://` is allowed for (the app's content security policy lists the same): anything else must be `wss://`, so a room's traffic is never sent in the clear across a network. */
const PLAIN_WS_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1"]);

/**
 * The server address as the app will use it, or null when it is not one: `wss://`, or `ws://` for this machine only (a
 * pasted `http://` or `https://` becomes the matching one), a host, no password in it, no query. A trailing slash is dropped.
 */
export function cleanServer(raw: string): string | null {
  const text = String(raw).trim();
  if (!text || text.length > MAX_SERVER_CHARS) return null;
  let url: URL;
  try {
    url = new URL(text.replace(/^http(s?):\/\//i, "ws$1://"));
  } catch {
    return null;
  }
  if (!["ws:", "wss:"].includes(url.protocol) || !url.hostname || url.username || url.password || url.search || url.hash) return null;
  if (url.protocol === "ws:" && !PLAIN_WS_HOSTS.has(url.hostname)) return null;
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, "")}`;
}

export interface GroupPrefs {
  server: string;
  name: string;
  color: string;
}

export function loadPrefs(): GroupPrefs {
  const saved = store.get(KEYS.color);
  return {
    server: cleanServer(store.get(KEYS.server) ?? "") ?? DEFAULT_SERVER,
    name: store.get(KEYS.name) ? cleanName(store.get(KEYS.name)) : "",
    color: saved ? cleanColor(saved) : PALETTE[Math.floor(Math.random() * PALETTE.length)],
  };
}

export function savePrefs(p: GroupPrefs): void {
  store.set(KEYS.server, p.server);
  store.set(KEYS.name, p.name);
  store.set(KEYS.color, p.color);
}
