// Build with friends: the other builders in the 3D view. Each has a pin where their pointer is (world metres; it glides
// between the few updates a second that arrive) and a name tag beside it, in their colour. Their selections are drawn by
// the view's overlay (Viewport.tsx, `drawOverlay`). Nothing here is the model: take it away and the model is the same.
import * as THREE from "three";
import type { CursorState } from "../group/wire";

/** What the view needs to know about someone else in the room. */
export interface RemoteView {
  id: string;
  name: string;
  /** "#RRGGBB", already checked (group/wire.ts `cleanColor`) */
  color: string;
  cursor: CursorState | null;
}

/** The pin's size in the view: this fraction of its distance from the camera, so it stays easy to see near or far. */
const PIN_SCALE = 0.028;
const PIN_RADIUS = 0.35;
const PIN_HEIGHT = 1.1;
/** How quickly a pin catches up with its latest place (seconds for most of the way). */
const GLIDE_SECONDS = 0.09;
/** Drawn over the model: it is where a person points, which may be behind a wall. */
const PIN_ORDER = 30;
/** The name tag's place beside the pin, in pixels. */
const TAG_OFFSET_X = 12;
const TAG_OFFSET_Y = -22;
/** Between a name and what the cursor says beside it. */
const TAG_LABEL_JOIN = " \u00b7 ";

interface Pin {
  group: THREE.Group;
  material: THREE.MeshBasicMaterial;
  target: THREE.Vector3;
  tag: HTMLDivElement;
  placed: boolean;
}

export class PresenceLayer {
  readonly group = new THREE.Group();
  private pins = new Map<string, Pin>();
  private geometry = new THREE.ConeGeometry(PIN_RADIUS, PIN_HEIGHT, 14).rotateX(-Math.PI / 2).translate(0, 0, PIN_HEIGHT / 2);
  private last = 0;

  /** `tags`: the layer the view puts its labels in. */
  constructor(private tags: HTMLElement) {}

  /** Who is here now: pins for these, none for anyone who left. */
  set(remotes: RemoteView[]): void {
    const keep = new Set(remotes.map((r) => r.id));
    for (const [id, pin] of this.pins) {
      if (!keep.has(id)) this.drop(id, pin);
    }
    for (const r of remotes) {
      let pin = this.pins.get(r.id);
      if (!pin) {
        pin = this.make(r);
        this.pins.set(r.id, pin);
      }
      pin.material.color.set(r.color);
      pin.tag.style.setProperty("--peer", r.color);
      const c = r.cursor;
      // the name (and what they say beside it) is text, never markup
      const words = c?.label ? `${r.name}${TAG_LABEL_JOIN}${c.label}` : r.name;
      if (pin.tag.textContent !== words) pin.tag.textContent = words;
      pin.group.visible = !!c && !c.off;
      if (c && !c.off) {
        pin.target.set(c.x, c.y, c.z);
        if (!pin.placed) (pin.group.position.copy(pin.target), (pin.placed = true));
      }
    }
  }

  private make(r: RemoteView): Pin {
    const material = new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.renderOrder = PIN_ORDER;
    const group = new THREE.Group();
    group.add(mesh);
    group.visible = false;
    this.group.add(group);
    const tag = document.createElement("div");
    tag.className = "peer-tag";
    this.tags.appendChild(tag);
    return { group, material, target: new THREE.Vector3(), tag, placed: false };
  }

  private drop(id: string, pin: Pin): void {
    this.group.remove(pin.group);
    pin.material.dispose();
    pin.tag.remove();
    this.pins.delete(id);
  }

  /** Move every pin a little toward its place, and size it for the camera. True while any is still gliding (draw again). */
  tick(nowMs: number, camera: THREE.Camera): boolean {
    const dt = this.last ? Math.min(0.25, (nowMs - this.last) / 1000) : 0;
    this.last = nowMs;
    const ease = 1 - Math.exp(-dt / GLIDE_SECONDS);
    let moving = false;
    for (const pin of this.pins.values()) {
      if (!pin.group.visible) continue;
      const gap = pin.group.position.distanceTo(pin.target);
      if (gap > 1e-4) {
        moving = true;
        pin.group.position.lerp(pin.target, gap < 1e-3 ? 1 : ease);
      }
      pin.group.scale.setScalar(Math.max(1e-3, camera.position.distanceTo(pin.group.position) * PIN_SCALE));
    }
    return moving;
  }

  /** Put the name tags where the pins are on screen (`box`: the view's size and where its panes begin). */
  place(camera: THREE.Camera, box: { x: number; y: number; w: number; h: number }): void {
    for (const pin of this.pins.values()) {
      const p = pin.group.position.clone().project(camera);
      const show = pin.group.visible && p.z < 1;
      pin.tag.style.display = show ? "" : "none";
      if (show) pin.tag.style.transform = `translate(${box.x + (p.x * 0.5 + 0.5) * box.w + TAG_OFFSET_X}px, ${box.y + (-p.y * 0.5 + 0.5) * box.h + TAG_OFFSET_Y}px)`;
    }
  }

  dispose(): void {
    for (const [id, pin] of this.pins) this.drop(id, pin);
    this.geometry.dispose();
    this.group.removeFromParent();
  }
}
