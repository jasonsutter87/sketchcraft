import * as THREE from "three";
import type { Figure } from "../engine";

const FIGURE_LINE = 0x1d1e24;

/** The colors are sRGB; the renderer works in linear light. */
const linear = (c: number) => Math.pow(c, 2.2);

/** A face-me figure (a scale person): its triangles and lines around its own point. `clip`: the planes a section cut makes. */
export function makeFigure(f: Figure, clip: THREE.Plane[]): { obj: THREE.Group; mesh: THREE.Mesh; lines: THREE.LineSegments } {
  const obj = new THREE.Group();
  obj.position.set(f.pivot[0], f.pivot[1], f.pivot[2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(f.positions, 3));
  const col: number[] = [];
  for (let i = 0; i < f.colors.length; i += 3) for (let k = 0; k < 3; k++) col.push(linear(f.colors[i]), linear(f.colors[i + 1]), linear(f.colors[i + 2]));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, clippingPlanes: clip, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  mesh.userData.owner = f.id;
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(f.edges, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: FIGURE_LINE, clippingPlanes: clip }));
  obj.add(mesh, lines);
  return { obj, mesh, lines };
}

/** Turn a figure to face the camera (`facing`: which way it faces now, radians in the ground plane). */
export function turnToCamera(obj: THREE.Object3D, facing: number, eye: THREE.Vector3) {
  const dx = eye.x - obj.position.x;
  const dy = eye.y - obj.position.y;
  if (Math.hypot(dx, dy) > 1e-6) obj.rotation.z = Math.atan2(dy, dx) - facing;
}
