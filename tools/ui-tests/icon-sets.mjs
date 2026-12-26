// Icon sets that go with any theme (#972), and packs of them from a .zip (#973): the Appearance window, used by hand.
import { zipSync, strToU8 } from '../../app/node_modules/three/examples/jsm/libs/fflate.module.js';
import { feel } from './feel-lib.mjs';
import { PAGE } from '../demos/lib.mjs';

const { p, check, wait, done } = await feel();
const svg = (color) => strToU8(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" fill="${color}"/></svg>`);
const zip = zipSync({ 'light/line.svg': svg('#c00'), 'light/push.svg': svg('#c00'), 'dark/line.svg': svg('#fc0'), 'dark/push.svg': svg('#fc0'), 'light/readme.txt': strToU8('hello') });

await p.goto(PAGE);
await p.waitForSelector('canvas');
await wait(1500);
const open = () => p.locator('[title*="heme"]').filter({ visible: true }).first().click();
/** the picture on the Line button (none: the built-in drawing) */
const worn = () => p.evaluate(() => {
  const all = [...document.querySelectorAll('.tool .skin-icon:not(.plugin-icon), .su-icon .skin-icon:not(.plugin-icon)')].map((i) => atob(i.src.split(',')[1]));
  return { n: all.length, red: all.some((s) => s.includes('#c00')), yellow: all.some((s) => s.includes('#fc0')) };
});
const card = (name) => p.getByRole('radio', { name, exact: true });
const theme = (name) => p.locator('.skin-card', { has: p.locator('.name', { hasText: new RegExp(`^${name}$`) }) }).click();

await open();
await theme('Studio');
await wait(200);
check((await worn()).n === 0, 'Studio wears the built-in icons');
await card('Classic Color').click();
await wait(200);
check((await worn()).n > 5, 'the Classic Color icons go on at once, without the theme');
await theme('Midnight');
await wait(200);
check((await worn()).n > 5, 'and stay when the theme changes');

const load = (name, buffer) => p.locator('input[accept*=".zip"]').setInputFiles({ name, mimeType: 'application/zip', buffer: Buffer.from(buffer) });
await load('broken.zip', strToU8('this is not a zip'));
await wait(300);
check((await p.locator('.icon-found').count()) === 0, 'a file that is not a zip offers nothing');
await load('my-pack.zip', zip);
await p.waitForSelector('.icon-found');
check((await p.locator('.icon-found').innerText()).includes('my pack: icons for 2 of'), 'a pack says what it has before it is used');
check(!(await worn()).yellow, 'and is not worn yet');
await p.getByRole('button', { name: 'Use this pack' }).click();
await wait(200);
check((await worn()).yellow, 'on a dark theme it wears its dark icons');
await theme('Studio');
await wait(200);
check((await worn()).red, 'on a light one its light icons');

await p.reload();
await p.waitForSelector('canvas');
await wait(1500);
check((await worn()).red, 'it is still worn after a restart');
await open();
await p.getByRole('button', { name: 'Remove my pack' }).click();
await wait(200);
check((await worn()).n === 0 && (await card('my pack').count()) === 0, 'removing it goes back to the theme\'s icons');
await done();
