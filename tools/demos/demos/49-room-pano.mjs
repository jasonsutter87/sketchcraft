import { installDownload, exec } from '../lib.mjs';
import { kit } from '../plugindemo.mjs';
import { ROOM } from '../../plugins/make-room-360.mjs';

/** a slow engine (a debug build): wait for the run's Undo toast */
const BUILT_WAIT = 60000;

export default {
  name: 'room-pano', title: 'Plugins: Room from a 360° photo', topic: 'Plugins',
  plugin: 'room-pano', // its picture in the plugin library (capture.mjs --stills)
  about: 'Room from a 360° photo: a panorama goes up round you; click the floor corners and a point on the ceiling line, and the room is built to size.',
  async setup() { installDownload('room-pano', 'room-pano'); await exec({ cmd: 'new' }); },
  async steps(h) {
    const { page } = h;
    const k = kit(h);
    await h.caption('Room from a 360° photo: sample');
    await k.menu(/Room from a 360° photo: sample/);
    await h.click(k.form().locator('button', { hasText: 'Use the sample' }), { after: 800 });
    await h.click(k.form().locator('button', { hasText: 'Put it up' }));
    await page.locator('.toast-undo').waitFor({ timeout: BUILT_WAIT });
    await h.caption('Its tab stands you inside the photo');
    await h.click(page.locator('button', { hasText: /^\s*360° photo\s*$/i }).first(), { after: 1500 });
    await h.shot(1200);
    const s = JSON.parse((await exec({ cmd: 'plugin_data', plugin: 'room-pano' })).value);
    await h.caption('Trace the room: click the corners where the walls meet the floor');
    await k.menu(/Trace the room from the photo/);
    const canvas = await page.locator('.viewport canvas').first().boundingBox();
    /** turn toward `p` and click the photo where it shows it */
    const clickAt = async (p) => {
      const xy = await page.evaluate(({ c, r, p }) => {
        const T = window.__sketchcraftView.current;
        const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        const l = Math.hypot(...d);
        T.camera.position.set(c[0], c[1], c[2]);
        T.controls.target.set(c[0] + (d[0] / l) * 0.3, c[1] + (d[1] / l) * 0.3, c[2] + (d[2] / l) * 0.3 + 0.08);
        T.camera.up.set(0, 0, 1);
        T.controls.update();
        T.camera.updateMatrixWorld();
        const q = T.camera.position.clone().set(c[0] + (d[0] / l) * r, c[1] + (d[1] / l) * r, c[2] + (d[2] / l) * r).project(T.camera);
        return [q.x, q.y];
      }, { c: s.c, r: s.r, p });
      const [x, y] = [canvas.x + ((xy[0] + 1) / 2) * canvas.width, canvas.y + ((1 - xy[1]) / 2) * canvas.height];
      await page.mouse.move(x, y);
      await h.shot(500);
      await page.mouse.click(x, y);
      await h.shot(600);
    };
    const [x0, y0] = ROOM.min;
    const [x1, y1] = ROOM.max;
    const corners = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];
    for (const c of corners) await clickAt(c);
    await h.caption('The first corner again closes it; then one point on the ceiling line');
    await clickAt(corners[0]);
    await clickAt([x1, 0.3, ROOM.max[2]]);
    await page.waitForTimeout(1200);
    await h.caption('The room, to size: 5 × 4 m and 2.6 m high, from the camera height');
    await page.evaluate(() => {
      const T = window.__sketchcraftView.current;
      T.controls.target.set(0.3, 0.5, 1.1);
      T.camera.position.set(-3.2, -4.6, 4.2);
      T.camera.up.set(0, 0, 1);
      T.controls.update();
    });
    await h.shot(2200);
    await h.keep();
  },
};
