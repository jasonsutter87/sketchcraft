// Build with friends: the whole model, sent in pieces. The host asks the engine for the model's text (what a saved file
// holds), compresses it, and sends it as base64 in pieces that fit a message (the server's frame is 64 KB), paced under
// the server's rate. The joiner puts the pieces back together, checking every one, and opens the result.
import { MAX_FRAME_BYTES } from "./wire";

/** One piece's base64 characters: 48 KB, so the message with its envelope stays well inside the server's 64 KB frame. */
export const CHUNK_CHARS = 48 * 1024;
/** The biggest model that is sent, compressed. A bigger one is not (the host says so); save it and send the file. */
export const SNAPSHOT_MAX_BYTES = 4 * 1024 * 1024;
/** The biggest the model's text may be once unpacked: a joiner never unpacks more, however small the message was. */
export const SNAPSHOT_MAX_TEXT = 128 * 1024 * 1024;
export const MAX_CHUNKS = Math.ceil(((SNAPSHOT_MAX_BYTES * 4) / 3) / CHUNK_CHARS) + 2;

export class SnapshotTooBig extends Error {
  constructor(readonly bytes: number) {
    super(`the model is ${(bytes / 1024 / 1024).toFixed(1)} MB packed; the most sent to a room is ${SNAPSHOT_MAX_BYTES / 1024 / 1024} MB`);
  }
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

export function fromBase64(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, cap: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(bytes as BufferSource).then(() => writer.close()).catch(() => {});
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > cap) {
      void reader.cancel();
      throw new Error("the model is bigger than a room takes");
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
}

/** The model's text as the pieces to send. Throws `SnapshotTooBig` past the cap. */
export async function packSnapshot(text: string): Promise<string[]> {
  const packed = await pipe(new TextEncoder().encode(text), new CompressionStream("gzip"), Infinity);
  if (packed.length > SNAPSHOT_MAX_BYTES) throw new SnapshotTooBig(packed.length);
  const b64 = toBase64(packed);
  const pieces: string[] = [];
  for (let i = 0; i < b64.length; i += CHUNK_CHARS) pieces.push(b64.slice(i, i + CHUNK_CHARS));
  return pieces.length ? pieces : [""];
}

/** Puts the pieces of one model back together. A new `sid` starts again; whatever does not fit is refused, never kept. */
export class Reassembler {
  private sid = "";
  private n = 0;
  private seq = 0;
  private got = new Map<number, string>();
  private chars = 0;

  /** One piece. Returns the model's sequence number and the pieces' text once all have arrived, else null; throws when a piece is not one. */
  accept(p: { sid: string; i: number; n: number; data: string; seq: number }): { seq: number; b64: string } | null {
    if (p.n > MAX_CHUNKS || p.data.length > CHUNK_CHARS || p.data.length % 4 !== 0 || !BASE64.test(p.data)) throw new Error("bad piece");
    if (p.sid !== this.sid || p.n !== this.n || p.seq !== this.seq) {
      this.sid = p.sid;
      this.n = p.n;
      this.seq = p.seq;
      this.got = new Map();
      this.chars = 0;
    }
    if (!this.got.has(p.i)) {
      this.got.set(p.i, p.data);
      this.chars += p.data.length;
    }
    if (this.chars > CHUNK_CHARS * MAX_CHUNKS || this.chars > MAX_FRAME_BYTES * MAX_CHUNKS) throw new Error("too much");
    if (this.got.size < this.n) return null;
    let b64 = "";
    for (let i = 0; i < this.n; i++) b64 += this.got.get(i) ?? "";
    this.got = new Map();
    this.sid = "";
    return { seq: this.seq, b64 };
  }

  /** How far along the model is, 0 to 1. */
  get progress(): number {
    return this.n ? this.got.size / this.n : 0;
  }
}

/** The pieces' joined text as the model's text; throws when it is damaged or unpacks to more than the cap. */
export async function unpackSnapshot(b64: string, cap = SNAPSHOT_MAX_TEXT): Promise<string> {
  if (b64.length > SNAPSHOT_MAX_BYTES * 2) throw new Error("the model is bigger than a room takes");
  const out = await pipe(fromBase64(b64), new DecompressionStream("gzip"), cap);
  return new TextDecoder("utf-8", { fatal: true }).decode(out);
}
