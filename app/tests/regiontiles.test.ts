import { beforeEach, describe, expect, it, vi } from "vitest";

const asked: string[] = [];
const answer: (() => void)[] = [];
vi.mock("../src/engine", () => ({
  exec: (c: { z: number; x: number; y: number }) => {
    asked.push(`${c.z}/${c.x}/${c.y}`);
    return new Promise((res) => answer.push(() => res({ ok: true, data: "data:image/png;base64,AA" })));
  },
}));
const settle = async () => {
  while (answer.length) {
    answer.shift()!();
    await new Promise((r) => setTimeout(r, 0));
  }
};
const row = (z: number, n: number) => Array.from({ length: n }, (_, x) => `${z}/${x}/0`);

describe("map tiles waiting to load (#971)", () => {
  let m: typeof import("../src/regionpicker");
  const look = (map: object, keys: string[]) => {
    for (const k of keys) {
      const [z, x, y] = k.split("/").map(Number);
      m.want(z, x, y);
    }
    m.showing(map, keys);
  };
  beforeEach(async () => {
    await settle();
    asked.length = 0;
    vi.resetModules();
    m = await import("../src/regionpicker");
  });

  it("drops what a moved map no longer shows, and asks again when it comes back", async () => {
    const map = {};
    look(map, row(10, 8));
    expect(asked).toHaveLength(4); // four at a time
    look(map, row(11, 8));
    await settle();
    expect(asked.filter((k) => k.startsWith("10/"))).toHaveLength(4);
    expect(asked.filter((k) => k.startsWith("11/"))).toHaveLength(8);
    look(map, row(10, 8));
    await settle();
    expect(new Set(asked).size).toBe(16);
    expect(asked).toHaveLength(16); // and nothing twice
  });

  it("asks for nothing more once the map is closed", async () => {
    const map = {};
    look(map, row(10, 8));
    m.showing(map, null);
    await settle();
    expect(asked).toHaveLength(4);
  });

  it("loads what a map asks for after saying it shows it, whatever another map does in between (#927)", async () => {
    const [a, b] = [{}, {}];
    look(a, row(10, 8));
    m.showing(b, row(11, 8)); // as the picker does it: said first, asked for next
    m.showing(a, row(10, 8)); // the other map is drawn again
    for (let x = 0; x < 8; x++) m.want(11, x, 0);
    m.showing(a, row(10, 8));
    await settle();
    expect(asked.filter((k) => k.startsWith("11/"))).toHaveLength(8);
  });

  it("keeps what another open map still shows", async () => {
    const [a, b] = [{}, {}];
    look(a, row(10, 8));
    look(b, row(10, 8));
    m.showing(a, null);
    await settle();
    expect(asked).toHaveLength(8);
  });
});
