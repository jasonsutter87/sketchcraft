// Build with friends: the room code. Six letters and digits, none that read as another (no 0, O, 1, I or L), so
// "ABCD2345" can be said over the phone. The code alone finds the room: the room's address on the partyparrot server is
// worked out from it (`roomIdFor`), so nobody types an address, and the server never needs to know a room by name.

/** Crockford-style: the digits and letters that can't be mistaken for each other. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** Eight of 31 characters: about 40 bits, so codes can't be guessed on a public server (it also limits connects per IP). */
export const CODE_LENGTH = 8;
/** The most people in one room, the host included. */
export const MAX_BUILDERS = 6;

const ULID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** Mixed into the hash so a room's address is this app's, not any other user of the same server's. */
const ROOM_SALT = "sketchcraft/group-build/v1/";

export type RandomBytes = (n: number) => Uint8Array;
const systemRandom: RandomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

/** A new code. Bytes that would favour some letters (256 is not a multiple of 31) are thrown away, so every code is equally likely. */
export function generateCode(random: RandomBytes = systemRandom): string {
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const b of random(CODE_LENGTH * 2)) {
      if (b < limit && code.length < CODE_LENGTH) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
    }
  }
  return code;
}

/** What was typed, as a code: capitals, spaces and dashes dropped. null when it isn't one. */
export function normalizeCode(raw: string): string | null {
  const code = String(raw).toUpperCase().replace(/[\s-]/g, "");
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}

/** 16 bytes as a ULID's 26 characters (the form partyparrot's room paths and envelopes use). */
export function encodeUlidBytes(bytes: Uint8Array): string {
  let bits = 0n;
  for (const b of bytes.subarray(0, 16)) bits = (bits << 8n) | BigInt(b);
  bits <<= 2n;
  let out = "";
  for (let i = 25; i >= 0; i--) out += ULID_ALPHABET[Number((bits >> BigInt(i * 5)) & 0x1fn)];
  return out;
}

/** The room's address on the server, the same on every machine for the same code. */
export async function roomIdFor(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ROOM_SALT + code));
  return encodeUlidBytes(new Uint8Array(digest));
}
