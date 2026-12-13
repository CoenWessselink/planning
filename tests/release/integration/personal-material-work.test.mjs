import test from 'node:test';
import assert from 'node:assert/strict';
import {personalMaterialLinks,personalMaterialWork} from '../../../functions/api/_personal_material_work.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';

const origin='https://www.cws-material.nl',link={link_id:'link-one',version:1};
const item={id:'assignment-one',projectId:'P1',ganttTaskId:'T1',resourceBookings:[]};
const mapping=[{planning_resource_id:'R1',material_type:'material',material_resource_id:'material-one',status:'active'}];
const reservation={id:'reservation-one',projectId:'material-project',planningProjectId:'P1',source:'cws-planning',sourceLinkId:'link-one',sourceProjectId:'P1',sourceTaskId:'T1',planningResourceId:'R1',resourceType:'material',materialId:'material-one',status:'active',quantity:5,issuedQuantity:2,returnedQuantity:0,inventoryMode:'reusable'};
const overview=()=>({ok:true,canonicalSource:'cws-material',link:{id:'link-one',status:'active'},materialCompanyId:'material-company',
  mappings:{projects:[{planningProjectId:'P1',materialProjectId:'material-project'}],resources:[{planningResourceId:'R1',resourceType:'material',materialResourceId:'material-one'}]},
  materials:[{id:'material-one',name:'Reusable shores',inventoryMode:'reusable'}],assets:[],reservations:[structuredClone(reservation)]});

test('work links select the explicit task, real mapped stock, company and existing movement form without a second booking',()=>{
  const remote=overview();remote.reservations.push({...reservation});
  const links=personalMaterialLinks(item,link,mapping,remote,origin);
  assert.deepEqual(links.map(x=>x.action),['issue','return']);
  assert.equal(links[0].href,'https://www.cws-material.nl/app/?company=material-company&planningAction=issue#planning/reservation-one');
  assert.equal(links[1].reservationId,reservation.id);assert.equal(links[1].label,'Reusable shores');
  assert.equal(item.resourceBookings.length,0,'canonical Material resources are never rebooked locally');
  assert.deepEqual(personalMaterialLinks({...item,ganttTaskId:''},link,mapping,remote,origin),[]);
  assert.deepEqual(personalMaterialLinks({...item,ganttTaskId:'other'},link,mapping,remote,origin),[]);
  assert.deepEqual(personalMaterialLinks({...item,projectId:'other'},link,mapping,remote,origin),[]);
});

test('unrelated, stale, unconfirmed, unmapped, free text and consumable return records never produce a movement link',()=>{
  for(const patch of [
    {sourceLinkId:'foreign'},{source:'manual'},{sourceProjectId:'other'},{planningProjectId:'other'},{projectId:'other'},
    {sourceTaskId:'other'},{planningResourceId:'other'},{materialId:'other'},{resourceType:'requirement'},
    {status:'requested'},{status:'cancelled'},{status:'returned'},{archived:true},{issuedQuantity:6},{returnedQuantity:3}
  ]){
    const remote=overview();Object.assign(remote.reservations[0],patch);
    assert.deepEqual(personalMaterialLinks(item,link,mapping,remote,origin),[],JSON.stringify(patch));
  }
  assert.deepEqual(personalMaterialLinks(item,link,[{...mapping[0],status:'uncertain'}],overview(),origin),[]);
  const remote=overview();remote.reservations[0].inventoryMode='consumable';
  assert.deepEqual(personalMaterialLinks(item,link,mapping,remote,origin).map(x=>x.action),['issue']);
  remote.reservations[0].issuedQuantity=5;remote.reservations[0].status='fulfilled';
  assert.deepEqual(personalMaterialLinks(item,link,mapping,remote,origin),[]);
});

test('personal material lookup signs only a read, scopes local mappings and hides unavailable or revoked links',async t=>{
  const db=createMigratedDb();t.after(()=>db.close());
  await identity(makeContext(db,makeRequest('http://127.0.0.1/api/identity')));
  db.sqlite.prepare("INSERT INTO cws_material_links(company_id,link_id,material_company_name,created_by) VALUES('internal','link-one','Material','admin@example.test')").run();
  db.sqlite.prepare("INSERT INTO cws_material_resource_links(company_id,planning_resource_id,material_type,material_resource_id,status,request_id) VALUES('internal','R1','material','material-one','active','test-mapping')").run();
  const requests=[],ctx={db,tenantId:'internal',company:{name:'Planning'},user:{role:'viewer',accessScope:'company'},identity:{email:'worker@example.test'}};
  let outage=false,revoke=false;
  const context={env:{CWS_PLANNING_LINK_SECRET:'fixture-only-long-material-secret-20261213',CWS_MATERIAL_SERVICE:{fetch:async request=>{
    assert.ok(request.headers.get('X-CWS-Link-Signature'));requests.push(await request.json());
    if(outage)throw new Error('test outage');
    if(revoke)db.sqlite.prepare("UPDATE cws_material_links SET version=version+1,status='revoked' WHERE company_id='internal'").run();
    return Response.json(overview());
  }}}};
  const result=await personalMaterialWork(context,ctx,item);
  assert.equal(result.materialStatus,'available');assert.equal(result.materialActions.length,2);
  assert.deepEqual(requests.map(x=>[x.action,x.planningCompanyId,x.actorEmail,x.planningRole]),[['overview','internal','worker@example.test','viewer']]);
  assert.equal((await personalMaterialWork(context,{...ctx,tenantId:'other'},item)).materialStatus,'none');
  assert.equal(requests.length,1);
  assert.equal((await personalMaterialWork(context,{...ctx,supportSession:{}},item)).materialStatus,'none');
  assert.equal((await personalMaterialWork(context,{...ctx,user:{...ctx.user,accessScope:'projects'}},item)).materialStatus,'none');
  outage=true;assert.equal((await personalMaterialWork(context,ctx,item)).materialStatus,'unavailable');
  outage=false;revoke=true;assert.equal((await personalMaterialWork(context,ctx,item)).materialStatus,'unavailable');
  assert.ok(requests.every(x=>x.action==='overview'),'lookup must never perform issue or return');
});
