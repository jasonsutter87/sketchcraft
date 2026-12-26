# Procedural pine foliage experiment

Generate a three-metre tree with seed 8, open the resulting model in this build, and choose the Pine scene. Change the second number to vary the foliage without moving the branches.

```sh
node examples/procedural_pine.mjs 3 8 > pine.sketchcraft
```

The trunk and main branches are regular component geometry. The generator sweeps tapered, ridged rings along splines. An optional third argument supplies a bark JPEG, for example `node examples/procedural_pine.mjs 3 8 bark.jpg > pine.sketchcraft`. Each top-level placement can carry the string attribute `pine_crowns_v1`. Its JSON value stores one unsigned 32-bit seed and up to twelve pads. Each pad is a branch tip and radius in local metres, transformed along with the placement. For example, a single crown on placement 2 can be set with this engine command.

```json
{"cmd":"set_attrs","id":2,"attrs":{"pine_crowns_v1":"{\"seed\":8,\"pads\":[[0,0,0.9,0.25]]}"}}
```

The editor creates 70 temporary triangles per pad, pickable as part of the placement. They never enter the model's editable faces, edges, inference or expanded geometry count. In the native path tracer the camera and output dimensions determine the level of detail before BVH construction. A conservative view cone retains simplified silhouettes for shadows and reflections. CPU and GPU consume the same triangles. Changing the camera can change level abruptly.

| Estimated pad diameter on screen | Triangles per pad |
| --- | ---: |
| Outside the cone or up to 24 px | 70 |
| Over 24 px | 1,288 |
| Over 86 px | 4,228 |
| Over 260 px | 15,008 |

## Understory and maple clusters

The same pass accepts a single local-space recipe on an ordinary component instance. Try these commands and render the named view in each file.

```sh
node examples/procedural_garden.mjs shrub 42 > shrub.sketchcraft
node examples/procedural_garden.mjs maple 42 > maple.sketchcraft
node examples/procedural_garden.mjs rock 42 > rock.sketchcraft
node examples/procedural_garden.mjs moss 42 > moss.sketchcraft
```

The `garden_v1` attribute is a JSON string such as `{"kind":"maple","seed":42}`. Place the origin at the base of a shrub, stone or moss cushion, or the attachment of one maple twig cluster. A unit radius is roughly one metre. Scale the placement to fit, including compressing Z for ground cover. The maple generator makes a cluster of leaves, so the tree still needs a trunk and supporting branches. Rock includes patches of moss. Both surfaces sprout short geometry at detailed levels. The viewport and indirect-only silhouettes use the cheapest representation.

Each sample has a small editable anchor. The transient surface is selectable with its placement but does not extend the editable bounds used by modeling tools. A pine recipe takes precedence when both attributes are present.

## Limits

Each garden placement consumes one pad slot. The first 2,048 visible pads in placement order qualify. Among these, larger projections take priority for 520,000 detailed triangles per render. Up to a quarter of that budget is reserved for the first detailed level in descending screen size before allocating higher levels. Remaining pads fall back to a cheaper level. The extra cost is bounded by that budget plus 70 triangles per eligible pad. Malformed, oversized (over 2,048 bytes) and nonpositive-radius recipes are ignored. Use the example generator or engine commands for now. There is no new editor panel.

This proof of concept targets ordinary top-level component placements. Nested and face-me placements, older builds, geometry exporters and Blender only see the modeled branches or anchors. Keep an original copy when converting an existing project.
