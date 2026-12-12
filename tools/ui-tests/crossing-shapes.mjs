#!/usr/bin/env node
// User story (#421): "I traced an outline, then drew a circle (an eye) that pokes out past it. The faces should split
// where their edges cross, so the circle is not a hollow ring under the body." Three faces: outline only, overlap, circle only.
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8091 SKETCHCRAFT_DOC=/tmp/x.sketchcraft node tools/ui-tests/crossing-shapes.mjs
// SHOTS=<dir> also saves screenshots.
import { feel } from './feel-lib.mjs';

const { p, X, until, plan, click, key, fresh, story, check, wait, done } = await feel();
const SHOTS = process.env.SHOTS;
const shot = (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
const BODY_SIDES = 24;
const BODY_RADIUS = 4;
const BODY_LUMP = 0.4;
const LUMPS = 3;
const EYE = { x: 3.8, r: 1.5 };
const OVERLAP_X = 3.3; // inside the circle and inside the outline
const outline = Array.from({ length: BODY_SIDES }, (_, i) => {
  const a = (2 * Math.PI * i) / BODY_SIDES;
  const r = BODY_RADIUS + BODY_LUMP * Math.sin(LUMPS * a);
  return [r * Math.cos(a), r * Math.sin(a), 0];
});

await story('a circle drawn across an outline splits both into three faces', async () => {
  await fresh(() => X({ cmd: 'polygon', points: outline }));
  await plan(0, 0);
  await wait(400);
  await key('Escape');
  await key('c');
  await click([EYE.x, 0, 0]);
  await click([EYE.x + EYE.r, 0, 0]);
  const s = await until((sc) => sc.faces.length >= 3, 3000);
  await shot('circle-across-outline');
  check(s.faces.length === 3, `outline only, overlap and circle only: 3 faces (${s.faces.length})`);
  check(s.faces.every((f) => !(f.holes ?? []).length), 'no face is a ring around another');
  await key('Escape');
  await p.keyboard.press('ControlOrMeta+z');
  const back = await until((sc) => sc.faces.length === 1, 3000);
  await shot('after-undo');
  check(back.faces.length === 1, `one undo takes the circle back (${back.faces.length} face)`);
});

await story('clicking where the circle and the outline overlap takes just that piece', async () => {
  await fresh(() => X({ cmd: 'polygon', points: outline }));
  await X({ cmd: 'circle', center: [EYE.x, 0, 0], radius: EYE.r, segments: 48 });
  await plan(0, 0);
  await wait(500);
  await key('Escape');
  await key(' ');
  await click([OVERLAP_X, 0, 0]);
  await wait(400);
  await shot('overlap-selected');
  const sel = await p.evaluate(() => window.__sketchcraftLive.current.sel);
  const s = await until((sc) => sc.faces.length >= 3, 3000);
  const picked = s.faces.find((f) => f.id === sel.faces[0]);
  const reach = Math.max(...picked.outer.map((q) => q[0]));
  check(picked && reach < EYE.x + EYE.r - 0.3 && Math.min(...picked.outer.map((q) => q[0])) > EYE.x - EYE.r - 0.05, `the click took the overlap alone, reaching to x = ${reach.toFixed(2)} (the outline's edge), not the whole circle or body`);
});

await done();
