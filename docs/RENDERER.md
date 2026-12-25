# Photoreal renderer (built in)

A path tracer in `core/`, no Blender or plugins: works in the app, headless
and over MCP.

## R1: core path tracer (done)
- Triangles from the model (components and textures included), a BVH (SAH, binned)
- Physically based materials: diffuse, rough / smooth specular (GGX), metal, glass, emission
- Sun (soft, with angular size) + sky dome; next-event estimation toward the sun
- Unidirectional path tracing, Russian roulette, ~6 bounces
- Multithreaded tiles; progressive (samples accumulate)

## R2: clean images fast (done)
- Albedo + normal buffers; a learned denoiser guided by them: the small U-Net of Intel Open Image Denoise (Apache 2.0 weights), run by `core/src/denoise/`
- On the graphics card where there is one (Metal, DirectX 12 or Vulkan through wgpu; `core/src/pt/gpu.rs` and `gpu.wgsl`):
  the same tracer, used only after the card has drawn a small scene the way the processor does. `SKETCHCRAFT_GPU=0` turns
  it off. A change to `Scene::trace` goes into `gpu.wgsl` too; a test compares the two on a machine with a card
- Filmic (ACES) tone mapping, exposure

## R3: in the app (render window done; progressive + batch next)
- Photoreal render window that refines while you watch; Preview / Final
- Sun from the model's location + time of day; render saved views in a batch

## R4: materials
- Roughness, metalness, glass, glow per material; textures
- Smart defaults: names with glass / window are glass, metal / steel / chrome are metal

## R5: quality
- Depth of field, portals for interiors, bloom, white balance

## Lamps in the native renderer

In Materials, open **Lamp · lm / K**, choose a named material and apply a flux
and colour temperature. The defaults are 800 lm and 2700 K. Use 0 lm to turn
the lamp off. Restore removes the override and brings back the previous finish.
The same settings work in scripts, for example on a material called Bulb.

```json
{"cmd":"material","name":"Bulb","lamp":{"lumens":800,"kelvin":2700}}
```

Paint the outside of a bulb or the front of a diffuser. The material emits
uniformly from its front faces, overriding texture, tint and glass during the
native render. All visible instances painted with the same material share
one total flux. Give independent fixtures distinct material names. Changing
the visible area redistributes the flux. A section cut simply removes light
from the cut-away portion. Opaque shades and grilles cast shadows.

The native CPU and GPU tracers use a Lambertian source with luminance
`lumens / (π × area in m²)` in cd/m². The blackbody approximation covers
2000–10000 K and preserves luminance. The allowed flux is 0–1,000,000 lm.
One scene-linear luminance unit represents 32 cd/m² before exposure. Each
extra stop doubles the exposure multiplier. The existing relative sun, sky
and HDRI settings, sample clipping and tone mapping limit absolute accuracy.
Use this for visual comparisons, not as a calibrated lux meter.

Live shows a glow cue. Blender and interchange formats retain the underlying
material. Existing models keep their relative emission. A new explicit
`emission` value switches back to that mode. To restore the saved finish
without specifying a new value, use the following command.

```json
{"cmd":"material","name":"Bulb","clear_lamp":true}
```
