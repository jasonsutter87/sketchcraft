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
