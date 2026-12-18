import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import workerd from 'workerd';
import {gzipSync} from 'node:zlib';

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
  await collect('functions/api/_state_request.js');return modules;
}

test('raw-state request gzip is bounded and decoded by the deployed Workers runtime without egress',{timeout:30000},async t=>{
 const config=await readFile(new URL('wrangler.toml',root),'utf8');assert.equal(/^compatibility_date\s*=\s*"([^"]+)"/m.exec(config)?.[1],compatibilityDate);assert.ok(workerd.compatibilityDate>=compatibilityDate);
 const modules=await productionModules(),directory=await mkdtemp(path.join(os.tmpdir(),'cws-state-gzip-workerd-'));
 for(const [filename,contents]of modules){const dest=path.join(directory,filename);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,contents);}
 await writeFile(path.join(directory,'entry.js'),`import {readStateRequestText} from './functions/api/_state_request.js';
export default {async fetch(request){try{const raw=await readStateRequestText(request,{rawMode:request.headers.get('X-CWS-State-Payload')==='raw-state'});return Response.json({text:raw,encoding:request.headers.get('Content-Encoding')});}catch(error){return Response.json({code:error.code},{status:error.status||500});}}};`);
 await writeFile(path.join(directory,'config.capnp'),`using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
 services=[(name="main",worker=(compatibilityDate="${compatibilityDate}",modules=[(name="entry.js",esModule=embed "entry.js"),${[...modules.keys()].map(filename=>`(name=${JSON.stringify(filename)},esModule=embed ${JSON.stringify(filename)})`).join(',')}],globalOutbound="internet")),(name="internet",network=(allow=[]))],
 sockets=[(name="http",address="127.0.0.1:0",http=(),service="main")]);`);
 let origin;try{origin=await startRuntime(t,directory);}finally{t.after(()=>rm(directory,{recursive:true,force:true}));}
 const put=(body,extra={})=>fetch(origin+'/api/state',{method:'PUT',body,headers:{'Content-Encoding':'gzip','X-CWS-State-Payload':'raw-state',...extra},signal:AbortSignal.timeout(5000)});
 await t.test('the actual request stays gzip until the production helper decodes it',async()=>{const text=JSON.stringify({schemaVersion:12,name:'Montage €',padding:'x'.repeat(800000)}),response=await put(gzipSync(text));assert.equal(response.status,200);assert.deepEqual(await response.json(),{text,encoding:'gzip'});});
 await t.test('corrupt and stacked transport is rejected without decoding a second layer',async()=>{for(const body of [Buffer.from('broken'),gzipSync(gzipSync('{}'))]){const response=await put(body);assert.equal(response.status,400);assert.equal((await response.json()).code,'STATE_GZIP_INVALID');}const stacked=await put(gzipSync('{}'),{'Content-Encoding':'gzip,gzip'});assert.equal(stacked.status,415);});
 await t.test('a small compressed bomb is stopped at the unchanged decompressed state limit',async()=>{const response=await put(gzipSync(' '.repeat(4500001)));assert.equal(response.status,413);assert.equal((await response.json()).code,'PAYLOAD_TOO_LARGE');});
});
