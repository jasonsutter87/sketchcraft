import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decide, isModelChange, NON_MODEL } from "../src/group/filter";
import { MAX_CMD_BYTES, OP_FRAME_BYTES } from "../src/group/wire";

/** The commands the engine says do not change the model: the names inside `!matches!(self, ...)` of `Command::mutates`. */
function engineNonMutating(): Set<string> {
  const src = fs.readFileSync(path.resolve(__dirname, "../../core/src/commands.rs"), "utf8");
  const at = src.indexOf("pub fn mutates(&self)");
  const block = src.slice(src.indexOf("!matches!(", at), src.indexOf("\n        )\n", at));
  const snake = (n: string) => n.replace(/(?<!^)(?=[A-Z])/g, "_").toLowerCase().replace("export3mf", "export_3mf");
  return new Set([...block.matchAll(/Command::(\w+)/g)].map((m) => snake(m[1])));
}

describe("which commands change the model", () => {
  it("is the engine's own list, less the history and the commands that look only on a condition", () => {
    const engine = engineNonMutating();
    expect(engine.size).toBeGreaterThan(100);
    // undo and redo are the history (decided on their own), the others look only when asked to (a dry run, a preview)
    for (const c of ["undo", "redo", "sheet_trim", "sheet_extend"]) engine.delete(c);
    expect([...NON_MODEL].sort()).toEqual([...engine].sort());
  });

  it("treats a drawing, a move and an open group as changes, and a look as not", () => {
    for (const c of ["rect", "pushpull", "move", "delete", "paint", "edit", "close", "group", "make_component", "tag", "material"]) expect(isModelChange({ cmd: c }), c).toBe(true);
    for (const c of ["pick", "info", "faces", "render", "save", "export_obj", "anim_show"]) expect(isModelChange({ cmd: c }), c).toBe(false);
    expect(isModelChange({ cmd: "fix_model", dry_run: true })).toBe(false);
    expect(isModelChange({ cmd: "fix_model" })).toBe(true);
    expect(isModelChange({ cmd: "sheet_trim", preview: true })).toBe(false);
    expect(isModelChange({ cmd: "plugin_data", name: "x" })).toBe(false);
    expect(isModelChange({ cmd: "plugin_data", name: "x", value: 1 })).toBe(true);
  });
});

describe("where a command goes", () => {
  it("lets the host run everything, and shares what changes the model", () => {
    expect(decide("host", { cmd: "pick", x: 1 })).toEqual({ route: "local" });
    expect(decide("host", { cmd: "save", path: "/a/b.sketchcraft" })).toEqual({ route: "local" });
    expect(decide("host", { cmd: "rect", from: [0, 0, 0], to: [1, 1, 0] })).toEqual({ route: "share", how: "op" });
  });

  it("sends everyone the whole model after a step that cannot be sent as a command", () => {
    for (const cmd of [{ cmd: "undo" }, { cmd: "redo" }, { cmd: "new" }, { cmd: "open", path: "/x.sketchcraft" }, { cmd: "import_obj", path: "/x.obj" }, { cmd: "import_skp", data: "AAAA" }, { cmd: "insert_file", path: "/x" }, { cmd: "restore_backup", name: "a" }])
      expect(decide("host", cmd), JSON.stringify(cmd)).toEqual({ route: "share", how: "snapshot" });
    expect(decide("host", { cmd: "text", note: "x".repeat(OP_FRAME_BYTES) })).toEqual({ route: "share", how: "snapshot" });
  });

  it("sends a guest's change to the host, and leaves a look on the guest's own machine", () => {
    expect(decide("guest", { cmd: "pushpull", face: 3, distance: 2 })).toEqual({ route: "forward" });
    expect(decide("guest", { cmd: "pick", x: 1 })).toEqual({ route: "local" });
    expect(decide("guest", { cmd: "save", path: "/mine.sketchcraft" })).toEqual({ route: "local" });
    expect(decide("guest", { cmd: "export_obj", path: "/mine.obj" })).toEqual({ route: "local" });
  });

  it("refuses a guest's Undo, a file, and what is too big to send", () => {
    expect(decide("guest", { cmd: "undo" })).toEqual({ route: "refuse", why: "history" });
    expect(decide("guest", { cmd: "redo" })).toEqual({ route: "refuse", why: "history" });
    expect(decide("guest", { cmd: "open", path: "/x" })).toEqual({ route: "refuse", why: "file" });
    expect(decide("guest", { cmd: "new" })).toEqual({ route: "refuse", why: "file" });
    expect(decide("guest", { cmd: "import_obj", text: "v 0 0 0" })).toEqual({ route: "refuse", why: "file" });
    expect(decide("guest", { cmd: "text", note: "x".repeat(MAX_CMD_BYTES) })).toEqual({ route: "refuse", why: "big" });
  });

  it("never lets a path through for a command that changes the model", () => {
    expect(decide("guest", { cmd: "texture", path: "/etc/passwd" })).toEqual({ route: "refuse", why: "file" });
    expect(decide("host", { cmd: "texture", path: "/etc/passwd" })).toEqual({ route: "share", how: "snapshot" });
  });
});
