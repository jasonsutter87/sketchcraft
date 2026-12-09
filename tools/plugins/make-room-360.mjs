#!/usr/bin/env node
// The Room from a 360° photo plugin's sample (core/plugins/room-pano/room-360.jpg): a panorama of a room of known size,
// drawn by ray casting, so the plugin's result can be checked against it. Equirectangular, the usual way: the middle
// column looks along -x (red, backwards), columns run to the right (clockwise seen from above), the top row looks
// straight up.
//   node tools/plugins/make-room-360.mjs            (needs ffmpeg)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOM = { min: [-2.2, -1.5, 0], max: [2.8, 2.5, 2.6] }; // 5 x 4 m, 2.6 m high
export const CAMERA = [0, 0, 1.6];
const [W, H] = [2048, 1024];
const SS = 2; // samples per pixel along each side, for smooth lines
const LINE = 0.02; // m: the dark line where two surfaces meet
const DOOR = { y: ROOM.max[1], x: [0.4, 1.3], z: [0, 2.05] };
const WINDOW = { x: ROOM.max[0], y: [-0.2, 1.4], z: [0.9, 2.1] };
const FRAME = 0.05;
const C = {
  floor: [0.6, 0.44, 0.3],
  plank: [0.54, 0.39, 0.26],
  ceiling: [0.95, 0.95, 0.93],
  wallX0: [0.92, 0.86, 0.75],
  wallX1: [0.8, 0.85, 0.9],
  wallY0: [0.93, 0.82, 0.8],
  wallY1: [0.85, 0.9, 0.82],
  door: [0.5, 0.34, 0.22],
  glass: [0.74, 0.87, 0.98],
  line: [0.22, 0.22, 0.24],
};

/** the colour seen along direction d from the camera */
function shade(d) {
  // the nearest wall, floor or ceiling the ray meets from inside
  let t = Infinity;
  let axis = 0;
  let side = 0;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) continue;
    const s = d[k] > 0 ? 1 : 0;
    const tk = ((s ? ROOM.max[k] : ROOM.min[k]) - CAMERA[k]) / d[k];
    if (tk < t) [t, axis, side] = [tk, k, s];
  }
  const p = [0, 1, 2].map((k) => CAMERA[k] + d[k] * t);
  // near a corner edge: a line
  let near = 0;
  for (let k = 0; k < 3; k++) if (k !== axis && (p[k] - ROOM.min[k] < LINE || ROOM.max[k] - p[k] < LINE)) near++;
  if (near) return C.line;
  const inside = (v, [a, b]) => v > a && v < b;
  const ring = (v, [a, b]) => inside(v, [a - FRAME, b + FRAME]) && !inside(v, [a, b]);
  if (axis === 2) {
    if (side) return C.ceiling;
    return Math.floor((p[1] - ROOM.min[1]) / 0.18) % 2 ? C.plank : C.floor;
  }
  if (axis === 1 && side) {
    if (inside(p[0], DOOR.x) && inside(p[2], DOOR.z)) return C.door;
    if ((ring(p[0], DOOR.x) && p[2] < DOOR.z[1] + FRAME) || (inside(p[0], DOOR.x) && ring(p[2], DOOR.z) && p[2] > 1)) return C.line;
    return C.wallY1;
  }
  if (axis === 0 && side) {
    if (inside(p[1], WINDOW.y) && inside(p[2], WINDOW.z)) return C.glass;
    if ((ring(p[1], WINDOW.y) && inside(p[2], [WINDOW.z[0] - FRAME, WINDOW.z[1] + FRAME])) || (inside(p[1], WINDOW.y) && ring(p[2], WINDOW.z))) return C.line;
    return C.wallX1;
  }
  return axis === 0 ? C.wallX0 : side ? C.wallY1 : C.wallY0;
}

function render() {
  const px = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sum = [0, 0, 0];
      for (let a = 0; a < SS; a++)
        for (let b = 0; b < SS; b++) {
          const u = (x + (a + 0.5) / SS) / W;
          const v = (y + (b + 0.5) / SS) / H;
          const yaw = -2 * Math.PI * u; // u grows to the right: clockwise from above
          const pitch = Math.PI / 2 - Math.PI * v;
          const c = shade([Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)]);
          for (let k = 0; k < 3; k++) sum[k] += c[k];
        }
      for (let k = 0; k < 3; k++) px[(y * W + x) * 3 + k] = Math.round((255 * sum[k]) / (SS * SS));
    }
  return px;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const out = path.join(root, 'core/plugins/room-pano/room-360.jpg');
  const raw = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'room-360-')), 'room.rgb');
  fs.writeFileSync(raw, render());
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', raw, '-q:v', '4', out]);
  fs.rmSync(path.dirname(raw), { recursive: true });
  if (r.status) throw new Error(`ffmpeg: ${r.stderr}`);
  console.log(`${path.relative(root, out)}: ${Math.round(fs.statSync(out).size / 1024)} KB`);
}
