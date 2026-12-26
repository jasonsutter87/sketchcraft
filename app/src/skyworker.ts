import { skyHDR, skyPreview, type Sky } from "./proceduralsky";
import { readHdriFile } from "./hdri";

self.onmessage = async ({ data }: MessageEvent<{ settings: Sky; strength: number; apply: boolean }>) => {
  try {
    if (data.apply) {
      const file = new File([skyHDR(data.settings)], "sky.hdr");
      postMessage({ hdr: await readHdriFile(file) });
    } else {
      const pixels = skyPreview(data.settings, data.strength);
      postMessage({ pixels }, { transfer: [pixels.buffer] });
    }
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
