#!/usr/bin/env node
// File > Build with friends… (#673): three real pages in one room on a real partyparrot server. One creates the room, one
// joins it, a box drawn in one shows in the other, push/pull and the pointer and the selection cross, a person who joins late
// gets the model, a guest can't run what a plugin couldn't, and the host leaving leaves guests their copy.
//   node tools/ui-tests/run.mjs group-build        (or: node tools/ui-tests/group-build.mjs)
// It starts what it needs: a partyparrot server (a checkout at PARTYPARROT_DIR, default the sibling werbosLLM/partyparrot,
// with `bun` installed) and a dev page with the browser engine (app/public/engine/sketchcraft_web.wasm), each on a spare
// port, so it needs no bridge. Without them it says so and passes (partyparrot's repository is private: CI has no copy).
//   GROUP_SHOTS=dir  also saves screenshots there.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, ROOT } from '../demos/lib.mjs';

// a checkout beside the other companies' folders: from the main checkout, or from a worktree under .claude/worktrees
const PARROT_DIR =
  process.env.PARTYPARROT_DIR ??
  ['../../werbosLLM/partyparrot', '../../../../../werbosLLM/partyparrot'].map((d) => path.resolve(ROOT, d)).find((d) => fs.existsSync(path.join(d, 'src/server.ts'))) ??
  '';
const PARROT_PORT = Number(process.env.GROUP_PARROT_PORT ?? 8788);
const PAGE_PORT = Number(process.env.GROUP_PAGE_PORT ?? 8094);
// GROUP_SERVER runs the rooms on a server that is already up (e.g. the free relay, wss://…) instead of a local partyparrot
const REMOTE_SERVER = process.env.GROUP_SERVER ?? '';
const SERVER = REMOTE_SERVER || `ws://127.0.0.1:${PARROT_PORT}`;
const PAGE = `http://127.0.0.1:${PAGE_PORT}/`;
const ENGINE_FILE = path.join(ROOT, 'app/public/engine/sketchcraft_web.wasm');
const SHOTS = process.env.GROUP_SHOTS;
const VIEWPORT = { width: 1400, height: 900 };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, what, more = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !more ? '' : `: ${more}`}`);
  if (!ok) failed++;
};
const until = async (fn, ms = 15000) => {
  for (let t = 0; t < ms; t += 100) {
    if (await fn().catch(() => false)) return true;
    await wait(100);
  }
  return false;
};

if ((!PARROT_DIR && !REMOTE_SERVER) || spawnSync('bun', ['--version']).status !== 0 || !fs.existsSync(ENGINE_FILE)) {
  console.log(`skip: needs partyparrot (set PARTYPARROT_DIR to a checkout), bun and ${path.relative(ROOT, ENGINE_FILE)}`);
  process.exit(0);
}
const kids = [];
const stop = () => kids.forEach((k) => k.kill());
process.on('exit', stop);
const start = (cmd, args, opts) => {
  const k = spawn(cmd, args, { stdio: 'ignore', ...opts });
  k.on('error', () => {});
  kids.push(k);
};
const reachable = (url) => fetch(url, { signal: AbortSignal.timeout(800) }).then(() => true, () => false);

if (!REMOTE_SERVER) start('bun', ['run', 'src/server.ts'], { cwd: PARROT_DIR, env: { ...process.env, PORT: String(PARROT_PORT) } });
start('npx', ['vite', '--host', '127.0.0.1', '--port', String(PAGE_PORT), '--strictPort'], {
  cwd: path.join(ROOT, 'app'),
  env: { ...process.env, VITE_ENGINE: 'wasm', SKETCHCRAFT_DEV_PORT: String(PAGE_PORT), SKETCHCRAFT_DOC: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'group-build-')), 'live.sketchcraft') },
});
for (let i = 0; i < 80 && !((await reachable(PAGE)) && (REMOTE_SERVER || (await reachable(`http://127.0.0.1:${PARROT_PORT}/`)))); i++) await wait(500);

const browser = await launch();
const problems = [];

/** A person: their own window, with the model empty. */
async function person(name) {
  const ctx = await browser.newContext({ locale: 'en-US', viewport: VIEWPORT });
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('sketchcraft.help', 'off');
    localStorage.setItem('sketchcraft.onboarded', '1');
    localStorage.setItem('sketchcraft.lessonsDone', '[]');
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => problems.push(`${name}: ${e}`));
  await p.goto(PAGE);
  await p.waitForSelector('.viewport canvas', { state: 'attached' });
  await p.waitForFunction(() => typeof window.__sketchcraftRun === 'function');
  return { name, p, ctx };
}
const X = (who, cmd) => who.p.evaluate((c) => window.__sketchcraftRun(c), cmd);
const faces = async (who) => (await who.p.evaluate(() => window.__sketchcraftLoadScene())).faces.length;
/** the model's shape as one string: what a face is and how big, so two copies match only when they are the same model */
const shape = async (who) => (await who.p.evaluate(() => window.__sketchcraftLoadScene())).faces.map((f) => `${f.id}:${f.area.toFixed(3)}`).sort().join(',');
const shot = async (who, file) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), who.p.screenshot({ path: path.join(SHOTS, file) }));

async function openDialog(who) {
  await who.p.locator('[role=menubar] button[data-menu="file"]').click();
  await who.p.locator('[data-action="file.groupbuild"]').click();
  await who.p.waitForSelector('.group-dialog');
}
async function fill(who, { name, color }) {
  await who.p.getByTestId('group-name').fill(name);
  if (color != null) await who.p.locator('.group-swatch').nth(color).click();
  await who.p.getByTestId('group-server').fill(SERVER);
}
async function create(who, room) {
  await openDialog(who);
  await fill(who, { name: who.name, color: 0 });
  await who.p.getByTestId('group-room-name').fill(room);
  await who.p.getByTestId('group-go').click();
  await who.p.getByTestId('group-made-code').waitFor();
  const code = (await who.p.getByTestId('group-made-code').innerText()).trim();
  await who.p.getByRole('button', { name: 'Done' }).click();
  return code;
}
async function join(who, code, color) {
  await openDialog(who);
  await who.p.getByTestId('group-tab-join').click();
  await fill(who, { name: who.name, color });
  await who.p.getByTestId('group-code-input').fill(code);
  await who.p.getByTestId('group-go').click();
  await who.p.waitForSelector('.group-dialog', { state: 'detached' });
}
const people = (who) => who.p.getByTestId('group-person').count();
const remotes = (who) => who.p.evaluate(() => window.__sketchcraftLive.current.presence?.remotes ?? []);

try {
  const ana = await person('Ana');
  const ben = await person('Ben');

  // ---- create and join
  const code = await create(ana, 'Studio');
  check(/^[A-HJ-KM-NP-Z2-9]{8}$/.test(code), 'the room code is eight letters and numbers, without look-alikes', code);
  check(await until(async () => (await ana.p.getByTestId('group-bar-code').innerText()).trim() === code), 'the bar shows the code');
  await join(ben, code, 1);
  check(await until(async () => (await people(ana)) === 2 && (await people(ben)) === 2), 'both see two builders in the bar');
  check(await until(async () => (await ben.p.locator('.group-bar-name').innerText()).trim() === 'Studio'), "the guest's bar shows the room's name");

  // ---- a box drawn in A shows in B
  const box = (await X(ana, { cmd: 'rect', from: [0, 0, 0], to: [2, 2, 0] })).face;
  await X(ana, { cmd: 'pushpull', face: box, distance: 2 });
  check(await until(async () => (await faces(ben)) === (await faces(ana)) && (await faces(ana)) >= 6), 'a box built by the host shows in the guest');

  // ---- and B's push/pull shows in A (it runs on the host first)
  check(await until(async () => (await shape(ana)) === (await shape(ben))), 'both copies are the same model');
  const was = await shape(ana);
  const top = (await ben.p.evaluate(() => window.__sketchcraftLoadScene())).faces.find((f) => f.normal[2] > 0.9 && f.id !== box);
  const reply = await X(ben, { cmd: 'pushpull', face: top.id, distance: 1 });
  check(reply.ok, "the guest's push/pull is accepted", reply.error);
  check(await until(async () => (await shape(ana)) !== was && (await shape(ana)) === (await shape(ben))), "the host has the guest's change, and both copies match");

  // ---- the guest's pointer and selection show in the host
  await ben.p.mouse.move(700, 450);
  await ben.p.mouse.move(720, 470);
  await X(ben, { cmd: 'select_faces', faces: [top.id] }).catch(() => {});
  await ben.p.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a');
  check(await until(async () => (await remotes(ana)).some((r) => r.name === 'Ben' && r.cursor && !r.cursor.off)), "the guest's pointer shows in the host's view");
  check(await until(async () => (await remotes(ana)).some((r) => r.name === 'Ben' && (r.cursor?.sel?.faces.length ?? 0) > 0)), "the guest's selection reaches the host");
  check(await until(async () => (await ana.p.locator('.peer-tag').filter({ hasText: 'Ben' }).count()) === 1), "the guest's name tag is in the host's view");
  await wait(500);
  await shot(ana, '1-host-sees-guest.png');
  await shot(ben, '2-guest-view.png');
  await shot(ben, '5-guest-room-name.png');

  // ---- a late joiner gets the model
  const cam = await person('Cam');
  await join(cam, code, 2);
  check(await until(async () => (await shape(cam)) === (await shape(ana))), 'a person who joins late gets the model as it is now');
  check(await until(async () => (await people(ana)) === 3), 'the host sees three builders');
  await shot(cam, '3-late-joiner.png');

  // ---- a guest can't do what a plugin couldn't
  const refused = await cam.p.evaluate(async () => {
    const { exec } = await import('/src/engine.ts');
    return Promise.all([exec({ cmd: 'open', path: '/etc/passwd' }), exec({ cmd: 'undo' }), exec({ cmd: 'new' })]);
  });
  check(refused.every((r) => r.ok === false), "a guest's open, undo and new are refused", JSON.stringify(refused));

  // ... even sent by hand, bypassing the app: the host's own check refuses
  const hostile = await ben.p.evaluate(
    async ({ server, code }) => {
      const { roomIdFor } = await import('/src/group/code.ts');
      const { Clock, envelope, nudge, newUlid } = await import('/src/group/wire.ts');
      const room = await roomIdFor(code);
      const me = newUlid();
      const clock = new Clock();
      const ws = new WebSocket(`${server}/p/${room}`);
      const answers = [];
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        const v = m.payload?.value;
        if (m.type === 'nudge' && m.payload?.prop === 'op') answers.push(...(v.res ?? []).filter((a) => a.to === me));
      };
      await new Promise((r) => (ws.onopen = r));
      ws.send(JSON.stringify(envelope(clock, 'hello', room, me, { userId: me, displayName: 'Mallory', color: '#E84545', clientVersion: 'test' }, 0)));
      await new Promise((r) => setTimeout(r, 400));
      let rid = 1;
      for (const cmd of [{ cmd: 'install_plugin', data: 'AAAA' }, { cmd: 'open', data: '{}' }, { cmd: 'save', path: '/tmp/x' }, { cmd: 'plugins' }]) ws.send(JSON.stringify(nudge(clock, room, me, 'req', { rid: rid++, cmd })));
      await new Promise((r) => setTimeout(r, 1500));
      ws.close();
      return answers;
    },
    { server: SERVER, code },
  );
  check(hostile.length >= 3 && hostile.every((a) => a.ok === false), "the host refuses a hand-made install, open and save", JSON.stringify(hostile));
  check((await faces(ana)) >= 6, "and the host's model is untouched");

  // ---- the host leaves: the guests keep their copy
  const had = await faces(ben);
  await ana.p.getByTestId('group-leave').click();
  check(await until(async () => (await ben.p.getByTestId('group-bar').getAttribute('data-phase')) === 'host-left'), 'the guest sees that the host left');
  check((await faces(ben)) === had, 'and keeps the model');
  check(await ben.p.getByRole('button', { name: 'Save as…' }).isVisible(), 'and is offered Save as…');
  await shot(ben, '4-host-left.png');
  check(problems.length === 0, 'no page errors', problems.join(' | '));
} finally {
  await browser.close();
  stop();
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
