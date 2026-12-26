// One job in flight per viewport layer. Only copy the requested positions, since the underlying
// buffer can contain the entire scene. On failure the layer keeps drawing its original meshes.
export class LodQueue {
  private worker?: Worker;
  private stopped = false;
  private jobs: { positions: Float32Array; ready: (indices: Uint32Array) => void }[] = [];

  request(positions: Float32Array, ready: (indices: Uint32Array) => void) {
    if (this.stopped) return;
    this.jobs.push({ positions, ready });
    if (this.jobs.length === 1) this.send();
  }

  private send() {
    try {
      if (!this.worker) {
        this.worker = new Worker(new URL("./lodworker.ts", import.meta.url), { type: "module" });
        this.worker.onerror = this.worker.onmessageerror = () => this.dispose();
        this.worker.onmessage = ({ data }: MessageEvent<Uint32Array | null>) => {
          const job = this.jobs.shift();
          if (job && data) job.ready(data);
          if (this.jobs.length) this.send();
        };
      }
      const copy = this.jobs[0].positions.slice();
      this.worker.postMessage(copy, [copy.buffer]);
    } catch {
      this.dispose();
    }
  }

  dispose() {
    this.stopped = true;
    this.jobs.length = 0;
    this.worker?.terminate();
  }
}
