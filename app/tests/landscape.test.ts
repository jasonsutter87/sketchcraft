import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { buildingBox, landscapeMesh, placeLandscape, releaseLandscape } from "../src/viewport/landscape";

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

it("lays the land out round the building, without the plants", () => {
  // a triangle of the house (owner 1), and one of a sunken rock (owner 7)
  const positions = [0, 0, 0, 8, 0, 0, 8, 6, 3, 40, 0, -2, 41, 0, -2, 41, 1, -1];
  const box = buildingBox(positions, [1, 7], [7])!;
  expect([...box.min.toArray(), ...box.max.toArray()]).toEqual([0, 0, 0, 8, 6, 3]);
  expect(buildingBox(positions, [1, 7], [1, 7])).toBeNull();
});
