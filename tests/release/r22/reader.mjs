// npm ci, then CHROMIUM_BIN=/path/to/chromium node tests/release/r22/reader.mjs
// Set R22_DIST to a static build directory to use its exact scripts and CSP.
// Only the explicitly listed test fixtures and pinned reader files are served.
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { build4D } from '../../../scripts/build-4d.mjs';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const root=new URL('../../../',import.meta.url);
const temp=await mkdtemp(join(tmpdir(),'cws-reader-'));
const built=process.env.R22_DIST;
const policy=built?(await readFile(join(built,'_headers'),'utf8')).match(/Content-Security-Policy:\s*(.+)/i)?.[1]:"default-src 'self'; worker-src 'self'; script-src 'self' 'wasm-unsafe-eval'";
assert.ok(policy&&!policy.includes("'unsafe-eval'"));
const source=file=>built?pathToFileURL(join(built,file)).href:file;
const files=new Map([
  ['/reader.js',source('js/4d/reader.js')],
  ['/reader-worker.js',source('js/4d/reader-worker.js')],
  ['/grid.ifc','tests/release/r22/reader-grid.ifc'],
  ['/demo.ifc',source('assets/4d/Bedrijfshal.ifc')],
  ['/cube.stp','node_modules/occt-import-js/test/testfiles/cube-units/cube-mm.step'],
]);
for(const name of ['web-ifc-api-iife.js','web-ifc.wasm','occt-import-js.js','occt-import-js.wasm']){
  files.set('/assets/4d/vendor/'+name,pathToFileURL(join(built||temp,'assets/4d/vendor',name)).href);
}
const server=createServer(async (req,res)=>{
  res.setHeader('Content-Security-Policy',policy);
  if(req.url==='/')return res.end('<!doctype html><title>Lezertest</title>');
  if(!files.has(req.url))return res.writeHead(404).end();
  res.setHeader('Content-Type',req.url.endsWith('.wasm')?'application/wasm':req.url.endsWith('.js')?'application/javascript':'application/octet-stream');
  try{res.end(await readFile(new URL(files.get(req.url),root)));}catch{res.writeHead(500).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  if(!built)await build4D(fileURLToPath(root),temp);
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
  const page=await browser.newPage();
  const origin='http://127.0.0.1:'+server.address().port;
  const external=[];
  page.on('request',req=>{if(!req.url().startsWith(origin+'/')||req.method()!=='GET')external.push(req.method());});
  await page.goto(origin);
  const result=await page.evaluate(async()=>{
    const {readModel}=await import('./reader.js');
    const load=async path=>new File([await (await fetch('/'+path)).blob()],path);
    const file=await load('grid.ifc'),timeline=[];
    const grid=await readModel(file,null,p=>timeline.push(p));
    const {meshes,...column}=grid.objects[0];
    const bounds=Array.from({length:3},(_,i)=>{
      const coords=meshes[0].positions.filter((x,j)=>j%3===i);
      return [Math.min(...coords),Math.max(...coords)].map(x=>+x.toFixed(5));
    });
    const mixed=new File([(await file.text()).replace("'S355'","'S235JR / Undefined'")],'mixed.ifc');
    const placeholder=new File(['GlobalId;Materiaal\r\n'+column.id+';NULL'],'materiaal.csv');
    const material=(await readModel(mixed,placeholder)).objects[0].material;
    const csv=new File(['Code;Fase;Merknummer;Stramien;Arbeid;Uren;Gewicht (kg);Materiaal\r\nCube;2;K12;A/1;"Las; werk";"1,75";123,8;NotDefined / C25/30 (2400 kg/m³) / null'],'lijst.csv');
    const step=await readModel(await load('cube.stp'),csv);
    const {meshes:cubes,...cube}=step.objects[0];
    const demo=await readModel(await load('demo.ifc'));
    const typed=[grid,step,demo].every(({objects,grids,warnings})=>
      objects.every(o=>o.id&&o.name&&o.kind&&
        ['id','name','kind','mark','phase','grid','material','activity'].every(k=>typeof o[k]==='string')&&
        ['kg','hours'].every(k=>o[k]===null||Number.isFinite(o[k])&&o[k]>=0)&&
        o.meshes.length>0&&o.meshes.every(m=>m.positions instanceof Float32Array&&m.indices instanceof Uint32Array))&&
      grids.every(g=>typeof g.label==='string'&&g.points.every(p=>p.length===3&&p.every(Number.isFinite)))&&
      warnings.every(w=>typeof w==='string'));
    const ctrl=new AbortController();
    const interrupted=readModel(file,null,null,ctrl.signal).catch(e=>e.name);
    ctrl.abort();
    const fail=async file=>readModel(file).then(()=>false,e=>!!e.message);
    return {grids:grid.grids,warnings:[...grid.warnings,...step.warnings],timeline,column,bounds,
      typed,material,axes:demo.grids.length,phased:demo.objects.filter(o=>o.phase).length,
      cube,cubeMax:Math.max(...cubes[0].positions),cubeTriangles:cubes[0].indices.length/3,
      demo:demo.objects.length,aborted:await interrupted,
      invalid:await fail(new File(['123'],'bad.ifc')),invalidExt:await fail(new File(['123'],'bad.pdf'))};
  });
  assert.deepEqual(result.grids,[{label:'A',points:[[11,35,3],[11,40,3]]},{label:'1',points:[[12,37,3],[9,37,3]]}]);
  assert.deepEqual(result.bounds,[[10.8,11.2],[36.9,37.1],[3,6]]); // centred on the two grid axes
  assert.deepEqual(result.warnings,[]);
  assert.equal(result.typed,true);
  assert.equal(result.timeline[0],0);
  assert.equal(result.timeline.at(-1),1);
  assert.ok(result.timeline.every((p,i,r)=>p>=0&&p<=1&&(!i||r[i-1]<=p)));
  assert.equal(result.column.id,'2NKpNTuSvLmgMOwxFYo4wr');
  for(const [k,v] of Object.entries({phase:'Nieuw',mark:'K123',grid:'A/1',activity:'Montage',hours:2.5,kg:123.4,material:'S355'}))assert.equal(result.column[k],v,k);
  assert.equal(result.cubeMax,1);
  assert.equal(result.cubeTriangles,12);
  assert.deepEqual([result.material,result.cube.material],['S235JR','C25/30 (2400 kg/m³)']);
  for(const [k,v] of Object.entries({phase:'2',mark:'K12',grid:'A/1',activity:'Las; werk',hours:1.75,kg:123.8}))assert.equal(result.cube[k],v,k);
  assert.equal(result.demo,74);
  assert.equal(result.axes,9);
  assert.equal(result.phased,73);
  assert.equal(result.aborted,'AbortError');
  assert.ok(result.invalid&&result.invalidExt);
  assert.deepEqual(external,[]);
  console.log('IFC / STEP / CSV en stramienen OK');
}finally{
  await browser?.close();
  server.close();
  await rm(temp,{recursive:true,force:true});
}
