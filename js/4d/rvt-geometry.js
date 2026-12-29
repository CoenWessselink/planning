'use strict';
// Only accept the in-memory GLB produced by the pinned rvt-rs worker.
// The model node converts internal feet (Z up) to glTF metres (Y up).
// Preserve the full chain of placements before returning to CWS Z up.
function readRvtGeometry(glb) {
  const bytes=ArrayBuffer.isView(glb)?new Uint8Array(glb.buffer,glb.byteOffset,glb.byteLength):new Uint8Array(glb);
  const buffer=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const valid=ok=>check(ok,'De Revit-lezer gaf ongeldige 3D-geometrie terug. Probeer een IFC-export.');
  const uint=offset=>buffer.getUint32(offset,true);
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  valid(bytes.length>=28&&uint(0)===0x46546c67&&uint(4)===2&&uint(8)===bytes.length&&uint(16)===0x4e4f534a);
  const end=20+uint(12),bin=end+8;
  valid(bin<=bytes.length&&uint(end+4)===0x004e4942&&uint(end)===bytes.length-bin);
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  const roots=doc.scenes?.[doc.scene??0]?.nodes;
  valid(Array.isArray(roots)&&Array.isArray(doc.nodes)&&doc.buffers?.length===1&&!doc.buffers[0].uri);
  const size=doc.buffers[0].byteLength;
  valid(natural(size)&&size<=bytes.length-bin);
  function read(id,positions){
    const a=doc.accessors?.[id],v=doc.bufferViews?.[a?.bufferView];
    valid(natural(id)&&a&&v&&v.buffer===0&&!a.sparse&&!a.normalized&&natural(a.count));
    const Type=positions?Float32Array:a.componentType===5125?Uint32Array:a.componentType===5123?Uint16Array:Uint8Array;
    const stride=Type.BYTES_PER_ELEMENT*(positions?3:1);
    valid(positions?a.type==='VEC3'&&a.componentType===5126:a.type==='SCALAR'&&[5121,5123,5125].includes(a.componentType));
    const offset=v.byteOffset??0,local=a.byteOffset??0;
    valid(natural(offset)&&natural(local)&&natural(v.byteLength)&&offset+v.byteLength<=size&&
      (v.byteStride??stride)===stride&&local+a.count*stride<=v.byteLength);
    const start=bin+offset+local,len=a.count*stride,absolute=bytes.byteOffset+start;
    if(absolute%Type.BYTES_PER_ELEMENT)return new Type(bytes.slice(start,start+len).buffer);
    return new Type(bytes.buffer,absolute,len/Type.BYTES_PER_ELEMENT);
  }
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  function compose(parent,node){
    const m=node.matrix??identity;
    valid(!node.translation&&!node.rotation&&!node.scale&&Array.isArray(m)&&m.length===16&&m.every(Number.isFinite));
    const out=new Array(16);
    for(let i=0;i<16;i++){
      const row=i%4,c=i-row;
      out[i]=parent[row]*m[c]+parent[row+4]*m[c+1]+parent[row+8]*m[c+2]+parent[row+12]*m[c+3];
    }
    return out;
  }
  function transform(part,m){
    const p=part.positions,idx=part.indices;
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2];
      p[i]=m[0]*x+m[4]*y+m[8]*z+m[12];
      p[i+1]=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
      p[i+2]=m[1]*x+m[5]*y+m[9]*z+m[13];
      valid(Math.max(Math.abs(p[i]),Math.abs(p[i+1]),Math.abs(p[i+2]))<=1e7);
    }
    let used=0;
    for(let i=0;i<idx.length;i+=3){
      const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      if(y*w===z*v&&z*u===x*w&&x*v===y*u)continue;
      idx[used++]=idx[i];idx[used++]=idx[i+1];idx[used++]=idx[i+2];
    }
    if(used<idx.length)part.indices=idx.slice(0,used);
    return used>0;
  }
  const result=new Map(),visited=new Set(),primitives=new Set();
  const skip=new Set(['IFCSPACE','IFCSPATIALZONE','IFCOPENINGELEMENT','IFCANNOTATION','IFCGRID','IFCVIRTUALELEMENT']);
  let empty=0;
  function visit(index,parent,depth){
    if(visited.has(index))return;
    valid(natural(index)&&depth<64&&doc.nodes[index]);
    visited.add(index);
    const node=doc.nodes[index],matrix=compose(parent,node);
    for(const child of node.children||[])visit(child,matrix,depth+1);
    const id=node.extras?.entityIndex;
    if(!natural(id)||skip.has(node.extras.ifcType))return;
    if(node.mesh==null){empty++;return;}
    const source=doc.meshes?.[node.mesh];
    valid(natural(node.mesh)&&Array.isArray(source?.primitives));
    for(const p of source.primitives){
      if((p.mode??4)!==4){empty++;continue;}
      // One element can be split into multiple material ranges with shared vertices.
      const pos=p.attributes?.POSITION;
      const key=[id,pos,p.indices,...matrix].join(',');
      if(primitives.has(key))continue;
      primitives.add(key);
      const part=mesh(read(pos,true),read(p.indices,false));
      if(!part||!transform(part,matrix)){empty++;continue;}
      // The pinned writer reserves accessor 0/1 for its scaled unit-box fallback.
      if(pos===0&&p.indices===1&&part.positions.length===72&&part.indices.length===36)part.bbox=true;
      if(!result.has(id))result.set(id,[]);
      result.get(id).push(part);
    }
  }
  for(const root of roots)visit(root,identity,0);
  if(empty)warn(empty+' Revit-modeldelen zonder bruikbare driehoeksgeometrie zijn overgeslagen.');
  return result;
}
