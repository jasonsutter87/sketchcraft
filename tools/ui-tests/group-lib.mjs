// What the Build with friends browser suites (group-build.mjs, ai-peer.mjs) share: finding and starting a partyparrot
// server and a dev page with the browser engine, a person's window, and the dialog's steps.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../demos/lib.mjs';

// a checkout beside the other companies' folders: from the main checkout, or from a worktree under .claude/worktrees
export const PARROT_DIR =
  process.env.PARTYPARROT_DIR ??
  ['../../werbosLLM/partyparrot', '../../../../../werbosLLM/partyparrot'].map((d) => path.resolve(ROOT, d)).find((d) => fs.existsSync(path.join(d, 'src/server.ts'))) ??
  '';
export const ENGINE_FILE = path.join(ROOT, 'app/public/engine/sketchcraft_web.wasm');
export const VIEWPORT = { width: 1400, height: 900 };

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const until = async (fn, ms = 15000) => {
  for (let t = 0; t < ms; t += 100) {
    if (await fn().catch(() => false)) return true;
    await wait(100);
  }
  return false;
};

/** `check(ok, what, more)` prints and counts failures; `failures()` says how many. */
export function checker() {
  let failed = 0;
  return {
    check(ok, what, more = '') {
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !more ? '' : `: ${more}`}`);
      if (!ok) failed++;
    },
    failures: () => failed,
  };
}

// GROUP_SERVER runs the rooms on a server that is already up (e.g. the free relay, wss://…) instead of a local partyparrot
const REMOTE_SERVER = process.env.GROUP_SERVER ?? '';

/** Says why the suite can't run here (partyparrot's repository is private: CI has no copy), or null. */
export const skipReason = () =>
  (!PARROT_DIR && !REMOTE_SERVER) || spawnSync('bun', ['--version']).status !== 0 || !fs.existsSync(ENGINE_FILE)
    ? `needs partyparrot (set PARTYPARROT_DIR to a checkout), bun and ${path.relative(ROOT, ENGINE_FILE)}`
    : null;

const reachable = (url) => fetch(url, { signal: AbortSignal.timeout(800) }).then(() => true, () => false);

/** Starts partyparrot and a dev page on the given ports; `stop()` ends only what this started (by pid). */
export async function startServers({ parrotPort, pagePort, docPrefix }) {
  const kids = [];
  const stop = () => kids.forEach((k) => k.kill());
  process.on('exit', stop);
  const start = (cmd, args, opts) => {
    const k = spawn(cmd, args, { stdio: 'ignore', ...opts });
    k.on('error', () => {});
    kids.push(k);
    return k;
  };
  if (!REMOTE_SERVER) start('bun', ['run', 'src/server.ts'], { cwd: PARROT_DIR, env: { ...process.env, PORT: String(parrotPort) } });
  start('npx', ['vite', '--host', '127.0.0.1', '--port', String(pagePort), '--strictPort'], {
    cwd: path.join(ROOT, 'app'),
    env: { ...process.env, VITE_ENGINE: 'wasm', SKETCHCRAFT_DEV_PORT: String(pagePort), SKETCHCRAFT_DOC: path.join(fs.mkdtempSync(path.join(os.tmpdir(), docPrefix)), 'live.sketchcraft') },
  });
  const page = `http://127.0.0.1:${pagePort}/`;
  for (let i = 0; i < 80 && !((await reachable(page)) && (REMOTE_SERVER || (await reachable(`http://127.0.0.1:${parrotPort}/`)))); i++) await wait(500);
  return { page, server: REMOTE_SERVER || `ws://127.0.0.1:${parrotPort}`, stop, pids: kids.map((k) => k.pid) };
}

/** A person: their own window, with the model empty. */
export async function person(browser, page, name, problems) {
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
  await p.goto(page);
  await p.waitForSelector('.viewport canvas', { state: 'attached' });
  await p.waitForFunction(() => typeof window.__sketchcraftRun === 'function');
  return { name, p, ctx };
}

export async function openDialog(who) {
  await who.p.locator('[role=menubar] button[data-menu="file"]').click();
  await who.p.locator('[data-action="file.groupbuild"]').click();
  await who.p.waitForSelector('.group-dialog');
}
async function fill(who, server, { name, color }) {
  await who.p.getByTestId('group-name').fill(name);
  if (color != null) await who.p.locator('.group-swatch').nth(color).click();
  await who.p.getByTestId('group-server').fill(server);
}
/** Makes a room; gives its code. */
export async function create(who, server, room) {
  await openDialog(who);
  await fill(who, server, { name: who.name, color: 0 });
  await who.p.getByTestId('group-room-name').fill(room);
  await who.p.getByTestId('group-go').click();
  await who.p.getByTestId('group-made-code').waitFor();
  const code = (await who.p.getByTestId('group-made-code').innerText()).trim();
  await who.p.getByRole('button', { name: 'Done' }).click();
  return code;
}
export async function join(who, server, code, color) {
  await openDialog(who);
  await who.p.getByTestId('group-tab-join').click();
  await fill(who, server, { name: who.name, color });
  await who.p.getByTestId('group-code-input').fill(code);
  await who.p.getByTestId('group-go').click();
  await who.p.waitForSelector('.group-dialog', { state: 'detached' });
}
export const people = (who) => who.p.getByTestId('group-person').count();
export const remotes = (who) => who.p.evaluate(() => window.__sketchcraftLive.current.presence?.remotes ?? []);
export const X = (who, cmd) => who.p.evaluate((c) => window.__sketchcraftRun(c), cmd);
// the faces are asked of the engine as a command, not as the page's scene: the page's scene reads are a delta from the last one, so a test that took one would leave the view's own copy a change short
export const scene = (who) => X(who, { cmd: 'faces' });
export const faces = async (who) => (await scene(who)).faces.length;
