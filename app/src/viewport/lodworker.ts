import { reduceFaces } from "./lodreduce";

self.onmessage = async ({ data }: MessageEvent<Float32Array>) => {
  const indices = await reduceFaces(data).catch(() => null);
  postMessage(indices, { transfer: indices ? [indices.buffer] : [] });
};
