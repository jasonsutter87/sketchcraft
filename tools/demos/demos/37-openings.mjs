import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build) takes a while to frame a wall: wait for the run's Undo toast */
const BUILT_WAIT = 60000;

export default {
  name: 'openings', title: 'Plugins: Openings', topic: 'Plugins',
  plugin: 'openings', // its picture in the plugin library (capture.mjs --stills)
  about: 'Openings: a door and a row of windows punched into a wall, and the wall framed round them with headers, king and jack studs, sills and cripples.',
  async setup() { installDownload('openings', 'openings'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Openings: sample wall');
    await k.menu(/Openings: sample wall/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await k.iso();
    await h.caption('A wall framed round a door and three windows: headers, kings, jacks, sills and cripples');
    await h.shot(2600);
    await h.keep();
    await h.caption('Punch into a wall…: a row or a grid, spread evenly or centred, with sill and head heights');
    await k.menu(/Openings: punch into a wall…/);
    await h.shot(2000);
    await h.page.keyboard.press('Escape');
    await h.caption('Every member is its own part, ready for the Cut list');
    await h.shot(1800);
  },
};
