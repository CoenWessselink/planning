import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import workerd from 'workerd';

const root=new URL('../../../',import.meta.url),compatibilityDate='2026-08-12';

async function startRuntime(t,directory){
  const child=spawn(workerd.default,['serve','--control-fd=1',path.join(directory,'config.capnp')],{cwd:directory,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let stderr='',stdout='',stopped=false;
  const closed=new Promise(resolve=>child.once('close',()=>{stopped=true;resolve();}));
  child.stderr.setEncoding('utf8').on('data',chunk=>{stderr=(stderr+chunk).slice(-6000);});
  t.after(async()=>{
    if(!stopped){child.kill();await Promise.race([closed,delay(3000,undefined,{ref:false})]);if(!stopped){child.kill('SIGKILL');await closed;}}
  });
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error(`workerd did not become ready: ${stderr}`)),10000);
    const fail=error=>{clearTimeout(timer);reject(error);};
    child.once('error',fail);child.once('exit',code=>fail(new Error(`workerd exited (${code}) before readiness: ${stderr}`)));
    child.stdout.setEncoding('utf8').on('data',chunk=>{
      stdout+=chunk;
      for(;;){
        const end=stdout.indexOf('\n');if(end<0)break;
        const raw=stdout.slice(0,end);stdout=stdout.slice(end+1);
        let event;try{event=JSON.parse(raw);}catch{continue;}
        if(event.event==='listen'&&event.socket==='http'&&Number.isInteger(event.port)){clearTimeout(timer);resolve(`http://127.0.0.1:${event.port}`);}
      }
    });
  });
}

// Copy the actual production dependency graph. This test neither rewrites the
// transport under test nor replaces fetch with a Node implementation.
async function productionModules(){
  const modules=new Map();
  async function collect(filename){
    if(modules.has(filename))return;
    const source=await readFile(new URL(filename,root),'utf8');modules.set(filename,source);
    for(const match of source.matchAll(/^\s*import\s*(?:[^'";]*?\bfrom\s*)?['"]([^'"]+)['"]/gm)){
      assert.ok(match[1].startsWith('.'),`Unexpected production dependency: ${match[1]}`);
      await collect(path.posix.normalize(path.posix.join(path.posix.dirname(filename),match[1])));
    }
  }
  await collect('functions/api/material-planning.js');return modules;
}

test('Material transport signs requests in the pinned Workers runtime and rejects redirects without egress',{timeout:30000},async t=>{
  const config=await readFile(new URL('wrangler.toml',root),'utf8');
  assert.equal(/^compatibility_date\s*=\s*"([^"]+)"/m.exec(config)?.[1],compatibilityDate);
  assert.doesNotMatch(config,/^compatibility_flags\s*=/m,'Mirror deployment compatibility flags in this runtime proof');
  assert.ok(workerd.compatibilityDate>=compatibilityDate);
  const modules=await productionModules(),source=modules.get('functions/api/material-planning.js');
  assert.equal((source.match(/redirect:\s*['"]manual['"]/g)||[]).length,1);
  // Preserve a small reproduction of the rejected runtime option in a separate
  // temporary module, without changing the checked-out source.
  modules.set('functions/api/legacy-material-planning.js',source.replace(/redirect:\s*['"]manual['"]/,"redirect:'error'"));
  const directory=await mkdtemp(path.join(os.tmpdir(),'cws-material-workerd-'));
  const secret='isolated-runtime-fixture-'+crypto.randomUUID();
  let origin;
  try{
    for(const [filename,contents]of modules){const dest=path.join(directory,filename);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,contents);}
    await Promise.all([
      writeFile(path.join(directory,'entry.js'),`
import {materialRemote} from './functions/api/material-planning.js';
import {materialRemote as legacyRemote} from './functions/api/legacy-material-planning.js';
export default {async fetch(request,env){
  const name=new URL(request.url).pathname.slice(1);
  if(name==='stats')return env.FIXTURE.fetch('https://stats.invalid/');
  const ctx={tenantId:'runtime-company',company:{name:'Runtime Fixture'},identity:{email:'fixture@example.test'},user:{role:'planner'}};
  try{
    const result=await(name==='legacy'?legacyRemote:materialRemote)({env:{CWS_PLANNING_LINK_SECRET:${JSON.stringify(secret)}}},ctx,{link_id:'runtime-link'},name==='success'?'overview':name);
    return Response.json(result);
  }catch(error){return Response.json({code:error.code,name:error.name,message:error.message},{status:error.status||500});}
}};`),
      writeFile(path.join(directory,'fixture.js'),`
const counts={};
const encoder=new TextEncoder(),hex=buffer=>[...new Uint8Array(buffer)].map(x=>x.toString(16).padStart(2,'0')).join('');
export default {async fetch(request){
  const url=new URL(request.url);
  if(url.hostname==='stats.invalid')return Response.json(counts);
  if(url.hostname==='redirect-target.invalid'){counts.redirectTarget=(counts.redirectTarget||0)+1;return Response.json({ok:true,forged:true});}
  const raw=await request.text(),input=JSON.parse(raw);
  counts[input.action]=(counts[input.action]||0)+1;
  const digest=hex(await crypto.subtle.digest('SHA-256',encoder.encode(raw)));
  const payload='cws-planning-link-v1\\nPOST\\n/api/planning-link/remote\\n'+request.headers.get('X-CWS-Link-Timestamp')+'\\n'+request.headers.get('X-CWS-Link-Nonce')+'\\n'+digest;
  const key=await crypto.subtle.importKey('raw',encoder.encode(${JSON.stringify(secret)}),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const expected=hex(await crypto.subtle.sign('HMAC',key,encoder.encode(payload)));
  if(request.method!=='POST'||url.hostname!=='www.cws-material.nl'||url.pathname!=='/api/planning-link/remote'||request.headers.has('Cookie')||request.headers.has('Cf-Access-Jwt-Assertion')||input.planningCompanyId!=='runtime-company'||input.actorEmail!=='fixture@example.test'||input.planningRole!=='planner'||expected!==request.headers.get('X-CWS-Link-Signature'))return Response.json({ok:false,error:'Invalid fixture envelope'},{status:401});
  const redirect=/^redirect-(301|302|303|307|308)$/.exec(input.action);
  if(redirect)return Response.json({ok:true,forged:true,id:'must-not-be-accepted'},{status:Number(redirect[1]),headers:{Location:'https://redirect-target.invalid/api/planning-link/remote'}});
  return Response.json({ok:true,canonicalSource:'cws-material',signed:true});
}};`),
      writeFile(path.join(directory,'config.capnp'),`using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name="main",worker=(compatibilityDate="${compatibilityDate}",
      modules=[(name="entry.js",esModule=embed "entry.js"),${[...modules.keys()].map(filename=>`(name=${JSON.stringify(filename)},esModule=embed ${JSON.stringify(filename)})`).join(',')}],
      globalOutbound="fixture",bindings=[(name="FIXTURE",service="fixture")])),
    (name="fixture",worker=(compatibilityDate="${compatibilityDate}",modules=[(name="fixture.js",esModule=embed "fixture.js")])),
    (name="internet",network=(allow=[]))
  ],sockets=[(name="http",address="127.0.0.1:0",http=(),service="main")]
);`)
    ]);
    origin=await startRuntime(t,directory);
  }catch(error){t.after(()=>rm(directory,{recursive:true,force:true}));throw error;}
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const get=async name=>{const response=await fetch(origin+'/'+name,{redirect:'error',signal:AbortSignal.timeout(5000)});return{status:response.status,body:await response.json()};};

  await t.test('the previous redirect option fails before the signed request reaches Material',async()=>{
    const legacy=await get('legacy');assert.equal(legacy.status,500);assert.equal(legacy.body.name,'TypeError');assert.match(legacy.body.message,/redirect/i);
    assert.deepEqual((await get('stats')).body,{});
  });
  await t.test('actual production transport completes a signed canonical request',async()=>{
    assert.deepEqual(await get('success'),{status:200,body:{ok:true,canonicalSource:'cws-material',signed:true}});
    assert.deepEqual((await get('stats')).body,{overview:1});
  });
  await t.test('all redirect statuses reject even a forged successful body without forwarding credentials',async()=>{
    for(const status of[301,302,303,307,308]){
      const result=await get('redirect-'+status);assert.equal(result.status,502);assert.equal(result.body.code,'MATERIAL_LINK_REDIRECT');assert.equal(result.body.forged,undefined);
    }
    assert.deepEqual((await get('stats')).body,{overview:1,...Object.fromEntries([301,302,303,307,308].map(status=>['redirect-'+status,1]))});
  });
});
