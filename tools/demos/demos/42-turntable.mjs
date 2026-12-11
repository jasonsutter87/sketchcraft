import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build): wait for the run's Undo toast */
const BUILT_WAIT = 60000;

export default {
  name: 'turntable', title: 'Plugins: Turntable', topic: 'Plugins',
  plugin: 'turntable', // its picture in the plugin library (capture.mjs --stills)
  about: 'Turntable: a little house on a plinth keyed to turn once round, at an even speed, looping, ready for Render video.',
  async setup() { installDownload('turntable', 'turntable'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Turntable: sample');
    await k.menu(/Turntable: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1000);
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(0, 0, 1.1);
      T.camera.position.set(4.5, -7.5, 4.2);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    // a moment into the turn
    for (const time of [0, 0.4, 0.8, 1.2]) {
      await exec({ cmd: 'anim_show', time });
      await h.shot(500);
    }
    await h.caption('A full turn on a loop, keyed on its spin alone: Render video makes the .mp4');
    await h.shot(2600);
    await h.keep();
    await h.caption('Turntable…: pick a group, then seconds a turn, turns, direction and frame rate');
    await h.shot(1500);
  },
};
