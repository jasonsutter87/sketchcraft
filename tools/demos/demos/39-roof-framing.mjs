import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build) takes a while to frame three roofs: wait for the run's Undo toast */
const BUILT_WAIT = 90000;

export default {
  name: 'roof-framing', title: 'Plugins: Roof framing', topic: 'Plugins',
  plugin: 'roof-framing', // its picture in the plugin library (capture.mjs --stills)
  about: 'Roof framing: a gable and a hip framed with rafters (birdsmouths, a ridge board, hips, jacks and ceiling joists) and a gable on Fink trusses.',
  async setup() { installDownload('roof-framing', 'roof-framing'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Roof framing: sample');
    await k.menu(/Roof framing: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1500); // drawn before it's framed
    // a three-quarter view of the three buildings (x 0 to 27 m, y 0 to 5 m), close enough to see the members
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(13.5, 2.5, 2.2);
      T.camera.position.set(8, -21, 14);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.page.waitForTimeout(700);
    await h.caption('A gable and a hip on rafters, and a gable on Fink trusses: every member its own part');
    await h.shot(2600);
    await h.keep();
    await h.caption('Roof framing…: pick a roof, or give a span; rafters or trusses, at a spacing');
    await k.menu(/^Roof framing…/);
    await h.shot(2000);
    await h.page.keyboard.press('Escape');
    await h.caption('Pick the framing and run it again to change the pitch, the spacing or the system');
    await h.shot(1800);
  },
};
