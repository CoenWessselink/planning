import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import workerd from 'workerd';

const root=new URL('../../../',import.meta.url);
const gateway=['api/demo/exchange.js','_demo_core.js','_gateway.js'];

// Real demo entrypoint and fetch implementation, with a stub for the committed
// D1 batch. All outbound requests terminate at the in-process website fixture.
const run=String.raw`
import {onRequestPost} from './api/demo/exchange.js';
import {signDemoGrant,verifyDemoActivation,DEMO_GRANT_SECONDS} from './_demo_core.js';

export default {async test(ctrl,bindings){
  for(const status of [204,301,302,303,307,308]){
    const site='https://site-'+status+'.invalid',demo='https://demo.invalid';
    const env={CWS_PUBLIC_URL:site,CWS_DEMO_URL:demo,CWS_DEMO_SIGNING_SECRET:crypto.randomUUID(),
      DEMO_DB:{prepare(){return {bind(){return this;}};},async batch(){}}};
    const id=crypto.randomUUID(),jti=crypto.randomUUID(),issuedAt=Math.floor(Date.now()/1000);
    const grant=await signDemoGrant({id,jti,issuedAt,expiresAt:issuedAt+DEMO_GRANT_SECONDS},env);
    const request=new Request(demo+'/api/demo/exchange',{method:'POST',
      headers:{Origin:demo,'Content-Type':'application/json'},body:JSON.stringify({grant})});
    const pending=[];
    const result=await onRequestPost({request,env,waitUntil:p=>pending.push(p)});
    if(result.status!==200||!(await result.json()).session?.id)throw Error('Missing demo session');
    await Promise.all(pending);
    const calls=await (await bindings.SITE.fetch('https://stats.invalid/')).json();
    if(calls.length!==1)throw Error('Expected one receipt, no redirects for HTTP '+status+'; got '+calls.length);
    const [call]=calls;
    if(call.url!==site+'/api/demo/request'||call.method!=='POST'||call.tag!=='1'||
       call.body.id!==id||call.body.jti!==jti||!await verifyDemoActivation(env,call.body,issuedAt))
      throw Error('Incorrect activation receipt for HTTP '+status);
  }
}};
`;

const site=String.raw`
const calls=[];
export default {async fetch(request){
  const host=new URL(request.url).hostname;
  if(host==='stats.invalid')return Response.json(calls.splice(0));
  calls.push({url:request.url,method:request.method,tag:request.headers.get('X-CWS-Demo-Activation'),
    body:await request.json().catch(()=>null)});
  if(host==='redirect.invalid')return new Response(null,{status:204});
  const status=Number(host.slice(5,8));
  return status===204?new Response(null,{status}):Response.redirect('https://redirect.invalid/',status);
}};
`;

test('Workers demo exchange posts one signed activation to the issuer and never follows a redirect',async()=>{
  const toml=await readFile(new URL('wrangler.demo.toml',root),'utf8');
  const date=/^compatibility_date\s*=\s*"([\d-]+)"/m.exec(toml)?.[1];
  assert.ok(date&&workerd.compatibilityDate>=date);
  assert.doesNotMatch(toml,/^compatibility_flags\s*=/m,'Mirror new deployment flags in the test runtime');
  const dir=await mkdtemp(path.join(os.tmpdir(),'cws-demo-activation-'));
  try{
    const module=(name,source)=>`(name="${name}",esModule=${JSON.stringify(source)})`;
    const modules=[module('entry.js',run)];
    for(const name of gateway)modules.push(module(name,await readFile(new URL('demo/functions/'+name,root),'utf8')));
    await writeFile(path.join(dir,'config.capnp'),`using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services=[
  (name="main",worker=(compatibilityDate="${date}",modules=[${modules.join(',')}],
    globalOutbound="website",bindings=[(name="SITE",service="website")])),
  (name="website",worker=(compatibilityDate="${date}",modules=[${module('site.js',site)}])),
  (name="internet",network=(allow=[]))
]);`);
    const result=spawnSync(workerd.default,['test','config.capnp'],{cwd:dir,windowsHide:true,encoding:'utf8',timeout:15000});
    if(result.error)throw result.error;
    assert.equal(result.status,0,result.stdout+result.stderr);
    assert.match(result.stdout+result.stderr,/1 test\(s\) passed|PASS/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
