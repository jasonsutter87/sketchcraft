#!/usr/bin/env node
// Two tester reports from 0.3.17, kept as a story:
//   #602  the Tag value in the selection panel is the picker: choosing a tag applies it at once as one Undo step, "New tag…"
//         takes a typed name and makes the tag, and there is no Set button.
//   #599  the View menu has no Settings, Themes or Language of its own: they live in Window > Settings (one home each).
//   node tools/ui-tests/run.mjs tag-picker-view-menu
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8091 SKETCHCRAFT_DOC=/tmp/x.sketchcraft SHOT_DIR=/tmp/shots node tools/ui-tests/tag-picker-view-menu.mjs
import fs from 'node:fs';
import { feel } from './feel-lib.mjs';

const { p, X, scene, until, fresh, story, check, wait, done } = await feel();
const SHOTS = process.env.SHOT_DIR;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const shot = async (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
const tagsOf = async (...ids) => (await scene()).groups.filter((g) => ids.includes(g.id)).map((g) => g.tag ?? '');
const pick = (...ids) => p.evaluate((g) => window.__sketchcraftLive.current.setSel({ faces: [], edges: [], groups: g, instances: [] }), ids);
/** the Tag field follows the model on the next frame: wait for it to read `value` instead of reading it at once */
const fieldReads = (value) => p.waitForFunction((v) => document.querySelector('[data-testid="cb-tag"]')?.value === v, value, { timeout: 3000 }).then(() => true, () => false);
const menu = (id) => p.locator(`[role=menubar] > .menubar-item > button[data-menu="${id}"]`);

await story('#602: the Tag value is the picker', async () => {
  let g1;
  let g2;
  await fresh(async () => {
    const box = async (name, at) => {
      const g = (await X({ cmd: 'begin_group', name })).group;
      const f = (await X({ cmd: 'rect', from: [at, 0, 0], to: [at + 1, 1, 0] })).face;
      await X({ cmd: 'pushpull', face: f, distance: 1 });
      await X({ cmd: 'end_group' });
      return g;
    };
    g1 = await box('Wall', 0);
    g2 = await box('Roof piece', 2);
    await X({ cmd: 'tag', ids: [g1], tag: 'Walls' });
    await X({ cmd: 'tag', ids: [g2], tag: 'Roof' });
  });
  await pick(g1, g2);
  const field = p.getByTestId('cb-tag');
  await field.waitFor({ timeout: 8000 });
  check(await field.evaluate((e) => e.tagName === 'SELECT'), 'the Tag value is itself a drop-down');
  check((await p.getByRole('button', { name: /^Set$/ }).count()) === 0, 'there is no Set button');
  check((await field.inputValue()) === '__mixed', 'two different tags show Mixed');
  await shot('tag-picker-after-mixed');

  await field.selectOption('Roof');
  check(!!(await until((s) => s.groups.filter((g) => [g1, g2].includes(g.id)).every((g) => g.tag === 'Roof'))), 'choosing Roof tags both at once');
  check(await fieldReads('Roof'), 'the field now reads Roof');
  await shot('tag-picker-after-applied');
  await X({ cmd: 'undo' });
  await until((s) => s.groups.find((g) => g.id === g1)?.tag === 'Walls');
  check((await tagsOf(g1, g2)).join() === 'Walls,Roof', 'one Undo puts both back');

  await pick(g1);
  await field.selectOption({ label: 'New tag…' });
  const name = p.getByTestId('cb-tag-new');
  await name.waitFor();
  check((await name.getAttribute('aria-label')) === 'New tag…', 'New tag… opens a named text field');
  await shot('tag-picker-after-new-tag');
  await p.keyboard.type('Windows');
  await p.keyboard.press('Enter');
  check(!!(await until((s) => s.groups.find((g) => g.id === g1)?.tag === 'Windows')), 'typing a new name creates the tag and applies it');
  check(await fieldReads('Windows'), 'the picker is back, reading the new tag');
  await X({ cmd: 'undo' });
  await until((s) => s.groups.find((g) => g.id === g1)?.tag === 'Walls');
  check((await tagsOf(g1))[0] === 'Walls', 'one Undo undoes the new tag too');

  await pick(g1);
  await field.selectOption({ label: 'New tag…' });
  await p.getByTestId('cb-tag-new').waitFor();
  await p.keyboard.press('Escape');
  check((await p.getByTestId('cb-tag-new').count()) === 0 && (await tagsOf(g1))[0] === 'Walls', 'Escape leaves the tag as it was');
});

await story('#599: View has no Settings, Themes or Language; Window has them', async () => {
  await menu('view').click();
  await p.locator('[role=menu]').first().waitFor();
  const view = await p.locator('[role=menu]').first().innerText();
  await shot('view-menu-after');
  check(!/Settings|Themes|Language/.test(view), 'View lists no Settings, Themes or Language');
  await p.keyboard.press('Escape');
  await wait(200);
  await menu('window').click();
  const win = await p.locator('[role=menu]').first().innerText();
  await shot('window-menu-after');
  check(/Settings/.test(win) && /Themes/.test(win), 'Window lists Settings and Themes');
  await p.getByRole('menuitem', { name: /^Settings/ }).click();
  await p.locator('.sheet.settings-dialog').waitFor();
  check((await p.locator('.sheet.settings-dialog select').count()) > 0, 'Window > Settings opens the panel, with the language choice');
  await shot('settings-panel');
  await p.keyboard.press('Escape');
});

await done();
