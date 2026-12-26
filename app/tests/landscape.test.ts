import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { landscapeMesh, placeLandscape, releaseLandscape } from "../src/viewport/landscape";

it("places scenery below the footprint without affecting picking or keeping buffers after a swap", () => {
  const mesh = landscapeMesh(new Float32Array([-1, -1, 0, 1, 0, 0, 1, -1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0]));
  const world = new THREE.Scene();
  world.add(mesh);
  placeLandscape(mesh, new THREE.Box3());
  expect(mesh.scale.x).toBe(10);
  placeLandscape(mesh, new THREE.Box3(new THREE.Vector3(1, 2, 3), new THREE.Vector3(9, 4, 30)));
  expect(mesh.position.toArray()).toEqual([5, 3, 3 - 0.0008]);
  expect(mesh.scale.x).toBe(8);
  expect(mesh.geometry.getAttribute("color").getX(1)).toBe(1);
  expect(mesh.geometry.getAttribute("normal").getZ(0)).toBe(1);
  world.updateMatrixWorld();
  const ray = new THREE.Raycaster(new THREE.Vector3(5, 3, 8), new THREE.Vector3(0, 0, -1));
  expect(ray.intersectObject(mesh)).toEqual([]);
  const disposed = vi.spyOn(mesh.geometry, "dispose");
  releaseLandscape(mesh);
  expect(disposed).toHaveBeenCalled();
  expect(world.children).toHaveLength(0);
});
