// A panorama in scene-linear light. The engine already lights native, Live and
// Blender renders from Radiance files, so the sky travels with a saved model.
export interface Sky {
  clouds: number;
  stars: number;
  sky: string;
  horizon: string;
}
export const BLUE_HOUR: Sky = { clouds: 100, stars: 36, sky: "#365282", horizon: "#ffb58a" };
export const FEW_CLOUDS: Sky = { ...BLUE_HOUR, clouds: 33 };

const tag = "# SketchCraft sky v1 ";
const width = 2048;
const height = width / 2;
const tau = Math.PI * 2;

// Read just the comment. An imported HDRI can contain arbitrary untrusted text.
export function skyRecipe(data: string): Sky | null {
  try {
    const line = atob(data.slice(0, 384)).split("\n")[1];
    if (!line?.startsWith(tag)) return null;
    const { clouds, stars, sky, horizon } = JSON.parse(line.slice(tag.length));
    const percent = (n: number) => Number.isInteger(n) && n >= 0 && n <= 100;
    const hex = (c: string) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
    return percent(clouds) && percent(stars) && hex(sky) && hex(horizon)
      ? { clouds, stars, sky, horizon } : null;
  } catch {
    return null;
  }
}

function hash(x: number, y: number) {
  let n = Math.imul(x, 0x8da6b343) + Math.imul(y, 0xd8163841);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function ease(x: number) {
  return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
}
function mix(x: number, y: number, t: number) { return x + (y - x) * t; }
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = ease(x - i), v = ease(y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
function layers(x: number, y: number) {
  let a = 0.5, sum = 0;
  for (let i = 0; i < 8; i++) {
    sum += a * (noise(x, y) - 0.5);
    const next = 1.732 * x - 1.137 * y;
    y = 1.137 * x + 1.732 * y + 13.38;
    x = next + 21.1;
    a *= 0.56;
  }
  return sum;
}

function tint(hex: string, reference: string) {
  const rgb = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
  return [1, 3, 5].map(i => (rgb(hex, i) / rgb(reference, i)) ** 2.2);
}

const gaussian = (t: number) => Math.exp(-t * t);
function sampler(settings: Sky) {
  const cool = tint(settings.sky, BLUE_HOUR.sky);
  const warm = tint(settings.horizon, BLUE_HOUR.horizon);
  const coverage = settings.clouds / 100;
  const density = settings.stars / 36;
  // Sample a direction on the sphere so the two edges join seamlessly.
  return (i: number, j: number, preview = false) => {
    const bearing = tau * (0.5 - (i + 0.5) / width);
    const altitude = Math.PI * (0.5 - (j + 0.5) / height);
    const z = Math.sin(altitude), radius = Math.cos(altitude);
    const x = radius * Math.cos(bearing), y = radius * Math.sin(bearing);
    const west = x * 0.5 + y * 0.8660254, glow = Math.exp(4.2 * (west - 1));
    const h = Math.max(0, z);
    const falloff = Math.exp(-5.8 * h);
    const haze = gaussian((h - 0.051) * 13);
    const band = glow * gaussian((h - 0.055) * 10.5);
    const rim = Math.exp(21 * (west - 1)) * gaussian((h - 0.037) * 24);
    const overhead = ease((h - 0.51) * 2.32);
    const bounce = Math.exp(6 * (-0.55 * x - 0.62 * y + 0.55 * z - 1)) * ease(h * 7);
    let sheets = 0, wisps = 0, warp = 0;
    if (z > 0 && coverage) {
      const u = x / (h + 0.055), v = y / (h + 0.055);
      warp = layers(u * 0.87 + 13, v * 0.77);
      const sheet = layers(0.63 * u + 0.2 * v + warp, 2.5 * v - 1.42 * u + 1.35 * warp);
      const cirrus = layers(1.4 * u + 0.39 * v, 6.4 * v + 0.6 * u + 1.3 * warp);
      sheets = ease((sheet + 0.36 * warp - 0.074 - (1 - coverage) * 0.22) * 5.6)
        * ease(h * 60) * (1 - ease((h - 0.45) * 2)) * ease(coverage * 4);
      wisps = ease((cirrus + 0.21 * warp - 0.051) * 5) * coverage * 0.48 * ease(h * 31);
    }
    const backlit = glow * Math.exp(-h * 8) * (1 - sheets * 0.55);
    const star = hash(i + 9007, j + 7101) > 1 - 0.00079 * radius * density * (preview ? 3 : 1)
      ? (0.046 + 0.36 * hash(i + 111, j) ** 5) * ease((h - 0.09) * 5) * (1 - sheets) * (1 - wisps) : 0;
    return cool.map((t, k) => {
      const base = t * ([0.012, 0.032, 0.092][k] + [0.088, 0.119, 0.189][k] * falloff)
        + warm[k] * ([0.047, 0.029, 0.028][k] * haze + [0.33, 0.111, 0.034][k] * band + [0.36, 0.105, 0.029][k] * rim);
      if (z < 0) return mix(base, t * [0.014, 0.021, 0.041][k], ease(-z * 11));
      const cloud = t * ([0.021, 0.031, 0.069][k] + [0.054, 0.058, 0.075][k] * Math.max(0, warp + 0.19))
        + warm[k] * [0.095, 0.044, 0.012][k] * backlit;
      return mix(mix(base, cloud, sheets * 0.91), cloud * 0.9, wisps)
        + [0.84, 0.9, 1][k] * star + t * [0.28, 0.37, 0.56][k] * overhead + warm[k] * [0.86, 0.62, 0.38][k] * bounce;
    });
  };
}

// A small crop looking towards the afterglow. Match the native tone curve at
// neutral exposure. The actual scene also has its own exposure and sky level.
export function skyPreview(settings: Sky, strength: number) {
  const pixels = new Uint8ClampedArray(320 * 100 * 4);
  const sample = sampler(settings);
  let pos = 0;
  for (let y = 0; y < 100; y++) {
    for (let x = 0; x < 320; x++) {
      for (const c of sample(260 + 2 * x, 328 + 2 * y, true)) {
        const v = c * strength;
        const t = v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14);
        pixels[pos++] = 255 * (t <= 0.0031308 ? 12.92 * t : 1.055 * t ** (1 / 2.4) - 0.055);
      }
      pixels[pos++] = 255;
    }
  }
  return pixels;
}

// Radiance RGBE run-length encoding, separately for each channel of a row.
function encodeRow(row: Uint8Array, bytes: Uint8Array, pos: number) {
  let i = 0;
  while (i < row.length) {
    let end = i + 1;
    while (end < row.length && end - i < 127 && row[end] === row[i]) end++;
    if (end - i >= 4) {
      bytes[pos++] = 128 + end - i;
      bytes[pos++] = row[i];
      i = end;
    } else {
      const start = i++;
      while (i < row.length && i - start < 128) {
        if (row[i] === row[i + 1] && row[i] === row[i + 2] && row[i] === row[i + 3]) break;
        i++;
      }
      bytes[pos++] = i - start;
      bytes.set(row.subarray(start, i), pos);
      pos += i - start;
    }
  }
  return pos;
}

export function skyHDR(settings: Sky) {
  const sample = sampler(settings);
  // Every literal packet uses at most two bytes per channel sample.
  const bytes = new Uint8Array(width * height * 8 + height * 4 + 1024);
  const header = new TextEncoder().encode(`#?RADIANCE\n${tag}${JSON.stringify(settings)}\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`);
  bytes.set(header);
  let pos = header.length;
  const rows = Array.from({ length: 4 }, () => new Uint8Array(width));
  for (let j = 0; j < height; j++) {
    bytes.set([2, 2, width >> 8, width & 255], pos);
    pos += 4;
    for (let i = 0; i < width; i++) {
      const [r, g, b] = sample(i, j);
      const peak = Math.max(r, g, b);
      const exp = peak ? Math.floor(Math.log2(peak)) + 1 : -128;
      const scale = 2 ** (8 - exp);
      rows[0][i] = r * scale;
      rows[1][i] = g * scale;
      rows[2][i] = b * scale;
      rows[3][i] = 128 + exp;
    }
    for (const row of rows) pos = encodeRow(row, bytes, pos);
  }
  return bytes.slice(0, pos);
}
