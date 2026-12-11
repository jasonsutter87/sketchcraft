#!/usr/bin/env node
// Build the hosted viewer: a static folder (index.html, shell.js, viewer.css) that loads a model from `#src=<https link>` or a file on
// the person's device. It is meant for trysketchcraft.com/view/ and holds no engine, so it needs no Rust. Output: app/dist-viewer/.
//   npm run build:viewer                          (in app/)
//   node tools/web/build-viewer.mjs --out /path/to/folder [--lang de]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const outArg = flag('--out');
const lang = flag('--lang');
const out = outArg ? path.resolve(outArg) : path.join(ROOT, 'app/dist-viewer');

console.log('viewer: vite build (viewer/shell.ts)');
execFileSync('npx', ['vite', 'build', '--config', 'vite.shell.config.ts', '--outDir', out, '--emptyOutDir'], {
  cwd: path.join(ROOT, 'app'),
  stdio: 'inherit',
  env: { ...process.env, ...(lang ? { SKETCHCRAFT_SHELL_LANG: lang } : {}) },
});
const kb = (f) => (fs.statSync(path.join(out, f)).size / 1024).toFixed(0);
console.log(`done: ${out} (shell.js ${kb('shell.js')} KB)`);
