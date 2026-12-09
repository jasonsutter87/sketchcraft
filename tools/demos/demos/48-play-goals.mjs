import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build): wait for the run's Undo toast */
const BUILT_WAIT = 60000;

// Play mode's game (#593, 0.3.18): the sample island's coins, the time, a checkpoint and the finish. Play is walked by
// putting the player where a person would walk to (the session is the dev build's window.__sketchcraftPlay).
export default {
  name: 'play-goals', title: 'Plugins: Play mode collectibles, checkpoints and a timer', topic: 'Plugins',
  plugin: 'play-mode', picture: 2, // play-mode-2.jpg: the first picture is the walk (27-play-mode)
  about: 'Play mode: gold coins to pick up, a count and a timer, a checkpoint R brings you back to, and a finish that stops the clock.',
  async setup() { installDownload('play-mode', 'play-mode'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const { page } = h;
    const k = kit(h);
    await h.caption('Play mode: sample block island, with coins and a finish');
    await k.menu(/Play mode: sample block island/);
    await page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await page.waitForTimeout(1200);
    await k.menu(/^Play$/);
    await page.waitForFunction(() => window.__sketchcraftPlay?.active, null, { timeout: 15000 });
    const S = (f, arg) => page.evaluate(`(() => { const s = window.__sketchcraftPlay; return (${f})(s, ${JSON.stringify(arg ?? null)}); })()`);
    const coin = await S((s) => { const c = s.markers.collectibles[0]; return [(c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, c.min[2]]; });
    // a few steps short of the first coin, then onto it
    await S((s, a) => { s.body.place(a[0], a[1] - 3, a[2] - 0.65, Math.PI / 2); s.body.pitch = -0.1; }, coin);
    await h.caption('A count and a timer show. Walk into a coin to pick it up');
    await h.shot(1600);
    for (let n = 1; n <= 5; n++) {
      await S((s, a) => s.body.place(a[0], a[1] - 3 + (2.7 * a[3]) / 5, a[2] - 0.65, Math.PI / 2), [...coin, n]);
      await h.shot(120);
    }
    await h.shot(1400);
    await h.caption('The finish stops the clock');
    await S((s) => { const f = s.markers.finish; s.body.place((f.min[0] + f.max[0]) / 2 + 4, (f.min[1] + f.max[1]) / 2, f.min[2], Math.PI); s.body.pitch = 0; });
    await h.shot(1000);
    for (let n = 1; n <= 5; n++) {
      await S((s, a) => { const f = s.markers.finish; s.body.place((f.min[0] + f.max[0]) / 2 + 4 - (4 * a) / 5, (f.min[1] + f.max[1]) / 2, f.min[2], Math.PI); }, n);
      await h.shot(120);
    }
    await h.shot(2200);
    // the plugin's picture: out of Play, the pieces on the model (the lookout's flag, coins over the platforms, the arch)
    await h.caption('Esc: the pieces are ordinary groups in the model');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__sketchcraftPlay?.active, null, { timeout: 15000 });
    // the invisible volumes (triggers, the checkpoint, the finish) hidden, as Play draws it, so the flag and arch show
    const info = await exec({ cmd: 'info' });
    const volumes = info.groups.filter((g) => /^(trigger:|spawn point|checkpoint$|finish$)/i.test(g.name)).map((g) => g.id);
    await exec({ cmd: 'hide', ids: volumes });
    // the page draws what it last loaded: a reload shows the hidden groups gone
    await page.reload();
    await page.waitForSelector('.viewport canvas', { state: 'attached' });
    await page.waitForFunction(() => window.__sketchcraftView?.current, null, { timeout: 15000 });
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(6.5, 8, 10.5);
      T.camera.position.set(17, -5, 17);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.shot(1800);
    await h.keep();
  },
};
