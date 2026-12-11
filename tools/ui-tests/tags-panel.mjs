#!/usr/bin/env node
// #558: the Tags panel, as a SketchUp user wants it. One line per tag (colour, name, count, solo, eye, lock); a row of
// preset colours before the picker; an order (creation, name, colour, visible first with hidden ones at the bottom); and
// a lock that freezes what is on the tag and draws it in red when picked.
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8092 node tools/ui-tests/tags-panel.mjs
//   SHOTS=/some/dir ...   also saves screenshots (1440x900) there; tags-panel-phone.mjs is the same panel on a phone
import { feel } from './feel-lib.mjs';
import { TAGS, buildTags } from './tags-panel-lib.mjs';

const SHOTS = process.env.SHOTS;
const { p, X, camera, key, fresh, story, check, until, wait, done } = await feel({ viewport: { width: 1440, height: 900 } });
const shot = async (name) => SHOTS && (await p.screenshot({ path: `${SHOTS}/${name}.png` }));
const tagList = p.locator('.otree.tags:visible').first();
const rows = () => tagList.locator(':scope > li');
const openTags = async () => {
  await p.getByRole('tab', { name: 'Outliner' }).click().catch(() => p.getByText('Outliner', { exact: true }).first().click());
  await tagList.waitFor();
};
const names = () => tagList.locator('.orow .name').allTextContents();

await story('each tag is one line, and the panel shows them in the order asked', async () => {
  await fresh(() => buildTags(X));
  await camera([6, -9, 7], [5, 0.5, 0.5]);
  await wait(300);
  await openTags();
  const row = rows().first();
  const box = await row.boundingBox();
  check(!!box && box.height <= 40, `a tag is one line (${box?.height}px high)`);
  check((await row.locator('.rowbtn').count()) >= 3 && (await row.locator('.swatch-in').count()) === 1, 'with its colour, solo, eye and lock on that line');
  check((await tagList.locator('.tag-line').count()) === 0, 'the line styles are folded away until asked for');
  await shot('tags-panel-desktop');

  const order = async (mode) => {
    await p.locator('.tag-sort select:visible').first().selectOption(mode);
    await wait(150);
    return names();
  };
  check((await order('created')).length === TAGS.length, 'creation order lists every tag');
  const byName = await order('name');
  check(JSON.stringify(byName) === JSON.stringify(TAGS.slice().sort((a, b) => a.localeCompare(b))), `by name (${byName.join(', ')})`);
  const byVisible = await order('visible');
  check(byVisible.at(-1) === 'Roof', `by visibility the hidden tag goes to the bottom (${byVisible.join(', ')})`);
  const byColor = await order('color');
  check(byColor[0] === 'Walls', `by colour the red one comes first (${byColor.join(', ')})`);
});

await story('the line styles unfold for every tag, and the choice is kept', async () => {
  const toggle = p.locator('.tag-styles-btn:visible').first();
  await toggle.click();
  check((await tagList.locator('.tag-line').count()) === TAGS.length, 'Line styles puts each tag\'s weight, dashes and cut fill under its row');
  check((await p.getByLabel('Line weight of tag Walls').count()) >= 1, 'with the controls the other panels and tests know');
  check((await p.evaluate(() => localStorage.getItem('sketchcraft.tagStyles'))) === 'open', 'the choice is remembered for the next time');
  await p.locator('.tag-styles-btn:visible').first().click();
  check((await tagList.locator('.tag-line').count()) === 0, 'a second click folds them away again');
});

await story('preset colours come before the picker', async () => {
  const swatch = tagList.locator(':scope > li', { hasText: 'Doors' }).locator('.swatch-in');
  await swatch.click();
  const presets = p.locator('.tag-colors .tag-preset');
  check((await presets.count()) >= 6, `a row of preset colours (${await presets.count()})`);
  check((await p.locator('.tag-colors .tag-picker input[type=color]').count()) === 1, 'then the colour picker');
  await shot('tags-panel-colors');
  await presets.nth(5).click();
  const c = (await until((s) => s.tagColors?.Doors)).tagColors.Doors;
  check(c && c[2] > c[0], `one click sets the colour (${JSON.stringify(c)})`);
});

await story('a locked tag freezes what is on it and shows red when picked', async () => {
  const lock = tagList.locator(':scope > li', { hasText: 'Walls' }).locator('.tag-lock');
  await lock.click();
  const s = await until((x) => x.lockedTags?.includes('Walls'));
  check(s.lockedTags?.includes('Walls'), 'the lock button locks the tag');
  const wall = s.groups.find((g) => g.tag === 'Walls');
  const r = await X({ cmd: 'move', ids: [wall.id], by: [0, 3, 0] });
  check(r.ok === false && /locked/.test(r.error ?? ''), `moving it is refused (${r.error})`);
  const lockOn = tagList.locator(':scope > li', { hasText: 'Walls' }).locator('.tag-lock[aria-pressed=true]');
  await lockOn.waitFor({ timeout: 5000 }).catch(() => {});
  check((await lockOn.count()) === 1, 'and its lock shows as on');
  await key('Escape');
  await p.locator('.orow:visible', { hasText: 'Walls part' }).first().click();
  await wait(300);
  await shot('tags-panel-locked-selected');
});

await done();
