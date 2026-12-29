// Orthographic Z-up BIM viewer. Coordinates stay local to this view, never mutate import data.
const rad = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const colors = { built: 0x536e89, active: 0x0878e8, future: 0x6a8fb2, review: 0xf3a318, late: 0xe4443c };
const texWidth = 1024;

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
    const b = part.box, dx = b[3]-b[0], dy = b[4]-b[1], dz = b[5]-b[2];
    // Keep broad plates lighter than the profiles and cast shadows, even on STEP without materials.
    const roof = dx*dy > .08 && dz < .30*Math.min(dx,dy);
    const wall = Math.max(dx,dy)*dz > .085 && Math.min(dx,dy) < .04;
    part.built = roof ? (k%2 ? 0xb9cbdc : 0xb3c5d6) : wall ? (k%2 ? 0x9db5c9 : 0x95aec3) : colors.built;
  });
  return { pos, obj, ix, parts, half, rgba, mid, scale };
}

function recolor(model, states, selected) {
  if (!model) return false;
  const { parts, rgba } = model;
  let changed = false;
  model.ghost = false;
  model.solid = false;
  parts.forEach((p, i) => {
    const state = states?.get(p.id) || 'built';
    const focus = selected != null && p.id === selected;
    const mode = state === 'hidden' ? 0 : focus ? 3 : state === 'future' ? 1 : 2;
    const color = focus ? 0x00acc5 : state === 'built' ? p.built : (colors[state] || colors.built);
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

function view(canvas, model, orbit, fast) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const cpu = canvas.dataset.renderer === 'cpu';
  const budget = cpu ? (fast ? 3e5 : 1.1e6) : (fast ? 7e5 : 2e6);
  const ratio = Math.min(fast ? 1 : Math.max(cpu ? 1.8 : 1, window.devicePixelRatio || 1), 2.5,
    Math.sqrt(budget / Math.max(1, w*h)), 4096 / Math.max(1,w,h));
  const style = getComputedStyle(canvas), mobile = w <= 500;
  const pad = (name, fallback) => clamp(parseFloat(style.getPropertyValue(name)) || fallback, 0, h*.24);
  const top = pad('--viewer-top', mobile ? 20 : 28), bottom = pad('--viewer-bottom', mobile ? 20 : 23);
  const a = orbit.yaw * rad, b = orbit.tilt * rad;
  const c = Math.cos(a), s = Math.sin(a), t = Math.sin(b), u = Math.cos(b);
  const right = [c,s,0], up = [-s*t,c*t,u], eye = [s*u,-c*u,t];
  const [dx,dy,dz] = model?.half || [1,1,0];
  const fit = Math.min(.46*w / (Math.abs(c)*dx + Math.abs(s)*dy || 1),
    (h-top-bottom)*.48 / ((Math.abs(s)*dx + Math.abs(c)*dy)*t + dz*u || 1));
  const scale = Math.max(.001, fit * orbit.zoom);
  return {right, up, eye, floor: -dz-.0003, ratio,
    W: Math.max(1, Math.round(w*ratio)), H: Math.max(1, Math.round(h*ratio)),
    x: w/2 + orbit.x, y: (h+top-bottom)/2 + orbit.y, scale, fast};
}

// Orthographic ray test. Skip whole parts by projected bounds, including on CPU-only devices.
// A transparent future shell never intercepts a hit on the steelwork behind it.
function hit(model, view, x, y) {
  const { right:r, up:u, eye:e, scale } = view;
  const { parts, ix, pos } = model;
  const X = (x-view.x)/scale, Y = (view.y-y)/scale;
  let closest = -Infinity, id;
  for (const p of parts) {
    if (!p.mode || (p.mode === 1 && closest >= -2)) continue;
    const b = p.box, cx = (b[0]+b[3])/2, cy = (b[1]+b[4])/2, cz = (b[2]+b[5])/2;
    const dx = (b[3]-b[0])/2, dy = (b[4]-b[1])/2, dz = (b[5]-b[2])/2;
    if (Math.abs(r[0]*cx + r[1]*cy - X) > Math.abs(r[0])*dx + Math.abs(r[1])*dy ||
        Math.abs(u[0]*cx + u[1]*cy + u[2]*cz - Y) > Math.abs(u[0])*dx + Math.abs(u[1])*dy + u[2]*dz) continue;
    for (let i = p.start; i < p.end; i += 3) {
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
      if (d > closest) { id = p.id; closest = d; }
    }
  }
  return id;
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
  if(pass==1){
    gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
    world=vec3(0.); base=vec3(1.);
    return;
  }
  vec4 c=texelFetch(palette,ivec2(int(part)%1024,int(part)/1024),0);
  int mode=int(c.a*255.+.5);
  world=p; base=c.rgb;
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
uniform float floorZ;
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
  if(pass==0){color=vec4(1.);return;}
  vec3 eye=cross(right,up);
  if(pass==1){
    vec2 uv=gl_FragCoord.xy/size*2.-1., point=(uv-offset)/scale;
    vec3 p=point.x*right+point.y*up;
    p+=eye*((floorZ-p.z)/eye.z);
    float fade=max(0.,1.-.7*dot(uv,uv));
    vec2 line=abs(fract(p.xy*6.+.5)-.5)/max(fwidth(p.xy*6.),vec2(.0001));
    float textureLine=1.-smoothstep(.0,1.05,min(line.x,line.y));
    vec3 bg=vec3(242.,246.,251.)/255.+.015-fade*(.022+.048*textureLine);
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
  for (const name of ['right','up','offset','scale','size','pass','floorZ','shadows','palette'])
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
      gl.viewport(0,0,W,H);
      gl.clear(gl.DEPTH_BUFFER_BIT);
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
  let frame, depth, proj, opaque, glass, glassDepth;
  return { destroy() {}, draw(m, v) {
    const {W,H,right:r,up:u,eye:e,ratio,floor} = v;
    if (!m) { ctx.fillStyle = '#f2f6fb'; ctx.fillRect(0,0,W,H); return; }
    const {pos:p, ix, parts} = m, scale = v.scale*ratio, ox = v.x*ratio-.5, oy = v.y*ratio-.5;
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
      for (const part of parts) if (part.mode > 1)
        for (let i=part.start; i<part.end; i+=3)
          raster(proj,ix[i]*3,ix[i+1]*3,ix[i+2]*3,sun,res,res);
    }
    for (let j = 0; j < p.length; j += 3) {
      const x = p[j], y = p[j+1], z = p[j+2];
      proj[j] = ox+scale*(x*r[0]+y*r[1]);
      proj[j+1] = oy-scale*(x*u[0]+y*u[1]+z*u[2]);
      proj[j+2] = x*e[0]+y*e[1]+z*e[2];
    }
    depth.fill(-3);
    if (m.ghost) glassDepth.fill(-3);
    for (const part of parts) if (part.mode) {
      const ghost = part.mode === 1, col = part.color;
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
        raster(proj,a,b,c,ghost ? glassDepth : depth,W,H,ghost ? glass : opaque,rgb);
      }
    }
    const data = frame.data, pitch = Math.min(.25,5/scale/e[2]);
    for (let j=0,k=0; j<H; j++) {
      const t = (oy-j)/scale, groundDepth = (floor-t*u[2])/e[2];
      for (let i=0; i<W; i++,k++) {
        const s = (i-ox)/scale, ground = depth[k] < -2, d = ground ? groundDepth : depth[k];
        const x = s*r[0]+t*u[0]+d*e[0], y = s*r[1]+t*u[1]+d*e[1], z = ground ? floor : t*u[2]+d*e[2];
        let red,green,blue;
        if (ground) {
          const grid = Math.min(Math.abs(6*x-Math.round(6*x)),Math.abs(6*y-Math.round(6*y)));
          const fade = Math.max(0,1-2.8*((i/W-.5)**2+(j/H-.5)**2));
          const f = 4-fade*(6+12*Math.max(0,1-grid/pitch));
          red = 242+f; green = 246+f; blue = 251+f;
        } else {
          const rgb = opaque[k];
          red = rgb>>16; green = rgb>>8&255; blue = rgb&255;
        }
        const sx = (.5+(x+.55*z)/3.32)*res, sy = (.5+(y+.65*z)/3.32)*res;
        if (sx>=0 && sy>=0 && sx<res-1 && sy<res-1) {
          const first = (sy|0)*res+(sx|0), z0 = z+.0037, fx = sx-(sx|0), fy = sy-(sy|0);
          const occlusion = ((sun[first]>z0)*(1-fx)+(sun[first+1]>z0)*fx)*(1-fy)
            + ((sun[first+res]>z0)*(1-fx)+(sun[first+res+1]>z0)*fx)*fy;
          red *= 1-.27*occlusion; green *= 1-.22*occlusion; blue *= 1-.17*occlusion;
        }
        if (m.ghost && glassDepth[k] > depth[k]) {
          const rgb = glass[k];
          red += ((rgb>>16)-red)*.17; green += ((rgb>>8&255)-green)*.17; blue += ((rgb&255)-blue)*.17;
        }
        data[k*4] = red; data[k*4+1] = green; data[k*4+2] = blue; data[k*4+3] = 255;
      }
    }
    ctx.putImageData(frame,0,0);
  }};
}

function axes(layer, m, grids, v) {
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
}

export function createViewer(container, onPick) {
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
  function draw() {
    pending = 0;
    if (!alive || !host.clientWidth || !host.clientHeight) return;
    const v = view(canvas,model,orbit,!!scrollTimer || (pointers.size && moved));
    if (canvas.width !== v.W) canvas.width = v.W;
    if (canvas.height !== v.H) canvas.height = v.H;
    try { renderer.draw(model,v,dirty); }
    catch (e) {
      if (canvas.dataset.renderer !== 'webgl2') throw e;
      console.warn('3D-weergave via CPU',e.message);
      renderer.destroy();
      setup(true);
      schedule();
      return;
    }
    dirty = false;
    if (model) model.recast = false;
    grid.hidden = !(enabled && grids.length && model);
    if (!grid.hidden) axes(grid,model,grids,v);
  }
  function schedule() { if (alive && !pending) pending = requestAnimationFrame(draw); }
  function home() {
    Object.assign(orbit,{ yaw:27, tilt:22, x:0, y:0, zoom:1 });
    schedule();
  }
  function coords(event) {
    const r = host.getBoundingClientRect();
    return [(event.clientX-r.left)*host.clientWidth/r.width,(event.clientY-r.top)*host.clientHeight/r.height];
  }
  function zoom(factor, x, y) {
    const v = view(canvas,model,orbit,false), value = clamp(orbit.zoom*factor,.12,100);
    orbit.x += (x-v.x)*(1-value/orbit.zoom);
    orbit.y += (y-v.y)*(1-value/orbit.zoom);
    orbit.zoom = value;
  }
  function capture(pan) {
    const [a,b] = pointers.values();
    return { x:b ? (a[0]+b[0])/2 : a[0], y:b ? (a[1]+b[1])/2 : a[1],
      span:b ? Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])) : 1, pan };
  }
  host.addEventListener('contextmenu', e => e.preventDefault());
  host.addEventListener('pointerdown', e => {
    if (pointers.size >= 2) return;
    host.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,coords(e));
    gesture = capture(e.button !== 0 || e.shiftKey);
    moved = pointers.size > 1 || gesture.pan;
    host.style.cursor = 'grabbing';
  });
  host.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,coords(e));
    const next = capture(gesture.pan), dx = next.x-gesture.x, dy = next.y-gesture.y;
    if (!moved && Math.hypot(dx,dy) < 3) return;
    moved = true;
    if (pointers.size === 2 || gesture.pan) {
      if (pointers.size === 2) zoom(next.span/gesture.span,gesture.x,gesture.y);
      orbit.x += dx;
      orbit.y += dy;
    } else {
      orbit.yaw += dx*.43;
      orbit.tilt = clamp(orbit.tilt+dy*.28,3,89.9);
    }
    gesture = next;
    schedule();
  });
  function release(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) { gesture = capture(false); return; }
    host.style.cursor = 'grab';
    schedule();
    if (e.type !== 'pointerup' || moved || !model || !onPick) return;
    const [x,y] = coords(e);
    const v = view(canvas,model,orbit,false);
    let id = hit(model,v,x,y);
    if (id == null && model.ix.length < 1500000) {
      const d = e.pointerType === 'touch' ? 5 : 2;
      for (const [i,j] of [[-d,0],[d,0],[0,-d],[0,d]]) {
        id = hit(model,v,x+i,y+j);
        if (id != null) break;
      }
    }
    if (id != null) onPick(id);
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
    load(objects, axes = []) {
      lastUpdate = 0;
      model = geometry(objects || []);
      grids = axes || [];
      recolor(model);
      dirty = true;
      home();
    },
    setGrids(value) { enabled = !!value; schedule(); },
    setAxes(axes) { grids = axes; schedule(); },
    update(states, selectedId) {
      if (!recolor(model,states,selectedId)) return;
      const now = performance.now();
      if (lastUpdate && now-lastUpdate < 135) interacting();
      lastUpdate = now;
      dirty = true;
      schedule();
    },
    home,
    rotate(deg) { orbit.yaw += deg; schedule(); },
    plan() {
      Object.assign(orbit,{yaw:0,tilt:90,x:0,y:0,zoom:.88});
      schedule();
    },
    destroy() {
      if (!alive) return;
      alive = false;
      observer.disconnect();
      cancelAnimationFrame(pending);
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
