# AI peer for Build with friends (#685)

A headless guest of a Build with friends room. It uses the app's own group code (`app/src/group/`: wire, session, snapshot,
filter) with the browser engine (WebAssembly) behind it, so it joins by code, gets the model and every command after it,
and keeps a real copy it can read. It is a guest like any other: a command that changes the model is **asked of the host**,
which runs it through the engine's plugin checks and answers; there is no way around that here. It cannot undo, redo, open,
save, install or load a file.

## Start it

Make a room in the app (File > Build with friends...), then:

```sh
bun tools/group/peer.ts --code ABCD2345 --server ws://127.0.0.1:8787 --name Claude --color "#8A6FE8" --port 8797
```

`--server` is the same address the room's host used (`wss://` across a network; plain `ws://` for this computer only).
`--name` (default `Claude`), `--color` (default purple) and `--port` (default `8797`) are optional. It prints the port,
then `ready: phase live` when it has the model. The room's chat shows the AI as a builder with its colour; its pointer
and name tag show in the host's view.

## Control API (127.0.0.1 only)

JSON in, JSON out. A request from a web page (an `Origin` header, or any other host name) is refused.

| Call | What it does |
| --- | --- |
| `GET /state` | phase, room, my cursor, people (name, colour, host/you, cursor, selection), the last N chat lines (`?chat=N`, default 20, most 100), notices, and a model summary (`info`: counts, groups, tags, bounds) |
| `GET /model` | the full model text (what a saved file holds) |
| `POST /say {"text"}` | say a line to the room (cleaned to text, at most 300 characters; a few lines at once, then one every 1.5 s) |
| `POST /cursor {"x","y","z","label"?}` | move the pointer (metres); the label shows beside the name tag |
| `POST /cmd {"cmd":{...}}` | run an engine command: a model change goes to the host (answer: `{ok, seq, ...}` or `{ok:false, error}`), a look (`info`, `faces`, `entities`, ...) answers from the peer's own copy |
| `POST /leave` | leave the room and stop |

```sh
curl -s localhost:8797/state
curl -s -X POST localhost:8797/say    -H 'content-type: application/json' -d '{"text":"Hi, I am Claude. What shall we build?"}'
curl -s -X POST localhost:8797/cursor -H 'content-type: application/json' -d '{"x":3,"y":2,"z":0,"label":"about to draw"}'
curl -s -X POST localhost:8797/cmd    -H 'content-type: application/json' -d '{"cmd":{"cmd":"rect","from":[0,0,0],"to":[6,4,0]}}'
curl -s localhost:8797/model
```

`/cmd` waits for the host's answer (15 s at most) and for the command to be in the peer's copy too, so the next read sees it.
`seq` is the host's number for the command: where it landed in the room's order. `Content-Type: application/json` is required.

## Commands

All lengths are metres, angles degrees, colours 0..1 RGB. `Id` is a face, edge, group or instance number from an earlier
answer (`face`, `group`, `faces`, `ids`) or from `faces` / `entities`. The full list is in `core/src/commands/command.rs`.
Every example below is run through a real room by `tools/ui-tests/ai-peer.mjs`.

**Look first** (answers from the peer's copy, nothing is sent to the room)

```json
{"cmd":"info"}
{"cmd":"faces"}
{"cmd":"entities"}
```

`info` gives counts, groups, tags and `bounds`; `faces` gives each face's `id`, `area`, `center`, `normal`, `group`, `tag`.

**Draw**

```json
{"cmd":"rect","from":[0,0,0],"to":[6,4,0]}                                  // answers {"face": 9}
{"cmd":"polygon","points":[[10,0,0],[14,0,0],[14,3,0],[10,3,0]]}          // answers {"face": N}
{"cmd":"circle","center":[20,0,0],"radius":1.5,"segments":24}              // answers {"face": N}
{"cmd":"line","points":[[30,0,0],[32,0,0],[32,2,0]]}                        // answers {"edges": [...]}
```

**Shape**

```json
{"cmd":"pushpull","face":9,"distance":3}              // also written "push_pull"; up from a ground rectangle
{"cmd":"roof","face":14,"kind":"gable","pitch":30,"overhang":0.3}   // kind: gable | hip | shed; face = the top; answers {"group"}
{"cmd":"paint","ids":[9],"color":[0.8,0.2,0.2]}
```

**Move things** (`ids` are faces, groups or instances)

```json
{"cmd":"move","ids":[144],"by":[0,8,0]}
{"cmd":"rotate","ids":[144],"center":[12,9.5,0],"angle":45}                   // axis defaults to vertical
{"cmd":"scale","ids":[144],"center":[12,9.5,0],"factor":1.5}
{"cmd":"duplicate","ids":[144],"by":[8,0,0]}                                  // answers {"ids": [...]}
{"cmd":"array","ids":[144],"by":[0,6,0],"count":2}
{"cmd":"hide","ids":[144]}      {"cmd":"unhide"}
{"cmd":"delete","ids":[145]}
```

**Organise**

```json
{"cmd":"group","ids":[35],"name":"Shed"}               // answers {"group": 144}
{"cmd":"rename","id":144,"name":"Garden shed"}
{"cmd":"tag","ids":[144],"tag":"Outbuildings"}          // "tag": null takes it off
{"cmd":"make_component","ids":[9],"name":"Box"}         // answers {"component", "instance"}
```

**Build** (whole parts)

```json
{"cmd":"wall","points":[[40,0,0],[46,0,0],[46,5,0]],"thickness":0.2,"height":2.5}   // "closed": true makes a room
{"cmd":"room_rect","from":[50,0,0],"to":[56,4,0],"name":"Kitchen"}
{"cmd":"column","at":[60,0,0],"size":0.3,"height":3}
{"cmd":"stairs","at":[64,0,0],"rise":2.7,"direction":0}
```

**Annotate**

```json
{"cmd":"text","at":[0,-1,0],"text":"Front"}
{"cmd":"dimension","from":[0,0,0],"to":[6,0,0],"offset":[0,-1,0]}
```

**Refused for a guest** (the host's rules, by design): `undo`, `redo`, `new`, `open`, `save`, `install_plugin`, anything with a
file `path`, and what a plugin could not do. The answer is `{"ok":false,"error":"..."}`.

## Tests

```sh
node tools/ui-tests/ai-peer.mjs     # a real room: partyparrot on 5544, a page on 8097, the peer on 8797 (skips without them)
cd app && npx vitest run tests/peer-control.test.ts tests/group-chat.test.ts tests/group-session.test.ts
```
