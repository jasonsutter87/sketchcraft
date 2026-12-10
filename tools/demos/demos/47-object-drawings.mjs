import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build): wait for the run's Undo toast */
const BUILT_WAIT = 60000;

export default {
  name: 'object-drawings', title: 'Plugins: Elevations & sections', topic: 'Plugins',
  plugin: 'object-drawings', // its picture in the plugin library (capture.mjs --stills)
  about: 'Elevations & sections: a bookcase drawn on one sheet: four elevations, a top view and two sections at 1:20, with its overall sizes dimensioned.',
  async setup() { installDownload('object-drawings', 'object-drawings'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    await h.caption('Elevations & sections: sample');
    await k.menu(/Elevations & sections: sample/);
    await h.page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.page.waitForTimeout(1000);
    await h.page.getByRole('tab', { name: 'Layout' }).click();
    await h.page.waitForTimeout(2500);
    await h.shot(1200);
    await h.caption('One sheet: front, right, back, left, top and two sections at 1:20, with live overall dimensions');
    await h.shot(2600);
    await h.keep();
    await h.caption('Elevations & sections sheet…: pick a group or component; paper, scale, sections');
    await h.shot(1500);
  },
};
