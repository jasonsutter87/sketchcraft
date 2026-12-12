# SketchCraft warehouse

Free models for builders, woodworkers, previs and real estate, built **by recipe** and released under
[CC0 1.0](LICENSE): use them anywhere, no credit needed. (Refs #688.)

Models are organised **category > pack > model**, after SketchUp's 3D Warehouse:

| Category | Pack | Models |
|---|---|---|
| Urban | Street | traffic cone, traffic barrier, bollard, streetlight, park bench, trash can, fire hydrant, stop sign, bus stop shelter, mailbox |
| Interior design | Bathroom | bathroom vanity (single and double), toilet, bathtub, shower stall, wall mirror, towel bar, medicine cabinet, pedestal sink, toilet paper holder, linen cabinet |
| Interior design | Living room | sofa, loveseat, armchair, coffee table, side table, TV stand, bookshelf, floor lamp, rug, ottoman |
| Interior design | Kitchen | base cabinet, sink base, upper cabinet, pantry cabinet, kitchen island, refrigerator, range, dishwasher, range hood, bar stool |
| Interior design | Office | office desk, L-shaped desk, standing desk, office chair, filing cabinet, office bookcase, conference table, whiteboard on stand, monitor, desk lamp |
| Interior design | Decor | framed picture, accent mirror, potted plant, vase, wall clock, curtains, throw pillow, centrepiece bowl, wall shelf, candle set |
| Interior design | Bedroom | bed (twin, full, queen, king), nightstand, dresser, tall chest, wardrobe, desk, desk chair, bench, floor mirror, table lamp |
| Woodworking | Shop furniture | workbench (with vise, rolling), sawhorse, rolling tool chest, pegboard tool wall, lumber rack, assembly table, outfeed table, shop stool, router table, mobile base cart |
| Woodworking | Cabinet boxes | base cabinet box, wall cabinet box, tall pantry box, drawer box, face frame, frameless (Euro) box, shelf with shelf pins, blind corner cabinet box, vanity box, sink base box |
| Woodworking | Joinery samples | mortise and tenon, through dovetail, half-blind dovetail, box joint, half-lap, bridle joint, dado, rabbet, dowel joint, pocket-hole joint (each pulled apart so the joint reads) |
| Woodworking | Jigs | crosscut sled, tapering jig, featherboard, push block (and stick), circle-cutting jig, dowelling jig, drill press table with fence, miter sled, bench hook, shooting board |
| Architecture | Doors and windows | interior door, exterior door with sidelights, sliding patio door, French doors, barn door, garage door, double-hung window, casement window, picture window, sliding window |
| Architecture | Stairs and railings | straight stair, L-shaped stair with landing, spiral stair, open-riser stair, handrail section, baluster railing, glass railing, cable railing, deck stairs, ladder |
| Landscape | Backyard | picnic table, patio table, patio chair, Adirondack chair, raised garden bed, gas grill, fence panel, garden gate, planter, garden shed, fire pit |

Every model has variants (a 2 m and a 3 m shelter, a single and a double vanity). Real-world sizes, in metres: Z is up and the
front faces -Y. Each model builds at the origin as **one top-level group** named after the model, with a sub-group per part.
Wall-mounted things (mirror, towel bar, medicine cabinet, wall toilet paper holder, upper cabinet, range hood, picture, clock, curtains, wall shelf, pegboard, lumber rack, wall cabinet box, handrail section, ladder, barn door's rail) have their back on the plane y = 0.
Doors and windows are wall-ready units: centred on x = 0 and y = 0 (the wall's thickness), standing on z = 0 (raise a window to its sill height), the front facing -Y; a door unit's size is its frame with casing, a window's is its frame with the inside stool projecting at the front. Stairs climb toward +Y from the first riser at y = 0. Joinery samples show each joint exploded: the two boards are pulled apart along the direction the joint assembles.

## What a recipe is

`packs/<category>/<pack>/<model>.recipe.mjs` exports:

- `meta`: `id` (the file name), `name`, `category`, `pack`, `tags`, `description`, `params` (each a `default` with `min` and `max`, or
  `options`) and `size(params)`, the model's width, depth and height in metres. The build checks the real bounds against it.
- `variants`: named presets, `{ default: { params: {}, requests: [...] }, double: { params: { basins: 2 }, requests: [...] } }`.
  `requests` are 2 to 3 plain-English ways to ask for it; they become training data.
- `build(params)`: returns the SketchCraft commands.

The commands use the **SketchCraft AI training format** (`tools/minimodel/lib/spec.mjs`): `begin_group`, `rect`, `pushpull`, with
`"as"` names and `"@name"` references and never raw ids. The kit (`kit/`) writes them:

- `kit/palette.mjs`: every material, in one place. Paint by name (`"oak"`, `"chrome"`, `"safetyOrange"`).
- `kit/shapes.mjs`: `box`, `cyl` (any axis), `frustum` (cones), `extrude` (any outline), `prism` (a side or front outline pushed across), `plan` (a plan outline stood up, optionally tapered), `relief` (a board with pockets, grooves and notches cut from one face), `turned` (parts rotated together), `beam` (a slanted board, in side or front view),
  `slats` (n boards stepped along a vector: shelves, pickets), `legs`, `table`, `cushion`, `panel`, `door` (slab and handle), `drawers`
  (fronts with bar pulls, in rows and columns), `counter` (a slab with sunk basins), `signPlate`, `postSign`, `group`.
- `kit/fixtures.mjs`: shared assemblies: `faucet`, `cabinet` (carcass, toe kick and a front of door and drawer rows), `baseCabinet` (with its
  stone counter), `chest` (a case piece on legs or a kick), `sofa` (sofa, loveseat and armchair), `lamp`, `fencePanel`, `pullBar`, `swivelChair` (the five-star office chair), `legFrame` (legs, aprons and lower rails for a bench or table), `caseBox` (a plywood cabinet carcass as cut parts, with toe kick or feet, shelves, shelf pins and a plumbing cut-out), `casters`, `dogHoles` (a row of bench-top holes), `leafRing` (leaves fanned round a point: plants) and `orb` (a rough ball).
- `kit/openings.mjs`: doors and windows: `rectFrame` (a frame of four members), `muntins` (a grid of bars), `sash` (frame, glass and bars), `doorFrame` (jambs and casing round an opening), `panelLeaf`, `lockset`, `hinges` and `windowFrame` (with its stool), with the `JAMB`, `CASING` and `WINDOW` sizes.
- `kit/stairs.mjs`: `stairFlight` (notched stringers, treads, risers, open or decked), `stairGuard` (newels, handrail on the pitch line, balusters), `stringerOutline`, `flightSize` and `pitchLine`.
- `kit/joinery.mjs`: `cornerJoint` (box, through dovetail and half-blind dovetail pulled apart) and the stock every joint sample is cut from.
- `kit/dimensions.mjs`: real-world sizes the packs share (counter 91 cm, wall cabinets at 1.37 m, seat 43 cm, mattress sizes, desk 75 cm, 3/4 in cabinet panels, box heights, workbench 91 cm, 1x and 2x stock, door and window sizes, stair rise and run, guard and handrail heights).
- `kit/model.mjs`: `assemble(meta, params, (kit, params) => [...parts])` wraps the parts in the one top-level group and checks
  the params against their ranges.

A small recipe:

```js
import { assemble } from "../../../kit/model.mjs";

export const meta = {
  id: "wall-shelf", name: "Wall shelf", category: "Interior design", pack: "Decor",
  tags: ["shelf", "wall", "decor"], description: "A floating wall shelf, 80 x 20 cm.",
  params: { width: { default: 0.8, min: 0.3, max: 2, unit: "m" } },
  size: (p) => [p.width, 0.2, 0.04],
};
export const variants = {
  default: { params: {}, requests: ["a wall shelf", "a floating shelf 80 cm wide"] },
  long: { params: { width: 1.4 }, requests: ["a long wall shelf, 1.4 m", "a 140 cm floating shelf"] },
};
export const build = (input) => assemble(meta, input, (k, { width }) => [
  k.box("Board", { at: [0, -0.1, 1.5], size: [width, 0.2, 0.04], mat: "oak" }),
]);
```

Add the file, then run the build. It fails with the reason if a check does not pass. Use real dimensions (a cone is 70 cm, a toilet
seat 40 to 43 cm, a vanity 85 cm) and name constants instead of repeating numbers.

## Build

You need the engine as WebAssembly (`sketchcraft_web.wasm`, built from `web/`, see `docs/` for the `/try` page) and Node 22:

```sh
MINIMODEL_WASM=/path/to/sketchcraft_web.wasm node --experimental-strip-types warehouse/build.mjs
```

Options: `--out <folder>` (default `warehouse/dist`), `--only <id,id>`, `--check` (verify and write nothing), `--no-thumbnails`.

For every recipe and variant the build runs the commands on a fresh engine and **verifies** that the run is ok, there is exactly one
top-level group named after the model, no group is left open, every face is inside it, the bounds match `meta.size` (1 cm or 1 %),
nothing is below z = 0, there are at most 4000 faces, and every command fits the training table. Then it writes to `dist/`:

- `<category>/<pack>/<model>[--variant].sketchcraft`: the model, exactly the text the app saves (Open it, or insert it).
- `<model>[--variant].png`: a thumbnail, a path-traced render by the engine itself (480 x 360).
- `<model>[--variant].view.json`: the same model for the online viewer (File > Export > Web page > Model file only), so a page can
  show it in 3D with `/view/#src=<its https address>` (#688). Listed as `view` beside `model` and `thumbnail` in `index.json`.
- `<model>.steps.jsonl`: `{request, state, commands}` lines for SketchCraft AI training (#685).
- `index.json`: categories > packs > models > variants, with sizes in metres, file names, bytes and SHA-256 of each file.

`dist/` is generated and git-ignored, like the plugin library (`tools/plugins/build-library.mjs`); the site publishes it.
The build reads only the recipes in this folder and the engine file you name. It does no network access.

## Test

```sh
cd app && npx vitest run tests/warehouse.test.ts                                      # every recipe: well formed, fits the command table
cd app && MINIMODEL_WASM=/path/to/sketchcraft_web.wasm npx vitest run tests/warehouse.test.ts   # and every variant on the engine
```

CI runs the first (it has no engine build in the unit-test job). `build.mjs --check` is the engine run on its own.
