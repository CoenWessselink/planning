/* Shared screen/print geometry. No DOM, calendar or planning mutations. */
(function (root) {
  "use strict";
  const EPS=1e-6;
  const point=(x,y)=>({x:Number(x),y:Number(y)});
  const same=(a,b)=>Math.abs(a.x-b.x)<EPS&&Math.abs(a.y-b.y)<EPS;
  const length=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
  const unique=values=>[...new Set(values.filter(Number.isFinite).map(v=>Math.round(v*1000000)/1000000))].sort((a,b)=>a-b);

  function normalizeNode(node) {
    if(node?.id==null)return null;
    const values=[node.left,node.right,node.top,node.bottom].map(Number);
    if(!values.every(Number.isFinite))return null;
    const left=Math.min(values[0],values[1]),right=Math.max(values[0],values[1]);
    const top=Math.min(values[2],values[3]),bottom=Math.max(values[2],values[3]);
    const given=Number(node.centerY),centerY=Number.isFinite(given)?Math.max(top,Math.min(bottom,given)):(top+bottom)/2;
    return{id:String(node.id),left,right,top,bottom,centerY};
  }
  function inflated(rect,amount) {
    return{...rect,left:rect.left-amount,right:rect.right+amount,top:rect.top-amount,bottom:rect.bottom+amount};
  }
  function crosses(a,b,r) {
    if(Math.abs(a.y-b.y)<EPS) {
      return a.y>r.top+EPS&&a.y<r.bottom-EPS&&Math.min(a.x,b.x)<r.right-EPS&&Math.max(a.x,b.x)>r.left+EPS;
    }
    if(Math.abs(a.x-b.x)<EPS) {
      return a.x>r.left+EPS&&a.x<r.right-EPS&&Math.min(a.y,b.y)<r.bottom-EPS&&Math.max(a.y,b.y)>r.top+EPS;
    }
    return true;
  }
  function segmentClear(a,b,rects) { return !rects.some(r=>crosses(a,b,r)); }
  function pathClear(points,rects) {
    for(let i=1;i<points.length;i++)if(!segmentClear(points[i-1],points[i],rects))return false;
    return true;
  }
  function simplify(points) {
    const result=[];
    for(const p of points) {
      if(result.length&&same(result[result.length-1],p))continue;
      while(result.length>1) {
        const a=result[result.length-2],b=result[result.length-1];
        const straight=(Math.abs(a.x-b.x)<EPS&&Math.abs(b.x-p.x)<EPS&&(b.y-a.y)*(p.y-b.y)>=0)
          ||(Math.abs(a.y-b.y)<EPS&&Math.abs(b.y-p.y)<EPS&&(b.x-a.x)*(p.x-b.x)>=0);
        if(!straight)break;
        result.pop();
      }
      result.push(point(p.x,p.y));
    }
    return result;
  }
  function pathCost(points,bendCost) {
    return points.slice(1).reduce((sum,p,i)=>sum+length(points[i],p),0)+Math.max(0,points.length-2)*bendCost;
  }
  function escape(anchor,sign,node,nodes,gap) {
    let distance=gap;
    for(const other of nodes) {
      if(other.id===node.id||anchor.y<=other.top+EPS||anchor.y>=other.bottom-EPS)continue;
      const clearance=sign>0?other.left-anchor.x:anchor.x-other.right;
      if(clearance>EPS)distance=Math.min(distance,clearance*.45);
    }
    return point(anchor.x+sign*Math.max(EPS*10,distance),anchor.y);
  }
  // A small binary heap keeps the fallback rectilinear search independent of grid size.
  class Queue {
    constructor(){this.items=[];this.serial=0;}
    push(value){value.serial=this.serial++;const a=this.items;a.push(value);let i=a.length-1;while(i){const p=(i-1)>>1;if(this.less(a[p],value))break;a[i]=a[p];i=p;}a[i]=value;}
    less(a,b){return a.priority<b.priority||(a.priority===b.priority&&a.serial<b.serial);}
    pop(){const a=this.items,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&this.less(a[c+1],a[c]))c++;if(this.less(last,a[c]))break;a[i]=a[c];i=c;}a[i]=last;}return first;}
    get size(){return this.items.length;}
  }
  function search(start,end,rects,gap,bendCost) {
    const xs=unique([start.x,end.x,...rects.flatMap(r=>[r.left,r.right]),Math.min(start.x,end.x,...rects.map(r=>r.left))-gap,Math.max(start.x,end.x,...rects.map(r=>r.right))+gap]);
    const ys=unique([start.y,end.y,...rects.flatMap(r=>[r.top,r.bottom]),Math.min(start.y,end.y,...rects.map(r=>r.top))-gap,Math.max(start.y,end.y,...rects.map(r=>r.bottom))+gap]);
    const indexOf=(values,value)=>values.findIndex(v=>Math.abs(v-value)<EPS);
    const sx=indexOf(xs,start.x),sy=indexOf(ys,start.y),tx=indexOf(xs,end.x),ty=indexOf(ys,end.y);
    const key=(x,y,axis)=>`${x}:${y}:${axis}`;
    const queue=new Queue(),best=new Map(),previous=new Map(),states=new Map();
    const first={x:sx,y:sy,axis:0,cost:0,key:key(sx,sy,0),priority:length(start,end)};
    queue.push(first);best.set(first.key,0);states.set(first.key,first);
    let visited=0;
    while(queue.size&&visited++<100000) {
      const cur=queue.pop();if(cur.cost!==best.get(cur.key))continue;
      if(cur.x===tx&&cur.y===ty) {
        const route=[];let k=cur.key;
        while(k){const n=states.get(k);route.push(point(xs[n.x],ys[n.y]));k=previous.get(k);}
        return route.reverse();
      }
      const here=point(xs[cur.x],ys[cur.y]);
      for(const [dx,dy,axis] of [[-1,0,1],[1,0,1],[0,-1,2],[0,1,2]]) {
        const x=cur.x+dx,y=cur.y+dy;if(x<0||y<0||x>=xs.length||y>=ys.length)continue;
        const next=point(xs[x],ys[y]);if(!segmentClear(here,next,rects))continue;
        const cost=cur.cost+length(here,next)+(cur.axis&&cur.axis!==axis?bendCost:0),k=key(x,y,axis);
        if(cost>=(best.get(k)??Infinity)-EPS)continue;
        const n={x,y,axis,cost,key:k,priority:cost+length(next,end)};
        best.set(k,cost);previous.set(k,cur.key);states.set(k,n);queue.push(n);
      }
    }
    return null;
  }
  function connection(from,to,type,nodes,gap,rowGap) {
    // Every ordinary corridor stays inside this vertical band. Bars outside it
    // cannot intersect those paths; long dependencies still include every row between.
    const minY=Math.min(from.top,to.top)-rowGap,maxY=Math.max(from.bottom,to.bottom)+rowGap;
    const nearby=nodes.filter(r=>r.bottom>=minY-2&&r.top<=maxY+2);
    const fromSign=type[0]==="F"?1:-1,toSign=type[1]==="F"?1:-1;
    const first=point(fromSign>0?from.right:from.left,from.centerY),last=point(toSign>0?to.right:to.left,to.centerY);
    const start=escape(first,fromSign,from,nearby,gap),end=escape(last,toSign,to,nearby,gap);
    if(!segmentClear(first,start,nearby.filter(r=>r.id!==from.id))||!segmentClear(end,last,nearby.filter(r=>r.id!==to.id)))return null;
    const valid=body=>{
      const p=simplify([first,...body,last]);
      if(p.length<2||Math.abs(p[1].y-first.y)>EPS||(p[1].x-first.x)*fromSign<=EPS)return null;
      const before=p[p.length-2];if(Math.abs(before.y-last.y)>EPS||(last.x-before.x)*toSign>=-EPS)return null;
      return p;
    };
    const padding=Math.min(2,gap/3,rowGap/3),spaced=nearby.map(r=>inflated(r,padding));
    const sharedX=type==="SS"?Math.min(start.x,end.x):type==="FF"?Math.max(start.x,end.x):(start.x+end.x)/2;
    const betweenY=from.centerY<to.centerY?(from.bottom+to.top)/2:(to.bottom+from.top)/2;
    const common=[
      [start,point(sharedX,start.y),point(sharedX,end.y),end],
      [start,point(start.x,betweenY),point(end.x,betweenY),end]
    ];
    // These are the normal adjacent-row routes. No candidate graph or global
    // rectangle scan is needed when either already has a clear corridor.
    for(const body of common){const points=valid(body);if(points&&pathClear(body,spaced))return points;}
    const minX=Math.min(start.x,end.x,...nearby.map(r=>r.left))-gap,maxX=Math.max(start.x,end.x,...nearby.map(r=>r.right))+gap;
    const xs=unique([(start.x+end.x)/2,start.x,end.x,minX,maxX]);
    const sourceYs=[from.top-rowGap,from.bottom+rowGap],targetYs=[to.top-rowGap,to.bottom+rowGap];
    const ys=unique([...sourceYs,...targetYs,(start.y+end.y)/2,minY,maxY]);
    const candidates=[];
    if(Math.abs(start.x-end.x)<EPS||Math.abs(start.y-end.y)<EPS)candidates.push([start,end]);
    for(const x of xs)candidates.push([start,point(x,start.y),point(x,end.y),end]);
    for(const y of ys)candidates.push([start,point(start.x,y),point(end.x,y),end]);
    for(const a of sourceYs)for(const b of targetYs)for(const x of xs)candidates.push([start,point(start.x,a),point(x,a),point(x,b),point(end.x,b),end]);
    const bendCost=Math.max(2,rowGap*1.5);
    // Checking shortest/fewest-turn candidates first avoids scanning all possible
    // corridors after a compact valid one has already been found.
    const ordered=candidates.map(body=>({body,points:valid(body)})).filter(c=>c.points)
      .map(c=>({...c,cost:pathCost(c.points,bendCost)})).sort((a,b)=>a.cost-b.cost);
    // Prefer a small clearance. Tight adjacent bars can still use their actual free space.
    for(const clearance of [padding,0]) {
      const rects=clearance?spaced:nearby;
      for(const candidate of ordered)if(pathClear(candidate.body,rects))return candidate.points;
    }
    // Irregular overlapping layouts may need a route outside the ordinary band.
    // This fallback deliberately uses every obstacle, with no spatial exclusion.
    for(const clearance of [padding,0]) {
      const rects=nodes.map(r=>inflated(r,clearance));
      const alternative=search(start,end,rects,gap,bendCost);
      if(alternative){const points=valid(alternative);if(points)return points;}
    }
    return null;
  }
  function route(inputNodes,inputEdges,options={}) {
    const nodes=(Array.isArray(inputNodes)?inputNodes:[]).map(normalizeNode).filter(Boolean);
    const byId=new Map(nodes.map(n=>[n.id,n]));
    // Text is a physical obstacle, never a dependency endpoint. Give every
    // extra rectangle its own identity so even an owner's label stays solid.
    const obstacles=(Array.isArray(options.obstacles)?options.obstacles:[])
      .map((rect,index)=>normalizeNode({...rect,id:`@text:${index}`})).filter(Boolean);
    const scene=obstacles.length?nodes.concat(obstacles):nodes;
    const gap=Math.max(.5,Math.min(64,Number(options.gap)||8)),rowGap=Math.max(.5,Math.min(64,Number(options.rowGap)||8));
    const result=[];
    for(const edge of Array.isArray(inputEdges)?inputEdges:[]) {
      const from=byId.get(String(edge?.from)),to=byId.get(String(edge?.to));
      const type=String(edge?.type||"FS").toUpperCase();
      if(!from||!to||from.id===to.id||![/^FS$/,/^SS$/,/^FF$/,/^SF$/].some(re=>re.test(type)))continue;
      const lag=Number.isFinite(Number(edge.lag))?Number(edge.lag):0;
      const points=connection(from,to,type,scene,gap,rowGap);
      const path=points?.map((p,i)=>`${i?"L":"M"} ${Math.round(p.x*1000)/1000} ${Math.round(p.y*1000)/1000}`).join(" ")||"";
      // Overlapping endpoints can be physically impossible to connect outside all bars.
      result.push({from:from.id,to:to.id,type,lag,path,points:points||[],...(points?{}:{unroutable:true})});
    }
    return result;
  }
  root.CWS_GanttDependencyRouting=Object.freeze({route});
})(typeof globalThis!=="undefined"?globalThis:window);
