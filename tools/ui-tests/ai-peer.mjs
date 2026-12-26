#!/usr/bin/env node
// An AI in a Build with friends room (#685): a headless guest (tools/group/peer.ts, run with bun) joins a room a real page
// made, and is driven over its local HTTP API. It says hi and the host sees it in the chat, it moves its cursor and the host
// sees its name tag, it draws a box through the host (so the host's model gets it), the host chats back and the peer's
// /state shows it, and every command in tools/group/README.md goes through the room and works (or is refused as the host's rules say).
//   node tools/ui-tests/run.mjs ai-peer        (or: node tools/ui-tests/ai-peer.mjs)
// Needs what group-build.mjs needs (partyparrot checkout, bun, the browser engine's wasm); without them it says so and is skipped.
//   AIPEER_SHOTS=dir  also saves screenshots there.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { launch, ROOT } from '../demos/lib.mjs';
import { checker, create, faces, join as joinRoom, people, person, remotes, scene, skipReason, startServers, until, wait } from './group-lib.mjs';

const PARROT_PORT = Number(process.env.AIPEER_PARROT_PORT ?? 5544);
const PAGE_PORT = Number(process.env.AIPEER_PAGE_PORT ?? 8097);
const CONTROL_PORT = Number(process.env.AIPEER_CONTROL_PORT ?? 8797);
const SHOTS = process.env.AIPEER_SHOTS;
const API = `http://127.0.0.1:${CONTROL_PORT}`;

const { check, failures } = checker();
const skip = skipReason();
if (skip) {
  console.log(`skip: ${skip}`);
  process.exit(77);
}
const servers = await startServers({ parrotPort: PARROT_PORT, pagePort: PAGE_PORT, docPrefix: 'ai-peer-' });
const browser = await launch();
const problems = [];
let peerProc = null;
const stopAll = () => peerProc?.kill();
process.on('exit', stopAll);

const get = (p) => fetch(API + p).then((r) => r.json());
const post = (p, body) => fetch(API + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const cmd = (c) => post('/cmd', { cmd: c });
const shot = async (who, file) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), who.p.screenshot({ path: path.join(SHOTS, file) }));

/** The peer, as the README says to start it. Resolves when it says it is ready. */
function startPeer(code) {
  return new Promise((resolve, reject) => {
    peerProc = spawn('bun', [path.join(ROOT, 'tools/group/peer.ts'), '--code', code, '--server', servers.server, '--port', String(CONTROL_PORT), '--name', 'Claude', '--color', '#8A6FE8'], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    peerProc.stdout.on('data', (d) => {
      out += d;
      if (out.includes('ready:')) resolve(out);
    });
    peerProc.on('exit', (c) => reject(new Error(`the peer exited (${c}): ${out}`)));
  });
}

try {
  const ana = await person(browser, servers.page, 'Ana', problems);
  // a window that hit an error (React's error screen) is a failure, even when the page itself throws nothing
  const broke = () => ana.p.getByText('hit a problem drawing').count();
  const code = await create(ana, servers.server, 'Studio');
  await startPeer(code);
  check(await until(async () => (await get('/state')).phase === 'live'), 'the peer joined the room and has the model (live)');
  check(await until(async () => (await people(ana)) === 2), "the host's bar shows two builders");
  const st = await get('/state');
  check(st.people.length === 2 && st.people.some((p) => p.host && p.name === 'Ana') && st.people.some((p) => p.you && p.name === 'Claude'), '/state lists the host and the peer', JSON.stringify(st.people));

  // ---- chat: peer to host
  await ana.p.getByTestId('group-chat-toggle').click();
  check((await post('/say', { text: 'Hi Ana, I am Claude. What shall we build?' })).ok, '/say is accepted');
  check(await until(async () => (await ana.p.getByTestId('group-chat-line').filter({ hasText: 'What shall we build?' }).count()) === 1), "the host sees the peer's line in the chat");
  check((await ana.p.getByTestId('group-chat-line').first().locator('.group-chat-who').innerText()) === 'Claude', "with the peer's name");
  // markup in chat is only text
  await post('/say', { text: '<img src=x onerror=alert(1)> hello' });
  check(await until(async () => (await ana.p.getByTestId('group-chat-line').filter({ hasText: '<img src=x' }).count()) === 1) && (await ana.p.locator('.group-chat img').count()) === 0, 'markup in a line shows as text, not as a picture');

  // ---- chat: host to peer
  await ana.p.getByTestId('group-chat-input').fill('Let us build a small house.');
  await ana.p.getByTestId('group-chat-send').click();
  check(await until(async () => (await get('/state')).chat.some((l) => l.from === 'Ana' && l.text === 'Let us build a small house.')), "the host's line shows in the peer's /state");

  // ---- cursor
  check((await post('/cursor', { x: 3, y: 2, z: 0, label: 'about to draw' })).ok, '/cursor is accepted');
  check(await until(async () => (await remotes(ana)).some((r) => r.name === 'Claude' && r.cursor && r.cursor.x === 3 && !r.cursor.off)), "the host's view has the peer's pointer");
  check(await until(async () => (await ana.p.locator('.peer-tag').filter({ hasText: 'Claude' }).count()) === 1), "the host sees the peer's name tag");
  check((await ana.p.locator('.peer-tag').innerText()).includes('about to draw'), 'with the label beside it');
  check(!(await post('/cursor', { x: 'a', y: 1 })).ok, 'a cursor that is not numbers is refused');

  // ---- the box, through the host
  const rect = await cmd({ cmd: 'rect', from: [0, 0, 0], to: [6, 4, 0] });
  check(rect.ok && typeof rect.face === 'number' && rect.seq >= 1, '/cmd rect is accepted by the host, with its seq', JSON.stringify(rect));
  const pp = await cmd({ cmd: 'pushpull', face: rect.face, distance: 3 });
  check(pp.ok && pp.seq > rect.seq, '/cmd pushpull is accepted', JSON.stringify(pp));
  check(await until(async () => (await faces(ana)) >= 6), "the box is in the host's model");
  const m = await get('/state');
  check(m.model?.faces >= 6 && Array.isArray(m.model.bounds?.max), "/state's model summary counts the faces and gives bounds", JSON.stringify(m.model));
  const text = await fetch(`${API}/model`).then((r) => r.text());
  check(text.startsWith('{') && JSON.parse(text).format === 1, '/model gives the model text');
  await wait(600);
  await shot(ana, '1-host-sees-ai-peer.png');

  // ---- what the host's rules refuse
  const refused = await Promise.all([cmd({ cmd: 'undo' }), cmd({ cmd: 'open', path: '/etc/passwd' }), cmd({ cmd: 'new' }), cmd({ cmd: 'install_plugin', data: 'AAAA' })]);
  check(refused.every((r) => r.ok === false), "the peer's undo, open, new and install are refused, like any guest's", JSON.stringify(refused));

  // ---- the command examples in tools/group/README.md (the same ones, in order; each builds on the box)
  const top = (await cmd({ cmd: 'faces' })).faces.find((f) => f.normal[2] > 0.9 && f.id !== rect.face);
  const ids = {};
  const examples = [
    ['polygon', { cmd: 'polygon', points: [[10, 0, 0], [14, 0, 0], [14, 3, 0], [10, 3, 0]] }, (r) => (ids.poly = r.face)],
    ['circle', { cmd: 'circle', center: [20, 0, 0], radius: 1.5, segments: 24 }],
    ['line', { cmd: 'line', points: [[30, 0, 0], [32, 0, 0], [32, 2, 0]] }],
    ['roof', { cmd: 'roof', face: top.id, kind: 'gable', pitch: 30, overhang: 0.3 }],
    ['paint', { cmd: 'paint', ids: [rect.face], color: [0.8, 0.2, 0.2] }],
    ['group', () => ({ cmd: 'group', ids: [ids.poly], name: 'Shed' }), (r) => (ids.group = r.group)],
    ['rename', () => ({ cmd: 'rename', id: ids.group, name: 'Garden shed' })],
    ['tag', () => ({ cmd: 'tag', ids: [ids.group], tag: 'Outbuildings' })],
    ['move', () => ({ cmd: 'move', ids: [ids.group], by: [0, 8, 0] })],
    ['rotate', () => ({ cmd: 'rotate', ids: [ids.group], center: [12, 9.5, 0], angle: 45 })],
    ['scale', () => ({ cmd: 'scale', ids: [ids.group], center: [12, 9.5, 0], factor: 1.5 })],
    ['duplicate', () => ({ cmd: 'duplicate', ids: [ids.group], by: [8, 0, 0] }), (r) => (ids.copy = r.ids?.[0] ?? r.group)],
    ['array', () => ({ cmd: 'array', ids: [ids.group], by: [0, 6, 0], count: 2 })],
    ['hide', () => ({ cmd: 'hide', ids: [ids.group] })],
    ['unhide', { cmd: 'unhide' }],
    ['delete', () => ({ cmd: 'delete', ids: [ids.copy] })],
    ['wall', { cmd: 'wall', points: [[40, 0, 0], [46, 0, 0], [46, 5, 0]], thickness: 0.2, height: 2.5 }],
    ['room_rect', { cmd: 'room_rect', from: [50, 0, 0], to: [56, 4, 0], name: 'Kitchen' }],
    ['column', { cmd: 'column', at: [60, 0, 0], size: 0.3, height: 3 }],
    ['stairs', { cmd: 'stairs', at: [64, 0, 0], rise: 2.7, direction: 0 }],
    ['text', { cmd: 'text', at: [0, -1, 0], text: 'Front' }],
    ['dimension', { cmd: 'dimension', from: [0, 0, 0], to: [6, 0, 0], offset: [0, -1, 0] }],
    ['make_component', { cmd: 'make_component', ids: [rect.face], name: 'Box' }],
  ];
  for (const [name, c, after] of examples) {
    const reply = await cmd(typeof c === 'function' ? c() : c);
    check(reply.ok === true && reply.seq >= 1, `README example ${name} goes through the room`, JSON.stringify(reply));
    if (process.env.AIPEER_VERBOSE) console.log('    ', name, JSON.stringify(reply));
    after?.(reply);
  }
  const reads = await Promise.all([cmd({ cmd: 'info' }), cmd({ cmd: 'faces' }), cmd({ cmd: 'entities' })]);
  check(reads.every((r) => r.ok), 'reads (info, faces, entities) answer from the peer own copy', JSON.stringify(reads).slice(0, 200));
  // every command the peer sent is in the host's model too, and both copies are the same model
  const shape = async (s) => (await s).faces.map((f) => `${f.id}:${f.area.toFixed(3)}`).sort().join(',');
  const peerFaces = (await cmd({ cmd: 'faces' })).faces.map((f) => `${f.id}:${f.area.toFixed(3)}`).sort().join(',');
  check(await until(async () => (await shape(scene(ana))) === peerFaces), "the host's model and the peer's are the same after all of them");
  await shot(ana, '2-host-after-examples.png');

  // ---- a person who joins later sees the chat history and the peer's work
  const ben = await person(browser, servers.page, 'Ben', problems);
  await joinRoom(ben, servers.server, code, 1);
  check(await until(async () => (await ben.p.getByTestId('group-bar').getAttribute('data-phase')) === 'live' && (await faces(ben)) >= 6), 'the late joiner gets the peer\'s model');
  await ben.p.getByTestId('group-chat-toggle').click();
  check(await until(async () => (await ben.p.getByTestId('group-chat-line').filter({ hasText: 'What shall we build?' }).count()) === 1), 'a person who joins later gets the chat so far');
  await shot(ben, '3-late-joiner-chat.png');

  // ---- a person who joins sends too fast: the room drops what they send past the limit
  const flood = await Promise.all(Array.from({ length: 12 }, (_, i) => post('/say', { text: `line ${i}` })));
  check(flood.filter((r) => r.ok).length <= 5 && flood.some((r) => !r.ok), 'the peer cannot say more than a few lines at once', JSON.stringify(flood.map((r) => r.ok)));

  // ---- leaving
  check((await post('/leave', {})).ok, '/leave is accepted');
  check(await until(async () => (await people(ana)) === 2 && (await ana.p.getByTestId('group-person').allInnerTexts()).join('') === 'AB'), 'the host sees the peer go (Ben is still there)', String(await people(ana)));
  check((await broke()) === 0 && problems.length === 0, 'no page errors, and the host window never broke', problems.join(' | '));
} finally {
  stopAll();
  await browser.close();
  servers.stop();
}
console.log(failures() ? `${failures()} FAILED` : 'all passed');
process.exit(failures() ? 1 : 0);
