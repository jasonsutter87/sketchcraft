import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build) takes a while to draw the pieces: wait for the run's Undo toast */
const BUILT_WAIT = 90000;

export default {
  name: 'kitbash', title: 'Plugins: Kitbash', topic: 'Plugins',
  plugin: 'kitbash', // its picture in the plugin library (capture.mjs --stills)
  about: 'Kitbash: a hull greebled with raised panels, and rocks and ruins (broken walls, columns, fallen drums, rubble) scattered round it, every piece made on the spot.',
  async setup() { installDownload('kitbash', 'kitbash'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Kitbash: sample');
    await k.menu(/Kitbash: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1500); // drawn before it's framed
    // a low three-quarter view across the 16 × 12 m ground, the hull in the middle
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(0, 0, 0.8);
      T.camera.position.set(-9, -13, 7.5);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.page.waitForTimeout(700);
    await h.caption('A greebled hull, and rocks and ruins scattered round it: every piece made here, from a seed');
    await h.shot(2600);
    await h.keep();
    await h.caption('Kitbash: scatter rocks or ruins…: pick the ground, a count, a size and a seed');
    await k.menu(/Kitbash: scatter rocks or ruins…/);
    await h.shot(1800);
    await h.page.keyboard.press('Escape');
    await h.caption('Kitbash: greeble faces…: raised panels over any face, any way round');
    await h.shot(1800);
  },
};
