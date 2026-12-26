// node examples/procedural_pine.mjs [height in metres] [seed] > pine.sketchcraft
// The trunk is an ordinary component. Each [x,y,z,radius] pad is attached
// in its local coordinates, before the placement's rotation and scale.
const height = Number(process.argv[2] ?? 3);
const seed = Number(process.argv[3] ?? 8);
if (!(height >= 0.2 && height <= 50 && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff)) {
  throw Error("Choose a height between 0.2 and 50 metres and an unsigned 32-bit seed.");
}
const model = () => ({
  next_id: 1, vertices: {}, edges: {}, faces: {}, groups: {}, materials: {}, tags: {},
  definitions: {}, instances: {}, active_group: null, guides: [], views: [], annotations: [], units: "m",
});
const tree = model();
const bark = { color: [0.32, 0.22, 0.16] };
tree.materials.Bark = bark;
function limb(a, b, width, taper) {
  const group = tree.next_id++;
  tree.groups[group] = { name: "Branch", tag: null, parent: null };
  const [x, y, z] = b.map((v, i) => v - a[i]);
  const yaw = Math.atan2(y, x), tilt = Math.atan2(Math.hypot(x, y), z);
  const ring = (center, radius) => Array.from({ length: 6 }, (_, i) => {
    const angle = i * Math.PI / 3;
    const u = radius * Math.cos(angle), v = radius * Math.sin(angle);
    const offset = [
      u * Math.cos(yaw) * Math.cos(tilt) - v * Math.sin(yaw),
      u * Math.sin(yaw) * Math.cos(tilt) + v * Math.cos(yaw),
      -u * Math.sin(tilt),
    ];
    const id = tree.next_id++;
    tree.vertices[id] = { p: center.map((n, axis) => n + offset[axis]), group };
    return id;
  });
  // Overlap adjacent limbs a little so bends cannot leave open joints.
  const length = Math.hypot(x, y, z);
  const reach = (center, distance) => center.map((v, i) => v + (b[i] - a[i]) * distance / length);
  const lo = ring(a[2] ? reach(a, -width * .55) : a, width);
  const hi = ring(reach(b, taper * .55), taper);
  const edge = (a, b) => { tree.edges[tree.next_id++] = { a, b, group }; };
  const face = outer => { tree.faces[tree.next_id++] = { outer, holes: [], material: "Bark", group }; };
  for (let i = 0; i < lo.length; i++) {
    const j = (i + 1) % lo.length;
    edge(lo[i], lo[j]);
    edge(hi[i], hi[j]);
    edge(lo[i], hi[i]);
    face([lo[i], lo[j], hi[j], hi[i]]);
  }
  face(lo.reverse());
  face(hi);
}
const spine = [[0,0,0], [.06,0,.22], [-.04,.02,.41], [-.08,0,.53], [0,0,.69], [.09,.02,.78], [.045,0,.9]];
const pads = [[.29,.02,.42,.26], [-.27,.1,.54,.28], [-.08,-.22,.64,.24], [.25,0,.74,.23], [-.15,.12,.8,.21], [.045,0,.9,.25]];
for (let i = 1; i < spine.length; i++) limb(spine[i-1], spine[i], .046-.005*i, .041-.005*i);
for (let i = 0; i < pads.length - 1; i++) {
  const a = spine[i+1], b = pads[i].slice(0, 3);
  const elbow = [0.3*a[0]+0.7*b[0], 0.3*a[1]+0.7*b[1], b[2]-.08];
  limb(a, elbow, .021, .013);
  limb(elbow, b, .013, .006);
}
const doc = model();
doc.materials.Bark = bark;
doc.definitions[1] = { name: "Pine", model: tree };
doc.instances[2] = {
  name: "Pine", def: 1, tag: null,
  transform: [height,0,0,0, 0,height,0,0, 0,0,height,0, 0,0,0,1],
  attrs: { pine_crowns_v1: JSON.stringify({ seed, pads }) },
};
doc.next_id = 3;
doc.views.push({ name: "Pine", eye: [height*.6,-height*1.7,height*.6], target: [0,0,height*.5], fov: 38 });
console.log(JSON.stringify({ format: 1, ...doc }));
