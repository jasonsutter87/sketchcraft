import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { InstancedLayer, type LayerOptions } from "../src/viewport/instancing";
import { reduceFaces } from "../src/viewport/lodreduce";

class TestWorker {
  static current: TestWorker | undefined;
  constructor() { TestWorker.current = this; }
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage!: (event: { data: Uint32Array | null }) => void;
  onerror!: () => void;
}

afterEach(() => {
  TestWorker.current = undefined;
  vi.unstubAllGlobals();
});

function setup(options: Partial<LayerOptions> = {}) {
  vi.stubGlobal("Worker", TestWorker);
  const positions = new THREE.SphereGeometry(1, 32, 16).toNonIndexed().getAttribute("position").array as Float32Array;
  const group = {
    def: 1, positions, pbr: new Float32Array(positions.length / 9 * 2), colors: new Float32Array(positions.length / 3), backColors: new Float32Array(positions.length / 3),
    edges: new Float32Array([0, 0, 0, 1, 0, 0]), softEdges: new Float32Array(), ids: new Uint32Array([7, 8]),
    mats: new Float32Array([...new THREE.Matrix4().elements, ...new THREE.Matrix4().makeTranslation(0, 0, 28).elements]),
  };
  const layer = new InstancedLayer([group], {
    front: new THREE.MeshBasicMaterial(), back: new THREE.MeshBasicMaterial({ side: THREE.BackSide }),
    edgeColor: 0, profileColor: null, clip: [], lod: true, cull: true, shadows: false, ...options,
  });
  const cam = new THREE.PerspectiveCamera(90, 1, 0.01, 1000);
  cam.position.z = 30;
  return { layer, cam, positions };
}

it("requests one bounded copy on demand and swaps only distant faces, even with a stationary camera", async () => {
  const { layer, cam, positions } = setup();
  cam.position.z = 4;
  layer.update(cam);
  expect(TestWorker.current).toBeUndefined();
  expect(layer.stats.culled).toBe(1);
  cam.position.z = 30;
  layer.update(cam);
  expect(layer.stats.full).toBe(2);
  const worker = TestWorker.current!;
  const [copy] = worker.postMessage.mock.calls[0];
  expect(copy.buffer).not.toBe(positions.buffer);
  const indices = await reduceFaces(copy);
  expect(indices).not.toBeNull();
  worker.onmessage({ data: indices });
  expect(layer.update(cam)).toBe(true);
  expect(layer.update(cam)).toBe(false);
  expect(layer.stats).toMatchObject({ full: 1, reduced: 1, trianglesDrawn: positions.length / 9 + indices!.length / 3 });
  const sides = (layer.group.children as THREE.InstancedMesh[]).filter(m => m.visible && m.geometry.index);
  expect(sides).toHaveLength(2);
  expect(sides[0].geometry.index).toBe(sides[1].geometry.index);
  expect(sides[0].geometry.getAttribute("position")).toBe(layer.pick[0].geometry.getAttribute("position"));
  expect(layer.pick[0].geometry.index).toBeNull();
  expect(layer.pick[0].count).toBe(2);
  expect(layer.pick[0].userData.instIds[0]).toBe(7);
  layer.showAll();
  expect(layer.stats.trianglesDrawn).toBe(layer.triangles);
  expect(sides.every(m => !m.visible)).toBe(true);
  layer.update(cam);
  expect(layer.stats.reduced).toBe(1);
  cam.zoom = 2;
  cam.updateProjectionMatrix();
  layer.update(cam);
  expect(layer.stats.full).toBe(2);
  cam.position.z = 10;
  layer.update(cam);
  expect(layer.stats.reduced).toBe(0);
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
  layer.dispose();
});

it("respects orthographic zoom, hysteresis, boxes and the original line threshold", () => {
  const { layer } = setup();
  const cam = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.01, 1000);
  cam.position.z = 50;
  const zoom = (value: number) => {
    cam.zoom = value;
    cam.updateProjectionMatrix();
    layer.update(cam);
    return layer.stats;
  };
  zoom(1);
  TestWorker.current!.onmessage({ data: new Uint32Array(60) });
  expect(zoom(1).reduced).toBe(2);
  expect(zoom(1.1).reduced).toBe(2);
  expect(zoom(1.2).full).toBe(2);
  expect(zoom(1.1).full).toBe(2);
  expect(zoom(0.4).reduced).toBe(2);
  expect(layer.group.children.some(m => m.visible && "isLine" in m)).toBe(false);
  expect(zoom(0.1).boxes).toBe(2);
  layer.dispose();
});

it.each([{ lod: false }, { shadows: true }])("keeps the existing path for %j", options => {
  const { layer, cam } = setup(options);
  layer.update(cam);
  expect(TestWorker.current).toBeUndefined();
  expect(layer.stats.full).toBe(2);
  layer.dispose();
});

it("keeps full faces on worker failure and ignores late replies after disposal", () => {
  const { layer, cam } = setup();
  layer.update(cam);
  const worker = TestWorker.current!;
  worker.onerror();
  expect(worker.terminate).toHaveBeenCalled();
  expect(layer.stats.full).toBe(2);
  layer.dispose();
  worker.onmessage({ data: new Uint32Array(60) });
  expect(layer.group.children).toHaveLength(0);
});
