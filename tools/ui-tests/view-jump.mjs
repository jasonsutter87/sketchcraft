#!/usr/bin/env node
// #559 / #601: clicking a face (inside an open group, or anywhere) must not move the camera. The model is made by commands.
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8092 node tools/ui-tests/view-jump.mjs   (a dev page with the browser engine)
import { launch, PAGE } from '../demos/lib.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed++;
};
/** how far the camera and its target moved, as a fraction of how far the eye is from the target */
const MOVE_LIMIT = 1e-6;
/** SketchUp models often sit far from the origin (a survey position): 40 km */
const FAR = Number(process.env.VIEW_JUMP_FAR ?? 40000);

const b = await launch();
const ctx = await b.newContext({ locale: 'en-US', viewport: { width: 1200, height: 800 } });
await ctx.addInitScript(() => {
  localStorage.setItem('sketchcraft.help', 'off');
  localStorage.setItem('sketchcraft.lessonsDone', '[]');
});
const p = await ctx.newPage();
p.on('dialog', (d) => d.dismiss().catch(() => {}));
await p.goto(PAGE);
await p.waitForSelector('.viewport canvas');
await p.waitForFunction(() => window.__sketchcraftRun && window.__sketchcraftView?.current, null, { timeout: 60_000 });
await wait(800);

const made = await p.evaluate(async (FAR) => {
  const run = window.__sketchcraftRun;
  await run({ cmd: 'new' });
  const ids = [];
  for (let k = 0; k < 4; k++) {
    const g = await run({ cmd: 'begin_group', name: `Room ${k}` });
    const x = FAR + k * 8;
    await run({ cmd: 'rect', from: [x, 0, 0], to: [x + 6, 5, 0] });
    await run({ cmd: 'rect', from: [x, 0, 0], to: [x + 6, 0, 3] });
    await run({ cmd: 'end_group' });
    ids.push(g.group);
  }
  await run({ cmd: 'close' });
  return ids;
}, FAR);
await wait(1500);
await p.evaluate(() => window.__sketchcraftApi.current.fit());
await wait(500);

const cam = () => p.evaluate(() => {
  const T = window.__sketchcraftView.current;
  return { eye: T.camera.position.toArray(), target: T.controls.target.toArray(), near: T.camera.near, far: T.camera.far };
});
const moved = (a, c) => Math.max(...a.eye.map((v, i) => Math.abs(v - c.eye[i])), ...a.target.map((v, i) => Math.abs(v - c.target[i])), Math.abs(a.near - c.near), Math.abs(a.far - c.far) / Math.max(a.far, 1));
/** the screen point of a world point */
const screen = (pt) => p.evaluate((pt) => {
  const T = window.__sketchcraftView.current;
  const r = T.renderer.domElement.getBoundingClientRect();
  const v = T.camera.position.clone().set(pt[0], pt[1], pt[2]).project(T.camera);
  return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
}, pt);

for (const open of [false, true]) {
  if (open) await p.evaluate(async (g) => window.__sketchcraftRun({ cmd: 'edit', id: g }), made[1]);
  await wait(600);
  const before = await cam();
  const at = await screen([FAR + 8 + 3, 2.5, 0]);
  await p.mouse.move(at.x, at.y);
  await wait(200);
  await p.mouse.click(at.x, at.y);
  await wait(1500);
  const after = await cam();
  check(moved(before, after) < MOVE_LIMIT, `clicking a face ${open ? 'inside an open group' : 'with nothing open'} leaves the camera as it was (moved ${moved(before, after).toExponential(2)})`);
  if (moved(before, after) >= MOVE_LIMIT) console.log(JSON.stringify({ before, after }));
}

// a change made inside the open group (what a click with a drawing tool or Push/Pull ends in), seen by the page
{
  await p.evaluate(async (g) => window.__sketchcraftRun({ cmd: 'edit', id: g }), made[2]);
  await wait(600);
  const before = await cam();
  await p.evaluate(async (far) => window.__sketchcraftRun({ cmd: 'rect', from: [far + 17, 1, 0], to: [far + 18, 2, 0] }), FAR);
  await wait(1500);
  const after = await cam();
  check(moved(before, after) < MOVE_LIMIT, `a change inside an open group leaves the camera as it was (moved ${moved(before, after).toExponential(2)})`);
  if (moved(before, after) >= MOVE_LIMIT) console.log(JSON.stringify({ before, after }));
}
await b.close();
process.exit(failed ? 1 : 0);
