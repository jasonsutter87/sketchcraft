#!/usr/bin/env node
// User story (#596, #598): "I drew a box and want to pull one corner; and hovering a face must not look like I
// selected it." Move with nothing selected takes only the corner under the cursor; Select's hover is an outline.
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8091 SKETCHCRAFT_DOC=/tmp/x.sketchcraft node tools/ui-tests/move-corner-hover.mjs
// SHOTS=<dir> also saves screenshots.
import { feel } from './feel-lib.mjs';

const { p, X, scene, until, camera, px, move, click, key, fresh, story, check, wait, done } = await feel();
const SHOTS = process.env.SHOTS;
const shot = (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
// off-grid sizes, like a box drawn with the mouse: its corners are not round numbers (#596)
const BOX = { w: 3.9876543, d: 2.8765432, h: 2.6123457 };
const LIFT = 1.2;
const TOL = 0.02;
const buildBox = async () => {
  const r = await X({ cmd: 'rect', from: [0, 0, 0], to: [BOX.w, BOX.d, 0] });
  await X({ cmd: 'pushpull', face: r.face, distance: BOX.h });
};
const corners = (s) => s.faces.flatMap((f) => f.outer);
const has = (s, pt) => corners(s).some((v) => v.every((c, i) => Math.abs(c - pt[i]) < TOL));

await story('Move with nothing selected takes only the corner under the cursor', async () => {
  await fresh(buildBox);
  await camera([9, -8, 7], [2, 1.5, 1.3]);
  await wait(400);
  await key('Escape');
  await key('m');
  const corner = [BOX.w, 0, BOX.h]; // the top corner nearest the camera
  await shot('move-before');
  await move(corner, 6);
  await p.mouse.down();
  await p.mouse.up();
  await wait(200);
  const [x1, y1] = await px([BOX.w, 0, BOX.h + LIFT]);
  await p.mouse.move(x1, y1, { steps: 8 });
  await wait(200);
  await shot('move-during');
  await p.mouse.click(x1, y1);
  const s = await until((sc) => !has(sc, corner));
  await shot('move-after');
  check(!has(s, corner), 'the grabbed corner left its place');
  check(corners(s).some((v) => Math.abs(v[2] - (BOX.h + LIFT)) < 0.35 && v[0] > BOX.w - 0.4 && v[1] < 0.4), 'it went up, towards where it was dragged');
  for (const c of [[0, 0, BOX.h], [0, BOX.d, BOX.h], [BOX.w, BOX.d, BOX.h]]) check(has(s, c), `the corner at ${c.map((n) => n.toFixed(2))} stayed put`);
  for (const c of [[0, 0, 0], [BOX.w, 0, 0], [BOX.w, BOX.d, 0], [0, BOX.d, 0]]) check(has(s, c), `the bottom corner at ${c.map((n) => n.toFixed(2))} stayed put`);
});

await story('hover over a face is an outline, not a selection', async () => {
  await fresh(buildBox);
  await camera([9, -8, 7], [2, 1.5, 1.3]);
  await wait(400);
  await key('Escape');
  await key(' ');
  const top = [BOX.w / 2, BOX.d / 2, BOX.h];
  await move(top, 6);
  await wait(500);
  await shot('hover-face');
  const live = () => p.evaluate(() => window.__sketchcraftLive.current.sel);
  const empty = (sel) => !sel || (Array.isArray(sel) ? sel.length === 0 : Object.values(sel).every((v) => !v || v.length === 0 || v.size === 0));
  check(empty(await live()), 'hovering a face selects nothing');
  await click(top);
  await wait(500);
  await shot('selected-face');
  check(!empty(await live()), 'a click selects it');
});

await done();
