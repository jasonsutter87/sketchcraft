// A download plugin against the real engine: its main.js runs here with the plugin API stood in (ctx.run goes to
// `sketchcraft serve`, the engine's line-by-line mode), so what it builds is the real thing. Needs a built engine:
// SKETCHCRAFT_BIN, or core's target/release or target/debug (`bin` is undefined without one: skip the suite).
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const root = path.resolve(__dirname, "../..");
const targets = [process.env.CARGO_TARGET_DIR, path.join(root, "target")].filter(Boolean) as string[];
export const bin = [process.env.SKETCHCRAFT_BIN, ...targets.flatMap((t) => [path.join(t, "release/sketchcraft"), path.join(t, "debug/sketchcraft")])].find((p) => p && fs.existsSync(p));

export type Reply = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Engine = ReturnType<typeof startEngine>;

export function startEngine() {
  const p: ChildProcessWithoutNullStreams = spawn(bin!, ["serve"], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting: ((r: Reply) => void)[] = [];
  readline.createInterface({ input: p.stdout }).on("line", (l: string) => waiting.shift()!(JSON.parse(l)));
  const run = (c: object) =>
    new Promise<Reply>((res) => {
      waiting.push(res);
      p.stdin.write(JSON.stringify(c) + "\n");
    });
  return { run, stop: () => p.kill() };
}

/** a tool's handlers, as sketchcraft.tool gets them */
export type Tool = Record<"start" | "move" | "click" | "stop", ((ctx: any, at?: { point: number[] }) => Promise<void> | void) | undefined>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * a plugin's main.js with a fake `sketchcraft`, and a context for each run: answers to its forms, and what is picked.
 * A tool's context records its preview lines, hints and whether it finished in `out`.
 */
export function loadPlugin(folder: string, engine: Engine) {
  const commands: Record<string, (ctx: any) => Promise<void>> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  const tools: Record<string, Tool> = {};
  new Function("sketchcraft", fs.readFileSync(path.join(root, "core/plugins", folder, "main.js"), "utf8"))({ command: (id: string, fn: any) => (commands[id] = fn), tool: (id: string, h: Tool) => (tools[id] = h) }); // eslint-disable-line @typescript-eslint/no-explicit-any
  const toasts: string[] = [];
  const out: { selected?: { groups?: number[] }; shown?: { title: string; text?: string; table?: { columns: string[]; rows: (string | number)[][] } }; commands: number; preview: number[][][]; hint?: string; finished: boolean } = { commands: 0, preview: [], finished: false };
  /** `answers`: one per form; a function gets the form (to check it) and returns the answers */
  const ctx = (answers: any[] = [], selection: Record<string, number[]> = {}) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    selection: { faces: [], edges: [], groups: [], instances: [], ...selection },
    units: "m",
    run: (c: object) => (out.commands++, engine.run(c)),
    ask: async (f: any) => { const a = answers.shift(); return typeof a === "function" ? a(f) : (a ?? null); }, // eslint-disable-line @typescript-eslint/no-explicit-any
    toast: (t: string) => toasts.push(t),
    show: (x: any) => (out.shown = x), // eslint-disable-line @typescript-eslint/no-explicit-any
    select: (s: any) => (out.selected = s), // eslint-disable-line @typescript-eslint/no-explicit-any
    progress: () => {},
    // a tool's
    preview: (lines: number[][][]) => (out.preview = lines),
    hint: (t: string) => (out.hint = t),
    anchor: () => {},
    finish: () => (out.finished = true),
  });
  return { commands, tools, toasts, out, ctx };
}

/** a form's answers as it was shown: every field at its starting value */
export const defaults = (f: { fields: { id: string; value: unknown }[] }) => Object.fromEntries(f.fields.map((x) => [x.id, x.value]));
