import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build): wait for the run's Undo toast */
const BUILT_WAIT = 60000;

export default {
  name: 'walkers', title: 'Plugins: Walkers', topic: 'Plugins',
  plugin: 'walkers', // its picture in the plugin library (capture.mjs --stills)
  about: 'Walkers: three figures keyed to walk a loop round a plaza, spaced apart, facing the way they go.',
  async setup() { installDownload('walkers', 'walkers'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Walkers: sample');
    await k.menu(/Walkers: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1000);
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(3.5, 0, 0.8);
      T.camera.position.set(-3.5, -11, 6.5);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    for (let i = 0; i <= 8; i++) {
      await exec({ cmd: 'anim_show', time: 2 + i * 0.5 });
      await h.shot(300);
    }
    await h.caption('Three walkers on a loop, spaced 4 m apart, turning round the corners');
    await h.shot(2600);
    await h.keep();
    await h.caption('Walkers: walk a path…: pick the walkers and the path, then a speed');
    await h.shot(1500);
  },
};
