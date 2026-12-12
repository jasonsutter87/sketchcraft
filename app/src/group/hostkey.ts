// Build with friends: how a guest knows a message really is the host's. The host makes a signing key when it makes the
// room (it lives in memory only, so it ends with the window). Its public half rides in the model the host sends; a guest
// keeps the first one it sees (trust on first use) and from then on believes only what is signed by it, whoever the relay
// says sent it. The short fingerprint is shown in the bar so people can read it to each other and compare.
const ALGO = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;
/** The public key as the wire writes it: the raw point (65 bytes) in base64. */
export const MAX_KEY_CHARS = 120;
export const MAX_SIG_CHARS = 120;
/** The fingerprint: this many bytes of the key's hash, in groups of this many hex characters. */
const FINGERPRINT_BYTES = 8;
const FINGERPRINT_GROUP = 4;

export interface HostKey {
  /** the public key as sent to guests */
  pub: string;
  fingerprint: string;
  sign(text: string): Promise<string>;
}
export interface PinnedKey {
  pub: string;
  fingerprint: string;
  verify(text: string, sig: string): Promise<boolean>;
}

const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = (s: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(s);

export async function fingerprintOf(pub: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", unb64(pub))).slice(0, FINGERPRINT_BYTES);
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return hex.match(new RegExp(`.{${FINGERPRINT_GROUP}}`, "g"))!.join(" ");
}

/** A new key for a new room. */
export async function makeHostKey(): Promise<HostKey> {
  const pair = await crypto.subtle.generateKey(ALGO, false, ["sign", "verify"]);
  const pub = b64(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  return { pub, fingerprint: await fingerprintOf(pub), sign: async (text) => b64(new Uint8Array(await crypto.subtle.sign(SIGN, pair.privateKey, utf8(text)))) };
}

/** A host's public key from the wire; null when it is not a P-256 point. */
export async function pinKey(pub: unknown): Promise<PinnedKey | null> {
  if (typeof pub !== "string" || pub.length > MAX_KEY_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(pub)) return null;
  try {
    const key = await crypto.subtle.importKey("raw", unb64(pub), ALGO, false, ["verify"]);
    return { pub, fingerprint: await fingerprintOf(pub), verify: (text, sig) => verifyWith(key, text, sig) };
  } catch {
    return null;
  }
}

async function verifyWith(key: CryptoKey, text: string, sig: string): Promise<boolean> {
  if (sig.length > MAX_SIG_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(sig)) return false;
  try {
    return await crypto.subtle.verify(SIGN, key, unb64(sig), utf8(text));
  } catch {
    return false;
  }
}

/** The same text for the same data on both sides: keys in order, no spaces. (What is signed is plain data: see wire.ts `plain`.) */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** What the host signs for one message: the room, which message it is, and everything in it except the signature. */
export const signedText = (room: string, prop: string, value: Record<string, unknown>): string => {
  const { sig: _sig, ...body } = value;
  return `${room}\n${prop}\n${canonical(body)}`;
};
