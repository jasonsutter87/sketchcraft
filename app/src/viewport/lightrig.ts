import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// The light and the ground shadow a model sits under: shared by the 3D view and the page File > Export > Web page writes,
// so a model is lit the same in both.

/** The usual light: where the sun is from the model's centre (a sun study moves it), and how strong it and the sky are. */
export const SUN_DIRECTION = new THREE.Vector3(0.35, -0.55, 0.76).normalize();
export const SUN_INTENSITY = 1.3;
export const HEMI_INTENSITY = 2.7;
/** the shadow map's side (pixels) and its offsets against speckles */
const SHADOW_MAP = 2048;
const SHADOW_BIAS = -0.0004;
/** no speckles on gently sloped ground */
const SHADOW_NORMAL_BIAS = 0.02;
const SHADOW_OPACITY = 0.22;
const GROUND_SIZE = 2000;
/** the shadow camera reaches this many times the model's radius */
const SHADOW_REACH = 5;

/** The sky's light and the sun (not yet casting shadows, not yet aimed). */
export function makeLights(): { hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight } {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xe2e4ec, HEMI_INTENSITY);
  const sun = new THREE.DirectionalLight(0xffffff, SUN_INTENSITY);
  sun.position.set(30, -50, 80);
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  sun.shadow.bias = SHADOW_BIAS;
  sun.shadow.normalBias = SHADOW_NORMAL_BIAS;
  return { hemi, sun };
}

/** A shadow camera that holds a model of radius `r` around the sun's target. */
export function aimShadowCamera(sun: THREE.DirectionalLight, r: number) {
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -r;
  sc.right = sc.top = r;
  sc.near = 0.1;
  sc.far = r * SHADOW_REACH;
  sc.updateProjectionMatrix();
}

/** Aim the sun at a model of radius `r` around `c`. */
export function aimSun(sun: THREE.DirectionalLight, c: THREE.Vector3, r: number) {
  sun.position.copy(c).addScaledVector(SUN_DIRECTION, r * 2);
  sun.target.position.copy(c);
  aimShadowCamera(sun, r);
}

/**
 * A ground that shows only shadows. Pushed further back than model faces are (they take polygonOffset 1/1), so a face
 * lying on the floor wins even at grazing angles, where the offset scales with the slope and outgrows the 1 cm the ground
 * sits below.
 */
export function shadowCatcher(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), new THREE.ShadowMaterial({ opacity: SHADOW_OPACITY, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 12 }));
  m.receiveShadow = true;
  m.visible = false;
  return m;
}

/** A soft studio around the model for a physically based face to reflect, made once per renderer. */
export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  return new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
}

const GRID_SIZE = 600;
/** The floor grid of the Default background (it lies in the ground plane; drawn before the model, so a face on the floor always covers it, #253). */
export function groundGrid(): THREE.GridHelper {
  const grid = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, 0xd5d8e2, 0xe4e6ee);
  grid.rotation.x = Math.PI / 2;
  (grid.material as THREE.Material).depthWrite = false;
  grid.renderOrder = -10;
  return grid;
}
