# Procedural pine foliage experiment

Generate a three-metre tree with seed 8, open the resulting model in this build, and choose the Pine scene. Change the second number to vary the foliage without moving the branches.

```sh
node examples/procedural_pine.mjs 3 8 > pine.sketchcraft
```

The trunk and main branches are regular component geometry. Each top-level placement can carry the string attribute `pine_crowns_v1`. Its JSON value stores one unsigned 32-bit seed and up to twelve pads. Each pad is a branch tip and radius in local metres, transformed along with the placement. For example, a single crown on placement 2 can be set with this engine command.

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

The first 2,048 visible pads in placement order qualify. Among these, larger projections take priority for 520,000 detailed triangles per render. Remaining pads fall back to a cheaper level. The extra cost is bounded by that budget plus 70 triangles per eligible pad. Malformed, oversized (over 2,048 bytes) and nonpositive-radius recipes are ignored. Use the example generator or engine commands for now. There is no new editor panel.

This proof of concept targets ordinary top-level component placements. Nested and face-me placements, older builds, geometry exporters and Blender only see the modeled branches. Keep an original copy when converting an existing project.
