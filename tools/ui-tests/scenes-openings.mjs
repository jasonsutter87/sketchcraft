#!/usr/bin/env node
// Two bug reports from 0.3.17, kept as a story:
//   #600  a scene keeps its own view memory: what was hidden and which tags were on. Saved from the Scenes panel, then
//         picked from the scene tabs, each brings its own back. (Scenes imported from SketchUp: core/tests/skp_vff_tags_paint.rs.)
//   #608  a window or door the `opening` command cut into a wall drawn by hand takes its hole with it: moved, the old hole
//         fills and a new one opens; deleted, the hole fills; a copy cuts its own; one Undo each.
//   node tools/ui-tests/run.mjs scenes-openings
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8093 SKETCHCRAFT_DOC=/tmp/x.sketchcraft SHOT_DIR=/tmp/shots node tools/ui-tests/scenes-openings.mjs
import fs from 'node:fs';
import { feel } from './feel-lib.mjs';

const { p, X, scene, until, fresh, camera, story, check, wait, done } = await feel();
const SHOTS = process.env.SHOT_DIR;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
/** a screenshot once the view has drawn what the last step changed */
const shot = async (name) => SHOTS && (await wait(900), p.screenshot({ path: `${SHOTS}/${name}.png` }));
const hiddenOf = async (...ids) => (await scene()).groups.filter((g) => ids.includes(g.id)).map((g) => !!g.hidden);

await story('#600: picking a scene brings back what it hid, its tags and its style', async () => {
  let a;
  let b;
  await fresh(async () => {
    const box = async (name, at) => {
      const g = (await X({ cmd: 'begin_group', name })).group;
      const f = (await X({ cmd: 'rect', from: [at, 0, 0], to: [at + 1, 1, 0] })).face;
      await X({ cmd: 'pushpull', face: f, distance: 1 });
      await X({ cmd: 'end_group' });
      return g;
    };
    a = await box('Garage', 0);
    b = await box('Roof piece', 2);
    await X({ cmd: 'tag', ids: [b], tag: 'Roof' });
  });
  await camera([4, -6, 4], [1.5, 0.5, 0.5]);
  const xray = p.locator('.view-toggles button', { hasText: /^X-ray$/ });
  const toggleXray = () => xray.evaluate((e) => e.click());
  const xrayOn = async () => ((await xray.getAttribute('class')) ?? '').includes('on');
  const saveScene = async (name) => {
    // Window > Views and scenes: name it and press Enter
    const input = p.locator('.wide-input');
    if (!(await input.count())) {
      await p.locator('[role=menubar] > .menubar-item > button[data-menu="window"]').click();
      await p.getByRole('menuitem', { name: /Views and scenes/ }).click();
    }
    await input.waitFor();
    await input.fill(name);
    await input.press('Enter');
    await p.locator('.su-scene', { hasText: name }).waitFor();
  };
  const pickScene = async (name) => {
    await p.locator('.su-scene', { hasText: name }).click();
    await wait(1500);
  };
  // "Garage hidden": the garage hidden, in X-Ray. "Roof off": the Roof tag off. "Everything": all shown, solid.
  await X({ cmd: 'hide', ids: [a] });
  await toggleXray();
  await until((s) => s.groups.find((g) => g.id === a)?.hidden);
  await wait(800);
  await shot('scenes-1-garage-hidden-xray-before-save');
  await saveScene('Garage hidden');
  await X({ cmd: 'unhide', ids: [a] });
  await toggleXray();
  await X({ cmd: 'tag_visible', tag: 'Roof', visible: false });
  await until((s) => !s.groups.find((g) => g.id === a)?.hidden && s.tags.Roof === false);
  await saveScene('Roof off');
  await X({ cmd: 'tag_visible', tag: 'Roof', visible: true });
  await until((s) => s.tags.Roof === true);
  await saveScene('Everything');

  await pickScene('Garage hidden');
  const s1 = await until((s) => s.groups.find((g) => g.id === a)?.hidden === true);
  check(s1.groups.find((g) => g.id === a)?.hidden === true && s1.tags.Roof === true, 'the scene that hid the garage hides it again, with the Roof tag on');
  check(await xrayOn(), 'and puts X-Ray back, its style');
  await shot('scenes-2-picked-garage-hidden');
  await pickScene('Roof off');
  const s2 = await until((s) => s.tags.Roof === false);
  check(!s2.groups.find((g) => g.id === a)?.hidden && s2.tags.Roof === false, 'the scene that turned the Roof tag off shows the garage again and the tag off');
  check(!(await xrayOn()), 'and is solid again');
  await shot('scenes-3-picked-roof-off');
  await pickScene('Everything');
  const s3 = await until((s) => !s.groups.find((g) => g.id === a)?.hidden && s.tags.Roof === true);
  check((await hiddenOf(a, b)).join() === 'false,false' && s3.tags.Roof === true, 'the third shows everything: nothing is left hidden from the others');
  await shot('scenes-4-picked-everything');
});

await story('#608: a window takes its hole with it', async () => {
  let g;
  let front;
  let win;
  // the wall is drawn by hand in a group (not by the Wall tool), 6 m along x, 0.2 thick
  await fresh(async () => {
    g = (await X({ cmd: 'begin_group', name: 'Wall' })).group;
    const f = (await X({ cmd: 'rect', from: [0, 0, 0], to: [6, 0.2, 0] })).face;
    await X({ cmd: 'pushpull', face: f, distance: 2.7, toward: [0, 0, 1] });
    await X({ cmd: 'end_group' });
    front = (await X({ cmd: 'pick', at: [3, 0, 1.35], facing: [0, -1, 0] })).face;
    win = (await X({ cmd: 'opening', kind: 'window', host: front, at: [2, 0, 1.5], width: 1, height: 1.2, sill: 0.9 })).instance;
  });
  await camera([3, -9, 3], [3, 0, 1.3]);
  // is there wall at (x, z) on the front face?
  const wallAt = async (x, z) => (await X({ cmd: 'pick', at: [x, 0, z], facing: [0, -1, 0] })).exact;
  // (the wall is the only thing in the model: its faces are the model's; the page's own scene is left to the view)
  const wallFaces = async () => (await X({ cmd: 'info' })).faces;
  const whole = 6; // the plain box
  check(!(await wallAt(2, 1.5)), 'the window has cut its hole');
  await shot('opening-1-placed');

  const cut = await wallFaces();
  await X({ cmd: 'move', ids: [win], by: [1.5, 0, 0] });
  await wait(400);
  check(await wallAt(2, 1.5), 'moved along the wall: the old hole is filled');
  check(!(await wallAt(3.5, 1.5)), 'and a new one is cut where the window is');
  check((await wallFaces()) === cut, 'the wall has as many faces as one hole needs');
  await shot('opening-2-moved-along');
  await X({ cmd: 'undo' });
  await wait(300);
  check(!(await wallAt(2, 1.5)) && (await wallAt(3.5, 1.5)), 'one Undo puts the window and its hole back together');

  const copy = (await X({ cmd: 'duplicate', ids: [win], by: [2.5, 0, 0] })).ids[0];
  await wait(300);
  check(!(await wallAt(4.5, 1.5)) && !(await wallAt(2, 1.5)), 'a copy of the window cuts a hole of its own');
  await shot('opening-3-copied');
  await X({ cmd: 'delete', ids: [copy] });
  await wait(300);
  check((await wallAt(4.5, 1.5)) && !(await wallAt(2, 1.5)), 'deleting the copy fills only its hole');

  await X({ cmd: 'move', ids: [win], by: [0, -1, 0] });
  await wait(300);
  check((await wallAt(2, 1.5)) && (await wallFaces()) === whole, 'moved off the wall: the wall is whole again');
  await shot('opening-4-moved-off');
  await X({ cmd: 'undo' });
  await X({ cmd: 'delete', ids: [win] });
  await wait(300);
  check((await wallAt(2, 1.5)) && (await wallFaces()) === whole, 'deleted: the hole is filled and the wall is the plain box');
  await shot('opening-5-deleted');
  await X({ cmd: 'undo' });
  await wait(300);
  check(!(await wallAt(2, 1.5)), 'one Undo brings the window and its hole back');
  await shot('opening-6-undone');
});

await done();
