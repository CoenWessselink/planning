// Orthographic Z-up BIM viewer. Coordinates stay local to this view, never mutate import data.
const rad = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const colors = { built: 0x259669, active: 0x0878e8, future: 0x6a8fb2, review: 0x8550cc, late: 0xe4443c, soon: 0xf3a318 };
const texWidth = 1024;
const views = { front:[0,0], back:[180,0], left:[-90,0], right:[90,0], top:[0,90], bottom:[0,-90], iso:[27,22] };
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const world = (m,p) => p.map((a,i) => a/m.scale+m.mid[i]);
const local = (m,p) => p.map((a,i) => (a-m.mid[i])*m.scale);
const project = (v,p) => [v.x+v.scale*dot(p,v.right), v.y-v.scale*dot(p,v.up)];

function geometry(objects) {
  const parts = [], bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  let nv = 0, ni = 0;
  for (const o of objects) {
    const meshes = [], box = bounds.map((_, i) => i < 3 ? Infinity : -Infinity);
    for (const m of o.meshes || []) {
      const { positions: p, indices: t } = m;
      if (!p?.length || !t?.length || p.length % 3 || t.length % 3) continue;
      if (p.some(x => !Number.isFinite(x)) || t.some(k => k < 0 || k >= p.length / 3)) continue;
      for (let i = 0; i < p.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const x = p[i+j];
          if (x < box[j]) box[j] = x;
          if (x > box[j+3]) box[j+3] = x;
        }
      }
      nv += p.length / 3;
      ni += t.length;
      meshes.push(m);
    }
    if (!meshes.length) continue;
    for (let j = 0; j < 3; j++) {
      bounds[j] = Math.min(bounds[j], box[j]);
      bounds[j+3] = Math.max(bounds[j+3], box[j+3]);
    }
    parts.push({ id: o.id, box, meshes });
  }
  if (!parts.length) return null;
  const mid = [0,1,2].map(j => (bounds[j+3] + bounds[j]) / 2);
  const size = [0,1,2].map(j => bounds[j+3] - bounds[j]);
  const scale = 2 / (Math.max(...size) || 1), half = size.map(x => x * scale / 2);
  const pos = new Float32Array(3 * nv), obj = new Uint32Array(nv), ix = new Uint32Array(ni);
  const rgba = new Uint8Array(texWidth * Math.ceil(parts.length / texWidth) * 4);
  let iv = 0, it = 0;
  parts.forEach((part, k) => {
    part.start = it;
    for (const { positions: p, indices: t } of part.meshes) {
      for (let i = 0; i < t.length; i++) ix[it++] = iv + t[i];
      for (let i = 0; i < p.length; i += 3) {
        pos[iv*3] = (p[i] - mid[0]) * scale;
        pos[iv*3+1] = (p[i+1] - mid[1]) * scale;
        pos[iv*3+2] = (p[i+2] - mid[2]) * scale;
        obj[iv++] = k;
      }
    }
    delete part.meshes;
    part.end = it;
    part.box = part.box.map((v, j) => (v - mid[j%3]) * scale);
  });
  return { pos, obj, ix, parts, half, rgba, mid, scale };
}

function recolor(model, states, selected, selection, overrides) {
  if (!model) return false;
  const { parts, rgba } = model;
  let changed = false;
  model.selected = false;
  model.ghost = false;
  model.solid = false;
  parts.forEach((p, i) => {
    const state = states?.get(p.id) || 'built';
    const focus = (selected != null && p.id === selected) || selection?.has(p.id);
    const mode = state === 'hidden' ? 0 : focus ? 3 : state === 'future' ? 1 : 2;
    const custom = overrides?.get(p.id);
    const color = focus ? 0x00acc5 : Number.isInteger(custom) ? custom & 0xffffff : (colors[state] || colors.built);
    if (mode === 3) model.selected = true;
    if (mode === 1) model.ghost = true;
    if (mode > 1) model.solid = true;
    if (mode === p.mode && color === p.color) return;
    if ((mode > 1) !== (p.mode > 1)) model.recast = true;
    p.mode = mode;
    p.color = color;
    rgba[i*4] = color >> 16;
    rgba[i*4+1] = color >> 8 & 255;
    rgba[i*4+2] = color & 255;
    rgba[i*4+3] = mode;
    changed = true;
  });
  return changed;
}

// Metric helper lines share the project's XY origin. Adaptive 1/2/5 spacing keeps
// units stable while zooming; fractional offsets preserve large survey coordinates.
function helperGrid(m,v) {
  const aim=46/(v.scale*m.scale), factor=10**Math.floor(Math.log10(aim));
  const step=factor*[1,2,5,10].find(n=>factor*n>=aim);
  return [1/(step*m.scale),(m.mid[0]%step)/step,(m.mid[1]%step)/step];
}

function view(canvas, model, orbit, fast, capture) {
  const w = capture?.w ?? canvas.clientWidth, h = capture?.h ?? canvas.clientHeight;
  const cpu = canvas.dataset.renderer === 'cpu';
  const budget = cpu ? (fast ? 3e5 : 1.1e6) : (fast ? 7e5 : 2e6);
  const ratio = Math.min(capture ? Math.max(1,capture.ratio) : fast ? 1 : Math.max(cpu ? 1.8 : 1, canvas.ownerDocument.defaultView?.devicePixelRatio || 1),
    Math.sqrt((capture ? 8.4e6 : budget) / Math.max(1, w*h)), 4096 / Math.max(1,w,h));
  const style = getComputedStyle(canvas), mobile = w <= 500;
  const pad = (name, fallback) => clamp(parseFloat(style.getPropertyValue(name)) || fallback, 0, h*.24);
  const top = pad('--viewer-top', mobile ? 20 : 28), bottom = pad('--viewer-bottom', mobile ? 20 : 23);
  const a = orbit.yaw * rad, b = orbit.tilt * rad;
  const c = Math.cos(a), s = Math.sin(a), t = Math.sin(b), u = Math.cos(b);
  const right = [c,s,0], up = [-s*t,c*t,u], eye = [s*u,-c*u,t];
  const [dx,dy,dz] = model?.half || [1,1,0];
  const fit = Math.min(.46*w / Math.max(1e-6,Math.abs(c)*dx + Math.abs(s)*dy),
    (h-top-bottom)*.48 / Math.max(1e-6,(Math.abs(s)*dx + Math.abs(c)*dy)*Math.abs(t) + dz*u));
  const scale = Math.max(.001, fit * orbit.zoom);
  return {right, up, eye, floor: -dz-.0003, ratio, fit, w, h:h-top-bottom,
    W: Math.max(1, Math.round(w*ratio)), H: Math.max(1, Math.round(h*ratio)),
    x: w/2 + orbit.x - scale*dot(orbit.pivot,right),
    y: (h+top-bottom)/2 + orbit.y + scale*dot(orbit.pivot,up), scale, fast};
}

// Build a small lazy bounds index only for large meshes reached by a ray. Nearby triangles
// in CAD exports typically belong to the same face or profile. Camera motion reuses these boxes.
const block = 3*128;
function indexBounds(part,m) {
  const boxes = new Float32Array(6*Math.ceil((part.end-part.start)/block));
  const {pos,ix}=m;
  for (let i=part.start,k=0; i<part.end; i+=block,k+=6) {
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for (let j=i,end=Math.min(part.end,i+block); j<end; j++) {
      const a=ix[j]*3;
      x=Math.min(x,pos[a]); y=Math.min(y,pos[a+1]); z=Math.min(z,pos[a+2]);
      X=Math.max(X,pos[a]); Y=Math.max(Y,pos[a+1]); Z=Math.max(Z,pos[a+2]);
    }
    boxes[k]=x;boxes[k+1]=y;boxes[k+2]=z;boxes[k+3]=X;boxes[k+4]=Y;boxes[k+5]=Z;
  }
  return boxes;
}

// Orthographic ray test. Skip whole parts by projected bounds, including on CPU-only devices.
// A transparent future shell never intercepts a hit on the steelwork behind it.
function hit(model, view, x, y, label) {
  const { right:r, up:u, eye:e, scale } = view;
  const { parts, ix, pos } = model;
  const X = (x-view.x)/scale, Y = (view.y-y)/scale;
  let closest = label ? label.depth : -Infinity, result;
  function candidate(b,k) {
    const cx=(b[k]+b[k+3])/2, cy=(b[k+1]+b[k+4])/2, cz=(b[k+2]+b[k+5])/2;
    const dx=(b[k+3]-b[k])/2, dy=(b[k+4]-b[k+1])/2, dz=(b[k+5]-b[k+2])/2;
    return Math.abs(r[0]*cx + r[1]*cy - X) <= Math.abs(r[0])*dx + Math.abs(r[1])*dy + 1e-8 &&
      Math.abs(u[0]*cx + u[1]*cy + u[2]*cz - Y) <= Math.abs(u[0])*dx + Math.abs(u[1])*dy + u[2]*dz + 1e-8 &&
      e[0]*cx+e[1]*cy+e[2]*cz+Math.abs(e[0])*dx+Math.abs(e[1])*dy+Math.abs(e[2])*dz > closest;
  }
  for (const p of parts) {
    if (!p.mode || (p.mode === 1 && closest >= -2) || clipped(p,model.cut)) continue;
    if ((label && label.id===p.id) || !candidate(p.box,0)) continue;
    if (!p.blocks && p.end-p.start>=block*4) p.blocks=indexBounds(p,model);
    let next=p.start;
    for (let i = p.start; i < p.end; i += 3) {
      if (p.blocks && i===next) {
        next+=block;
        if (!candidate(p.blocks,(i-p.start)/block*6)) { i=next-3;continue; }
      }
      const a = ix[i]*3, j = ix[i+1]*3, k = ix[i+2]*3;
      const ax = pos[a], ay = pos[a+1], az = pos[a+2];
      const bx = pos[j]-ax, by = pos[j+1]-ay, bz = pos[j+2]-az;
      const cx = pos[k]-ax, cy = pos[k+1]-ay, cz = pos[k+2]-az;
      const x0 = X-ax*r[0]-ay*r[1], y0 = Y-ax*u[0]-ay*u[1]-az*u[2];
      const x1 = bx*r[0]+by*r[1], y1 = bx*u[0]+by*u[1]+bz*u[2];
      const x2 = cx*r[0]+cy*r[1], y2 = cx*u[0]+cy*u[1]+cz*u[2];
      const det = x1*y2-x2*y1;
      if (!det) continue;
      const f = (x0*y2-x2*y0)/det, g = (x1*y0-x0*y1)/det;
      if (f < 0 || g < 0 || f+g > 1) continue;
      const d = (ax+f*bx+g*cx)*e[0] + (ay+f*by+g*cy)*e[1] + (az+f*bz+g*cz)*e[2] - (p.mode === 1 ? 5 : 0);
      if (d <= closest) continue;
      const point = [ax+f*bx+g*cx,ay+f*by+g*cy,az+f*bz+g*cz];
      if (outside(model.cut,point)) continue;
      if (label) return true;
      result = { id:p.id, point, part:p };
      closest = d;
    }
  }
  return result;
}

// One half-space, expressed in normalized model space. Interpolate projected XYZ on crossing
// edges, so a partially cut triangle stays exact in both the CPU camera and the light map.
const outside = (cut, point) => cut && cut.sign*(point[cut.axis]-cut.value) > 0;
const clipped = (part, cut) => cut && cut.sign*(part.box[cut.axis+(cut.sign<0 ? 3 : 0)]-cut.value)>0;
function polygon(m, a,b,c, coords, out) {
  const {pos,cut} = m;
  let n=0, previous=c;
  for (let i=0; i<3; i++) {
    const current=i===0?a:i===1?b:c;
    if (cut) {
      const {axis,sign,value} = cut;
      const from = (pos[previous+axis]-value)*sign, to = (pos[current+axis]-value)*sign;
      if ((from>0)!==(to>0)) {
        const t = from/(from-to);
        for (let j=0;j<3;j++) out[n++] = coords[previous+j]+t*(coords[current+j]-coords[previous+j]);
      }
      previous=current;
      if (to>0) continue;
    }
    out[n++]=coords[current]; out[n++]=coords[current+1]; out[n++]=coords[current+2];
  }
  return n;
}

function projectedBounds(v,b) {
  const c=[0,1,2].map(j=>(b[j]+b[j+3])/2), half=[0,1,2].map(j=>(b[j+3]-b[j])/2);
  const [x,y]=project(v,c);
  const radius = dir => v.scale*(Math.abs(dir[0])*half[0]+Math.abs(dir[1])*half[1]+Math.abs(dir[2])*half[2]);
  return {x,y,w:radius(v.right),h:radius(v.up),c};
}

function snap(m,v,x,y,tolerance) {
  const surface=hit(m,v,x,y);
  let best, nearest=tolerance*tolerance, depth=-Infinity;
  const {pos,ix,cut}=m;
  for (const part of surface ? [surface.part] : m.parts) {
    if (!part.mode || clipped(part,cut)) continue;
    const box=projectedBounds(v,part.box);
    if (Math.abs(x-box.x)>box.w+tolerance || Math.abs(y-box.y)>box.h+tolerance) continue;
    for (let i=part.start;i<part.end;i++) {
      const a=ix[i]*3;
      if (cut && cut.sign*(pos[a+cut.axis]-cut.value)>0) continue;
      const dx=v.x+v.scale*(pos[a]*v.right[0]+pos[a+1]*v.right[1])-x;
      if (dx*dx>nearest) continue;
      const dy=v.y-v.scale*(pos[a]*v.up[0]+pos[a+1]*v.up[1]+pos[a+2]*v.up[2])-y;
      const dist=dx*dx+dy*dy;
      if (dist>nearest+1e-6) continue;
      const pt=[pos[a],pos[a+1],pos[a+2]], d=dot(pt,v.eye)-(part.mode===1?5:0);
      if (Math.abs(dist-nearest)<1e-6 && d<=depth) continue;
      best=pt; nearest=dist; depth=d;
    }
  }
  if (best) {
    // Do not snap through another visible face to a vertex behind it.
    const front=hit(m,v,...project(v,best));
    if (!front || dot(front.point,v.eye)<=dot(best,v.eye)+1e-5) return best;
  }
  return surface?.point;
}

// Crossing selection uses exact convex polygon/rectangle overlap, not just model bounding boxes.
function inBox(m,v,rect) {
  const ids=[], {ix,pos}=m, q=new Float64Array(12);
  const x=(rect.x0+rect.x1)/2,y=(rect.y0+rect.y1)/2;
  const w=Math.abs(rect.x0-rect.x1)/2,h=Math.abs(rect.y0-rect.y1)/2;
  function intersects(n) {
    if (n<9) return false;
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for (let i=0;i<n;i+=3) {
      const px=v.x-x+v.scale*(q[i]*v.right[0]+q[i+1]*v.right[1]);
      const py=v.y-y-v.scale*(q[i]*v.up[0]+q[i+1]*v.up[1]+q[i+2]*v.up[2]);
      q[i]=px; q[i+1]=py;
      l=Math.min(l,px);r=Math.max(r,px);t=Math.min(t,py);b=Math.max(b,py);
    }
    if(l>w||r<-w||t>h||b<-h) return false;
    for (let i=0,j=n-3;i<n;j=i,i+=3) {
      const nx=q[j+1]-q[i+1],ny=q[i]-q[j], radius=Math.abs(nx)*w+Math.abs(ny)*h;
      let lo=Infinity,hi=-Infinity;
      for (let k=0;k<n;k+=3) {
        const d=q[k]*nx+q[k+1]*ny;
        lo=Math.min(lo,d);hi=Math.max(hi,d);
      }
      if(lo>radius||hi<-radius) return false;
    }
    return true;
  }
  for (const part of m.parts) {
    if (!part.mode || clipped(part,m.cut)) continue;
    const b=projectedBounds(v,part.box);
    if (Math.abs(b.x-x)>w+b.w || Math.abs(b.y-y)>h+b.h) continue;
    for (let i=part.start;i<part.end;i+=3) {
      if (intersects(polygon(m,ix[i]*3,ix[i+1]*3,ix[i+2]*3,pos,q))) {
        ids.push(part.id); break;
      }
    }
  }
  return ids;
}

// One static vertex/index batch. Time and selection changes upload only four bytes per part.
// Passes: directional shadow map, ground, solid surfaces, nearest transparent surface.
const vs = `#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in uint part;
uniform highp sampler2D palette;
uniform highp int pass;
uniform vec3 right, up;
uniform vec2 offset, scale;
out vec3 world;
flat out vec3 base;
void main(){
  if(pass==1||pass==5){
    gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
    world=vec3(0.); base=vec3(1.);
    return;
  }
  vec4 c=texelFetch(palette,ivec2(int(part)%1024,int(part)/1024),0);
  int mode=int(c.a*255.+.5);
  world=p; base=c.rgb;
  if(pass==4) base=mode==3 ? vec3(1.,float((part>>8u)&255u)/255.,float(part&255u)/255.) : vec3(0.);
  if(mode==0 || (pass==3)!=(mode==1)) gl_Position=vec4(3.,3.,3.,1.);
  else if(pass==0) gl_Position=vec4((p.xy+p.z*vec2(.55,.65))/1.66,-p.z*.95,1.);
  else gl_Position=vec4(offset+vec2(dot(p,right),dot(p,up))*scale,-dot(p,cross(right,up))*.5,1.);
}`;
const fs = `#version 300 es
precision highp float;
uniform highp sampler2DShadow shadows;
uniform highp int pass;
uniform vec3 right, up;
uniform vec2 offset, scale, size;
uniform float floorZ, edgeWidth;
uniform vec3 helper;
uniform highp sampler2D mask;
uniform vec4 cutPlane;
in vec3 world;
flat in vec3 base;
out vec4 color;
float shadow(vec3 p){
  vec2 uv=.5+(p.xy+p.z*vec2(.55,.65))/3.32;
  if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999)))) return 1.;
  float d=.5-.475*p.z-.0004;
  return .25*(texture(shadows,vec3(uv+vec2(-.00036,-.00036),d))
             +texture(shadows,vec3(uv+vec2( .00036,-.00036),d))
             +texture(shadows,vec3(uv+vec2(-.00036, .00036),d))
             +texture(shadows,vec3(uv+vec2( .00036, .00036),d)));
}
void main(){
  if(pass==5){
    vec2 uv=gl_FragCoord.xy/size;
    vec3 id=texture(mask,uv).rgb;
    if(id.r<.25) discard;
    vec2 dx=vec2(edgeWidth/size.x,0.),dy=vec2(0.,edgeWidth/size.y);
    if(id==texture(mask,uv+dx).rgb&&id==texture(mask,uv-dx).rgb&&
       id==texture(mask,uv+dy).rgb&&id==texture(mask,uv-dy).rgb)discard;
    color=vec4(0.,.239,.443,1.);
    return;
  }
  if(pass!=1 && dot(cutPlane.xyz,world)>cutPlane.w) discard;
  if(pass==4){color=vec4(base,1.);return;}
  if(pass==0){color=vec4(1.);return;}
  vec3 eye=cross(right,up);
  if(pass==1){
    if(eye.z<.02){color=vec4(vec3(242.,246.,251.)/255.,1.);return;}
    vec2 uv=gl_FragCoord.xy/size*2.-1., point=(uv-offset)/scale;
    vec3 p=point.x*right+point.y*up;
    p+=eye*((floorZ-p.z)/eye.z);
    float fade=max(0.,1.-.7*dot(uv,uv));
    vec3 bg=vec3(242.,246.,251.)/255.+.015-fade*.022;
    if(helper.x>0.){
      vec2 uvGrid=p.xy*helper.x+helper.yz;
      vec2 pitch=max(fwidth(uvGrid),vec2(.00001));
      vec2 line=abs(fract(uvGrid+.5)-.5)/pitch;
      vec2 tint=(1.-smoothstep(vec2(0.),vec2(1.05),line))*(1.-smoothstep(vec2(.12),vec2(.23),pitch));
      bg-=vec3(.16,.12,.08)*max(tint.x,tint.y);
    }
    color=vec4(bg-(1.-shadow(p))*vec3(.27,.214,.16),1.);
    return;
  }
  vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
  float light=max(0.,dot(normal,normalize(vec3(-.55,-.65,1.))));
  float lum=.67+.12*normal.z+.48*light+.045*normal.x;
  vec3 rgb=base*lum;
  if(pass==3) color=vec4(rgb,.13+.14*pow(1.-abs(dot(normal,eye)),2.));
  else color=vec4(rgb*(.76+.24*shadow(world)),1.);
}`;

function webGL(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER,vs], [gl.FRAGMENT_SHADER,fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u = {};
  for (const name of ['right','up','offset','scale','size','pass','floorZ','shadows','palette','cutPlane','mask','edgeWidth','helper'])
    u[name] = gl.getUniformLocation(program, name);
  const tex = gl.TEXTURE_2D, fb = gl.FRAMEBUFFER, res = 1536;
  function texture(unit, filter) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(tex, t);
    gl.texParameteri(tex, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(tex, gl.TEXTURE_MAG_FILTER, filter);
    return t;
  }
  gl.uniform1i(u.shadows, 1);
  gl.uniform1i(u.palette, 0);
  texture(0, gl.NEAREST);
  const depth = texture(1, gl.LINEAR), shadowMap = gl.createFramebuffer();
  gl.texParameteri(tex, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texImage2D(tex, 0, gl.DEPTH_COMPONENT24, res,res,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.bindFramebuffer(fb, shadowMap);
  gl.framebufferTexture2D(fb, gl.DEPTH_ATTACHMENT, tex, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(fb) !== gl.FRAMEBUFFER_COMPLETE) throw Error('WebGL shadow buffer');
  gl.bindFramebuffer(fb, null);
  gl.uniform1i(u.mask,2);
  texture(2,gl.NEAREST);
  gl.texImage2D(tex,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer(), ob = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  gl.bindBuffer(gl.ARRAY_BUFFER, ob);
  gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 0, 0);
  gl.enableVertexAttribArray(1);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.clearColor(242/255,246/255,251/255,1);
  gl.depthFunc(gl.LEQUAL);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  let current;
  return {
    destroy() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    draw(m, v, dirty) {
      const { W,H,x,y,ratio,scale,right,up,floor } = v;
      const batch = pass => {
        gl.uniform1i(u.pass, pass);
        gl.drawElements(gl.TRIANGLES, m.ix.length, gl.UNSIGNED_INT, 0);
      };
      gl.bindVertexArray(vao);
      const fresh = current !== m;
      if (fresh) {
        gl.bindBuffer(gl.ARRAY_BUFFER, vb);
        gl.bufferData(gl.ARRAY_BUFFER, m?.pos || 0, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, ob);
        gl.bufferData(gl.ARRAY_BUFFER, m?.obj || 0, gl.STATIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m?.ix || 0, gl.STATIC_DRAW);
        current = m;
        dirty = true;
      }
      if (!m) { gl.clear(gl.COLOR_BUFFER_BIT); return; }
      const plane=[0,0,0,1];
      if (m.cut) { plane[m.cut.axis]=m.cut.sign; plane[3]=m.cut.sign*m.cut.value; }
      gl.uniform4fv(u.cutPlane,plane);
      if (dirty) {
        gl.activeTexture(gl.TEXTURE0);
        gl.texImage2D(tex,0,gl.RGBA,texWidth,m.rgba.length/(4*texWidth),0,gl.RGBA,gl.UNSIGNED_BYTE,m.rgba);
      }
      if (fresh || m.recast) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(tex,null);
        gl.bindFramebuffer(fb,shadowMap);
        gl.viewport(0,0,res,res);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.6,1);
        if (m.solid) batch(0);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.bindFramebuffer(fb,null);
        gl.bindTexture(tex,depth);
        if (fresh && gl.getError() !== gl.NO_ERROR) throw Error('WebGL buffer');
      }
      gl.uniform3fv(u.right, right);
      gl.uniform3fv(u.up, up);
      gl.uniform2f(u.offset, 2*x*ratio/W-1, 1-2*y*ratio/H);
      gl.uniform2f(u.scale, 2*scale*ratio/W, 2*scale*ratio/H);
      gl.uniform2f(u.size,W,H);
      gl.uniform1f(u.floorZ,floor);
      gl.uniform3fv(u.helper,v.helper||[0,0,0]);
      gl.viewport(0,0,W,H);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      if(v.outline){
        // Use the nearest solid IDs, respecting clipping and occlusion. Reuse depth for lighting.
        gl.clearColor(0,0,0,1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.clearColor(242/255,246/255,251/255,1);
        gl.enable(gl.DEPTH_TEST);
        batch(4);
        gl.activeTexture(gl.TEXTURE2);
        gl.copyTexImage2D(tex,0,gl.RGB,0,0,W,H,0);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(null);
      gl.vertexAttribI4ui(1,0,0,0,0);
      gl.uniform1i(u.pass,1);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindVertexArray(vao);
      gl.enable(gl.DEPTH_TEST);
      if (m.solid) batch(2);
      if (m.ghost) {
        gl.colorMask(false,false,false,false);
        batch(3);
        gl.colorMask(true,true,true,true);
        gl.enable(gl.BLEND);
        batch(3);
        gl.disable(gl.BLEND);
      }
      if(v.outline){
        gl.disable(gl.DEPTH_TEST);
        gl.bindVertexArray(null);
        gl.uniform1f(u.edgeWidth,Math.max(1,Math.round(1.6*ratio)));
        gl.uniform1i(u.pass,5);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
    }
  };
}

// Scanline rasteriser used if WebGL2 is disabled or its context is lost.
// The same indexed triangles are drawn into a depth buffer, with one extra depth map for sunlight.
function raster(q, a,b,c, z,w,h, pixels, rgb) {
  const x = q[a], y = q[a+1], d = q[a+2], xb = q[b], yb = q[b+1], xc = q[c], yc = q[c+1];
  const bx = xb-x, by = yb-y, bz = q[b+2]-d, cx = xc-x, cy = yc-y, cz = q[c+2]-d;
  const det = bx*cy-by*cx;
  if (Math.abs(det) < .00001) return;
  const dzx = (bz*cy-cz*by)/det, dzy = (cz*bx-bz*cx)/det;
  const y0 = Math.max(0, Math.ceil(Math.min(y,yb,yc))), y1 = Math.min(h-1, Math.floor(Math.max(y,yb,yc)));
  const ab = bx/by, ac = cx/cy, bc = (xc-xb)/(yc-yb);
  for (let j = y0; j <= y1; j++) {
    let l = w, r = -1;
    if ((j < yb) !== (j < y)) l = r = x+ab*(j-y);
    if ((j < yc) !== (j < y)) { const k = x+ac*(j-y); l = Math.min(l,k); r = Math.max(r,k); }
    if ((j < yc) !== (j < yb)) { const k = xb+bc*(j-yb); l = Math.min(l,k); r = Math.max(r,k); }
    const start = Math.max(0,Math.ceil(l)), end = Math.min(w-1,Math.floor(r));
    let depth = d+dzy*(j-y)+dzx*(start-x);
    for (let k = j*w+start, last = j*w+end; k <= last; k++, depth += dzx) {
      if (depth <= z[k]) continue;
      z[k] = depth;
      if (pixels) pixels[k] = rgb;
    }
  }
}

function software(canvas) {
  const ctx = canvas.getContext('2d',{alpha:false});
  const res = 1024, sun = new Float32Array(res*res);
  const q = new Float64Array(12);
  let frame, depth, proj, opaque, glass, glassDepth;
  return { destroy() {}, draw(m, v) {
    const {W,H,right:r,up:u,eye:e,ratio,floor} = v;
    if (!m) { ctx.fillStyle = '#f2f6fb'; ctx.fillRect(0,0,W,H); return; }
    const {pos:p, ix, parts} = m, scale = v.scale*ratio, ox = v.x*ratio-.5, oy = v.y*ratio-.5;
    function triangle(a,b,c,db,w,h,image,color) {
      if (!m.cut) return raster(proj,a,b,c,db,w,h,image,color);
      const {axis,sign,value}=m.cut;
      const count=Number(sign*(p[a+axis]-value)>0)+Number(sign*(p[b+axis]-value)>0)+Number(sign*(p[c+axis]-value)>0);
      if (!count) return raster(proj,a,b,c,db,w,h,image,color);
      if (count===3) return;
      const n=polygon(m,a,b,c,proj,q);
      for (let j=6;j<n;j+=3) raster(q,0,j-3,j,db,w,h,image,color);
    }
    if (!frame || frame.width !== W || frame.height !== H) {
      frame = ctx.createImageData(W,H);
      depth = new Float32Array(W*H);
      opaque = new Uint32Array(W*H);
      glass = glassDepth = null;
    }
    if (m.ghost && !glass) {
      glass = new Uint32Array(W*H);
      glassDepth = new Float32Array(W*H);
    }
    if (!proj || proj.length !== p.length) proj = new Float32Array(p.length);
    if (m.recast) {
      sun.fill(-3);
      for (let j = 0; j < p.length; j += 3) {
        proj[j] = (.5+(p[j]+.55*p[j+2])/3.32)*res;
        proj[j+1] = (.5+(p[j+1]+.65*p[j+2])/3.32)*res;
        proj[j+2] = p[j+2];
      }
      for (const part of parts) if (part.mode > 1 && !clipped(part,m.cut))
        for (let i=part.start; i<part.end; i+=3)
          triangle(ix[i]*3,ix[i+1]*3,ix[i+2]*3,sun,res,res);
    }
    for (let j = 0; j < p.length; j += 3) {
      const x = p[j], y = p[j+1], z = p[j+2];
      proj[j] = ox+scale*(x*r[0]+y*r[1]);
      proj[j+1] = oy-scale*(x*u[0]+y*u[1]+z*u[2]);
      proj[j+2] = x*e[0]+y*e[1]+z*e[2];
    }
    depth.fill(-3);
    if (v.outline) opaque.fill(0);
    if (m.ghost) glassDepth.fill(-3);
    for (const part of parts) if (part.mode && !clipped(part,m.cut)) {
      const ghost = part.mode === 1, col = part.color;
      const tag = v.outline && part.mode===3 ? (1 + m.obj[ix[part.start]]%255)<<24 : 0;
      for (let i = part.start; i < part.end; i+=3) {
        const a = ix[i]*3, b = ix[i+1]*3, c = ix[i+2]*3;
        const x = p[b]-p[a], y = p[b+1]-p[a+1], z = p[b+2]-p[a+2];
        const X = p[c]-p[a], Y = p[c+1]-p[a+1], Z = p[c+2]-p[a+2];
        const nx = y*Z-z*Y, ny = z*X-x*Z, nz = x*Y-y*X;
        const n = Math.sqrt(nx*nx+ny*ny+nz*nz);
        if (!n) continue;
        const inv = (nx*e[0]+ny*e[1]+nz*e[2] < 0 ? -1 : 1)/n;
        const lum = .67+(.12*nz+.045*nx)*inv+.36*Math.max(0,(-.55*nx-.65*ny+nz)*inv);
        const rgb = (Math.min(255,(col>>16)*lum)<<16) | (Math.min(255,(col>>8&255)*lum)<<8) | Math.min(255,(col&255)*lum);
        triangle(a,b,c,ghost ? glassDepth : depth,W,H,ghost ? glass : opaque,rgb|tag);
      }
    }
    const data=frame.data, flat=e[2]<.02, edge=Math.max(1,Math.round(1.6*ratio));
    const [unit,gx,gy]=v.helper||[0,0,0];
    const px=unit/scale*(Math.abs(r[0])+Math.abs(u[0]/e[2]));
    const py=unit/scale*(Math.abs(r[1])+Math.abs(u[1]/e[2]));
    for (let j=0,k=0; j<H; j++) {
      const t = (oy-j)/scale, groundDepth = flat ? 0 : (floor-t*u[2])/e[2];
      for (let i=0; i<W; i++,k++) {
        const s = (i-ox)/scale, ground = depth[k] < -2, d = ground ? groundDepth : depth[k];
        const x = s*r[0]+t*u[0]+d*e[0], y = s*r[1]+t*u[1]+d*e[1], z = ground ? floor : t*u[2]+d*e[2];
        let red,green,blue;
        if (ground && flat) {
          red=242;green=246;blue=251;
        } else if (ground) {
          const f=4-6*Math.max(0,1-2.8*((i/W-.5)**2+(j/H-.5)**2));
          let line=0;
          if(unit){
            const a=x*unit+gx,b=y*unit+gy;
            line=Math.max(0,px<.2?1-Math.abs(a-Math.round(a))/px:0,py<.2?1-Math.abs(b-Math.round(b))/py:0);
          }
          red=242+f-41*line;green=246+f-31*line;blue=251+f-21*line;
        } else {
          const rgb = opaque[k];
          red = rgb>>16&255; green = rgb>>8&255; blue = rgb&255;
        }
        const sx = (.5+(x+.55*z)/3.32)*res, sy = (.5+(y+.65*z)/3.32)*res;
        if (!(ground && flat) && sx>=0 && sy>=0 && sx<res-1 && sy<res-1) {
          const first = (sy|0)*res+(sx|0), z0 = z+.0037, fx = sx-(sx|0), fy = sy-(sy|0);
          const occlusion = ((sun[first]>z0)*(1-fx)+(sun[first+1]>z0)*fx)*(1-fy)
            + ((sun[first+res]>z0)*(1-fx)+(sun[first+res+1]>z0)*fx)*fy;
          red *= 1-.27*occlusion; green *= 1-.22*occlusion; blue *= 1-.17*occlusion;
        }
        if (m.ghost && glassDepth[k] > depth[k]) {
          const rgb = glass[k];
          red += ((rgb>>16)-red)*.17; green += ((rgb>>8&255)-green)*.17; blue += ((rgb&255)-blue)*.17;
        }
        if(v.outline){
          const tag=opaque[k]>>>24;
          if(tag&&((i>=edge&&opaque[k-edge]>>>24!==tag)||(i+edge<W&&opaque[k+edge]>>>24!==tag)
             ||(j>=edge&&opaque[k-edge*W]>>>24!==tag)||(j+edge<H&&opaque[k+edge*W]>>>24!==tag))){
            red=0;green=61;blue=113;
          }
        }
        data[k*4] = red; data[k*4+1] = green; data[k*4+2] = blue; data[k*4+3] = 255;
      }
    }
    ctx.putImageData(frame,0,0);
  }};
}

function axes(layer, m, grids, v, marks, rect) {
  const {right:r,up:u,scale,x,y,W,H,ratio} = v;
  if (layer.width !== W) layer.width = W;
  if (layer.height !== H) layer.height = H;
  const ctx = layer.getContext('2d'), w = W/ratio, h = H/ratio;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  const project = p => {
    const a = (p[0]-m.mid[0])*m.scale, b = (p[1]-m.mid[1])*m.scale, c = (p[2]-m.mid[2])*m.scale;
    return [x+scale*(a*r[0]+b*r[1]), y-scale*(a*u[0]+b*u[1]+c*u[2])];
  };
  ctx.font = '500 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const badges = [];
  for (const axis of grids) {
    if (!axis.points || axis.points.length < 2) continue;
    const points = axis.points.map(project);
    ctx.beginPath();
    for (const [a,b] of points) ctx.lineTo(a,b);
    ctx.strokeStyle = 'rgba(48,87,122,.45)';
    ctx.setLineDash([6,4,1,4]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    if (!axis.label && axis.label !== 0) continue;
    const label = String(axis.label);
    const half = Math.max(10, Math.min(60, Math.ceil(ctx.measureText(label).width/2)+5));
    const ends = [[points[0],points[1]], [points.at(-1),points.at(-2)]];
    ends.sort((a,b) => b[0][1] - a[0][1]);
    for (const [[a,b],[j,k]] of ends) {
      const len = Math.hypot(a-j,b-k);
      if (len < .01) continue;
      const X = clamp(a+(a-j)/len*(half+6), half+2,w-half-2);
      const Y = clamp(b+(b-k)/len*16,12,h-12);
      if (Math.hypot(a-X,b-Y) > 85 || badges.some(q => Math.abs(q.X-X)<q.half+half+3 && Math.abs(q.Y-Y)<23)) continue;
      badges.push({X,Y,half,label});
      ctx.beginPath(); ctx.moveTo(a,b); ctx.lineTo(X,Y); ctx.stroke();
      break;
    }
  }
  for (const {X,Y,half,label} of badges) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(X-half,Y-10,half*2,20,10);
    else ctx.rect(X-half,Y-10,half*2,20);
    ctx.fillStyle = '#fbfdff'; ctx.fill();
    ctx.strokeStyle = '#9fb6ce'; ctx.stroke();
    ctx.fillStyle = '#395c81'; ctx.fillText(label,X,Y+.5,half*2-5);
  }
  if (rect) {
    const {x0,y0,x1,y1}=rect;
    ctx.fillStyle='rgba(8,120,232,.12)';
    ctx.fillRect(x0,y0,x1-x0,y1-y0);
    ctx.strokeStyle='#0878e8';ctx.setLineDash([6,3]);
    ctx.strokeRect(x0,y0,x1-x0,y1-y0);
    ctx.setLineDash([]);
  }
  if (marks.length) {
    const pts=marks.map(project);
    const stroke=()=>{
      ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle='#005bad';ctx.lineWidth=2;ctx.stroke();
    };
    if (pts.length===2) {
      ctx.beginPath();ctx.moveTo(...pts[0]);ctx.lineTo(...pts[1]);stroke();
    }
    for (const [px,py] of pts) {
      ctx.beginPath();ctx.arc(px,py,5,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();stroke();
      ctx.beginPath();ctx.arc(px,py,2,0,Math.PI*2);ctx.fillStyle='#005bad';ctx.fill();
    }
  }
}

export function createViewer(container, onPick, handlers = {}) {
  const host = document.createElement('div'), grid = document.createElement('canvas');
  host.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;touch-action:none;user-select:none;background:#f2f6fb;cursor:grab';
  grid.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  grid.setAttribute('aria-hidden','true');
  grid.hidden = true;
  host.append(grid);
  container.prepend(host);
  const pointers = new Map(), orbit = {};
  let canvas, renderer, model = null, grids = [], enabled = true, dirty = true, pending = 0, scrollTimer = 0;
  let alive = true, gesture, moved = false;
  let helper=false,outlines=false;
  let mode='orbit', rect=null, marks=[], lastCamera='', start, additive=false, locked=false, labelView;
  function setup(cpu) {
    const next = document.createElement('canvas');
    next.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    next.setAttribute('aria-label','3D-model');
    if (canvas) canvas.remove();
    host.prepend(next);
    canvas = next;
    dirty = true;
    if (model) model.recast = true;
    if (!cpu) {
      try {
        // Avoid slow emulated WebGL in remote desktop or headless sessions.
        const gl = canvas.getContext('webgl2', {alpha:false, antialias:true, failIfMajorPerformanceCaveat:true});
        if (gl) {
          renderer = webGL(gl);
          canvas.addEventListener('webglcontextlost', () => {
            if (alive && next === canvas) { setup(true); schedule(); }
          }, {once:true});
          canvas.dataset.renderer = 'webgl2';
          return;
        }
      } catch (e) {
        console.warn('3D-weergave via CPU',e.message);
        return setup(true);
      }
    }
    renderer = software(canvas);
    canvas.dataset.renderer = 'cpu';
  }
  function draw(capture) {
    if (!alive || (!capture && (!host.clientWidth || !host.clientHeight))) return false;
    const v = view(canvas,model,orbit,!capture && (!!scrollTimer || (pointers.size && moved)),capture);
    if (helper&&model) v.helper=helperGrid(model,v);
    v.outline=outlines&&model?.selected;
    if (canvas.width !== v.W) canvas.width = v.W;
    if (canvas.height !== v.H) canvas.height = v.H;
    try { renderer.draw(model,v,dirty); }
    catch (e) {
      if (canvas.dataset.renderer !== 'webgl2') throw e;
      console.warn('3D-weergave via CPU',e.message);
      renderer.destroy();
      setup(true);
      return draw(capture);
    }
    dirty = false;
    if (model) model.recast = false;
    grid.hidden = !(model && ((enabled && grids.length) || rect || marks.length));
    if (!grid.hidden) axes(grid,model,enabled ? grids : [],v,marks,capture ? null : rect);
    if (!capture) labelView=v;
    if (!capture && handlers.camera) {
      const key=[v.w,v.h,v.scale,orbit.yaw,orbit.tilt,orbit.x,orbit.y,orbit.zoom,...orbit.pivot].join(',');
      if (key!==lastCamera) {
        lastCamera=key;
        handlers.camera(camera());
      }
    }
    return true;
  }
  let drawWindow=host.ownerDocument.defaultView;
  function schedule() {
    labelView=null;
    if(drawWindow!==host.ownerDocument.defaultView){
      drawWindow?.cancelAnimationFrame(pending);pending=0;
      drawWindow=host.ownerDocument.defaultView;
    }
    if (alive && !pending) pending=drawWindow.requestAnimationFrame(()=>{pending=0;draw();});
  }
  function home() {
    Object.assign(orbit,{ yaw:27, tilt:22, x:0, y:0, zoom:1, pivot:[0,0,0] });
    schedule();
  }
  function camera() {
    return {...orbit, pivot:model ? world(model,orbit.pivot) : [...orbit.pivot]};
  }
  function pivot(point) {
    if (!model) return;
    if (point!=null && (!(point.length===3) || !Array.from(point).every(Number.isFinite))) return;
    Object.assign(orbit,{pivot:point==null ? [0,0,0] : local(model,Array.from(point)), x:0, y:0});
    schedule();
  }
  function screenPoint(point) {
    if (!alive || !model || point?.length!==3 || !host.clientWidth || !host.clientHeight) return null;
    const p=local(model,point);
    if (outside(model.cut,p)) return null;
    const [x,y]=project(labelView ??= view(canvas,model,orbit,false),p);
    return x>=0 && y>=0 && x<=host.clientWidth && y<=host.clientHeight ? [x,y] : null;
  }
  function occluded(point,id) {
    const xy=screenPoint(point);
    if (!xy) return true;
    const depth=dot(local(model,point),labelView.eye)+1e-6;
    return !!hit(model,labelView,xy[0],xy[1],{id,depth});
  }
  function restore(snapshot) {
    if (!snapshot) return;
    for (const k of ['yaw','tilt','x','y','zoom']) if (Number.isFinite(snapshot[k])) orbit[k]=snapshot[k];
    orbit.tilt=clamp(orbit.tilt,-90,90);
    orbit.zoom=clamp(orbit.zoom,.12,1000);
    const p=snapshot.pivot;
    if (model && Array.isArray(p) && p.length===3 && p.every(Number.isFinite)) orbit.pivot=local(model,p);
    schedule();
  }
  function focus(ids) {
    if (!model || !ids) return false;
    const wanted=new Set(typeof ids==='string' ? [ids] : ids);
    const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
    for (const p of model.parts) if (wanted.has(p.id) && !clipped(p,model.cut)) {
      for (let j=0;j<3;j++) {
        b[j]=Math.min(b[j],p.box[j]);
        b[j+3]=Math.max(b[j+3],p.box[j+3]);
      }
    }
    if (!Number.isFinite(b[0])) return false;
    if (model.cut) {
      const {axis,sign,value}=model.cut;
      if (sign>0) b[axis+3]=Math.min(b[axis+3],value);
      else b[axis]=Math.max(b[axis],value);
    }
    const v=view(canvas,model,orbit,false), box=projectedBounds(v,b);
    const zoom=orbit.zoom*Math.min(v.w*.41/Math.max(1e-6,box.w),v.h*.425/Math.max(1e-6,box.h));
    Object.assign(orbit,{pivot:box.c,x:0,y:0,zoom:clamp(zoom,.12,1000)});
    schedule();
    return true;
  }
  function clip(plane) {
    if (!model) return;
    const axis=['x','y','z'].indexOf(plane?.axis);
    const next=axis>=0 && Number.isFinite(plane.value) ? {
      axis, value:(plane.value-model.mid[axis])*model.scale, sign:plane.reverse ? -1 : 1
    } : null;
    if (model.cut?.axis===next?.axis && model.cut?.value===next?.value && model.cut?.sign===next?.sign) return;
    model.cut=next;
    model.recast=true;
    lastCamera='';
    schedule();
  }
  function captureFrame(ctx,left,top,width,height) {
    if (!alive || !model || !(width>0 && height>0)) return false;
    const w=host.clientWidth || width, h=w*height/width;
    if (!draw({w,h,ratio:width/w})) return false;
    ctx.drawImage(canvas,left,top,width,height);
    if (!grid.hidden) ctx.drawImage(grid,left,top,width,height);
    schedule();
    return true;
  }
  function coords(event) {
    const r = host.getBoundingClientRect();
    return [(event.clientX-r.left)*host.clientWidth/r.width,(event.clientY-r.top)*host.clientHeight/r.height];
  }
  function zoom(factor, x, y) {
    const v = view(canvas,model,orbit,false), value = clamp(orbit.zoom*factor,.12,1000);
    const [px,py]=project(v,orbit.pivot);
    if (!locked) {
      orbit.x += (x-px)*(1-value/orbit.zoom);
      orbit.y += (y-py)*(1-value/orbit.zoom);
    }
    orbit.zoom = value;
  }
  function capture(pan) {
    const [a,b] = pointers.values();
    return { x:b ? (a[0]+b[0])/2 : a[0], y:b ? (a[1]+b[1])/2 : a[1],
      span:b ? Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])) : 1, pan };
  }
  function identify(e) {
    if (!model) return;
    const [x,y]=coords(e), v=view(canvas,model,orbit,false);
    let result=hit(model,v,x,y);
    if (!result && model.ix.length<1500000) {
      const d=e.pointerType==='touch' ? 5 : 2;
      for (const [i,j] of [[-d,0],[d,0],[0,-d],[0,d]]) {
        result=hit(model,v,x+i,y+j);
        if (result) break;
      }
    }
    return result;
  }
  host.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (e.pointerType==='touch' && !moved && model && handlers.context) {
      moved=true;
      handlers.context(identify(e)?.id ?? null,e.clientX,e.clientY);
    }
  });
  host.addEventListener('dblclick',e=>{
    if (locked || mode!=='orbit' || moved || e.button!==0 || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const result=identify(e);
    if (result) pivot(world(model,result.point));
  });
  host.addEventListener('pointerdown', e => {
    if (pointers.size >= 2) return;
    host.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,coords(e));
    gesture = capture(e.button !== 0 || e.shiftKey);
    start=[gesture.x,gesture.y];
    additive=e.ctrlKey || e.metaKey;
    moved = pointers.size > 1;
    if (moved) rect=null;
    host.style.cursor = mode==='box' && !gesture.pan ? 'crosshair' : 'grabbing';
  });
  host.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,coords(e));
    const next = capture(gesture.pan), dx = next.x-gesture.x, dy = next.y-gesture.y;
    if (!moved && Math.hypot(dx,dy) < 3) return;
    moved = true;
    if (pointers.size === 2 || gesture.pan) {
      if (pointers.size === 2) zoom(next.span/gesture.span,gesture.x,gesture.y);
      if (!locked) { orbit.x += dx; orbit.y += dy; }
    } else if (mode==='box') {
      rect={x0:start[0],y0:start[1],x1:next.x,y1:next.y};
    } else {
      orbit.yaw += dx*.43;
      orbit.tilt = clamp(orbit.tilt+dy*.28,-90,90);
    }
    gesture = next;
    schedule();
  });
  function release(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) { gesture = capture(false); return; }
    host.style.cursor = mode==='orbit' ? 'grab' : 'crosshair';
    const selectionBox=rect;
    rect=null;
    schedule();
    if (e.type !== 'pointerup' || !model) return;
    if (selectionBox) {
      handlers.box?.(inBox(model,view(canvas,model,orbit,false),selectionBox),additive);
      return;
    }
    if (moved) return;
    if (e.button===2) {
      handlers.context?.(identify(e)?.id ?? null,e.clientX,e.clientY);
      return;
    }
    if (gesture.pan) return;
    if (mode==='measure') {
      const point=snap(model,view(canvas,model,orbit,false),...coords(e),e.pointerType==='touch'?14:8);
      if (!point) return;
      if (marks.length===2) marks=[];
      marks.push(world(model,point));
      const [a,b]=marks;
      handlers.measure?.({a:[...a],b:b?[...b]:null,distance:b?Math.hypot(...a.map((p,j)=>p-b[j])):null});
      return;
    }
    const result=identify(e);
    if (result) onPick?.(result.id,{additive});
    else if (mode==='box') handlers.box?.([],additive);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) host.addEventListener(type,release);
  function interacting() {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrollTimer = 0; schedule(); },150);
  }
  host.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode ? 16 : 1),-300,300)*.0019),...coords(e));
    interacting();
    schedule();
  },{passive:false});
  setup(false);
  home();
  const observer = new ResizeObserver(schedule);
  observer.observe(host);
  let lastUpdate = 0;
  return {
    resize:schedule,
    load(objects, axes = []) {
      lastUpdate = 0;
      lastCamera=''; marks=[];rect=null;
      model = geometry(objects || []);
      grids = axes || [];
      recolor(model);
      dirty = true;
      home();
    },
    setHelperGrid(value) { helper=!!value; schedule(); },
    setOutlines(value) { outlines=!!value; schedule(); },
    zoom(factor) {
      if (!model||!Number.isFinite(factor)||factor<=0) return;
      zoom(factor,host.clientWidth/2,host.clientHeight/2);
      schedule();
    },
    setGrids(value) { enabled = !!value; schedule(); },
    setAxes(axes) { grids = axes; schedule(); },
    update(states, selectedId, selection, overrides) {
      if (!recolor(model,states,selectedId,selection,overrides)) return;
      const now = performance.now();
      if (lastUpdate && now-lastUpdate < 135) interacting();
      lastUpdate = now;
      dirty = true;
      schedule();
    },
    home, focus, camera, restore, clip, pivot, capture:captureFrame, project:screenPoint, occluded,
    lockPivot(value) { locked=!!value; },
    mode(next) {
      next=next==='box'||next==='measure' ? next : 'orbit';
      if (mode===next) return;
      mode=next;
      marks=[]; rect=null;
      host.style.cursor=mode==='orbit'?'grab':'crosshair';
      schedule();
    },
    view(name) {
      if (!Object.hasOwn(views,name)) return;
      [orbit.yaw,orbit.tilt]=views[name];
      schedule();
    },
    rotate(deg) { orbit.yaw += deg; schedule(); },
    plan() {
      Object.assign(orbit,{yaw:0,tilt:90,x:0,y:0,zoom:.88,pivot:[0,0,0]});
      schedule();
    },
    destroy() {
      if (!alive) return;
      alive = false;
      observer.disconnect();
      drawWindow?.cancelAnimationFrame(pending);
      clearTimeout(scrollTimer);
      renderer.destroy();
      renderer = null;
      model = null;
      grids = [];
      pointers.clear();
      host.remove();
    }
  };
}
