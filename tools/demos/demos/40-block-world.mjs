import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build) takes a while to draw a few thousand block faces: wait for the run's Undo toast */
const BUILT_WAIT = 90000;

export default {
  name: 'block-world', title: 'Plugins: Block world', topic: 'Plugins',
  plugin: 'block-world', // its picture in the plugin library (capture.mjs --stills)
  about: 'Block world: a seeded world of 1 m blocks in one click, with hills, a lake, beaches and trees, and a spawn point for Play mode.',
  async setup() { installDownload('block-world', 'block-world'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Block world: sample');
    await k.menu(/Block world: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1500); // drawn before it's framed
    // a high three-quarter view over the 32 m world, centred on the origin
    await h.page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(0, 0, 2);
      T.camera.position.set(-30, -39, 33);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.page.waitForTimeout(700);
    await h.caption('Seed 2026: hills, a lake with its beaches, and oaks; every material its own group');
    await h.shot(2600);
    await h.keep();
    await h.caption('Block world…: a seed, a size, a biome, hills, water and trees');
    await k.menu(/^Block world…/);
    await h.shot(2000);
    await h.page.keyboard.press('Escape');
    await h.caption('The same seed builds the same world. With Play mode, press Play to walk it');
    await h.shot(1800);
  },
};
