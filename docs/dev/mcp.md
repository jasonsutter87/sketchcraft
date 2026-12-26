# AI agents over MCP

`sketchcraft mcp` is a [Model Context Protocol](https://modelcontextprotocol.io)
server with these tools:

| Tool | Does |
| --- | --- |
| `sketchcraft_run` | runs commands (one, or a list) and returns the replies |
| `sketchcraft_render` | renders the model and returns the image, so the agent can look at what it built |
| `sketchcraft_info` | what's in the model |
| `rendercraft_open` | shows the model in RenderCraft's window |
| `rendercraft_picture` | makes a realistic picture with RenderCraft and returns it |
| `rendercraft_film` | starts a film of the model |
| `rendercraft_film_status` | says how far the film is, puts it in place when it's done, or stops it |

## Pictures and films with RenderCraft

RenderCraft is what an agent uses for realistic pictures, unless you say no. An agent can't start other programs, so the
first time it wants RenderCraft, **you are asked** (through MCP's elicitation: your assistant's program shows the question, and
the agent can't answer it for you). Your answer holds until the agent disconnects. If that program can't show questions, the
tools say how to allow it: add `--rendercraft` to the server's arguments, which is also how to say yes for good.

They need [RenderCraft](https://tryrendercraft.com) 0.2.0 or newer. SketchCraft starts RenderCraft's own
`rendercraft mcp` when one is first used and stops it at the end; nothing else has to be connected. If it isn't installed the
tools say so: an agent can't install it. `SKETCHCRAFT_RENDERCRAFT` names a copy somewhere else.

- RenderCraft works on a copy of the model as it is now. The model isn't changed.
- Pictures and films are kept in the agent's workspace, under the rules below.
- Arguments that would read another file (decals, a photo behind the model, a light fitting's file) aren't passed on. For
  those, connect RenderCraft's own server.
- A server started with the limits for one request (below) doesn't have these tools.
- `rendercraft_open` keeps to one window for as long as the server runs. A window opened from the app, or before the server
  was started again, is a separate one.

## Working alongside the app

Give `--doc` the desktop app's live file and you and the agent edit the same
model: what it builds appears in the app within a second, and what you do is
there for it.

```sh
sketchcraft mcp --doc ~/Documents/SketchCraft/live.sketchcraft
```

The live file is `~/Documents/SketchCraft/live.sketchcraft`, or the path in the
`SKETCHCRAFT_DOC` environment variable if you set one. The app and the agent
each pick up the other's latest save before they change anything, and save the
whole model after a change, so edits don't overwrite each other (if you both
change the same thing at the same moment, the later one wins). Backups of the
file are kept in `Backups/` beside it; an agent's own destructive steps (`new`,
`open`, big deletes) are backed up in a small separate quota (10 files, paced to one a
minute) so they can't push out yours. Each client has its own Undo: yours takes back
your last step and never the agent's work (and the other way round).

## What an agent may do

An agent isn't you, and a model can carry words written by someone else (names
in an imported file can read like instructions). So an agent gets less than the
person at the keyboard:

- modeling, inspection and rendering, and file import/export, but only **inside
  a workspace folder**: the folder of the `--doc` model file, or `--workspace DIR`
  to choose another (`--any-path` lifts the limit). There is no fallback to the
  current folder: with neither flag the server won't start, and a home folder or
  drive root is refused. Relative paths start in the workspace; hidden files,
  `Backups/` and `Plugins/` are off limits;
- it writes files with the right extension for the command (`.obj` for
  `export_obj`, `.png` for `save_image`, and so on), and never replaces a file it
  didn't make itself in that session (and that is still exactly as it left it): it writes new file names, never one that looks like a `.unsaved-` or `.damaged-` file. `save_image`
  only writes images it can decode. The library an agent uses is `Library/` in
  its workspace; `save_to_library` and `library_add` take plain `collection`/`name`
  values (no folders, dots or `Backups`/`Plugins`; a collection is ASCII letters, digits, space, `-` and `_`)
  and add new files only, and an
  OBJ or DAE export refuses to write beside an existing `.mtl` or `_textures`
  folder it didn't make;
- never: installing, enabling or removing plugins, `save_text` (writing any text
  to any file), `reveal`, `skins`, `video_frame`/`video_finish`;
- numbers outside +/-1e9, over-long strings and URL or pipe paths are refused
  for everyone;
- names and text read from the model are marked as data in the tool output, and the model's own words in a reply
  (group names, tags, labels) lose control, direction and invisible characters;
- every command it runs, read-only ones too, has a time limit, and so does a whole `sketchcraft_run` call (below).

### Limits for one request

The app's AI panel starts the server with these; you can use them too:

- `--only 12,15`: only these groups or component placements may change. A call that changes anything else (another
  object, a loose line, a material others use, a setting) is put back whole, and the reply says what it touched.
- `--ask-deletes`: a call that deletes what was there before is put back and the reply says what it would have
  deleted. What the agent made itself it may delete.
- `--record file`: writes down what each call changed (the file must exist).

### Time limits for agents and plugins

One engine-wide limit holds for everything an agent or a plugin asks for (`core/src/deadline.rs`). The person's own
commands from the app have none.

- **Where it is set.** `Engine::exec_value_inner` (`commands.rs`) knows the caller: for anything but the app's own user
  it runs the command inside `deadline::command_scope`, 10 s for most commands and 25 s for the two that are slow by
  nature (`photoreal`, `animate`). `mcp.rs` wraps a whole `sketchcraft_run` call in `deadline::call_scope` (30 s for
  all its commands together), and the picture tools (`sketchcraft_render`) run under the same command limit. The app's
  AI box holds its answer to the call limit too. The limit is per thread, so the loops of the engine reach it without
  being handed anything.
- **What checks it.** `Model::check_deadline` and `over_deadline` read it (so every older `check_deadline` call in a
  loop sees it, with the command's own, shorter, budgets still applying where they protect memory: curves 8 s,
  solids 10 s, copies, text). Loops that cannot return an error call `deadline::poll()`: a counter that reads the clock
  every 64th call and, past the limit, unwinds out of the command. `Model::new_id` polls, so anything that creates
  geometry is covered; the rest are the scans of drawing and splitting lines, the loop search, intersect, sweeps,
  booleans (their own thread honours it), importers, raster and render loops, unwrap and packing, texture painting,
  sheet drawing (its worker threads take the limit with them), terrain and walls. A new loop that can run long should
  call `poll()` (or `check_deadline()` where it returns a `Result`).
- **What happens when it expires.** The engine catches the unwind, puts the model back exactly as it was before the
  command (the same restore that a failed command uses) and replies with an error that says it ran out of time and that
  nothing changed (`timed_out: true`). If the whole call's limit was the one that ran out, the call stops and
  everything it did is undone (`Live::rollback_call`), with a line saying so; work from earlier calls stays.
- **What the person gets.** Nothing changes: no clock, no refusal, no rollback.
- Tests set the limits shorter with `deadline::set_limits_for_tests` rather than waiting for the real ones.

## Using SketchCraft with TextureCraft's MCP server

An agent can run both servers together: build in SketchCraft, send the group to TextureCraft, paint and bake there, and
bring the textures back. The recipe is in [texturecraft.md](texturecraft.md).

## Claude Code

This repository's `.mcp.json` points Claude Code at a local build under
`./target/release/` in the repository (start Claude Code from the repository's top folder; it runs that binary
when you trust the project, so only trust a clone whose binary you built). In another
project, add:

```json
{
  "mcpServers": {
    "sketchcraft": {
      "command": "/path/to/sketchcraft",
      "args": ["mcp", "--doc", "/Users/you/Documents/SketchCraft/live.sketchcraft"]
    }
  }
}
```

The commands an agent can send are the same as for scripts: see
[Scripting](scripting.md). A step-by-step setup and four things to ask for (a railing,
stairs, furnishing a room, a permit set): [Bring your own AI](ai-recipes.md).
