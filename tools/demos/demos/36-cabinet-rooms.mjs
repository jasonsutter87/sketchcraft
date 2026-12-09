import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';

/** each room's sample: its menu item and the caption. The last is the plugin library's second picture. */
const ROOMS = [
  ['sample bathroom', 'Bath: a double vanity, medicine cabinets and a linen tower'],
  ['sample garage', 'Garage: a workbench with a pegboard, overhead storage and lockers'],
  ['sample bedroom', 'Bedroom: a dresser, two nightstands and a chest of drawers'],
  ['sample closet', 'Closet: a wardrobe, an open hanging rod, shelving and shoe cubbies'],
  ['sample built-ins', 'Built-ins: bookcases, a window seat, a mudroom bench and a media console'],
];
/** a slow engine (a debug build) takes a while over a room: wait for its Undo toast, the sign the run is done */
const BUILT_WAIT = 60000;

export default {
  name: 'cabinet-rooms', title: 'Plugins: Cabinets for every room', topic: 'Plugins',
  plugin: 'cabinets', picture: 2, // the plugin library's second picture (capture.mjs --stills)
  about: 'Cabinet builder beyond the kitchen: bath vanities, a garage workbench and lockers, bedroom dressers, closet wardrobes and built-ins, every board a named part.',
  async setup() { installDownload('cabinets', 'cabinets'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const k = kit(h);
    const undo = h.page.locator('.toast-undo');
    for (const [label, say] of ROOMS) {
      await exec({ cmd: 'new' });
      await undo.waitFor({ state: 'hidden', timeout: BUILT_WAIT }); // the last room's toast has gone
      await h.caption(say);
      await k.menu(new RegExp(`Cabinet builder: ${label}$`));
      await undo.waitFor({ timeout: BUILT_WAIT });
      await k.iso();
      await h.shot(2200);
    }
    await h.keep();
    await h.caption('New run…: pick a kind and it starts with the right sizes, fronts and top');
    await k.menu(/Cabinet builder: new run…/);
    await k.form().waitFor();
    await h.shot(2500);
    await h.page.keyboard.press('Escape');
  },
};
