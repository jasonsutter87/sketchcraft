#!/usr/bin/env node
// #562: "Push/Pull doesn't work on a face of my nightstand." The face is inside a component that is not open, so the tool
// cannot reach it, and it used to do nothing and say nothing. Now hovering it names the component and says to open it, the
// component lights up, a click says it again, and after the double-click that opens it Push/Pull works.
//   SKETCHCRAFT_ENGINE=wasm SKETCHCRAFT_DEV_PORT=8092 node tools/ui-tests/closed-component-hint.mjs
import { feel } from './feel-lib.mjs';

const { p, X, scene, camera, move, click, key, fresh, story, check, until, wait, done } = await feel();

await story('Push/Pull over a closed component says to open it, and works once it is open', async () => {
  await fresh(async () => {
    const r = await X({ cmd: 'rect', from: [0, 0, 0], to: [1, 1, 0] });
    await X({ cmd: 'pushpull', face: r.face, distance: 1, toward: [0, 0, 1] });
    const s = await scene();
    await X({ cmd: 'make_component', ids: s.faces.map((f) => f.id), name: 'Nightstand' });
  });
  await camera([4, -5, 4], [0.5, 0.5, 0.5]);
  await wait(300);
  await key('p');
  await move([0.5, 0.5, 1]);
  await move([0.55, 0.5, 1]);
  const hint = await p.locator('.snap .snap-label').allTextContents();
  check(hint.some((t) => /inside the component 'Nightstand'.*open/i.test(t)), `hovering says where the face is (${JSON.stringify(hint)})`);
  await click([0.5, 0.5, 1]);
  const toast = await p.locator('.toast').allTextContents();
  check(toast.some((t) => /Nightstand/.test(t)), `a click says it too (${JSON.stringify(toast)})`);
  check((await scene()).instances.length === 1, 'nothing was changed');

  // open it (double-click with Select), then Push/Pull reaches the face
  await key('Space');
  await click([0.5, 0.5, 1], 2);
  await wait(300);
  await key('p');
  await move([0.5, 0.5, 1]);
  await move([0.55, 0.5, 1]);
  const after = await p.locator('.snap .snap-label').allTextContents();
  check(!after.some((t) => /inside the component/i.test(t)), `once open the hint is gone (${JSON.stringify(after)})`);
  const s = await scene();
  check(s.editing != null, 'the component is open for editing');
});

await done();
