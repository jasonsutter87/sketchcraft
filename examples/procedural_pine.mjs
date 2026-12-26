// node examples/procedural_pine.mjs [height in metres] [seed] [bark.jpg] > pine.sketchcraft
import { readFileSync } from "node:fs";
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
// Sweep tapered rings along a Catmull-Rom curve. Carry the previous normal
// into each successive tangent plane so the bark follows the bend.
const sub = (a,b) => a.map((x,i) => x-b[i]);
const dot = (a,b) => a.reduce((sum,x,i) => sum+x*b[i],0);
const unit = a => a.map(x => x/Math.hypot(...a));
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const bark = ["Bark","Bark Shadow","Bark Ridge","Bark Warm"];
for (const [i, color] of [[.34,.25,.19],[.265,.2,.165],[.414,.32,.245],[.37,.255,.18]].entries()) {
  tree.materials[bark[i]] = { color };
}
function sweep(name, knots, sides, steps) {
  const group = tree.next_id++;
  tree.groups[group] = { name, tag: null, parent: null };
  const edge = (a,b) => { tree.edges[tree.next_id++] = { a,b,group,soft:true }; };
  const face = (outer, material=bark[0]) => {
    tree.faces[tree.next_id++] = { outer, holes: [], material, group };
  };
  const path = [];
  for(let j=0;j<knots.length-1;j++) {
    const a=knots[Math.max(0,j-1)], b=knots[j], c=knots[j+1], d=knots[Math.min(j+2,knots.length-1)];
    for(let k=0;k<steps;k++) {
      const t=k/steps;
      path.push(b.map((v,i) => v+.5*t*(c[i]-a[i]+t*(2*a[i]-5*v+4*c[i]-d[i]+t*(3*(v-c[i])+d[i]-a[i])))));
    }
  }
  path.push(knots.at(-1));
  let normal, last;
  for (const [j,point] of path.entries()) {
    const tangent=unit(sub(path[Math.min(j+1,path.length-1)],path[Math.max(0,j-1)]).slice(0,3));
    normal ??= Math.abs(tangent[0])<.8 ? [1,0,0] : [0,1,0];
    const proj=dot(normal,tangent);
    normal=unit(normal.map((v,k) => v-proj*tangent[k]));
    const side=cross(tangent,normal);
    const next=Array.from({length:sides},(_,i)=>{
      const theta=2*Math.PI*i/sides;
      const a=theta+.024*j+.04*Math.sin(.47*j);
      const r=point[3]*(1+.072*Math.sin(5*theta+.22*j)+.046*Math.cos(3*theta-.34*j));
      const p=normal.map((x,k)=>point[k]+r*(x*Math.cos(a)+side[k]*Math.sin(a)));
      const id=tree.next_id++;
      tree.vertices[id]={p,group};
      return id;
    });
    for(let i=0;i<sides;i++) {
      const k=(i+1)%sides;
      edge(next[i],next[k]);
      if(!last) continue;
      edge(last[i],next[i]);
      edge(last[i],next[k]);
      const grain=Math.sin(2.3*i+.28*j)+.4*Math.cos(i+1.7*j);
      const tint=bark[grain<-.84?1:grain>.91?2:grain>.39?3:0];
      face([last[i],last[k],next[k]],tint);
      face([last[i],next[k],next[i]],tint);
    }
    if(!last) face([...next].reverse());
    last=next;
  }
  face(last);
}
const spine = [[0,0,0,.061],[.015,-.004,.047,.044],[.06,0,.22,.036],
  [-.04,.02,.41,.03],[-.08,0,.53,.027],[0,0,.69,.023],[.09,.02,.78,.016],[.045,0,.9,.007]];
const pads = [[.29,.02,.42,.26], [-.27,.1,.54,.28], [-.08,-.22,.64,.24], [.25,0,.74,.23], [-.15,.12,.8,.21], [.045,0,.9,.25]];
sweep("Trunk",spine,16,4);
for(const [i,base] of [2,3,4,5,5].entries()){
  const [x,y,z]=spine[base], [u,v,w]=pads[i];
  const bow=(i%2 ? -1 : 1)*.026;
  sweep("Branch",[
    [x,y,z,.022],[x+.26*(u-x),y+.3*(v-y)+bow,z+.04,.016],
    [x+.72*(u-x),y+.71*(v-y)-bow*.4,w-.076,.011],
    [u,v,w,.004]
  ],9,3);
}
// A supplied JPEG is shared by the trunk and all five branches.
if (process.argv[4]) {
  const data = readFileSync(process.argv[4]);
  if (data[0] !== 0xff || data[1] !== 0xd8) throw Error("Expected a JPEG bark texture.");
  tree.materials = {
    Bark: {
      color: [.34,.24,.14], roughness: .96,
      texture: {
        width: .43, height: .72, project: [-.88,.65,0],
        data: "data:image/jpeg;base64," + data.toString("base64"),
      },
    },
  };
  for (const face of Object.values(tree.faces)) face.material = "Bark";
}
const doc = model();
doc.materials = tree.materials;
doc.definitions[1] = { name: "Pine", model: tree };
doc.instances[2] = {
  name: "Pine", def: 1, tag: null,
  transform: [height,0,0,0, 0,height,0,0, 0,0,height,0, 0,0,0,1],
  attrs: { pine_crowns_v1: JSON.stringify({ seed, pads }) },
};
doc.next_id = 3;
doc.views.push({ name: "Pine", eye: [height*.6,-height*1.7,height*.6], target: [0,0,height*.5], fov: 38 });
console.log(JSON.stringify({ format: 1, ...doc }));
