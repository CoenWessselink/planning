import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../../../js/core/smart-import-start.js',import.meta.url),'utf8');
function fixture({company='A',email='owner@example.test',ready=false,support=false,role='admin'}={}){
  const key='cws.smart-import.start.r01:'+encodeURIComponent('owner@example.test')+':A',values=new Map([[key,JSON.stringify({version:1,companyId:'A',email:'owner@example.test'})]]),handlers={},body={dataset:{cwsReady:ready?'true':'false'}},opened=[];
  const context={document:{body,documentElement:{},readyState:'complete',querySelector:()=>null},sessionStorage:{getItem:key=>values.get(key),removeItem:key=>values.delete(key)},MutationObserver:class{constructor(fn){handlers.observer=fn;}observe(){}disconnect(){}},addEventListener:(name,fn)=>{handlers[name]=fn;},removeEventListener(){},CWSLocale:{register(){},t:value=>value},CWSCompany:{get:()=>({companyId:company,email,supportSession:support?{}:null,company:{accessScope:'company'}})},CWS:{isStateReady:()=>ready,getCurrentUser:()=>({role}),hasPermission:()=>false},CWSSmartImport:{open:()=>opened.push(company)}};context.window=context;vm.runInNewContext(source,context);
  return {opened,values,handlers,key,ready(){ready=true;body.dataset.cwsReady='true';handlers.observer();}};
}
test('onboarding import waits for ready company and consumes the exact intent once',()=>{const f=fixture();assert.deepEqual(f.opened,[]);f.ready();assert.deepEqual(f.opened,['A']);assert.equal(f.values.has(f.key),false);f.handlers.observer();assert.deepEqual(f.opened,['A']);});
test('a different company, identity or read-only support context cannot consume the import intent',()=>{for(const options of [{company:'B'},{email:'someone@example.test'},{support:true},{role:'viewer'}]){const f=fixture({...options,ready:true});assert.deepEqual(f.opened,[]);assert.equal(f.values.has(f.key),true);}});
