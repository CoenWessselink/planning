import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../../../js/core/boot-state-prefetch.js',import.meta.url),'utf8');
const identity={ok:true,email:'planner@example.test',role:'admin',accessScope:'company',departmentIds:[],projectGrants:[]};
function fixture({user=identity,headerRole=user.role,headerScope=user.accessScope,support=false,fail=false,localOnInitialize=false,stall=false}={}){
  let context={companyId:'COMPANY-A',email:identity.email,company:{role:'admin',accessScope:'company'},...(support?{supportSession:{id:'SUPPORT'}}:{})},clock=0;
  let local=false,aborted=0;
  const calls=[],events={};
  const sandbox={Response,AbortController,DecompressionStream:class{},setTimeout,clearTimeout,Date:{now:()=>clock},addEventListener:(name,fn)=>events[name]=fn,
    CWS:{recovery:{isLocalTestMode:()=>local}},CWSCompany:{initialize:async()=>{local=localOnInitialize;},get:()=>context,fetch:async(url,options)=>{
      calls.push(url);if(fail)throw Error('offline');
      if(url==='/api/identity')return new Response(JSON.stringify(user),{headers:{'Content-Type':'application/json'}});
      const state=new Response(JSON.stringify({projects:{order:['P1']},private:'only current authority'}),{headers:{'X-CWS-User-Email':user.email,'X-CWS-User-Role':headerRole,'X-CWS-Access-Scope':headerScope,'X-CWS-User-Departments':JSON.stringify(user.departmentIds||[])}});
      if(stall)state.arrayBuffer=()=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{aborted++;reject(Error('aborted'));},{once:true}));
      return state;
    }}};
  sandbox.window=sandbox;vm.runInNewContext(source,sandbox);
  return {cache:sandbox.CWSBootReadCache,calls,setContext:next=>context={...context,...next},expire:()=>clock=16000,aborted:()=>aborted,events};
}
test('one-use read ahead keeps identity then state sequential and requires matching fresh authority',async()=>{
  const f=fixture(),response=await f.cache.takeState({...identity});
  assert.deepEqual(f.calls,['/api/identity','/api/state?payload=raw-state']);assert.equal((await response.json()).private,'only current authority');
  assert.equal(await f.cache.takeState(identity),null);
});
test('role demotion and narrower project or department scope cannot adopt the earlier company document',async()=>{
  for(const patch of [{role:'viewer'},{active:false},{supportSessionId:'SUPPORT-NEW'},{accessScope:'projects',projectGrants:[{projectId:'P2',role:'viewer'}]},{departmentIds:['D2']},{projectGrants:[{projectId:'P2',role:'manager'}]}]){
    const f=fixture();assert.equal(await f.cache.takeState({...identity,...patch}),null);
  }
});
test('newer state headers with changed role or scope invalidate a matching early identity',async()=>{
  for(const options of [{headerRole:'viewer'},{headerScope:'projects'}]){
    const f=fixture(options);assert.equal(await f.cache.takeState(identity),null);
  }
});
test('company, support and expiry changes invalidate the private response instead of reusing it',async()=>{
  for(const kind of ['company','support','expiry']){
    const f=fixture();
    while(f.calls.length<2)await new Promise(setImmediate);
    if(kind==='company')f.setContext({companyId:'COMPANY-B'});
    else if(kind==='support')f.setContext({supportSession:{id:'SUPPORT-B'}});
    else f.expire();
    assert.equal(await f.cache.takeState(identity),null,kind);
  }
});
test('support sessions, scoped identities and failed reads retain normal foreground loading',async()=>{
  const support=fixture({support:true});assert.equal(await support.cache.takeState(identity),null);assert.deepEqual(support.calls,[]);
  const scoped=fixture({user:{...identity,role:'viewer',accessScope:'projects'}});assert.equal(await scoped.cache.takeState(identity),null);assert.deepEqual(scoped.calls,['/api/identity']);
  const failed=fixture({fail:true});assert.equal(await failed.cache.takeState(identity),null);
});
test('company-scoped local recovery suppresses read ahead after initialization resolves its session',async()=>{
  const f=fixture({localOnInitialize:true});assert.equal(await f.cache.takeState(identity),null);assert.deepEqual(f.calls,[]);
});
test('a stalled speculative read waits at most one second then aborts for ordinary loading',{timeout:3000},async()=>{
  const f=fixture({stall:true}),start=performance.now();assert.equal(await f.cache.takeState(identity),null);
  const elapsed=performance.now()-start;
  assert.ok(elapsed>=900&&elapsed<2200,'the pending read receives one bounded second, not an unbounded wait or immediate fallback');
  assert.equal(f.aborted(),1);assert.deepEqual(f.calls,['/api/identity','/api/state?payload=raw-state']);
});
