#!/usr/bin/env node
// The hosted viewer (#652, app/src/viewer/shell.ts), as a person meets it: a model from a file they pick or drop, and from a link
// (#src=). Serves the built shell on SHELL_PORT (default 5542) and a model server with CORS on MODEL_PORT (5541); the link tests
// use a made-up public host that the browser is answered for by Playwright, because the viewer refuses the local server (correctly:
// it is loopback) and that refusal is itself a test. Also opens the folder File > Export > Web page writes, to see it still works.
//   cd app && npm run build:viewer && npx vite build --config vite.viewer.config.ts
//   node tools/ui-tests/online-viewer.mjs          (SHOT_DIR keeps the pictures; needs no bridge and no engine)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../demos/lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHELL_DIR = process.env.SHELL_DIR ?? path.join(ROOT, 'app/dist-viewer');
const EXPORT_DIR = path.join(ROOT, 'app/public/export-viewer');
const HUT = fs.readFileSync(path.join(ROOT, 'tools/ui-tests/fixtures/online-viewer-hut.json'));
const SHELL_PORT = Number(process.env.SHELL_PORT ?? 5542);
const MODEL_PORT = Number(process.env.MODEL_PORT ?? 5541);
const shots = process.env.SHOT_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), 'sc-viewer-shots-'));
fs.mkdirSync(shots, { recursive: true });
let failed = 0;
const check = (ok, what, more = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${!ok && more ? ` (${more})` : ''}`);
  if (!ok) failed++;
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const CORS = { 'access-control-allow-origin': '*' };

// the shell, as a static host serves it
const shell = http.createServer((req, res) => {
  const file = path.join(SHELL_DIR, req.url === '/' || req.url.startsWith('/#') || req.url.startsWith('/?') ? 'index.html' : req.url.split(/[?#]/)[0]);
  if (!file.startsWith(SHELL_DIR) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
});
// a model server with CORS: the viewer must never reach it (loopback)
let modelRequests = 0;
const models = http.createServer((_req, res) => {
  modelRequests++;
  res.writeHead(200, { ...CORS, 'content-type': 'application/json' }).end(HUT);
});
await Promise.all([new Promise((r) => shell.listen(SHELL_PORT, '127.0.0.1', r)), new Promise((r) => models.listen(MODEL_PORT, '127.0.0.1', r))]);

const withModel = (over) => Buffer.from(JSON.stringify({ ...JSON.parse(HUT), ...over }));
const b = await launch();
const ctx = await b.newContext({ locale: 'en-US', viewport: { width: 1200, height: 800 } });
const dialogs = [];
const open = async (hash = '') => {
  const p = await ctx.newPage();
  p.on('dialog', (d) => (dialogs.push(d.message()), d.dismiss()));
  await p.goto(`http://127.0.0.1:${SHELL_PORT}/${hash}`);
  return p;
};
const settle = (p) => p.waitForTimeout(700);
const publicHost = (p, host, body, init = {}) => p.route(`https://${host}/**`, (r) => r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8' }, body, ...init }));
const text = (p, sel) => p.locator(sel).innerText();

// 1. the first screen, and a model from a file
{
  const p = await open();
  check((await p.title()) === 'SketchCraft viewer', 'the tab is ours');
  check(await p.locator('#gate').isVisible(), 'the first screen offers a file');
  check(!(await p.locator('.tools').isVisible()), 'the view controls stay out of the way until there is a model');
  await p.screenshot({ path: path.join(shots, '1-first-screen.png') });
  await p.locator('#file').setInputFiles({ name: 'hut.json', mimeType: 'application/json', buffer: withModel({ title: '<b>SketchCraft: Official</b>' }) });
  await settle(p);
  check((await p.locator('#stage canvas').count()) === 1, 'a picked file is drawn');
  check((await text(p, '#source')) === 'Model from a file on this device.', 'the source is named for a file', await text(p, '#source'));
  check((await p.title()) === 'SketchCraft viewer', "the model's own title never replaces the tab");
  check((await p.locator('body').innerText()).includes('Official') === false, "the model's title is shown nowhere as ours");
  check(await p.locator('#source-bar').isVisible(), 'the source line is on screen');
  await p.close();
}

// 2. a file dropped on the page
{
  const p = await open();
  await p.evaluate((json) => {
    const dt = new DataTransfer();
    dt.items.add(new File([json], 'hut.json', { type: 'application/json' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, HUT.toString());
  await settle(p);
  check((await p.locator('#stage canvas').count()) === 1, 'a dropped file is drawn');
  await p.close();
}

// 3. a model from a link: shown, with whose it is
{
  const p = await ctx.newPage();
  p.on('dialog', (d) => (dialogs.push(d.message()), d.dismiss()));
  const seen = [];
  await p.route('https://my-bucket.s3.amazonaws.com/**', (r) => {
    seen.push(r.request());
    return r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8' }, body: withModel({ title: 'Totally SketchCraft', href: 'https://evil.example', scenes: [{ name: '<img src=x onerror=alert(1)>', camera: { eye: [3, -14, 5], target: [3, 2, 1.5], fov: 35 }, picture: 0 }] }) });
  });
  await p.goto(`http://127.0.0.1:${SHELL_PORT}/#src=https://my-bucket.s3.amazonaws.com/hut.json`);
  await settle(p);
  check((await p.locator('#stage canvas').count()) === 1, 'a model from a link is drawn');
  check((await text(p, '#source')).startsWith('Model from my-bucket.s3.amazonaws.com.'), 'the source host is shown', await text(p, '#source'));
  check((await p.title()) === 'SketchCraft viewer', 'the tab stays ours for a link too');
  check(seen.length === 1 && (await seen[0].allHeaders()).cookie === undefined && (await seen[0].allHeaders()).referer === undefined, 'no cookies and no referrer go with the request');
  check((await p.locator('a').count()) === 1 && (await p.locator('a').getAttribute('href')) === 'https://trysketchcraft.com', 'the only link on the page is ours');
  check(dialogs.length === 0, 'nothing in the model ran');
  check((await p.locator('#scenes button').count()) === 1 && (await p.locator('#scenes img').count()) === 0, "a scene name is text, not markup");
  await p.screenshot({ path: path.join(shots, '2-loaded-from-link.png') });
  // the source line and the controls do not cover each other, on a phone too
  const bar = await p.locator('#source-bar').boundingBox();
  const tools = await p.locator('.tools').boundingBox();
  check(!!bar && !!tools && tools.y >= bar.y + bar.height, 'the source line and the view controls do not overlap');
  await p.setViewportSize({ width: 390, height: 780 });
  await p.waitForTimeout(300);
  const barPhone = await p.locator('#source-bar').boundingBox();
  const toolsPhone = await p.locator('.tools').boundingBox();
  check(!!barPhone && !!toolsPhone && toolsPhone.y >= barPhone.y + barPhone.height, 'nor on a phone');
  await p.screenshot({ path: path.join(shots, '2b-loaded-phone.png') });
  await p.close();
}

// 3b. embedded (#src=<link>&embed=1, the Warehouse's 3D preview in an iframe): less chrome, the same guards
{
  const p = await ctx.newPage();
  await publicHost(p, 'my-bucket.s3.amazonaws.com', withModel({}));
  await p.setViewportSize({ width: 480, height: 360 });
  await p.goto(`http://127.0.0.1:${SHELL_PORT}/#src=${encodeURIComponent('https://my-bucket.s3.amazonaws.com/hut.json')}&embed=1`);
  await settle(p);
  check((await p.locator('#stage canvas').count()) === 1, 'an embedded model is drawn');
  check(await p.evaluate(() => document.body.classList.contains('embedded')), 'the page knows it is embedded');
  check((await text(p, '#source')).startsWith('Model from my-bucket.s3.amazonaws.com.') && (await p.locator('#source-bar').isVisible()), 'the source host stays on screen when embedded');
  check(!(await p.locator('#another').isVisible()) && !(await p.locator('.credit').isVisible()), 'no other-model button and no credit over a small picture');
  const bar = await p.locator('#source-bar').boundingBox();
  check(!!bar && bar.y > 300 && bar.height < 40, 'the source line is a small strip along the bottom', JSON.stringify(bar));
  // a WebGL canvas keeps no pixels to read back, so the picture is what the browser shows of the stage
  const pixels = async () => (await p.locator('#stage').screenshot()).toString('base64');
  const before = await pixels();
  await p.mouse.move(240, 150);
  await p.mouse.down();
  await p.mouse.move(360, 190, { steps: 8 });
  await p.mouse.up();
  await settle(p);
  check((await pixels()) !== before, 'dragging turns the embedded model');
  await p.screenshot({ path: path.join(shots, '3b-embedded.png') });
  await p.close();
  // the flag never loosens a check
  const q = await ctx.newPage();
  await q.goto(`http://127.0.0.1:${SHELL_PORT}/#src=https://localhost/hut.json&embed=1`);
  await settle(q);
  check((await text(q, '#gate-status')).startsWith('This link can’t be opened here.') && (await q.locator('#stage canvas').count()) === 0, 'embedded does not open a private host');
  await q.close();
}

// 4. links it refuses: private hosts, the model server on this machine, http
{
  for (const [name, link, shot] of [
    ['loopback (the CORS model server)', `https://127.0.0.1:${MODEL_PORT}/hut.json`, null],
    ['localhost', 'https://localhost/hut.json', null],
    ['a private network address', 'https://192.168.1.10/hut.json', '3-refused-private-host.png'],
    ['the cloud metadata address', 'https://169.254.169.254/latest/meta-data', null],
    ['an address written as a number', 'https://2130706433/hut.json', null],
    ['an IPv4-mapped IPv6 address', 'https://[::ffff:7f00:1]/hut.json', null],
    ['a name with no dot', 'https://intranet/hut.json', null],
    ['plain http', 'http://example.com/hut.json', '4-refused-http.png'],
  ]) {
    const p = await ctx.newPage();
    const outgoing = [];
    p.on('request', (r) => !r.url().startsWith(`http://127.0.0.1:${SHELL_PORT}/`) && outgoing.push(r.url()));
    await p.goto(`http://127.0.0.1:${SHELL_PORT}/#src=${link}`);
    await settle(p);
    const status = await text(p, '#gate-status');
    check(status.startsWith('This link can’t be opened here.') && (await p.locator('#stage canvas').count()) === 0, `refused: ${name}`, status);
    check(outgoing.length === 0, `no request left the page for ${name}`, outgoing.join(' '));
    if (shot) await p.screenshot({ path: path.join(shots, shot) });
    await p.close();
  }
  check(modelRequests === 0, 'the model server on this machine was never asked');
}

// 5. what a link answers that is not a model
{
  for (const [name, host, body, want, init] of [
    ['a model of another format', 'new-format.example.com', withModel({ format: 99 }), 'This model is in a format this viewer doesn’t know.'],
    ['a script', 'script.example.com', 'alert(document.cookie)', 'The model could not be loaded.'],
    ['an html page', 'html.example.com', '<script>alert(1)</script>', 'The model could not be loaded.', { headers: { ...CORS, 'content-type': 'text/html' } }],
    ['a missing file', 'missing.example.com', 'nope', 'The model could not be loaded.', { status: 404 }],
  ]) {
    const p = await ctx.newPage();
    p.on('dialog', (d) => (dialogs.push(d.message()), d.dismiss()));
    await publicHost(p, host, body, init);
    await p.goto(`http://127.0.0.1:${SHELL_PORT}/#src=https://${host}/m.json`);
    await settle(p);
    const status = await text(p, '#gate-status');
    check(status.startsWith(want) && (await p.locator('#stage canvas').count()) === 0, `refused: ${name}`, status);
    if (name.startsWith('a model of another')) await p.screenshot({ path: path.join(shots, '5-unknown-format.png') });
    await p.close();
  }
  // a redirect down to http
  const p = await ctx.newPage();
  await p.route('https://redirect.example.com/**', (r) => r.fulfill({ status: 302, headers: { location: 'http://elsewhere.example.org/m.json', ...CORS } }));
  await p.goto(`http://127.0.0.1:${SHELL_PORT}/#src=https://redirect.example.com/m.json`);
  await settle(p);
  check((await p.locator('#stage canvas').count()) === 0 && (await text(p, '#gate-status')) !== '', 'a redirect down to http shows no model', await text(p, '#gate-status'));
  await p.close();
  check(dialogs.length === 0, 'nothing in any answer ran');
}

// 6. the folder File > Export > Web page writes still opens from disk (the exported viewer, now fed by embedded.ts)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-folder-'));
  for (const f of ['viewer.js', 'viewer.css']) fs.copyFileSync(path.join(EXPORT_DIR, f), path.join(dir, f));
  const page = fs.readFileSync(path.join(ROOT, 'app/src/viewer/page.html'), 'utf8').replace('{{title}}', 'Hut').replace(/\{\{(\w+)\}\}/g, 'x');
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  fs.writeFileSync(path.join(dir, 'model.js'), `window.SKETCHCRAFT_PAGE=${HUT.toString()};\n`);
  const p = await ctx.newPage();
  await p.goto(`file://${dir}/index.html`);
  await settle(p);
  check((await p.locator('#stage canvas').count()) === 1 && (await p.title()) === 'Hut', 'the exported folder still opens from disk, under its own title');
  await p.close();
}

await b.close();
shell.close();
models.close();
console.log(failed ? `${failed} failed` : 'all passed', `(pictures in ${shots})`);
process.exit(failed ? 1 : 0);
