# Landscapes and plants in a model

A `.sketchcraft` file can have a landscape round the building, and plants that grow from a small recipe. Neither is stored
as geometry, so a program that only reads faces sees a pine as a bare trunk, and no landscape.

Programs that use SketchCraft's engine have `sketchcraft::scenery`: `landscape`, `plants` and `unread_plants` give both,
already checked against the limits below. Draw your own version from the kind, seed and place, or ask each for the triangles
SketchCraft draws. The rest of this page is for programs that read the file themselves.

## The landscape

`environment` in the model is `"coast"`, `"countryside"` or `"mountains"`. Any other value is a setting made of ordinary
geometry, or one from a newer version.

It is laid out round the building: centred on its footprint, just under its lowest point, and sized by the longer side of the
footprint (1 m at least). **Leave the plants out of that**, with the trunks and anchors they grow on. A rock usually reaches
a little below the ground, and would lower the land and leave the building in the air.

## The plants

A plant is a string attribute on a placed component at the top level of the model. The string is JSON.

| Attribute | Value |
| --- | --- |
| `pine_crowns_v1` | `{"seed": 8, "pads": [[x, y, z, radius], ...]}`: 1 to 12 boughs, in the component's own metres. The component is the trunk. |
| `garden_v1` | `{"seed": 42, "kind": "shrub"}`. The kind is `shrub`, `maple` (a cluster of leaves), `rock` or `moss`. It grows at the component's origin, about 1 m in radius, turned and scaled with it. |

- `seed` is a whole number from 0 to 4,294,967,295. The same seed gives the same plant. Bough number *i* of a pine uses
  `seed + i × 2654435761`, wrapped to 32 bits.
- With both attributes, the pine is the one drawn.
- Hidden placements have no plant, nor do ones that turn to face the camera, or ones inside another component.
- **Limits:** 2,048 bytes for a recipe, numbers up to 1,000 in a bough, a radius above 0, and 2,048 plants and boughs in a
  model. Check them before you grow anything: a file can come from anywhere.
- Say so when a recipe can't be drawn, instead of leaving the plant out.

What a name means doesn't change once it is in a release. A new form of a recipe gets a new name (`garden_v2`), and files
with the old one still open.
