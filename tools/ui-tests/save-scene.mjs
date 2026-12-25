#!/usr/bin/env node
// Saving the view as a scene, from the right-click menu, the Views panel and the Previz strip (the render window's button:
// render-night.mjs): it asks for a name, asks before saving over a scene, says "Scene saved" only when it was, and marks
// the scene's tab for a moment, scrolled into sight.
//   node tools/ui-tests/run.mjs save-scene
import { IN_PAGE_ENGINE } from '../demos/lib.mjs';
import { feel } from './feel-lib.mjs';

const { p, X, scene, until, camera, fresh, story, check, wait, done } = await feel();

const tab = (name) => p.locator('.su-scene', { hasText: name });
const marked = p.locator('.su-scene.saved');
const question = p.locator('.sheet.ask');
const toast = p.locator('.toast');
const view = async (name) => (await scene()).views.find((v) => v.name === name);
const eyeNear = (v, eye) => !!v && v.eye.every((x, i) => Math.abs(x - eye[i]) < 0.05);
const box = async () => {
  const f = (await X({ cmd: 'rect', from: [0, 0, 0], to: [2, 2, 0] })).face;
  await X({ cmd: 'pushpull', face: f, distance: 1 });
};
const openViews = async () => {
  if (await p.locator('.wide-input').count()) return;
  await p.locator('[role=menubar] > .menubar-item > button[data-menu="window"]').click();
  await p.getByRole('menuitem', { name: /Views and scenes/ }).click();
  await p.locator('.wide-input').waitFor();
};
const workspace = async (name) => {
  const t = p.locator('.ws-switch button', { hasText: name });
  if (await t.count()) await t.first().click();
  else await p.locator('select.su-ws').selectOption({ label: name });
  await wait(400);
};

await story('the right-click menu on empty space saves the view as a scene', async () => {
  await fresh(box);
  await camera([8, -8, 5], [1, 1, 0.5]);
  const c = await p.locator('.viewport canvas').first().boundingBox();
  await p.mouse.click(c.x + c.width - 60, c.y + c.height - 80, { button: 'right' });
  const items = await p.locator('.menu-scrim .menu > *').allInnerTexts();
  const at = items.findIndex((t) => /Save as scene/.test(t));
  const [cam, std] = [/^Camera$/i, /^Standard views$/i].map((re) => items.findIndex((t) => re.test(t.trim())));
  check(cam >= 0 && at > cam && at < std, 'Save as scene… is under Camera');
  await p.locator('.menu-scrim .menu button', { hasText: 'Save as scene' }).click();
  check((await question.locator('input').inputValue()) === 'Scene 1', 'it asks for a name, and offers one');
  await question.locator('input').fill('Street');
  await question.locator('input').press('Enter');
  await marked.waitFor();
  check((await marked.innerText()).trim() === 'Street', "the new scene's tab is marked");
  check((await toast.allInnerTexts()).join('|').trim() === 'Scene saved: Street', 'one message says it is saved');
  check(eyeNear(await view('Street'), [8, -8, 5]), 'it has the camera');
  check((await X({ cmd: 'show_view', name: 'Street' })).style != null, 'and the style');
  await marked.waitFor({ state: 'detached', timeout: 8000 });
  check((await tab('Street').count()) === 1, 'the mark goes after a few seconds, the tab stays');
});

await story('the Views panel asks before saving over a scene', async () => {
  await openViews();
  const input = p.locator('.wide-input');
  await camera([5, -9, 7], [1, 1, 0.5]);
  await input.fill('Street');
  await input.press('Enter');
  await question.waitFor();
  await wait(300);
  check((await question.count()) === 1, 'the Enter that saves does not also answer the question');
  check(eyeNear(await view('Street'), [8, -8, 5]), 'nothing is saved over yet');
  await question.getByRole('button', { name: 'Cancel', exact: true }).click();
  await question.waitFor({ state: 'detached' });
  check(eyeNear(await view('Street'), [8, -8, 5]) && (await input.inputValue()) === 'Street', 'Cancel leaves the scene, and the name in the box');
  await input.press('Enter');
  await question.getByRole('button', { name: 'Save', exact: true }).click();
  const s = await until((s) => eyeNear(s.views.find((v) => v.name === 'Street'), [5, -9, 7]));
  check(s.views.length === 1 && eyeNear(s.views[0], [5, -9, 7]), 'Save puts the new camera in the same scene');
  await marked.waitFor();
  check((await input.inputValue()) === '', 'and the box is empty again');
});

await story('the Previz strip saves the same way', async () => {
  await workspace('Previz');
  await p.locator('.ws-strip button', { hasText: '+ Scene' }).click();
  await question.locator('input').fill('Garden');
  await question.locator('input').press('Enter');
  await p.locator('.su-scene.saved', { hasText: 'Garden' }).waitFor();
  check((await p.locator('.ws-strip button.on', { hasText: 'Garden' }).count()) === 1, 'the strip shows it as the current scene, and its tab is marked');
});

// (the browser engine answers inside the page: there is no reply to change on the way)
if (!IN_PAGE_ENGINE)
  await story('a scene the file could not take is not called saved', async () => {
    await marked.waitFor({ state: 'detached', timeout: 8000 });
    const failing = async (route) => {
      if (!/"save_view"/.test(route.request().postData() ?? '')) return route.continue();
      const r = await route.fetch();
      await route.fulfill({ response: r, json: { ...(await r.json()), save_error: 'disk full' } });
    };
    await p.route('**/exec', failing);
    await openViews();
    await p.locator('.wide-input').fill('Lost');
    await p.locator('.wide-input').press('Enter');
    await p.locator('.toast.bad').waitFor();
    await wait(500);
    check(/disk full/.test(await toast.innerText()), 'the error stays on screen');
    check((await marked.count()) === 0, 'and no tab is marked');
    await p.unroute('**/exec', failing);
  });

await story('with more scenes than fit, the saved one is scrolled into sight, without motion where that is asked', async () => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.evaluate(() => localStorage.setItem('sketchcraft.layout', 'floating'));
  await fresh(async () => {
    await box();
    for (let i = 1; i <= 14; i++) await X({ cmd: 'save_view', name: `Long street view ${i}`, eye: [8, -8, i], target: [0, 0, 0] });
  });
  // the browser engine keeps its page (and its layout): the bar wraps there, and every tab is in sight anyway
  await p.setViewportSize({ width: 1100, height: 800 });
  await openViews();
  await p.locator('.wide-input').fill('The last one');
  await p.locator('.wide-input').press('Enter');
  await marked.waitFor();
  await wait(200);
  const r = await marked.evaluate((el) => {
    const [t, b] = [el, el.closest('.views')].map((e) => e.getBoundingClientRect());
    return { seen: t.left >= b.left - 1 && t.right <= b.right + 1 && t.top >= b.top - 1 && t.bottom <= b.bottom + 1, animation: getComputedStyle(el).animationName, ring: getComputedStyle(el).outlineStyle, stage: document.querySelector('.stage').scrollLeft };
  });
  check(r.seen, 'its tab is inside the bar');
  check(await marked.evaluate((el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth), 'the whole name fits on one line');
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/saved-tab.png' });
  check(r.stage === 0, 'the model view was not pushed aside');
  check(r.animation === 'none' && r.ring === 'solid', `reduced motion: a still ring (${r.animation}, ${r.ring})`);
});

await done();
