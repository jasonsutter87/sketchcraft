#!/usr/bin/env node
// File > Export > Web page… (#641), as a person does it and then as the person they share it with sees it: export a model
// with materials and saved scenes, serve the folder the way a static host does, and open it in a desktop browser, a phone
// (touch) and straight from disk (file://). The page must show the model, move with the mouse and with fingers, offer the
// saved scenes, and never be editable, load anything from elsewhere, or fail under its own content security policy.
//   node tools/ui-tests/run.mjs web-page
// Needs the bridge (the desktop engine writes files), so run it through run.mjs on a scratch model. SHOT_DIR keeps the pictures.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { launch, PAGE, pageExec, pageScene } from '../demos/lib.mjs';

if (!process.env.SKETCHCRAFT_DOC) {
  console.error('Set SKETCHCRAFT_DOC to a scratch model path (and run the bridge with the same); tools/ui-tests/run.mjs does.');
  process.exit(2);
}
const shots = process.env.SHOT_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), 'sc-shots-'));
fs.mkdirSync(shots, { recursive: true });
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-webpage-'));
const SERVE_PORT = Number(process.env.WEB_PAGE_PORT ?? 8093);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, what, more = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${!ok && more ? ` (${more})` : ''}`);
  if (!ok) failed++;
};

const MODEL = 'Block island';
const LONG = 'a model whose name is far too long to fit anywhere sensible '.repeat(4);
const b = await launch();
const ctx = await b.newContext({ locale: 'en-US', viewport: { width: 1500, height: 950 } });
await ctx.addInitScript((file) => {
  localStorage.setItem('sketchcraft.help', 'off');
  localStorage.setItem('sketchcraft.currentFile', file);
}, path.join(out, `${MODEL}.sketchcraft`));
const p = await ctx.newPage();
const problems = [];
p.on('pageerror', (e) => problems.push(String(e)));
const X = (c) => pageExec(p, c);
await p.goto(PAGE);
await p.waitForSelector('.viewport canvas', { state: 'attached' });

// ---- a model with materials and scenes: a pale island, a red tower on it, a blue block, and three saved scenes
await X({ cmd: 'new' });
const solid = async (name, from, to, height, color) => {
  const g = (await X({ cmd: 'begin_group', name })).group;
  const f = (await X({ cmd: 'rect', from, to })).face;
  await X({ cmd: 'pushpull', face: f, distance: height });
  await X({ cmd: 'end_group' });
  await X({ cmd: 'paint', ids: [g], color });
  return g;
};
await solid('Island', [-6, -6, 0], [6, 6, 0], 0.5, [0.85, 0.82, 0.7]);
const tower = await solid('Tower', [-2, -2, 0.5], [0, 0, 0.5], 5, [0.85, 0.2, 0.2]);
const block = await solid('Block', [2, 1, 0.5], [5, 4, 0.5], 1.5, [0.2, 0.4, 0.85]);
await X({ cmd: 'save_view', name: 'Overview', eye: [14, -16, 10], target: [0, 0, 1.5], fov: 40, camera_only: true });
await X({ cmd: 'hide', ids: [block] });
await X({ cmd: 'save_view', name: 'Tower only', eye: [6, -8, 5], target: [-1, -1, 2.5], fov: 40, style: { face: 'shaded', shadows: true, edges: true, background: 'daylight' } });
await X({ cmd: 'unhide' });
await X({ cmd: 'save_view', name: 'Close on block', eye: [9, -3, 3], target: [3.5, 2.5, 1], fov: 40, camera_only: true });
const s0 = await pageScene(p);
check(s0.views.length === 3 && s0.groups.length === 3, `the model has three groups and three scenes (${s0.groups.length}, ${s0.views.length})`);
await p.reload();
await p.waitForSelector('.viewport canvas', { state: 'attached' });
await p.waitForSelector('[role=menubar]');
await wait(600);

// ---- the dialog
const openDialog = async () => {
  await p.locator('[role=menubar] > .menubar-item > button[data-menu="file"]').click();
  await p.getByRole('menuitem', { name: /^Export/ }).click();
  await p.getByRole('menuitem', { name: /^Web page/ }).click();
};
await openDialog();
const dialog = p.locator('.sheet.web-export');
await dialog.waitFor({ timeout: 8000 });
await p.getByTestId('web-size').filter({ hasText: /Folder size: [\d.]+ [KM]B/ }).waitFor({ timeout: 15000 }).catch(() => {});
const sizeText = (await p.getByTestId('web-size').textContent()) ?? '';
check(/Folder size: [\d.]+ [KM]B/.test(sizeText), `the dialog shows the folder size (${sizeText})`);
check((await p.getByTestId('web-background').locator('option').count()) === 8, 'the background list: as in the model, and the seven backgrounds');
check((await p.getByTestId('web-start').locator('option').allTextContents()).join('|') === 'The current view|Overview|Tower only|Close on block', 'the start list: the current view and each saved scene');
check(/never uploads/.test((await dialog.textContent()) ?? ''), 'the dialog says SketchCraft never uploads anything');
await p.getByTestId('web-background').selectOption('night');
await p.getByTestId('web-start').selectOption('Tower only');
await p.screenshot({ path: path.join(shots, 'web-page-dialog.png') });
await p.getByTestId('web-go').click();
await p.locator('.sheet.ask input').waitFor({ timeout: 8000 });
await p.locator('.sheet.ask input').fill(out);
await p.locator('.sheet.ask input').press('Enter');
await dialog.waitFor({ state: 'detached', timeout: 20000 });
const folder = path.join(out, `${MODEL} web page`);
const files = fs.existsSync(folder) ? fs.readdirSync(folder).sort() : [];
check(files.join() === 'index.html,model.js,viewer.css,viewer.js', `the folder "${MODEL} web page" holds the page, its model and the viewer (${files})`);
const total = files.reduce((n, f) => n + fs.statSync(path.join(folder, f)).size, 0);
console.log(`folder size: ${(total / 1024).toFixed(0)} KB (${files.map((f) => `${f} ${(fs.statSync(path.join(folder, f)).size / 1024).toFixed(0)} KB`).join(', ')})`);
check(fs.readFileSync(path.join(folder, 'index.html'), 'utf8').includes(`<title>${MODEL}</title>`), 'the page title is the model name');
// the model is not in the html, and the html loads only its own files
const html = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
check(!/SKETCHCRAFT_PAGE|<script>/.test(html) && /script-src 'self'/.test(html), 'the model is not written into the html, and a content security policy allows only the page\'s own scripts');
check(!/https?:\/\/(?!trysketchcraft\.com)/.test(html.replace(/https?:\/\/www\.w3\.org[^"']*/g, '')), 'the html names no other site than trysketchcraft.com (the credit link)');

// the empty model says there is nothing to show and offers no export
await X({ cmd: 'new' });
await p.reload();
await p.waitForSelector('[role=menubar]');
await wait(400);
await openDialog();
await p.getByTestId('web-empty').waitFor({ timeout: 8000 });
check(await p.getByTestId('web-go').isDisabled(), 'an empty model says there is nothing to show, and Export is off');
await p.keyboard.press('Escape');
await dialog.waitFor({ state: 'detached', timeout: 5000 });

// ---- the folder, served the way a static host serves it
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const asked = [];
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  asked.push(name);
  const file = path.join(folder, name);
  if (path.dirname(file) !== folder || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(SERVE_PORT, '127.0.0.1', r));
const URL_PAGE = `http://127.0.0.1:${SERVE_PORT}/`;

const hash = async (page) => crypto.createHash('sha1').update(await page.screenshot()).digest('hex');
const settle = (page) => page.waitForFunction(() => document.querySelector('#stage canvas'), null, { timeout: 15000 }).then(() => wait(700));
/** the page's own problems: scripts that threw, console errors (a content security policy refusal is one) */
const watch = (page, label) => {
  const bad = [];
  page.on('pageerror', (e) => bad.push(`${label}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && bad.push(`${label}: ${m.text().slice(0, 300)}`));
  return bad;
};
const centre = async (page) => {
  const r = await page.locator('#stage canvas').boundingBox();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
};

// ---- desktop
{
  const dctx = await b.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 } });
  const d = await dctx.newPage();
  const bad = watch(d, 'desktop');
  const requested = [];
  d.on('request', (r) => requested.push(r.url()));
  await d.goto(URL_PAGE);
  await settle(d);
  check((await d.title()) === MODEL, `the tab is titled with the model's name (${await d.title()})`);
  const labels = await d.locator('button').allTextContents();
  check(labels.join('|') === 'Overview|Tower only|Close on block|Fit|Auto-rotate', `the buttons are the saved scenes, Fit and Auto-rotate (${labels.join('|')})`);
  check((await d.locator('#scenes button[aria-pressed=true]').textContent()) === 'Tower only', 'it opens on the scene chosen in the dialog');
  const credit = d.locator('a.credit');
  check((await credit.textContent()) === 'Made with SketchCraft' && (await credit.getAttribute('href')) === 'https://trysketchcraft.com' && /noopener/.test((await credit.getAttribute('rel')) ?? ''), 'a small "Made with SketchCraft" link goes to trysketchcraft.com');
  check((await d.locator('[role=menubar], .toolbar, .panel, .viewport, input, select, textarea, [contenteditable]').count()) === 0, 'no menus, toolbars, panels or fields: nothing to edit with');
  check((await d.locator('#stage canvas').count()) === 1, 'one 3D view');
  await d.screenshot({ path: path.join(shots, 'web-page-desktop.png') });
  const first = await hash(d);
  const c = await centre(d);

  await d.mouse.move(c.x, c.y);
  await d.mouse.down();
  for (let i = 1; i <= 12; i++) await d.mouse.move(c.x + i * 12, c.y + i * 3);
  await d.mouse.up();
  await wait(400);
  const orbited = await hash(d);
  check(orbited !== first, 'dragging turns the model');

  await d.mouse.move(c.x, c.y);
  await d.mouse.down({ button: 'right' });
  for (let i = 1; i <= 12; i++) await d.mouse.move(c.x - i * 10, c.y + i * 6);
  await d.mouse.up({ button: 'right' });
  await wait(400);
  const panned = await hash(d);
  check(panned !== orbited, 'a right-button drag moves it');

  await d.mouse.move(c.x, c.y);
  await d.mouse.wheel(0, -500);
  await wait(500);
  const zoomed = await hash(d);
  check(zoomed !== panned, 'the wheel zooms');

  await d.getByRole('button', { name: 'Fit', exact: true }).click();
  await wait(500);
  const fitted = await hash(d);
  check(fitted !== zoomed, 'Fit frames the whole model again');
  await d.screenshot({ path: path.join(shots, 'web-page-desktop-fit.png') });

  // a saved scene: its camera and its own look
  await d.getByRole('button', { name: 'Overview', exact: true }).click();
  await wait(500);
  const overview = await hash(d);
  check((await d.locator('#scenes button[aria-pressed=true]').textContent()) === 'Overview' && overview !== fitted, 'a scene button goes to that scene and marks itself');
  const withBlock = overview;
  await d.getByRole('button', { name: 'Tower only', exact: true }).click();
  await wait(500);
  const towerOnly = await hash(d);
  check(towerOnly !== withBlock, 'a scene that hides the block shows without it, in its own style');
  await d.screenshot({ path: path.join(shots, 'web-page-desktop-scene.png') });
  await d.getByRole('button', { name: 'Close on block', exact: true }).click();
  await wait(500);
  check((await hash(d)) !== withBlock, 'the third scene is its own camera, with the block back');

  // nothing is editable: keys and clicks change nothing on the page
  await d.evaluate(() => document.activeElement?.blur()); // Enter on a focused scene button would (rightly) pick that scene again
  await wait(1500); // the camera has settled
  const dom = await d.evaluate(() => document.body.innerHTML.length);
  const before = await hash(d);
  await d.mouse.click(c.x, c.y);
  for (const k of ['l', 'r', 'm', 'e', 'p', 'Delete', 'Backspace', 'Control+z', 'Control+s', 'Enter', 'Escape']) await d.keyboard.press(k);
  await wait(400);
  check((await hash(d)) === before && (await d.evaluate(() => document.body.innerHTML.length)) === dom, 'a click and every tool key change nothing: the model cannot be edited');
  check(!(await d.evaluate(() => '__TAURI_INTERNALS__' in window || typeof window.__sketchcraft !== 'undefined')), 'no editing engine or app is in the page');

  // auto-rotate turns by itself, and stops when taken hold of
  const still = await hash(d);
  await d.getByRole('button', { name: 'Auto-rotate', exact: true }).click();
  await wait(900);
  check((await hash(d)) !== still && (await d.getByRole('button', { name: 'Auto-rotate', exact: true }).getAttribute('aria-pressed')) === 'true', 'Auto-rotate turns the model on its own');
  await d.mouse.move(c.x, c.y);
  await d.mouse.down();
  await d.mouse.up();
  await wait(300);
  check((await d.getByRole('button', { name: 'Auto-rotate', exact: true }).getAttribute('aria-pressed')) === 'false', 'taking hold of the model stops it turning');

  const own = requested.filter((u) => !u.startsWith(URL_PAGE) && !u.startsWith('data:'));
  check(own.length === 0, 'the page asked for nothing but its own files', own.join(', '));
  check(asked.every((n) => ['index.html', 'viewer.css', 'viewer.js', 'model.js'].includes(n)), `the server saw only the four files (${[...new Set(asked)].join(', ')})`);
  check(bad.length === 0, 'no script errors and no content security policy refusals', bad.join(' | '));
  await dctx.close();
}

// ---- a phone, with fingers
{
  const pctx = await b.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const ph = await pctx.newPage();
  const bad = watch(ph, 'phone');
  await ph.goto(URL_PAGE);
  await settle(ph);
  await ph.screenshot({ path: path.join(shots, 'web-page-phone.png') });
  const cdp = await pctx.newCDPSession(ph);
  const c = await centre(ph);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  /** fingers from `a` to `b` (lists of points), in steps */
  const drag = async (a, z, steps = 14) => {
    await touch('touchStart', a);
    for (let i = 1; i <= steps; i++) await touch('touchMove', a.map(([x, y], k) => [x + ((z[k][0] - x) * i) / steps, y + ((z[k][1] - y) * i) / steps]));
    await touch('touchEnd', []);
    await wait(500);
  };
  const first = await hash(ph);
  await drag([[c.x - 40, c.y]], [[c.x + 70, c.y + 20]]);
  const orbited = await hash(ph);
  check(orbited !== first, 'one finger turns the model');
  await drag([[c.x - 40, c.y + 80], [c.x + 40, c.y + 80]], [[c.x - 65, c.y + 80], [c.x + 65, c.y + 80]]);
  const pinched = await hash(ph);
  check(pinched !== orbited, 'two fingers pinching zoom');
  await drag([[c.x - 40, c.y + 80], [c.x + 40, c.y + 80]], [[c.x + 20, c.y + 20], [c.x + 100, c.y + 20]]);
  const moved = await hash(ph);
  check(moved !== pinched, 'two fingers moving together move the model');
  const bar = await ph.locator('#scenes').boundingBox();
  check(bar.x >= 0 && bar.x + bar.width <= 391, 'the scene buttons fit a phone, scrolling when they have to');
  await ph.getByRole('button', { name: 'Overview', exact: true }).tap();
  await wait(500);
  check((await ph.locator('#scenes button[aria-pressed=true]').textContent()) === 'Overview', 'a scene button works by touch');
  await ph.screenshot({ path: path.join(shots, 'web-page-phone-scene.png') });
  check(bad.length === 0, 'no errors on the phone', bad.join(' | '));
  await pctx.close();
}

// ---- straight from disk: no server, a file:// page
{
  const fctx = await b.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 } });
  const f = await fctx.newPage();
  const bad = watch(f, 'file');
  await f.goto(`file://${path.join(folder, 'index.html')}`);
  await settle(f);
  const first = await hash(f);
  const c = await centre(f);
  await f.mouse.move(c.x, c.y);
  await f.mouse.down();
  for (let i = 1; i <= 10; i++) await f.mouse.move(c.x + i * 14, c.y + i * 4);
  await f.mouse.up();
  await wait(400);
  check((await hash(f)) !== first && (await f.locator('#notice').isHidden()), 'opened from disk (file://) the model shows and turns, with no server');
  await f.screenshot({ path: path.join(shots, 'web-page-file.png') });
  check(bad.length === 0, 'no errors when opened from disk', bad.join(' | '));
  await fctx.close();
}

// ---- a page that cannot read its model says so, in its own words
{
  const broken = path.join(out, 'broken');
  fs.cpSync(folder, broken, { recursive: true });
  fs.writeFileSync(path.join(broken, 'model.js'), 'window.SKETCHCRAFT_PAGE={"format":99};\n');
  const bctx = await b.newContext({ viewport: { width: 1000, height: 700 } });
  const g = await bctx.newPage();
  await g.goto(`file://${path.join(broken, 'index.html')}`);
  await g.locator('#notice').waitFor({ state: 'visible', timeout: 8000 });
  check(/could not read its model/.test((await g.locator('#notice').textContent()) ?? ''), 'a page whose model cannot be read says so');
  await bctx.close();
}

// ---- a long, hostile name stays text
{
  await X({ cmd: 'new' });
  const f = (await X({ cmd: 'rect', from: [0, 0, 0], to: [2, 2, 0] })).face;
  await X({ cmd: 'pushpull', face: f, distance: 1 });
  const r = await X({ cmd: 'export_web', path: path.join(out, 'hostile'), title: `</title><img src=x onerror=alert(1)>${LONG}`, assets: [{ name: 'index.html', data: '<title>{{title}}</title>' }, { name: 'viewer.js', data: '' }, { name: 'viewer.css', data: '' }] });
  const t = fs.readFileSync(path.join(out, 'hostile/index.html'), 'utf8');
  check(r.ok && !/<img/.test(t) && t.includes('&lt;/title&gt;') && t.length > 20, 'a hostile model name is escaped in the title');
}

server.close();
await b.close();
check(problems.length === 0, 'the app itself had no script errors', problems.join(' | '));
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
