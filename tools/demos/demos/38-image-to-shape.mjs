import { installDownload } from '../lib.mjs';
import { blank } from '../setups.mjs';
import { kit } from '../plugindemo.mjs';

/** a slow engine (a debug build) takes a while to read the picture and build: wait this long at most */
const WAIT = 60000;

// Image to shape (a download: core/plugins/image-to-shape, which needs SketchCraft 0.3.18 or later). Picks the sample
// emblem it ships, makes the traced shapes 3 m wide, pushes them up 12 cm, puts them down with a click, and looks at them.
export default {
  name: 'image-to-shape', title: 'Plugins: Image to shape', topic: 'Plugins',
  plugin: 'image-to-shape', // its picture in the plugin library (capture.mjs --stills)
  about: 'Image to shape traces a logo or a silhouette into faces with their holes, flat or pushed up into solids, and puts it down where you click.',
  async setup() {
    installDownload('image-to-shape', 'image-to-shape');
    await blank();
  },
  async steps(h) {
    const { page } = h;
    const k = kit(h);
    const form = k.form();
    await h.caption('Image to shape: File › Plugins. Pick a logo or a silhouette, or the sample');
    await k.menu(/^Image to shape/);
    await page.waitForSelector('input.plugin-file');
    await h.click(page.getByTestId('plugin-sample'), { after: 600 });
    await form.locator('label.plugin-field', { hasText: 'Width of the traced shapes' }).locator('input').fill('3m');
    await form.locator('label.plugin-field', { hasText: 'Push up into a solid' }).locator('input').fill('120mm');
    await h.shot(1600);
    await h.click(form.locator('button[type=submit]'), { after: 300 });
    await page.waitForTimeout(4000); // reading and tracing the picture
    await h.caption('Its outline, holes and all, follows the cursor: click to put it down');
    const [x, y] = await h.at([0, 0, 0]);
    await page.mouse.move(x - 60, y + 20);
    await h.shot(600);
    await page.mouse.move(x, y, { steps: 6 });
    await h.shot(900);
    await h.clickAt(x, y, { hold: 400, after: 300 });
    await page.locator('.toast-undo').waitFor({ timeout: WAIT });
    await page.waitForTimeout(1500); // drawn before it's framed
    await k.iso();
    await h.caption('Faces with their holes, pushed up into solids: ready for Push/Pull, a sign or a CNC cut');
    await h.shot(2600);
    await h.keep();
  },
};
