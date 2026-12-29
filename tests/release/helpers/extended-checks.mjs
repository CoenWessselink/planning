// Standalone release checks. Run after building dist and the production-origin
// dist-website. RVT_FIXTURE is the local, pinned Autodesk sample (rvt-gantt.mjs).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const release = 'tests/release/', models = release + 'r22/';
const node = process.execPath, windows = process.platform === 'win32';
const fixture = process.env.RVT_FIXTURE || process.env.CWS_RVT_FIXTURE;
const chromiumBin = process.env.CHROMIUM_BIN || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  process.env.CHROMIUM_PATH || chromium.executablePath();
const env = { ...process.env, R22_DIST:'dist', CHROMIUM_BIN:chromiumBin, CHROMIUM_PATH:chromiumBin };
// Inherited debug filters must never narrow a release run or change its identity.
for (const key of Object.keys(env)) {
  if (/^(CWS_|MOLLIE_|RESEND_|CLOUDFLARE_|ACCESS_)/.test(key) ||
      ['HEAD_ONLY','WIDTHS','SHOTS','CHAIN_CAPTURE','R22_TOUCH','IFC_WEBKIT','RVT_FIXTURE','PORT','FORCE_COLOR'].includes(key)) delete env[key];
}
const npm = process.env.npm_execpath || (windows ? path.join(path.dirname(node),'node_modules/npm/bin/npm-cli.js') : '');
const runNpm = name => npm ? run(node,[npm,'run',name]) : run('npm',['run',name]);
const results = [], active = new Set();
let interrupted = '';

function stop(child, force=false) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (windows) {
    spawnSync('taskkill',['/pid',String(child.pid),'/T','/F'],{stdio:'ignore',timeout:5000});
  } else {
    try { process.kill(-child.pid,force ? 'SIGKILL' : 'SIGTERM'); }
    catch (err) { if (err.code !== 'ESRCH') throw err; }
  }
}
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{
  interrupted = signal;
  for (const child of active) stop(child,true);
});

function launch(command,args,extra={}) {
  assert(!interrupted,interrupted);
  const child = spawn(command,args,{cwd:root,env:{...env,...extra},stdio:['ignore','pipe','inherit'],detached:!windows});
  active.add(child);
  const end = new Promise((resolve,reject)=>{
    child.once('error',reject);
    child.once('close',(code,signal)=>resolve({code,signal}));
  }).finally(()=>active.delete(child));
  return {child,end};
}

async function run(command,args,extra={}) {
  const {child,end} = launch(command,args,extra);
  // Stop the complete isolated process group, including test-owned servers.
  const limit = setTimeout(()=>stop(child,true), 8*60_000);
  let log = '';
  child.stdout.setEncoding('utf8').on('data',chunk=>{
    process.stdout.write(chunk);
    log = (log+chunk).slice(-1_000_000);
  });
  try {
    const {code,signal} = await end;
    if (code !== 0) throw Error(signal || 'exit '+code);
    assert(!/(?:^|\n)(?:#|ℹ)\s+(?:skipped|todo)\s+[1-9]|# (?:SKIP|TODO)\b/i.test(log),
      'Skipped or incomplete checks in Node test output');
  } finally { clearTimeout(limit); }
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const {port} = server.address();
  await new Promise((resolve,reject)=>server.close(err=>err ? reject(err) : resolve()));
  return String(port);
}

async function standaloneGantt(script,extra) {
  // gantt.mjs replaces its planning. Never use a pre-existing endpoint, even
  // if it returns a healthy response on the selected port.
  const profile = 'e2e-qa-'+randomUUID();
  const db = path.join(root,'.local-d1',profile+'.sqlite');
  const {child,end} = launch(node,['scripts/local-pages-server.mjs','--host=127.0.0.1',
    '--port='+extra.PORT,'--profile='+profile,'--reset']);
  let timer;
  try {
    const ready = new Promise((resolve,reject)=>{
      timer = setTimeout(()=>reject(Error('Local Pages startup timeout')),45_000);
      let output = '';
      child.stdout.setEncoding('utf8').on('data',chunk=>{
        output += chunk;
        if (output.includes('CWS_LOCAL_READY http://127.0.0.1:'+extra.PORT+' profile='+profile+' db=')) resolve();
      });
    });
    const exited = end.then(()=>{ throw Error('Own Pages server terminated before the Gantt test finished'); });
    await Promise.race([ready,exited]);
    clearTimeout(timer);
    await run(node,[script],extra);
    assert.equal(child.exitCode,null,'Local Pages server exited during Gantt');
    assert.equal(child.signalCode,null,'Local Pages server terminated during Gantt');
  } finally {
    clearTimeout(timer);
    stop(child);
    const kill = setTimeout(()=>stop(child,true),5000);
    try { await end; } finally {
      clearTimeout(kill);
      for (const suffix of ['','-wal','-shm']) await rm(db+suffix,{force:true});
    }
  }
}

async function check(name,action) {
  const start = Date.now();
  console.log('[extended] RUN '+name);
  try {
    assert(!interrupted,interrupted);
    await action();
    results.push({name,ok:true,ms:Date.now()-start});
  } catch (error) {
    results.push({name,ok:false,ms:Date.now()-start,reason:error.message});
    process.exitCode = 1;
  }
  const result = results.at(-1);
  console.log('[extended] '+(result.ok?'PASS ':'FAIL ')+name+' '+result.ms+'ms '+(result.reason||''));
}
const requireFile = async file => {
  const info = await stat(path.resolve(root,file));
  assert(info.isFile() && info.size > 0,'Missing or empty file '+file);
};
const inventory = async dir => (await readdir(path.join(root,dir))).filter(f=>f.endsWith('.mjs')).sort();
const suite = await inventory(release), modelSuite = await inventory(models);
const {scripts} = JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
const packaged = new Set([scripts['test:4d'],scripts['test:4d:studio']].join(' ')
  .match(/tests\/release\/r22\/[\w.-]+\.mjs/g) || []);

await check('inventory',async()=>{
  for (const name of ['chain-4d-smoke','chain-browser','chain-guest-r19','chain-hierarchy-browser',
    'chain-owner-browser','chain-public-r19','chain-roundtrip','modules-r20-browser','planboard-chain-r19','website-modules-r20'])
    assert(suite.includes(name+'.mjs'),'Missing release check '+name);
  for (const name of ['analysis','cloud','gantt','planning','process','reader','revit','rvt-gantt','studio'])
    assert(modelSuite.includes(name+'.mjs'),'Missing model check '+name);
  if (scripts['test:4d:assistant'] || modelSuite.includes('assistant.mjs'))
    for (const name of ['assistant','calendar','packages','quantities'])
      assert(modelSuite.includes(name+'.mjs'),'Missing IFC check '+name);
  for (const file of ['dist/index.html','dist/js/4d/studio.js','dist/assets/4d/Bedrijfshal.ifc',
    'dist-website/index.html','dist-website/tarieven/index.html','scripts/local-pages-server.mjs',
    ...suite.map(f=>release+f),...modelSuite.map(f=>models+f)]) await requireFile(file);
});
await check('npm run test:4d',()=>runNpm('test:4d'));
await check('npm run test:4d:studio',()=>runNpm('test:4d:studio'));

for (const script of [...suite.map(f=>release+f),...modelSuite.map(f=>models+f)]) {
  if (packaged.has(script)) continue;
  const source = await readFile(path.join(root,script),'utf8');
  const touch = source.includes('process.env.R22_TOUCH');
  const webkit = ['CWS_TEST_WEBKIT','IFC_WEBKIT'].find(key=>source.includes('process.env.'+key));
  const ownServer = script === models+'gantt.mjs';
  const rvt = script === models+'rvt-gantt.mjs';
  for (const mode of touch ? ['desktop','chromium','webkit'] : webkit ? ['chromium','webkit'] : ['']) {
    await check(script+(mode?' '+mode:''),async()=>{
      const port = await freePort();
      const extra = {PORT:port,CWS_TEST_PORT:port,CWS_MODULE_TEST_PORT:port,CWS_PUBLIC_TEST_PORT:port};
      if (touch && mode !== 'desktop') extra.R22_TOUCH = mode;
      if (webkit && mode === 'webkit') extra[webkit] = '1';
      if (rvt) {
        assert(fixture,'Set RVT_FIXTURE to the local public 20_T_U_Roof.rvt sample');
        extra.CWS_RVT_FIXTURE = path.resolve(root,fixture);
        await requireFile(extra.CWS_RVT_FIXTURE);
        const digest = createHash('sha256').update(await readFile(extra.CWS_RVT_FIXTURE)).digest('hex');
        assert.equal(digest,'206ae9dff395a2cb76bb8e23302d5b71928534ab294eaa6d22f1e72b6f6a7ddc','Unexpected RVT sample');
      }
      if (ownServer) await standaloneGantt(script,extra);
      else await run(node,source.includes('node:test') ? ['--test','--test-concurrency=1',script] : [script],extra);
    });
  }
}
console.log('[extended] '+JSON.stringify({passed:results.filter(x=>x.ok).length,total:results.length,results}));
if (interrupted || results.some(x=>!x.ok)) process.exitCode = 1;
