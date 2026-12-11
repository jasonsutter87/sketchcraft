// Play mode (#413): the game pieces a model carries, found by name. The Play mode plugin (core/plugins/play-mode) makes
// them with ordinary groups; nothing here edits anything.
//
//   "Spawn point"            where Play starts you. "Spawn point 90" faces 90 degrees from red toward green.
//   "Trigger: Welcome home"  a volume: walking into its box shows the message. It is never solid.
//   "Collectible: Coin"      drawn until you walk into it, then picked up (the count and a timer show).
//   "Checkpoint"             a volume: walking into it is where R (or a fall) brings you back to.
//   "Finish"                 a volume: walking into it stops the timer. Without one, the last collectible does.
//
// A group nested inside a marker belongs to it, so a marker can be built from several parts. Only collectibles are
// drawn while Play runs; none is solid.
import type { Scene } from "../engine";

export type Vec3 = [number, number, number];

export interface Spawn {
  /** the middle of the marker, at its lowest */
  at: Vec3;
  /** turned from red toward green (radians) */
  yaw: number;
  group: number;
}
/** a marker's box, by the group that is the marker */
export interface Volume {
  group: number;
  min: Vec3;
  max: Vec3;
}
export interface Trigger extends Volume {
  message: string;
}
export interface Collectible extends Volume {
  /** what it is ("Coin"), from its name */
  name: string;
  /** the groups it is drawn with: it and those inside it */
  parts: number[];
}
export interface Markers {
  spawn: Spawn | null;
  triggers: Trigger[];
  collectibles: Collectible[];
  checkpoints: Volume[];
  finish: Volume | null;
  /** every group that is a marker or inside one: its triangles are not solid */
  ids: Set<number>;
  /** the marker groups the view leaves out while Play runs (all but the collectibles) */
  hidden: Set<number>;
}

/** an empty set of markers */
export const noMarkers = (): Markers => ({ spawn: null, triggers: [], collectibles: [], checkpoints: [], finish: null, ids: new Set(), hidden: new Set() });

const SPAWN = /^\s*spawn\s*point\b[^\d-]*(-?\d+(?:\.\d+)?)?/i;
const TRIGGER = /^\s*trigger\s*:\s*(.*)$/i;
const COLLECTIBLE = /^\s*collectible\b\s*(?::\s*(.*))?$/i;
const CHECKPOINT = /^\s*checkpoint(?:\s+\d+)?\s*$/i;
const FINISH = /^\s*finish(?:\s*line)?\s*$/i;
type Kind = "spawn" | "trigger" | "collectible" | "checkpoint" | "finish";
const KINDS: [Kind, RegExp][] = [["spawn", SPAWN], ["trigger", TRIGGER], ["collectible", COLLECTIBLE], ["checkpoint", CHECKPOINT], ["finish", FINISH]];
/** the longest name a marker has (a trigger's message is cut to 200): a longer one is never a marker, and isn't matched */
const MAX_MARKER_NAME = 256;
const kindOf = (name: string): Kind | null => (name.length > MAX_MARKER_NAME ? null : (KINDS.find(([, re]) => re.test(name))?.[0] ?? null));

/** the name a spawn point gets, from the way it faces (degrees) */
export const spawnName = (degrees: number) => `Spawn point ${Math.round(degrees)}`;
/** the name a trigger gets, from its message */
export const triggerName = (message: string) => `Trigger: ${message.trim().replace(/\s+/g, " ").slice(0, 200)}`;
/** the name a collectible gets, from what it is */
export const collectibleName = (what: string) => `Collectible: ${what.trim().replace(/\s+/g, " ").slice(0, 60) || "Coin"}`;

export function findMarkers(scene: Pick<Scene, "groups" | "faces"> | null | undefined): Markers {
  const out = noMarkers();
  const groups = scene?.groups ?? [];
  if (!groups.length) return out;
  const byId = new Map(groups.map((g) => [g.id, g]));
  // the marker a group is inside of (or is), by walking up
  const markerOf = new Map<number, number>();
  for (const g of groups) {
    let at: number | null = g.id;
    for (let n = 0; at != null && n < 64; n++) {
      const x = byId.get(at);
      if (!x) break;
      if (kindOf(x.name)) {
        markerOf.set(g.id, x.id);
        break;
      }
      at = x.parent;
    }
  }
  if (!markerOf.size) return out;
  const box = new Map<number, { min: Vec3; max: Vec3 }>();
  for (const f of scene?.faces ?? []) {
    const m = f.group != null ? markerOf.get(f.group) : undefined;
    if (m == null) continue;
    let b = box.get(m);
    if (!b) box.set(m, (b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
    for (const p of f.outer)
      for (let k = 0; k < 3; k++) {
        if (p[k] < b.min[k]) b.min[k] = p[k];
        if (p[k] > b.max[k]) b.max[k] = p[k];
      }
  }
  const parts = new Map<number, number[]>();
  for (const [id, m] of markerOf) {
    out.ids.add(id);
    let list = parts.get(m);
    if (!list) parts.set(m, (list = []));
    list.push(id);
  }
  const drawn = new Set<number>();
  for (const g of groups) {
    if (markerOf.get(g.id) !== g.id) continue;
    const b = box.get(g.id);
    if (!b || !isFinite(b.min[0])) continue;
    const v: Volume = { group: g.id, min: b.min, max: b.max };
    switch (kindOf(g.name)) {
      case "spawn":
        if (!out.spawn)
          out.spawn = {
            at: [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]],
            yaw: (Number(SPAWN.exec(g.name)?.[1] ?? 0) * Math.PI) / 180,
            group: g.id,
          };
        break;
      case "trigger":
        out.triggers.push({ ...v, message: ((TRIGGER.exec(g.name)?.[1] ?? "").trim() || g.name).slice(0, 200) });
        break;
      case "collectible": {
        const own = parts.get(g.id) ?? [g.id];
        for (const id of own) drawn.add(id);
        out.collectibles.push({ ...v, name: ((COLLECTIBLE.exec(g.name)?.[1] ?? "").trim() || "Coin").slice(0, 60), parts: own });
        break;
      }
      case "checkpoint":
        out.checkpoints.push(v);
        break;
      case "finish":
        if (!out.finish) out.finish = v;
        break;
    }
  }
  for (const id of out.ids) if (!drawn.has(id)) out.hidden.add(id);
  return out;
}

/** the volumes (triggers, collectibles...) a body with its feet at (x, y, z) and a head `height` higher is inside */
export function triggersAt<T extends Volume>(list: T[], x: number, y: number, z: number, height = 1.8): T[] {
  return list.filter((t) => x >= t.min[0] && x <= t.max[0] && y >= t.min[1] && y <= t.max[1] && z + height >= t.min[2] && z <= t.max[2]);
}
