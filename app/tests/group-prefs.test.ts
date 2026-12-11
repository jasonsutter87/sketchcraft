import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanServer, DEFAULT_SERVER, loadPrefs, savePrefs } from "../src/group/prefs";

describe("cleanServer", () => {
  it("accepts ws and wss addresses and drops a trailing slash", () => {
    expect(cleanServer("ws://localhost:8787")).toBe("ws://localhost:8787");
    expect(cleanServer(" wss://parrot.example.com/ ")).toBe("wss://parrot.example.com");
    expect(cleanServer("wss://parrot.example.com/rooms/")).toBe("wss://parrot.example.com/rooms");
  });
  it("turns a pasted http address into the matching websocket one", () => {
    expect(cleanServer("http://localhost:8787")).toBe("ws://localhost:8787");
    expect(cleanServer("https://parrot.example.com")).toBe("wss://parrot.example.com");
  });
  it("allows a plain ws:// only for this machine: any other server must be wss://", () => {
    expect(cleanServer("ws://127.0.0.1:5543")).toBe("ws://127.0.0.1:5543");
    for (const bad of ["ws://192.168.1.5:8787", "ws://parrot.example.com", "http://parrot.example.com", "ws://localhost.example.com", "ws://127.0.0.1.example.com"]) expect(cleanServer(bad), bad).toBeNull();
    expect(cleanServer("wss://192.168.1.5:8787")).toBe("wss://192.168.1.5:8787");
  });
  it("refuses anything else, and addresses with a password, query or fragment", () => {
    for (const bad of ["", "localhost:8787", "ftp://x.com", "file:///etc/passwd", "javascript:alert(1)", "ws://user:pw@host", "ws://host?x=1", "ws://host#f", "ws://", "x".repeat(300)]) expect(cleanServer(bad), bad).toBeNull();
  });
});

describe("the saved server", () => {
  const g = globalThis as unknown as { localStorage?: unknown };
  let m: Map<string, string>;
  beforeEach(() => {
    m = new Map();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  });
  afterEach(() => {
    delete g.localStorage;
  });

  it("is the free public relay when nothing was saved", () => {
    expect(DEFAULT_SERVER).toMatch(/^wss:\/\//);
    expect(loadPrefs().server).toBe(DEFAULT_SERVER);
  });
  it("moves a saved copy of the old localhost default to the public relay once, then keeps localhost if chosen again", () => {
    m.set("sketchcraft.group.server", "ws://localhost:8787");
    expect(loadPrefs().server).toBe(DEFAULT_SERVER);
    savePrefs({ ...loadPrefs(), server: "ws://localhost:8787" });
    expect(loadPrefs().server).toBe("ws://localhost:8787");
  });
  it("keeps any other saved server", () => {
    m.set("sketchcraft.group.server", "wss://parrot.example.com");
    expect(loadPrefs().server).toBe("wss://parrot.example.com");
  });
});
