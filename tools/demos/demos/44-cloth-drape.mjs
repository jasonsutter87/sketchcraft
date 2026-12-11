import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build) and two drapes: wait for the run's Undo toast */
const BUILT_WAIT = 120000;

export default {
  name: 'cloth-drape', title: 'Plugins: Cloth drape', topic: 'Plugins',
  plugin: 'cloth-drape', // its picture in the plugin library (capture.mjs --stills)
  about: 'Cloth drape: a tablecloth falls onto a round table and hangs over its edge; a curtain pinned under a rod hangs in gathered folds.',
  async setup() { installDownload('cloth-drape', 'cloth-drape'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Cloth drape: sample');
    await k.menu(/Cloth drape: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1500);
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(0, 0.45, 0.85);
      T.camera.position.set(1.9, -2.6, 1.9);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.shot(1200);
    await h.caption('A tablecloth settled on a round table; a curtain pinned along its top, gathered into folds');
    await h.shot(2600);
    await h.keep();
    await h.caption('Cloth drape…: pick a face and what it falls on; stiffness, weight, friction, pins');
    await h.shot(1500);
  },
};
