// The page's standard views and the smooth move to one: where the camera stands for a view, and the poses between two
// (the way round, not through the model), with no DOM so tests can use it.
import * as THREE from "three";
import { fitDistance, fitRadius } from "../viewport/fit";
import { VIEW_DIRECTIONS, type StandardView } from "../viewport/standardviews";

/** how long the camera takes to move to a standard view, ms */
export const VIEW_MOVE_MS = 450;

export interface Pose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/** Slow at both ends, quick between. */
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Where the camera stands to show the box `box` from the standard view `name`, whole. */
export function viewPose(name: StandardView, box: THREE.Box3, fovDeg: number): Pose {
  const target = box.getCenter(new THREE.Vector3());
  const dist = fitDistance(fitRadius(box.getSize(new THREE.Vector3())), fovDeg);
  return { target, position: target.clone().addScaledVector(new THREE.Vector3(...VIEW_DIRECTIONS[name]).normalize(), dist) };
}

/** The pose a fraction `t` (0 to 1) of the way from `a` to `b`: the target slides, the camera swings round it on the shorter way. */
export function blendPose(a: Pose, b: Pose, t: number): Pose {
  const target = a.target.clone().lerp(b.target, t);
  const from = a.position.clone().sub(a.target);
  const to = b.position.clone().sub(b.target);
  const length = THREE.MathUtils.lerp(from.length(), to.length(), t);
  const swing = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()), t);
  return { target, position: target.clone().add(from.normalize().applyQuaternion(swing).multiplyScalar(length)) };
}
