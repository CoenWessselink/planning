import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestGet } from '../../../functions/api/auth-methods.js';

const origin='https://app.cws-planning.com';
const account='https://account.cws-planning.com/account/code?lang=en&product=planning';
const env={
  CWS_APP_URL:origin,
  CWS_ACCESS_LOGIN_METHODS:JSON.stringify([
    {type:'onetimepin',enabled:true,url:'https://ignored.example.test/',signInCodeUrl:'https://ignored.example.test/'},
    {type:'google',enabled:true}
  ])
};
async function metadata(flag,next='/app/',extra={},query=''){
  const url=new URL('https://www.cws-planning.com/api/auth-methods'+query);
  if(next!==null)url.searchParams.append('next',next);
  const response=await onRequestGet({request:new Request(url),env:{...env,CWS_SIGN_IN_CODE_ENABLED:flag,...extra}});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  return response.json();
}

test('CWS sign-in code is opt-in and never uses a destination from provider metadata or the query',async()=>{
  const expected={ok:true,provider:'cloudflare-access',selection:'cloudflare-access',loginUrl:origin+'/app/',
    methods:[{type:'onetimepin',label:'E-mailcode',icon:'mail'},{type:'google',label:'Google',icon:'google'}],
    methodsConfigured:true,available:true};
  for(const flag of [undefined,false,'false','TRUE','1','yes',1]){
    assert.deepEqual(await metadata(flag),expected);
  }
  for(const flag of [true,'true']){
    assert.deepEqual(await metadata(flag),{...expected,signInCodeUrl:account});
    const result=await metadata(flag,'/app/',{CWS_ACCESS_LOGIN_METHODS:'[]'},'?lang=de');
    assert.equal(result.signInCodeUrl,account);
    assert.deepEqual(result.methods,[expected.methods[0]]);
    assert.equal(result.loginUrl,origin+'/app/?lang=de');
  }
  assert.equal((await metadata(true,'/app/',{CWS_APP_URL:''})).signInCodeUrl,undefined);
  assert.equal((await metadata(true,'/app/',{},'?signInCodeUrl=https://other.example.test/')).signInCodeUrl,undefined);
});

test('return targets keep the native protected URL with their original data',async()=>{
  const paths=['/uitnodiging/?token=opaque%2Fvalue&company=test','/beheer/?start=1&draft=opaque&plan=standard-month',
    '/betalen/status/?orderId=order_test&company=test','/app/?company=test#project-123','/app/board/'];
  for(const next of paths){
    const body=await metadata(true,next);
    assert.equal(body.signInCodeUrl,undefined,next);
    assert.equal(body.loginUrl,origin+next,next);
    assert.deepEqual(body,await metadata(false,next));
  }
  for(const next of [null,'','//other.example.test/','/app/../../','/app/%2f']) {
    assert.equal((await metadata(true,next)).signInCodeUrl,undefined);
  }
  assert.equal((await metadata(true,'/app/',{},'?next=/app/')).signInCodeUrl,undefined);
});

test('signed code choice requires the enabled CWS provider and never exposes a shortcut',async()=>{
  const config={CWS_ACCESS_LOGIN_METHODS:[{type:'oidc',purpose:'cws-password',enabled:true}]};
  const next='/uitnodiging/?token=opaque%2Fvalue';
  const signed=await metadata('true',next,config);
  assert.equal(signed.cwsCodeEnabled,true);
  assert.equal(signed.signInCodeUrl,undefined);
  assert.equal(signed.loginUrl,origin+next);
  assert.equal((await metadata('false',next,config)).cwsCodeEnabled,undefined);
  assert.equal((await metadata('true',next)).cwsCodeEnabled,undefined);
});
