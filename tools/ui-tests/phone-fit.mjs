#!/usr/bin/env node
// Phones (touch screens), held upright (384 x 784) and sideways (784 x 384): every dialog is the whole screen and
// fits it with nothing running off the side, the menus fit and reach every item, the workspace tabs are on the main
// screen, the 3D view keeps a usable share of the screen, and a computer's window is not given the phone layout.
// In a real browser against the dev page (docs/dev/building.md; SKETCHCRAFT_ENGINE=wasm needs no bridge).
import { launch, PAGE } from '../demos/lib.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, what, more = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? ` (${more})` : ''}`);
  if (!ok) failed++;
};

const SIZES = { upright: { width: 384, height: 784 }, sideways: { width: 784, height: 384 } };
// menu > item (each opens a dialog), a few of the widest
const DIALOGS = [
  ['Help', 'Welcome', '.welcome'],
  ['Help', 'Learn center', '.learn'],
  ['Window', 'Settings', '.settings-dialog'],
  ['Window', 'Themes', '.sheet'],
  ['Window', 'Manage plugins', '.plugins-dlg'],
  ['File', 'Render…', '.render-dlg'],
  ['File', 'Drawing sheets', '.sheet'],
  ['Window', 'Display settings', '.display-settings'],
];

const b = await launch();
const problems = [];
const phone = (size, touch) => b.newContext({ locale: 'en-US', viewport: size, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
const open = async (ctx) => {
  await ctx.addInitScript(() => {
    localStorage.setItem('sketchcraft.help', 'off');
    localStorage.setItem('sketchcraft.welcome', 'off');
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => problems.push(String(e)));
  await p.goto(PAGE);
  await p.waitForSelector('.viewport canvas');
  await wait(600);
  return p;
};
const menu = async (p, top, item) => {
  await p.locator('.topbar button', { hasText: /^Menu$/ }).click();
  await p.locator('.menubar-menu.top button', { hasText: new RegExp(`^${top}`) }).click();
  await p.locator('.menubar-menu:not(.top) button', { hasText: new RegExp(`^${item}`) }).first().click();
  await wait(400);
};

for (const [name, size] of Object.entries(SIZES)) {
  const ctx = await phone(size, true);
  const p = await open(ctx);
  const tag = `${name} phone`;

  const main = await p.evaluate(() => ({
    scrollX: document.documentElement.scrollWidth - innerWidth,
    tabs: [...document.querySelectorAll('.ws-switch button')].filter((e) => e.getBoundingClientRect().width > 0).length,
    view: document.querySelector('.stage .viewport')?.getBoundingClientRect().height ?? 0,
  }));
  check(main.scrollX <= 0, `${tag}: the page doesn't scroll sideways`, `${main.scrollX}px over`);
  check(main.tabs >= 5, `${tag}: the workspace tabs are on the main screen`, `${main.tabs}`);
  check(main.view >= size.height * 0.3, `${tag}: the 3D view keeps at least 30% of the height`, `${Math.round(main.view)} of ${size.height}`);

  // the top menu fits the screen: its last item is reachable (the list scrolls) and it is not taller than the window
  await p.locator('.topbar button', { hasText: /^Menu$/ }).click();
  await p.locator('.menubar-menu.top button', { hasText: /^Tools/ }).click();
  const m = await p.evaluate(() => {
    const r = document.querySelector('.menubar-menu:not(.top)')?.getBoundingClientRect();
    const mi = document.querySelector('.menubar-menu:not(.top) .mi')?.getBoundingClientRect();
    return r && mi ? { bottom: r.bottom, tall: mi.height } : null;
  });
  check(!!m && m.bottom <= size.height, `${tag}: a menu is no taller than the screen`, m ? `${Math.round(m.bottom)} of ${size.height}` : 'no menu');
  check(!!m && m.tall >= 40, `${tag}: menu rows are finger-sized`, m ? `${Math.round(m.tall)}px` : '');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');

  for (const [top, item, cls] of DIALOGS) {
    await menu(p, top, item);
    const d = await p.evaluate((cls) => {
      const s = document.querySelector(`.sheet${cls === '.sheet' ? '' : cls}`);
      if (!s) return null;
      const r = s.getBoundingClientRect();
      const wide = [...s.querySelectorAll('button, input, select, img, svg, canvas')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && e.getBoundingClientRect().width > 0).length;
      return { w: r.width, h: r.height, sx: s.scrollWidth - s.clientWidth, wide };
    }, cls);
    check(!!d, `${tag}: ${top} > ${item} opens`);
    if (d) {
      check(d.w >= size.width - 1 && d.h >= size.height - 1, `${tag}: ${item} fills the screen`, `${Math.round(d.w)}x${Math.round(d.h)}`);
      check(d.sx <= 1 && d.wide === 0, `${tag}: ${item} has nothing running off the side`, `scroll ${d.sx}, ${d.wide} past the edge`);
    }
    await p.keyboard.press('Escape');
    await wait(150);
    if (await p.locator('.sheet-backdrop').count()) await p.reload().then(() => p.waitForSelector('.viewport canvas'));
  }
  await ctx.close();
}

// a computer's window (a fine pointer), however narrow, keeps its own layout: dialogs are cards, not the whole screen
{
  const ctx = await phone({ width: 600, height: 700 }, false);
  const p = await open(ctx);
  await menu(p, 'Window', 'Settings');
  const d = await p.evaluate(() => {
    const r = document.querySelector('.sheet')?.getBoundingClientRect();
    return r ? { w: r.width, h: r.height } : null;
  });
  check(!!d && d.w < 600 && d.h < 700, 'a narrow computer window still shows dialogs as cards', d ? `${Math.round(d.w)}x${Math.round(d.h)}` : '');
  await ctx.close();
}

check(problems.length === 0, 'no page errors', problems.slice(0, 2).join(' | '));
await b.close();
process.exit(failed ? 1 : 0);
