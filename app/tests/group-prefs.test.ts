import { describe, expect, it } from "vitest";
import { cleanServer } from "../src/group/prefs";

describe("cleanServer", () => {
  it("accepts ws and wss addresses and drops a trailing slash", () => {
    expect(cleanServer("ws://localhost:8787")).toBe("ws://localhost:8787");
    expect(cleanServer(" wss://parrot.example.com/ ")).toBe("wss://parrot.example.com");
    expect(cleanServer("wss://parrot.example.com/rooms/")).toBe("wss://parrot.example.com/rooms");
  });
  it("turns a pasted http address into the matching websocket one", () => {
    expect(cleanServer("http://192.168.1.5:8787")).toBe("ws://192.168.1.5:8787");
    expect(cleanServer("https://parrot.example.com")).toBe("wss://parrot.example.com");
  });
  it("refuses anything else, and addresses with a password, query or fragment", () => {
    for (const bad of ["", "localhost:8787", "ftp://x.com", "file:///etc/passwd", "javascript:alert(1)", "ws://user:pw@host", "ws://host?x=1", "ws://host#f", "ws://", "x".repeat(300)]) expect(cleanServer(bad), bad).toBeNull();
  });
});
