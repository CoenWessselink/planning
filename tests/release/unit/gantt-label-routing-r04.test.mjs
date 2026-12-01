import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const context=vm.createContext({});
vm.runInContext(await readFile(new URL('../../../js/core/gantt-dependency-routing.js',import.meta.url),'utf8'),context);
const router=context.CWS_GanttDependencyRouting;
const bar=(id,left,right,y)=>({id,left,right,top:y-9,bottom:y+9,centerY:y});
const label=(id,left,right,y)=>({id,left,right,top:y-8,bottom:y+8});
function collision(a,b,r){
  return a.y===b.y?a.y>r.top&&a.y<r.bottom&&Math.min(a.x,b.x)<r.right&&Math.max(a.x,b.x)>r.left
    :a.x>r.left&&a.x<r.right&&Math.min(a.y,b.y)<r.bottom&&Math.max(a.y,b.y)>r.top;
}
function check(route,nodes,obstacles){
  assert(route&&!route.unroutable,'The separated bars and labels leave a valid route');
  assert(route.path&&route.points.length>=2);
  const source=nodes.find(n=>n.id===route.from),target=nodes.find(n=>n.id===route.to),p=route.points;
  assert.equal(p[0].x,route.type[0]==='F'?source.right:source.left);
  assert.equal(p[0].y,source.centerY);
  assert.equal(p.at(-1).x,route.type[1]==='F'?target.right:target.left);
  assert.equal(p.at(-1).y,target.centerY);
  assert.equal(p[1].y,p[0].y);assert((p[1].x-p[0].x)*(route.type[0]==='F'?1:-1)>0);
  assert.equal(p.at(-2).y,p.at(-1).y);assert((p.at(-1).x-p.at(-2).x)*(route.type[1]==='F'?1:-1)<0);
  for(let i=1;i<p.length;i++){
    assert(p[i-1].x===p[i].x||p[i-1].y===p[i].y,'Every segment remains orthogonal');
    for(const rect of [...nodes,...obstacles])assert(!collision(p[i-1],p[i],rect),`${route.type} segment ${i} crosses ${rect.id}`);
  }
}

test('all four dependency types avoid their own labels and unrelated text for forward and negative-lag relations',()=>{
  for(const backwards of [false,true]){
    const nodes=[bar('A',180,250,17),bar('U',440,490,51),bar('B',backwards?95:300,backwards?165:370,85)];
    const obstacles=nodes.flatMap(node=>[label(node.id+':before',node.left-122,node.left-12,node.centerY),label(node.id+':after',node.right+12,node.right+172,node.centerY)]);
    for(const type of ['FS','SS','FF','SF']){
      const lag=backwards?-4:2,[route]=router.route(nodes,[{from:'A',to:'B',type,lag}],{gap:8,rowGap:8,obstacles});
      check(route,nodes,obstacles);assert.equal(route.lag,lag);
    }
  }
});

test('text rectangles are obstacles only; moving a text block changes the route without mutating input',()=>{
  const nodes=[bar('A',100,160,17),bar('B',280,340,85)],edges=[{from:'A',to:'B',type:'FS',lag:-1}];
  const clear=router.route(nodes,edges)[0],segment=clear.points.slice(1).map((p,i)=>[clear.points[i],p]).find(([a,b])=>a.x===b.x&&Math.abs(a.y-b.y)>20);
  assert(segment,'Fixture must have a vertical route through the intervening row');
  const x=segment[0].x,y=(segment[0].y+segment[1].y)/2,obstacles=[label('unrelated:after',x-24,x+74,y)];
  const before=JSON.stringify({nodes,edges,obstacles}),[moved]=router.route(nodes,edges,{gap:8,rowGap:8,obstacles});
  check(moved,nodes,obstacles);assert.notEqual(moved.path,clear.path);
  assert.equal(JSON.stringify(router.route(nodes,edges,{gap:8,rowGap:8,obstacles})[0]),JSON.stringify(moved));
  assert.equal(JSON.stringify({nodes,edges,obstacles}),before);
  assert.equal(router.route(nodes,[{from:'A',to:'unrelated:after'}],{obstacles}).length,0,'A label can never become a task endpoint');
});
