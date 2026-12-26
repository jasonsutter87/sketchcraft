// node examples/procedural_garden.mjs shrub 8 > shrub.sketchcraft
// One small, editable anchor at the origin. The native renderer supplies the rest.
const kind = process.argv[2] ?? "shrub";
const seed = Number(process.argv[3] ?? 8);
if (!["shrub", "maple", "moss", "rock"].includes(kind) ||
    !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
  throw Error("Choose shrub, maple, moss or rock and an unsigned 32-bit seed.");
}
const model = () => ({
  next_id: 1, vertices: {}, edges: {}, faces: {}, groups: {}, materials: {}, tags: {},
  definitions: {}, instances: {}, active_group: null, guides: [], views: [], annotations: [], units: "m",
});
const doc = model(), anchor = model();
const woody = kind === "shrub" || kind === "maple";
const width = woody ? .014 : .24, height = woody ? .062 : .35;
const material = woody ? "Stem" : "Stone";
doc.materials[material] = anchor.materials[material] = {
  color: woody ? [.32,.22,.15] : [.36,.36,.34]
};
for (const p of [[-width,-width,0],[width,-width,0],[0,width,0],[0,0,height]]) {
  anchor.vertices[anchor.next_id++] = { p, group:null };
}
for (const [a,b] of [[1,2],[2,3],[3,1],[1,4],[2,4],[3,4]]) {
  anchor.edges[anchor.next_id++] = { a,b,group:null };
}
for (const outer of [[3,2,1],[1,2,4],[2,3,4],[3,1,4]]) {
  anchor.faces[anchor.next_id++] = { outer,holes:[],material,group:null };
}
doc.definitions[1] = { name:kind, model:anchor };
const z = kind === "maple" ? 1 : 0;
doc.instances[2] = {
  name:kind, def:1, tag:null, transform:[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,z,1],
  attrs:{ garden_v1:JSON.stringify({kind,seed}) },
};
doc.next_id = 3;
doc.views.push({name:kind, eye:[1,-3,z+1.85], target:[0,0,z || .36], fov:39});
console.log(JSON.stringify({format:1,...doc}));
