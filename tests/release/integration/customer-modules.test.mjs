import assert from 'node:assert/strict';
import test from 'node:test';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import {effectiveCompanyModules,authorizeModuleState} from '../../../functions/api/_module_scope.js';
import * as companies from '../../../functions/api/companies.js';
import * as identity from '../../../functions/api/identity.js';
import * as audit from '../../../functions/api/audit.js';
import * as recovery from '../../../functions/api/recovery.js';

const READY=['projecten','gantt','capaciteit','instellingen'];
const OWNER='owner@example.test';
const ctx=(db,path,companyId)=>makeContext(db,makeRequest('http://127.0.0.1'+path,{email:OWNER,headers:companyId?{Cookie:'cws_company='+companyId,'X-CWS-Company':companyId}:{}}));

test('customers have exactly the four released modules; internal development remains available',()=>{
  assert.deepEqual(effectiveCompanyModules({id:'customer',module_ids_json:'["*"]'}),READY);
  assert.deepEqual(effectiveCompanyModules({id:'internal',module_ids_json:'["*"]'}),['*']);
  assert.deepEqual(effectiveCompanyModules({id:'customer',module_ids_json:'["projecten","transport","gantt"]'}),['projecten','gantt']);
  assert.deepEqual(effectiveCompanyModules({id:'customer',module_ids_json:'invalid'}),[]);
  assert.deepEqual(effectiveCompanyModules({id:'customer',module_ids_json:'{}'}),[]);
});

test('a company can enable personal work explicitly without enabling it for project guests or unconfigured customers',()=>{
  assert.deepEqual(effectiveCompanyModules({id:'customer',moduleIds:['*','mijnwerk']}),[...READY,'mijnwerk']);
  assert.deepEqual(effectiveCompanyModules({id:'customer',access_scope:'projects',moduleIds:['*','mijnwerk']}),['gantt']);
  assert.deepEqual(effectiveCompanyModules({id:'customer',moduleIds:['mijnwerk']}),['mijnwerk']);
});

test('project-only memberships expose Gantt within the package, including internal company guests',()=>{
  for(const id of ['internal','customer']){
    assert.deepEqual(effectiveCompanyModules({id,access_scope:'projects',module_ids_json:'["*"]'}),['gantt']);
    assert.deepEqual(effectiveCompanyModules({id,accessScope:'projects',moduleIds:READY}),['gantt']);
    assert.deepEqual(effectiveCompanyModules({id,access_scope:'projects',moduleIds:['projecten','capaciteit','planbord']}),[]);
    assert.deepEqual(effectiveCompanyModules({id,access_scope:'projects',module_ids_json:'invalid'}),[]);
  }
});

test('daily work packages belong to released Capacity without enabling development modules',()=>{
  const current={planningAssignments:[],transport:{trips:[]}},incoming={...current,planningAssignments:[{id:'day-1',projectId:'P1',hours:4}]};
  const customer={moduleIds:READY};
  assert.deepEqual(authorizeModuleState(current,incoming,customer).planningAssignments,incoming.planningAssignments);
  assert.throws(()=>authorizeModuleState(current,{...incoming,transport:{trips:[{id:'hidden'}]}},customer),error=>error.code==='MODULE_WRITE_FORBIDDEN');
  assert.throws(()=>authorizeModuleState(current,incoming,{moduleIds:['projecten','gantt']}),error=>error.code==='MODULE_WRITE_FORBIDDEN');
});

test('company selection and identity expose only released customer modules without rewriting commercial packages',async t=>{
  const db=createMigratedDb();t.after(()=>db.close());
  await provisionCompany(db,{id:'customer-four',name:'Vier onderdelen',ownerEmail:OWNER,status:'active'});
  const response=await companies.onRequestGet(ctx(db,'/api/companies','customer-four'));
  assert.equal(response.status,200);
  const list=await jsonBody(response);
  assert.deepEqual(list.companies.find(row=>row.id==='customer-four').moduleIds,READY);
  const identified=await jsonBody(await identity.onRequestGet(ctx(db,'/api/identity','customer-four')));
  assert.deepEqual(identified.company.moduleIds,READY);
  const hidden=await audit.onRequestGet(ctx(db,'/api/audit','customer-four'));
  assert.equal(hidden.status,403);
  assert.equal((await jsonBody(hidden)).code,'MODULE_NOT_AVAILABLE');
  const hiddenRecovery=await recovery.onRequestGet(ctx(db,'/api/recovery','customer-four'));
  assert.equal(hiddenRecovery.status,403);
  assert.equal((await jsonBody(hiddenRecovery)).code,'MODULE_NOT_AVAILABLE');
  const stored=await db.prepare('SELECT module_ids_json FROM cws_companies WHERE id=?').bind('customer-four').first();
  assert.equal(stored.module_ids_json,'["*"]','release gating must not rewrite a purchased package');
});
