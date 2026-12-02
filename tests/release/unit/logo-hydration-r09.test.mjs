import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeSafeLogo as normalizeServerLogo} from '../../../functions/api/_validation.js';

const read=name=>fs.readFileSync(new URL('../../../'+name,import.meta.url),'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
const source=read('js/core/store.js'),from=source.indexOf('  const MAX_SAFE_LOGO_DATA_URL_CHARS'),to=source.indexOf('  const V82_D1_STATE_SIZE_AND_SAVE_FIX',from);
function clientNormalizer(now){
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return new Date(now).getTime();}}
  const context=vm.createContext({Date:Clock});vm.runInContext(source.slice(from,to)+';globalThis.normalize=normalizeSafeLogo;',context);return value=>copy(context.normalize(value));
}
const context=vm.createContext({window:{}});vm.runInContext(read('js/core/state_conflict_merge.js'),context);const {project,equal,merge}=context.window.CWS_StateConflict;
const logo={dataUrl:'data:image/png;base64,AAAA',name:'Tasche-logo.png',type:'image/png',size:3};
const state=image=>({schemaVersion:12,company:{name:'Tasche',logo:image},projects:{order:['P'],byId:{P:{id:'P',name:'Salta'}},deptHours:[]}});

test('client preserves the server logo timestamp and server-client-server round trips are idempotent',()=>{
  const first=clientNormalizer('2026-12-02T13:00:00.000Z'),later=clientNormalizer('2026-12-02T15:00:00.000Z');
  const server=normalizeServerLogo({...logo,updatedAt:'2026-12-01T10:00:00.000Z'});
  assert.deepEqual(first(server),server);
  assert.deepEqual(later(normalizeServerLogo(first(server))),server);
  const legacy={...logo,uploadedAt:'2026-11-15T10:20:30.000Z'};
  assert.deepEqual(first(legacy),normalizeServerLogo(legacy));
  assert.deepEqual(later(first(legacy)),first(legacy));
});

test('a pending cache with the same logo image and a legacy regenerated timestamp compares equal to the confirmed server state',()=>{
  const local=state({...logo,uploadedAt:'2026-12-02T13:44:56.260Z'}),remote=state({...logo,updatedAt:'2026-12-02T13:40:00.000Z'});
  local.meta={dirty:true};remote.meta={dirty:false};const before=JSON.stringify([local,remote]);
  assert.equal(equal(project(local),project(remote)),true);
  assert.equal(JSON.stringify([local,remote]),before);
  for(const [key,value]of [['dataUrl','data:image/png;base64,BBBB'],['name','Andere-naam.png'],['type','image/jpeg'],['size',4]]){
    const changed=copy(local);changed.company.logo[key]=value;
    assert.equal(equal(project(changed),project(remote)),false,key+' remains business data');
  }
});

test('logo metadata does not cause a conflict while a merge preserves the timestamp of the chosen image',()=>{
  const base=state({...logo,updatedAt:'2026-11-01T09:00:00.000Z'}),local=copy(base),remote=copy(base);
  delete local.company.logo.updatedAt;local.company.logo.uploadedAt='2026-12-02T13:44:56.260Z';remote.company.logo.updatedAt='2026-12-02T13:40:00.000Z';
  local.projects.byId.P.name='Salta aangepast';const result=merge(base,local,remote);
  assert.equal(result.ok,true,JSON.stringify(result.conflicts));assert.equal(result.state.projects.byId.P.name,'Salta aangepast');assert.deepEqual(copy(result.state.company.logo),remote.company.logo);
  local.company.logo={...logo,dataUrl:'data:image/png;base64,BBBB',uploadedAt:'2026-12-02T14:00:00.000Z'};
  const ownLogo=merge(base,local,remote);assert.equal(ownLogo.ok,true);assert.deepEqual(copy(ownLogo.state.company.logo),{...logo,dataUrl:'data:image/png;base64,BBBB',updatedAt:'2026-12-02T14:00:00.000Z'});
  remote.company.logo.dataUrl='data:image/png;base64,CCCC';const collision=merge(base,local,remote);assert.equal(collision.ok,false);assert.equal(collision.state,null);assert.ok(collision.conflicts.some(item=>item.path==='/company/logo/dataUrl'));
});
