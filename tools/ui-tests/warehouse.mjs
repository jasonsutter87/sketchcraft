#!/usr/bin/env node
// The Warehouse (#688): File > Warehouse… opens the window, the categories and the search narrow the cards, a size
// picker changes the size shown, and Insert puts the model in the scene where the person clicks. Needs the desktop engine
// (the warehouse is fetched by it, not by the page): a bridge started with SKETCHCRAFT_WAREHOUSE=<folder standing in for
// trysketchcraft.com/warehouse/> and SKETCHCRAFT_DOC set (see tools/ui-tests/run.mjs for the ports).
//   SHOT_DIR=/some/folder SKETCHCRAFT_WAREHOUSE=... node tools/ui-tests/warehouse.mjs
import fs from 'node:fs';
import { feel } from './feel-lib.mjs';

const shots = process.env.SHOT_DIR;
if (shots) fs.mkdirSync(shots, { recursive: true });
const { p, until, check, story, wait, done, fresh, iso } = await feel();
const shot = (name) => (shots ? p.screenshot({ path: `${shots}/${name}.png` }) : undefined);

const openWarehouse = async () => {
  await p.locator('[role=menubar] > .menubar-item > button[data-menu="file"]').click();
  await p.getByRole('menuitem', { name: /Warehouse/ }).click();
  await p.locator('.sheet.warehouse-dlg').waitFor();
  await p.locator('[data-testid^="wh-card-"]').first().waitFor();
};
/** Insert the card's model, then click in the model where it goes (the Library's own placing). */
const insert = async (id, at) => {
  await p.locator(`[data-testid="wh-insert-${id}"]`).click();
  await p.locator('.sheet.warehouse-dlg').waitFor({ state: 'detached' });
  const box = await p.locator('.viewport canvas').boundingBox();
  await p.mouse.move(box.x + box.width * at[0], box.y + box.height * at[1], { steps: 4 });
  await p.mouse.click(box.x + box.width * at[0], box.y + box.height * at[1]);
  await wait(500);
};

await story('Open the Warehouse and browse', async () => {
  await fresh();
  await iso();
  await openWarehouse();
  check((await p.locator('[data-testid^="wh-card-"]').count()) >= 2, 'the cards are there');
  check((await p.locator('[data-testid^="wh-pack-"]').count()) >= 2, 'packs are listed under their names');
  await wait(800);
  check((await p.locator('.wh-card img.wh-thumb').count()) > 0, 'pictures arrive');
  await shot('01-warehouse-all');
  await p.locator('[data-testid="wh-cat-urban"]').click();
  check((await p.locator('[data-testid="wh-pack-bathroom"]').count()) === 0 && (await p.locator('[data-testid="wh-pack-street"]').count()) === 1, 'a category shows only its packs');
  await shot('02-warehouse-category');
  await p.locator('[data-testid="wh-cat-all"]').click();
});

await story('Search, and pick a size', async () => {
  await p.locator('[data-testid="wh-search"]').fill('cone');
  check((await p.locator('[data-testid^="wh-card-"]').count()) === 1 && (await p.locator('[data-testid="wh-card-traffic-cone"]').count()) === 1, 'searching "cone" leaves the traffic cone');
  const before = await p.locator('[data-testid="wh-size-traffic-cone"]').innerText();
  const small = p.locator('[data-testid="wh-variant-traffic-cone-small"]');
  if (await small.count()) {
    await small.click();
    check((await p.locator('[data-testid="wh-size-traffic-cone"]').innerText()) !== before, 'a smaller size shows its own size');
  }
  await shot('03-search-cone');
  await p.locator('[data-testid="wh-search"]').fill('zzzz');
  check((await p.locator('.lib-empty').count()) === 1, 'no match says so');
  await p.locator('[data-testid="wh-search"]').fill('');
});

await story('Insert a traffic cone and a vanity', async () => {
  await p.locator('[data-testid="wh-search"]').fill('cone');
  await insert('traffic-cone', [0.4, 0.55]);
  let s = await until((x) => (x.instances?.length ?? 0) >= 1, 4000);
  check((s.instances?.length ?? 0) === 1, 'the cone is in the scene as one component');
  check((s.components ?? []).some((c) => /cone/i.test(c.name)), 'it is named after the model');
  await shot('04-cone-placed');
  await openWarehouse();
  await p.locator('[data-testid="wh-search"]').fill('vanity');
  const dbl = p.locator('[data-testid="wh-variant-bathroom-vanity-double"]');
  if (await dbl.count()) await dbl.click();
  await shot('05-vanity-card');
  await insert('bathroom-vanity', [0.6, 0.5]);
  s = await until((x) => (x.instances?.length ?? 0) >= 2, 4000);
  check((s.instances?.length ?? 0) === 2, 'the vanity is in the scene too');
  await shot('06-both-placed');
});

await done();
