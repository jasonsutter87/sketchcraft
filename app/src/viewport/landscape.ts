import * as THREE from "three";

// Shared with the native renderer (environment/landscape.rs). Keep this mesh outside
// the model so it cannot change fitting, shadows' bounds, picking or snapping.
export function landscapeMesh(data: Float32Array) {
  const buffer = new THREE.InterleavedBuffer(data, 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setAttribute("color", new THREE.InterleavedBufferAttribute(buffer, 3, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return mesh;
}

/** What a landscape is laid out round: the building, not its plants. A rock that reaches below the ground would lower the
 * land and leave the building in the air (the engine does the same: scenery.rs). Null: nothing but plants. */
export function buildingBox(positions: ArrayLike<number>, owners: ArrayLike<number>, planted: number[]) {
  const skip = new Set(planted);
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (let i = 0; i + 2 < positions.length; i += 3) {
    if (!skip.has(owners[Math.floor(i / 9)])) box.expandByPoint(p.set(positions[i], positions[i + 1], positions[i + 2]));
  }
  return box.isEmpty() ? null : box;
}

export function placeLandscape(mesh: THREE.Mesh, box: THREE.Box3) {
  const size = box.getSize(new THREE.Vector3());
  const span = box.isEmpty() ? 10 : Math.max(1, size.x, size.y);
  box.getCenter(mesh.position);
  mesh.position.z = (box.isEmpty() ? 0 : box.min.z) - span * 0.0001;
  mesh.scale.setScalar(span);
}

export function releaseLandscape(mesh?: ReturnType<typeof landscapeMesh>) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
}
