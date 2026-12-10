// The page File > Export > Web page writes: the model, drawn and moved around, and nothing that edits it. No React, no
// engine: `model.js` holds the scenes the engine already worked out (core/src/webexport.rs), read with the app's own decoder.
// Mouse: drag turns, right-drag or Shift-drag moves, wheel zooms. Touch: one finger turns, two fingers move and pinch.
import "./viewer.scss";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Scene } from "../engine";
import { decodeScene } from "../scenecodec";
import { BACKGROUNDS, hasSky, skyDome, tintSky } from "../viewport/colors";
import { fitDistance, fitRadius, MAX_PERSPECTIVE_NEAR, MIN_ZOOM_DISTANCE, perspectiveNear } from "../viewport/fit";
import { turnToCamera } from "../viewport/figures";
import { aimSun, groundGrid, HEMI_INTENSITY, makeLights, shadowCatcher, studioEnvironment } from "../viewport/lightrig";
import { buildScene, type Built } from "./build";
import { bytesOf, PAGE_GLOBAL, readPage, styleOf, type PageCamera, type PageData, type PageScene } from "./page";

/** the view a model without a saved camera opens on (the app's isometric) */
const ISO_DIRECTION = new THREE.Vector3(1, -1.35, 0.95).normalize();
const FAR_PLANE = 20000;
const DEFAULT_FOV = 40;
const MAX_PIXEL_RATIO = 2;
const AUTO_ROTATE_SPEED = 1.5;
const DAMPING = 0.14;
/** the floor sits a hair under the lowest point, so a face on it covers the grid */
const GROUND_GAP = 0.01;
/** a sky dome's size, as the 3D view keeps it */
const SKY_MAX = 5000;
/** how much of the sky's light a physically based face keeps */
const PHYSICAL_SKY_SHARE = 0.25;
/** how much more than the model's own radius the sun's shadow reaches */
const SUN_MARGIN = 5;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function notice(kind: "broken" | "noGl") {
  const n = $("notice");
  n.textContent = n.dataset[kind] ?? "";
  n.hidden = false;
}

function start() {
  let page: PageData;
  try {
    page = readPage((window as unknown as Record<string, unknown>)[PAGE_GLOBAL]);
  } catch {
    return notice("broken");
  }
  if (page.title) document.title = page.title;
  const stage = $("stage");
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    return notice("noGl");
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  stage.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(DEFAULT_FOV, 1, MAX_PERSPECTIVE_NEAR, FAR_PLANE);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = DAMPING;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  controls.minDistance = MIN_ZOOM_DISTANCE;
  controls.autoRotateSpeed = AUTO_ROTATE_SPEED;

  const world = new THREE.Scene();
  const { hemi, sun } = makeLights();
  const grid = groundGrid();
  const catcher = shadowCatcher();
  const sky = skyDome();
  world.add(hemi, sun, sun.target, grid, catcher, sky);
  let environment: THREE.Texture | null = null;

  const scenes = new Map<number, Scene>();
  const sceneOf = (picture: number) => {
    let s = scenes.get(picture);
    if (!s) scenes.set(picture, (s = decodeScene(bytesOf(page.pictures[picture]))));
    return s;
  };
  let built: Built | null = null;
  let dirty = true;
  const invalidate = () => (dirty = true);

  const fit = () => {
    if (!built || built.box.isEmpty()) return;
    const dist = fitDistance(fitRadius(built.box.getSize(new THREE.Vector3())), camera.fov);
    const dir = camera.position.clone().sub(controls.target).normalize();
    controls.target.copy(built.box.getCenter(new THREE.Vector3()));
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    syncNear();
    invalidate();
  };
  const syncNear = () => {
    const near = perspectiveNear(camera.position.distanceTo(controls.target));
    if (Math.abs(camera.near - near) > 1e-9) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  };
  const goTo = (c: PageCamera | null) => {
    camera.fov = c?.fov ?? DEFAULT_FOV;
    camera.updateProjectionMatrix();
    if (c) {
      camera.position.set(...c.eye);
      controls.target.set(...c.target);
      syncNear();
    } else {
      controls.target.set(0, 0, 0);
      camera.position.copy(ISO_DIRECTION);
      fit();
    }
    controls.update();
    invalidate();
  };

  /** show the scene `index` of the page (null: the view the window had when it was exported) */
  const show = (index: number | null) => {
    const scene: PageScene | null = index == null ? null : page.scenes[index];
    const style = styleOf(page, scene);
    const clip = scene?.section ? [new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...scene.section.normal).normalize(), new THREE.Vector3(...scene.section.origin))] : [];
    if (built) {
      world.remove(built.group);
      built.dispose();
    }
    built = buildScene(sceneOf(scene?.picture ?? 0), style, clip);
    world.add(built.group);
    const bg = BACKGROUNDS[style.background ?? "default"];
    renderer.setClearColor(bg.clear, 1);
    grid.visible = bg.grid;
    sky.visible = hasSky(style.background);
    if (hasSky(style.background)) tintSky(sky, style.background);
    renderer.shadowMap.enabled = sun.castShadow = !!style.shadows;
    catcher.visible = !!style.shadows;
    if (style.face === "physical" && !environment) environment = studioEnvironment(renderer);
    world.environment = style.face === "physical" ? environment : null;
    // the studio reflection carries the ambient light, not the sky's
    hemi.intensity = HEMI_INTENSITY * (style.face === "physical" ? PHYSICAL_SKY_SHARE : 1);
    const box = built.box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-5, -5, 0), new THREE.Vector3(5, 5, 3)) : built.box;
    const groundZ = Math.min(box.min.z, 0) - GROUND_GAP;
    grid.position.z = catcher.position.z = groundZ;
    aimSun(sun, box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3()).length() / 2 + SUN_MARGIN);
    goTo(scene?.camera ?? page.camera);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
  };

  const nav = $("scenes");
  const buttons = page.scenes.map((s, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = s.name;
    b.addEventListener("click", () => show(i));
    nav.appendChild(b);
    return b;
  });
  nav.hidden = buttons.length === 0;

  const spin = $<HTMLButtonElement>("spin");
  const setSpin = (on: boolean) => {
    controls.autoRotate = on;
    spin.setAttribute("aria-pressed", String(on));
    invalidate();
  };
  spin.addEventListener("click", () => setSpin(!controls.autoRotate));
  // a person who takes hold of the model has had enough of it turning by itself
  controls.addEventListener("start", () => setSpin(false));
  $("fit").addEventListener("click", fit);
  renderer.domElement.addEventListener("dblclick", fit);
  controls.addEventListener("change", invalidate);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = stage;
    renderer.setSize(w, h);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    invalidate();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  try {
    show(page.start);
  } catch {
    return notice("broken");
  }
  setSpin(page.autoRotate);
  const loop = () => {
    requestAnimationFrame(loop);
    const moved = controls.update();
    syncNear();
    if (!dirty && !moved) return;
    dirty = false;
    sky.position.copy(camera.position);
    sky.scale.setScalar(Math.max(camera.near * 10, Math.min(camera.far * 0.5, SKY_MAX)));
    for (const f of built?.figures ?? []) turnToCamera(f.obj, f.facing, camera.position);
    renderer.render(world, camera);
  };
  loop();
}

start();
