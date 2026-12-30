import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ENVIRONMENTS} from '../../../scripts/build-release.mjs';
import {planningPolicy} from '../../../scripts/planning-access-session.mjs';
const app={aud:ENVIRONMENTS.preview.accessAudience,type:'self_hosted',policies:[{id:'regular'}]};
const policy={id:'regular',app_count:1,name:'Planning employees',decision:'allow',session_duration:'24h',
  include:[{group:{id:'employees'}}],require:[{auth_method:{auth_method:'mfa'}}],exclude:[{group:{id:'blocked'}}]};
test('Planning prepares only a dedicated 30 day user session, preserving exclusions and MFA',()=>{
  const {id,app_count,...body}=structuredClone(policy);
  assert.deepEqual(planningPolicy(app,policy,'preview',id),{...body,session_duration:'720h'});
  assert.equal(policy.session_duration,'24h');
});
test('Planning rejects shared, unrelated, special and unrestricted policies',()=>{
  for(const patch of [{app_count:2},{id:'other'},{decision:'bypass'},{name:'Support'},{include:[{everyone:{}}]}]){
    assert.throws(()=>planningPolicy(app,{...policy,...patch},'preview','regular'));
  }
  assert.throws(()=>planningPolicy(app,policy,'production','regular'));
  assert.throws(()=>planningPolicy({...app,policies:[]},policy,'preview','regular'));
});
