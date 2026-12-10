import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build): wait for the run's Undo toast */
const BUILT_WAIT = 60000;

export default {
  name: 'backdrop-ring', title: 'Plugins: Backdrop ring', topic: 'Plugins',
  plugin: 'backdrop-ring', // its picture in the plugin library (capture.mjs --stills)
  about: 'Backdrop ring: a little house on a green, ringed by a city skyline in three layers, each further out and paler.',
  async setup() { installDownload('backdrop-ring', 'backdrop-ring'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Backdrop ring: sample');
    await k.menu(/Backdrop ring: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1500);
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(0, 0, 4);
      T.camera.position.set(-9, -17, 3.2);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.shot(1200);
    await h.caption('A city skyline round the model in three layers, further out and paler, like distance');
    await h.shot(2600);
    await h.keep();
    await h.caption('Backdrop ring…: city, mountains, hills or a forest edge; seeded');
    await h.shot(1500);
  },
};
