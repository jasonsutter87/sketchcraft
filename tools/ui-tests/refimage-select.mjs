#!/usr/bin/env node
// User story (#597, from timrowledge): "I loaded a picture to trace for a laser-cutting file, drew over it, and now
// I want to drag a box round what I drew." A drag that starts on the reference image is still a box; a plain click
// on the picture still takes the picture.
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8091 SKETCHCRAFT_DOC=/tmp/x.sketchcraft node tools/ui-tests/refimage-select.mjs
// SHOTS=<dir> also saves screenshots.
import { feel } from './feel-lib.mjs';

const { p, X, camera, px, key, fresh, story, check, wait, done } = await feel();
const SHOTS = process.env.SHOTS;
const shot = (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
const live = () => p.evaluate(() => window.__sketchcraftLive.current.sel);
const BOARD = { w: 8, h: 6 };
const PICTURE_PX = 64;
const TRIANGLE = [[2, 0, 1.5], [6, 0, 1.5], [4, 0, 4.5]];
const BOX_MARGIN = 0.8;

// the picture as File > Reference image leaves it: a locked, see-through board in a group, on the References tag
const placePicture = async () => {
  const data = await p.evaluate((size) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) ((g.fillStyle = (i + j) % 2 ? '#d8d8d8' : '#f4f4f4'), g.fillRect((i * size) / 8, (j * size) / 8, size / 8, size / 8));
    return c.toDataURL('image/png');
  }, PICTURE_PX);
  const name = 'Reference: plan';
  const corners = [[0, 0, 0], [BOARD.w, 0, 0], [BOARD.w, 0, BOARD.h], [0, 0, BOARD.h]];
  const g = (await X({ cmd: 'begin_group', name })).group;
  await X({ cmd: 'polygon', points: corners });
  await X({ cmd: 'end_group' });
  await X({ cmd: 'texture', name, data, width: BOARD.w, height: BOARD.h, project: [0, 1, 0], origin: corners[0] });
  await X({ cmd: 'paint', ids: [g], material: name });
  await X({ cmd: 'opacity', material: name, value: 0.5 });
  await X({ cmd: 'tag', ids: [g], tag: 'References' });
  await X({ cmd: 'tag_visible', tag: 'References', visible: true });
  await X({ cmd: 'lock', ids: [g] });
  return g;
};
const frontView = () => camera([BOARD.w / 2, -14, BOARD.h / 2], [BOARD.w / 2, 0, BOARD.h / 2]);
const dragBox = async (a, b) => {
  const [x0, y0] = await px(a);
  const [x1, y1] = await px(b);
  await p.mouse.move(x0, y0, { steps: 4 });
  await p.mouse.down();
  await p.mouse.move(x1, y1, { steps: 10 });
  await shot('during-drag');
  await p.mouse.up();
  await wait(300);
};

await story('a drag that starts on the reference image takes what was drawn over it', async () => {
  let picture;
  await fresh(async () => {
    picture = await placePicture();
    await X({ cmd: 'polygon', points: TRIANGLE });
  });
  await frontView();
  await wait(400);
  await key('Escape');
  await key(' ');
  await shot('before-drag');
  // from inside the picture, on empty paper left of the triangle, round all of it
  const [lo, hi] = [TRIANGLE.map((q) => q[0]), TRIANGLE.map((q) => q[2])];
  await dragBox([Math.min(...lo) - BOX_MARGIN, 0, Math.min(...hi) - BOX_MARGIN], [Math.max(...lo) + BOX_MARGIN, 0, Math.max(...hi) + BOX_MARGIN]);
  await shot('after-drag');
  const sel = await live();
  check(sel.edges.length === 3, `the box takes the triangle's 3 edges (${sel.edges.length})`);
  check(sel.faces.length === 1, `and its face (${sel.faces.length})`);
  check(!(sel.groups ?? []).includes(picture) && !(sel.instances ?? []).includes(picture), 'the picture itself is not what was selected');
});

await story('a plain click on the picture still selects the picture', async () => {
  await fresh(placePicture);
  await frontView();
  await wait(400);
  await key('Escape');
  await key(' ');
  const [x, y] = await px([BOARD.w / 2, 0, BOARD.h / 2]);
  await p.mouse.click(x, y);
  await wait(300);
  const sel = await live();
  check(sel.groups.length + sel.instances.length + sel.faces.length > 0, `a click on the picture selects something (${JSON.stringify(sel)})`);
});

await done();
