// What the page File > Export > Web page writes carries (core/src/webexport.rs): read here, checked as the untrusted input
// it is (the folder may have been edited or served from anywhere), with no DOM, so tests can use it.
import { BACKGROUNDS, FACES } from "../styledefaults";
import type { Backdrop, FaceStyle, Styles } from "../viewport/types";
import type { Vec3 } from "../engine";

export const PAGE_FORMAT = 1;
/** the name `model.js` puts the page's data under (webexport.rs `GLOBAL`) */
export const PAGE_GLOBAL = "SKETCHCRAFT_PAGE";

export interface PageCamera {
  eye: Vec3;
  target: Vec3;
  fov: number;
}
export type PageStyle = Partial<Pick<Styles, "face" | "background" | "profiles" | "sketchy" | "extensions" | "edges" | "shadows" | "xray" | "vertexColors" | "ao">>;
export interface PageScene {
  name: string;
  camera: PageCamera;
  /** which of the pictures of the model this scene shows */
  picture: number;
  style?: PageStyle;
  section?: { origin: Vec3; normal: Vec3 };
}
export interface PageData {
  title: string;
  background: Backdrop | null;
  autoRotate: boolean;
  style: PageStyle;
  camera: PageCamera | null;
  /** the scene the page opens on, or null: the view the window had */
  start: number | null;
  scenes: PageScene[];
  /** the scene of each picture, as base64 text */
  pictures: string[];
}

const FLAGS = ["profiles", "sketchy", "extensions", "edges", "shadows", "xray", "vertexColors", "ao"] as const;
const MIN_FOV = 5;
const MAX_FOV = 120;
const DEFAULT_FOV = 40;
/** the most scenes and pictures a page lists: far more than a model has */
const MAX_SCENES = 500;
const MAX_PICTURES = 64;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const vec3 = (v: unknown): Vec3 | null => (Array.isArray(v) && v.length === 3 && v.every(finite) ? [v[0], v[1], v[2]] : null);

export function readCamera(v: unknown): PageCamera | null {
  if (!isObject(v)) return null;
  const eye = vec3(v.eye);
  const target = vec3(v.target);
  if (!eye || !target) return null;
  const fov = finite(v.fov) && v.fov >= MIN_FOV && v.fov <= MAX_FOV ? v.fov : DEFAULT_FOV;
  return { eye, target, fov };
}

export function readStyle(v: unknown): PageStyle {
  const out: PageStyle = {};
  if (!isObject(v)) return out;
  if (typeof v.face === "string" && FACES.includes(v.face)) out.face = v.face as FaceStyle;
  if (typeof v.background === "string" && BACKGROUNDS.includes(v.background)) out.background = v.background as Backdrop;
  for (const k of FLAGS) if (typeof v[k] === "boolean") out[k] = v[k] as boolean;
  return out;
}

/** The page's data, or an error saying what is wrong with it. */
export function readPage(raw: unknown): PageData {
  if (!isObject(raw) || raw.format !== PAGE_FORMAT) throw new Error("this page's data is not in a form the viewer knows");
  const pictures = Array.isArray(raw.pictures) ? raw.pictures.filter((p): p is string => typeof p === "string") : [];
  if (!pictures.length || pictures.length > MAX_PICTURES) throw new Error("this page holds no model");
  const scenes: PageScene[] = [];
  for (const s of (Array.isArray(raw.scenes) ? raw.scenes : []).slice(0, MAX_SCENES)) {
    if (!isObject(s) || typeof s.name !== "string") continue;
    const camera = readCamera(s.camera);
    if (!camera) continue;
    const picture = Number.isInteger(s.picture) && (s.picture as number) >= 0 && (s.picture as number) < pictures.length ? (s.picture as number) : 0;
    const out: PageScene = { name: s.name, camera, picture };
    if (isObject(s.style)) out.style = readStyle(s.style);
    if (isObject(s.section)) {
      const origin = vec3(s.section.origin);
      const normal = vec3(s.section.normal);
      if (origin && normal && (normal[0] || normal[1] || normal[2])) out.section = { origin, normal };
    }
    scenes.push(out);
  }
  const background = typeof raw.background === "string" && BACKGROUNDS.includes(raw.background) ? (raw.background as Backdrop) : null;
  const start = Number.isInteger(raw.start) && (raw.start as number) >= 0 && (raw.start as number) < scenes.length ? (raw.start as number) : null;
  return { title: typeof raw.title === "string" ? raw.title : "", background, autoRotate: raw.autoRotate === true, style: readStyle(raw.style), camera: readCamera(raw.camera), start, scenes, pictures };
}

/** Base64 text as the bytes it stands for. */
export function bytesOf(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** The look a scene gives the page: the page's own style, then the scene's, then the background the person chose. */
export function styleOf(page: PageData, scene: PageScene | null): PageStyle {
  const style = { ...page.style, ...(scene?.style ?? {}) };
  if (page.background) style.background = page.background;
  return style;
}
