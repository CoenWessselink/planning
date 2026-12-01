import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";

const context=vm.createContext({});
vm.runInContext(await readFile(new URL("../../../js/core/gantt-dependency-routing.js",import.meta.url),"utf8"),context);
const router=context.CWS_GanttDependencyRouting;
const rect=(id,left,right,y)=>({id,left,right,top:y-9,bottom:y+9,centerY:y});
function verify(route,nodes) {
  assert(route&&!route.unroutable,"A route must exist for these separated bars");
  const from=nodes.find(n=>n.id===route.from),to=nodes.find(n=>n.id===route.to),p=route.points;
  assert(p.length>=2);assert(p.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.y)));
  assert.equal(p[0].x,route.type[0]==="F"?from.right:from.left);assert.equal(p[0].y,from.centerY);
  assert.equal(p.at(-1).x,route.type[1]==="F"?to.right:to.left);assert.equal(p.at(-1).y,to.centerY);
  assert.equal(p[1].y,p[0].y);assert((p[1].x-p[0].x)*(route.type[0]==="F"?1:-1)>0,"Source exits its specified side");
  assert.equal(p.at(-2).y,p.at(-1).y);assert((p.at(-1).x-p.at(-2).x)*(route.type[1]==="F"?1:-1)<0,"Arrow arrives from outside its specified side");
  for(let i=1;i<p.length;i++) {
    const a=p[i-1],b=p[i];assert(a.x===b.x||a.y===b.y,"All segments are orthogonal");
    for(const r of nodes) {
      const interior=a.y===b.y?a.y>r.top&&a.y<r.bottom&&Math.min(a.x,b.x)<r.right&&Math.max(a.x,b.x)>r.left
        :a.x>r.left&&a.x<r.right&&Math.min(a.y,b.y)<r.bottom&&Math.max(a.y,b.y)>r.top;
      assert(!interior,`Segment ${i} crosses bar ${r.id}`);
    }
  }
  assert(route.path.startsWith("M "));assert(!/NaN|Infinity/.test(route.path));
}

test("dependency routing connects all four relation types to their actual sides",()=>{
  const nodes=[rect("A",30,110,17),rect("B",180,260,51)];
  for(const type of ["FS","SS","FF","SF"]){const [line]=router.route(nodes,[{from:"A",to:"B",type,lag:2}]);verify(line,nodes);assert.equal(line.lag,2);}
});
test("dependency routing goes around intervening bars and horizontal date overlap",()=>{
  const nodes=[rect("A",30,160,17),rect("obstacle",80,230,51),rect("B",100,220,85)];
  for(const type of ["FS","SS","FF","SF"])verify(router.route(nodes,[{from:"A",to:"B",type}])[0],nodes);
});
test("negative lag and backwards relations keep port direction without crossing bars",()=>{
  const nodes=[rect("A",200,280,17),rect("middle",100,250,51),rect("B",30,120,85)];
  for(const type of ["FS","SS","FF","SF"]){const [line]=router.route(nodes,[{from:"A",to:"B",type,lag:-5}]);verify(line,nodes);assert.equal(line.lag,-5);}
});
test("same-row bars route around both bars, including a narrow forward gap",()=>{
  for(const nodes of [[rect("A",10,60,17),rect("B",100,180,17)],[rect("A",100,180,17),rect("B",10,60,17)],[rect("A",10,60,17),rect("B",62,100,17)]])
    for(const type of ["FS","SS","FF","SF"])verify(router.route(nodes,[{from:"A",to:"B",type}])[0],nodes);
});
test("milestone-sized rectangles and upward links keep finite obstacle-free geometry",()=>{
  const nodes=[rect("A",200,212,85),rect("B",30,42,17),rect("C",20,180,51)];
  for(const type of ["FS","SS","FF","SF"])verify(router.route(nodes,[{from:"A",to:"B",type}],{gap:4,rowGap:4})[0],nodes);
});
test("routing is deterministic and does not mutate nodes or edges",()=>{
  const nodes=[rect("A",20,100,17),rect("B",80,180,51),rect("C",30,180,85)];
  const edges=[{from:"A",to:"B",type:"SS",lag:-2},{from:"B",to:"C",type:"FF",lag:3}],before=JSON.stringify({nodes,edges});
  const a=router.route(nodes,edges),b=router.route(nodes,edges);assert.equal(JSON.stringify(a),JSON.stringify(b));assert.equal(JSON.stringify({nodes,edges}),before);a.forEach(r=>verify(r,nodes));
});
test("invalid nodes and absent dependencies cannot create imaginary connections",()=>{
  const nodes=[rect("A",20,100,17),{id:"bad",left:NaN,right:10,top:0,bottom:10}];
  assert.equal(router.route(nodes,[{from:"A",to:"missing"},{from:"A",to:"bad"},{from:"A",to:"A"}]).length,0);
});
test("physically overlapping endpoints report an unroutable relation instead of crossing a bar",()=>{
  const nodes=[rect("A",20,100,17),rect("B",50,130,17)];
  const [line]=router.route(nodes,[{from:"A",to:"B",type:"FS"}]);assert.equal(line.unroutable,true);assert.equal(line.path,"");assert.equal(line.points.length,0);
});
