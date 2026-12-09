import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build): wait for the run's Undo toast */
const BUILT_WAIT = 60000;

export default {
  name: 'stairs-shapes', title: 'Plugins: Stairs, L, U and spiral', topic: 'Plugins',
  plugin: 'stairs-shapes', // its picture in the plugin library (capture.mjs --stills)
  about: 'Stairs that turn: an L on a landing, a U coming back alongside, and a spiral round its post, each with a railing on its open side.',
  async setup() { installDownload('stairs-shapes', 'stairs-shapes'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Stairs: sample');
    await k.menu(/Stairs: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1500);
    await exec({ cmd: 'select', ids: [] }).catch(() => {});
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(0.8, 0.6, 1.2);
      T.camera.position.set(4, -9.5, 6.5);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.shot(1200);
    await h.caption('An L on a landing, a U coming back alongside, a spiral round its post: even risers, railings on the open side');
    await h.shot(2600);
    await h.keep();
    await h.caption('Stairs: L, U or spiral: click the foot, then the way it climbs');
    await h.shot(1500);
  },
};
