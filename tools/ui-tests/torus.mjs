#!/usr/bin/env node
// #358: the Ring / Torus tool. Click the center, set the ring's radius, set the tube's: a closed ring in a group. The
// measurements box takes the radii ("0.6, 0.12"), the pieces ("48s") and a sweep ("270°"), and a partial ring is closed
// with end caps. Set TORUS_SHOTS to a folder to save pictures of the results.
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8091 TORUS_SHOTS=/tmp/torus node tools/ui-tests/torus.mjs
import fs from 'node:fs';
import path from 'node:path';
import { feel } from './feel-lib.mjs';

const { p, X, scene, camera, move, click, key, type, fresh, story, check, until, near, wait, done } = await feel();
const SHOTS = process.env.TORUS_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const shot = async (name) => SHOTS && (await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }));

const chooseTorus = async () => {
  await key('Escape');
  await p.locator('[role=menubar] > .menubar-item > button[data-menu="draw"]').click();
  await p.getByRole('menuitem', { name: /Ring \/ Torus/ }).click();
  await wait(200);
};
const bounds = (s) => {
  const pts = s.faces.flatMap((f) => f.outer);
  const ext = (i) => [Math.min(...pts.map((v) => v[i])), Math.max(...pts.map((v) => v[i]))];
  return { x: ext(0), y: ext(1), z: ext(2) };
};
/** an empty model: the page is loaded again (the browser engine starts empty), so no earlier ring is still drawn */
const blank = async () => {
  // the page asks before it is left; leaving is what is wanted here
  p.removeAllListeners('dialog');
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.reload();
  await p.waitForSelector('.viewport canvas');
  await wait(900);
  await fresh();
};
const lookAt = async (c) => (await camera([c[0] + 3.2, c[1] - 4, c[2] + 3], c), await wait(300));

await story('three clicks make a closed ring in a group', async () => {
  await fresh();
  await chooseTorus();
  await click([0, 0, 0]);
  await move([1, 0, 0]);
  const label = await p.locator('.measure').first().textContent();
  check(/radius/i.test(label ?? ''), `the box names the radius while it is set (${(label ?? '').trim()})`);
  await shot('1-ring-radius');
  await click([1, 0, 0]);
  await move([1.25, 0, 0]);
  check(/tube/i.test((await p.locator('.measure').first().textContent()) ?? ''), 'then the tube radius');
  await shot('2-tube-radius');
  await click([1.25, 0, 0]);
  const s = await until((s) => s.faces.length > 100);
  const b = bounds(s);
  check(s.faces.length === 32 * 16, `a ring of 32 x 16 faces (${s.faces.length})`);
  check(near(b.x[1], 1.25, 0.02) && near(b.x[0], -1.25, 0.02) && near(b.z[1], 0.25, 0.02), `1 m ring, 0.25 m tube (x ${b.x.map((v) => v.toFixed(2))}, z ${b.z.map((v) => v.toFixed(2))})`);
  check((s.groups?.length ?? 0) >= 1, 'it is a group');
  await lookAt([0, 0, 0]);
  await key('Escape');
  await key('Space');
  await p.mouse.move(5, 500);
  await wait(300);
  await shot('3-ring');
});

await story('typing the radii makes a ring at once, and 270 degrees makes a handle with caps', async () => {
  await blank();
  await chooseTorus();
  await type('270°');
  await type('24s');
  await click([0, 0, 0]);
  await move([0.5, 0, 0]);
  await type('0.6, 0.12');
  const s = await until((s) => s.faces.length > 100);
  check(s.faces.length === 24 * 16 + 2, `a partial ring: 24 x 16 faces and two end caps (${s.faces.length})`);
  const caps = s.faces.filter((f) => f.outer.length === 16);
  check(caps.length === 2, `the two caps are whole 16-sided faces (${caps.length})`);
  await lookAt([0, 0, 0]);
  await key('Escape');
  await key('Space');
  await p.mouse.move(5, 500);
  await wait(300);
  await shot('4-partial-ring');
});

await story('typing the ring radius, then the tube radius, in two steps', async () => {
  await blank();
  await chooseTorus();
  await type('360°');
  await click([0, 0, 0]);
  await move([0.5, 0, 0]);
  await type('0.5');
  const toast = await p.locator('.toast').allTextContents();
  check(toast.some((t) => /tube radius/i.test(t)), `it asks for the tube radius (${JSON.stringify(toast)})`);
  await type('0.1');
  const s = await until((s) => s.faces.length > 100);
  check(near(bounds(s).z[1], 0.1, 0.01), 'a 0.1 m tube');
  const made = s.faces.length;
  await click([4, 0, 0]);
  await move([4.5, 0, 0]);
  await type('0.2, 0.3');
  const t = await p.locator('.toast').allTextContents();
  check(t.some((x) => /smaller than the ring/i.test(x)), `a tube thicker than the ring is refused (${JSON.stringify(t)})`);
  check((await scene()).faces.length === made, 'and nothing else was made');
});

await done();
