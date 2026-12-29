import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { createMigratedDb, D1Sqlite } from '../helpers/d1-sqlite.mjs';
import { makeContext, makeRequest } from '../helpers/context.mjs';
import { provisionCompany, scopedDatabase } from '../../../functions/api/_tenancy.js';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { writeStateCAS } from '../../../functions/api/_state_storage.js';
import { digest, onRequestGet as files } from '../../../functions/api/files.js';
import * as platform from '../../../functions/api/platform.js';
import * as operations from '../../../functions/api/platform-operations.js';
import { match } from '../../../js/4d/planning.js';
import { processLinks } from '../../../js/4d/process.js';
import * as api from '../../../functions/api/models-4d.js';
import { listModels, saveModel, loadModel, deleteModel } from '../../../js/4d/cloud.js';

const owner='owner@example.test', planner='planner@example.test', viewer='viewer@example.test';
const guest='guest@example.test', limited='department@example.test';
const country='steel-a', other='steel-b', base='http://127.0.0.1';
const path='/api/models-4d', chunk=512*1024;
const handlers={GET:api.onRequestGet,PUT:api.onRequestPut,DELETE:api.onRequestDelete,POST:api.onRequestPost};
const data='ISO-10303-21;\r\nHEADER;\r\nFILE_SCHEMA((\'IFC4\'));\r\nENDSEC;\r\nDATA;\r\nENDSEC;\r\nEND-ISO-10303-21;';
const ifc=new File([data],'Hàl.ifc');
const defaults={manual:[],rate:0,unit:'piece'};
const href=(args={})=>path+'?'+new URLSearchParams({projectId:'P1',...args});

async function setup(t) {
  const db=createMigratedDb();
  db.sqlite.exec(readFileSync(new URL('../../../migrations/9125_models_4d.sql',import.meta.url),'utf8'));
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P1','P2'],byId:{P1:{id:'P1',name:'Hal'},P2:{id:'P2',name:'Kantoor'}}};
  state.ganttV2.byProject={P1:{rows:[{id:'A',type:'task'},{id:'B',type:'task'},{id:'S',type:'summary'},{id:'M',milestone:true}]},
    P2:{rows:[{id:'X',type:'task'}]}};
  for (const id of [country,other]) {
    await provisionCompany(db,{id,name:id,ownerEmail:owner,status:'active'});
    assert.equal((await writeStateCAS(scopedDatabase(db,id),{state,baseVersion:1,email:owner})).ok,true);
  }
  for (const [email,role,scope='company'] of [[planner,'planner'],[viewer,'viewer'],[guest,'viewer','projects'],[limited,'afdelingsplanner']]) {
    db.sqlite.prepare('INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES(?,?,?,?,1,?)')
      .run(country,email,email,role,scope);
  }
  const who={companyId:country,email:owner};
  async function send(url,opts={}) {
    const {companyId,email}=who;
    const headers=new Headers({Cookie:'cws_company='+companyId,'X-CWS-Company':companyId,'X-CWS-Identity':email,
      'X-CWS-Local-User-Email':email,Origin:base,...opts.headers});
    const request=new Request(base+url,{...opts,headers});
    return handlers[request.method](makeContext(db,request));
  }
  const previous=globalThis.parent;
  globalThis.parent={CWSCompany:{get:()=>who,fetch:send}};
  t.after(()=>{globalThis.parent=previous; db.close();});
  const start=(overrides={})=>send(href({action:'start'}),{method:'POST',
    body:JSON.stringify({name:ifc.name,size:ifc.size,settingsSize:JSON.stringify(defaults).length,...overrides})});
  async function put(id,part='file',body=data,n=0,hash=null) {
    const bytes=new TextEncoder().encode(body);
    return send(href({id,part,n}),{method:'PUT',body:bytes,headers:{'X-CWS-SHA256':hash || await digest(bytes)}});
  }
  return {db,state,who,send,start,put,
    commit:id=>send(href({id,action:'commit'}),{method:'POST'}),
    abort:id=>send(href({id,action:'abort'}),{method:'DELETE'}),
    count:()=>db.sqlite.prepare('SELECT count(*) n FROM cws_4d_models').get().n};
}

test('Bedrijfsopslag bevat ongewijzigde binaire modelversies, stuklijst, koppelingen, normen en camera’s',async t=>{
  const {db,who}=await setup(t);
  const large=new File([data,'ä'.repeat(chunk+37)],'Werkplaats.ifc');
  const csv=new File(['merk;gewicht\r\nA2;1,5\r\n'],'BOM.csv');
  const camera={yaw:3,tilt:20,zoom:1.75,x:-120,y:20,pivot:[34,2,7]};
  const settings={manual:new Map([['IFC:1','A'],['IFC:2','']]),rate:7.25,unit:'tonne',
    stages:{production:new Map([['IFC:2','B']]),coating:new Map(),transport:new Map([['IFC:4','']]),assembly:new Map()},
    bookmarks:[{name:'West',camera},{name:'Zuid',camera:{...camera,pivot:null}}]};
  const progress=[];
  who.email=planner;
  const first=await saveModel('P1',large,csv,settings,n=>progress.push(n));
  assert.deepEqual(progress,[...progress].sort((a,b)=>a-b));
  assert.equal(progress[0],0);assert.equal(progress.at(-1),1);
  assert.equal(first.size,large.size);assert.equal(first.createdBy,planner);
  const second=await saveModel('P1',ifc,null,defaults);
  assert.deepEqual((await listModels('P1')).map(m=>m.id),[second.id,first.id]);
  assert.equal((await loadModel('P1',second.id)).csv,null);
  who.email=viewer;
  const loaded=await loadModel('P1',first.id);
  assert.deepEqual(await loaded.file.arrayBuffer(),await large.arrayBuffer());
  assert.equal(loaded.csv.name,'BOM.csv');
  assert.equal(await loaded.csv.text(),await csv.text());
  assert.deepEqual(loaded.settings,settings);
  const objects=[{id:'IFC:1'},{id:'IFC:2'}];
  const rows=[{id:'A',name:'Montage'},{id:'B',name:'Productie'}];
  const regular=match(objects,rows,loaded.settings.manual);
  assert.equal(regular.get('IFC:1').row.id,'A');
  assert.equal(regular.get('IFC:2').reason,'excluded');
  const links=processLinks({...loaded.settings,objects},rows,regular);
  assert.equal(links('production').get('IFC:2').row.id,'B');
  assert.equal((await listModels('P1'))[0].canDelete,false);
  await assert.rejects(saveModel('P1',ifc,null,defaults),{status:403});
  await assert.rejects(deleteModel('P1',first.id),{status:403});
  who.email=owner;
  await deleteModel('P1',second.id);
  who.email=planner;
  await deleteModel('P1',first.id);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) n FROM cws_4d_chunks').get().n,0);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) n FROM audit_log WHERE tenant_id=? AND action LIKE 'models4d.%'").get(country).n,4);
});

test('Geen toegang met hetzelfde project-ID in een ander bedrijf, ander project, gast, afdeling of verouderde tab',async t=>{
  const {who,send,db}=await setup(t);
  const {id}=await saveModel('P1',ifc,null,defaults);
  who.companyId=other;
  assert.deepEqual(await listModels('P1'),[]);
  await assert.rejects(loadModel('P1',id),{status:404});
  assert.equal((await send(href({id,part:'file',n:0}))).status,404);
  await assert.rejects(deleteModel('P1',id),{status:404});
  who.companyId=country;
  await assert.rejects(loadModel('P2',id),{status:404});
  await assert.rejects(deleteModel('P2',id),{status:404});
  await assert.rejects(listModels('missing'),{status:404});
  who.email=planner;
  await assert.rejects(deleteModel('P1',id),{status:404});
  for (const email of [guest,limited]) {
    who.email=email;
    await assert.rejects(listModels('P1'),{status:403});
    await assert.rejects(loadModel('P1',id),{status:403});
  }
  who.email=owner;
  assert.equal((await send(href(),{headers:{'X-CWS-Identity':planner}})).status,409);
  assert.equal((await send(href(),{headers:{'X-CWS-Company':other}})).status,409);
  assert.equal((await send(href({id}),{method:'DELETE',headers:{Origin:'https://other.invalid'}})).status,403);
  db.sqlite.prepare('UPDATE cws_companies SET module_ids_json=? WHERE id=?').run('["projecten"]',country);
  await assert.rejects(listModels('P1'),{status:403});
});

test('Alleen de eigenaar van een open upload kan delen leveren en een volledige versie publiceren',async t=>{
  const {db,who,put,start,commit,abort}=await setup(t);
  const {id}=await (await start()).json();
  assert.deepEqual(await listModels('P1'),[]);
  await assert.rejects(loadModel('P1',id),{status:404});
  who.email=planner;
  for (const res of [await put(id),await commit(id),await abort(id)]) assert.equal(res.status,404);
  who.email=owner;
  assert.equal((await put(id,'settings',JSON.stringify(defaults))).status,200);
  assert.equal((await commit(id)).status,409);
  assert.equal((await put(id,'file',data,1)).status,400);
  assert.equal((await put(id,'file',data+'X')).status,413);
  assert.equal((await put(id,'file',data,0,'incorrect')).status,400);
  assert.equal((await put(id)).status,200);
  assert.equal((await put(id)).status,409);
  assert.equal((await commit(id)).status,200);
  for (const res of [await put(id),await commit(id),await abort(id)]) assert.equal(res.status,404);
  assert.throws(()=>db.sqlite.exec("UPDATE cws_4d_models SET name='Nieuw.ifc'"),/CWS_4D_IMMUTABLE/);
  assert.throws(()=>db.sqlite.exec("UPDATE cws_4d_chunks SET sha256=sha256"),/CWS_4D_IMMUTABLE/);
});

test('Taakvalidatie omvat alle processtappen, ook wanneer de planning tijdens opslaan verandert',async t=>{
  const {count,state,db}=await setup(t);
  for (const task of ['X','S','M','unknown']) {
    await assert.rejects(saveModel('P1',ifc,null,{...defaults,manual:[['object',task]]}),{code:'MODEL_TASK_INVALID'});
    await assert.rejects(saveModel('P1',ifc,null,{...defaults,stages:{coating:new Map([['object',task]])}}),{code:'MODEL_TASK_INVALID'});
  }
  await assert.rejects(saveModel('P1',ifc,null,{...defaults,manual:[['i','A'],['i','B']]}),{status:400});
  await assert.rejects(saveModel('P1',ifc,null,{...defaults,bookmarks:Array(11).fill({})}),/10/);
  await assert.rejects(saveModel('P1',ifc,null,{...defaults,manual:[['i'.repeat(4*1024*1024),'A']]}),/4 MiB/);
  await assert.rejects(saveModel('P1',ifc,null,{...defaults,bookmarks:[{name:'Fout',camera:{}}]}),{status:400});
  await assert.rejects(saveModel('P1',ifc,null,{...defaults,rate:10001}),{status:400});
  const send=globalThis.parent.CWSCompany.fetch;
  globalThis.parent.CWSCompany.fetch=async (url,options)=>{
    if (url.includes('action=commit')) {
      state.ganttV2.byProject.P1.rows=[];
      assert.equal((await writeStateCAS(scopedDatabase(db,country),{state,baseVersion:2,email:owner})).ok,true);
    }
    return send(url,options);
  };
  await assert.rejects(saveModel('P1',ifc,null,{...defaults,manual:[['i','A']]}),{code:'MODEL_TASK_INVALID'});
  assert.equal(count(),0);
});

test('Bestandslimieten, identificeerbare bestandstypen, vervallen reserveringen en gedeeld bedrijfsquotum',async t=>{
  const {db,count,start}=await setup(t);
  for (const meta of [{size:100*1024*1024+1},{csvName:'bom.csv',csvSize:12*1024*1024+1},{settingsSize:4*1024*1024+1},{name:'x.stp',size:60*1024*1024+1}])
    assert.equal((await start(meta)).status,413);
  assert.equal((await start({name:'bron.exe'})).status,415);
  await assert.rejects(saveModel('P1',new File([data],'invalid.rvt'),null,defaults),{status:415});
  await assert.rejects(saveModel('P1',new File(['<script>'],'invalid.ifc'),null,defaults),{status:415});
  assert.equal(count(),0);
  const quota=ifc.size+JSON.stringify(defaults).length;
  db.sqlite.prepare('UPDATE cws_companies SET file_quota_bytes=? WHERE id=?').run(quota,country);
  const first=await Promise.all([start(),start()]);
  assert.deepEqual(first.map(r=>r.status).sort(),[200,409]);
  const insert=db.sqlite.prepare(`INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,created_by)
    VALUES('F',?,'obj','1.csv','text/plain',1,'0',?)`);
  assert.throws(()=>insert.run(country,owner),/CWS_FILE_QUOTA/);
  db.sqlite.exec('DELETE FROM cws_4d_models');
  insert.run(country,owner);
  assert.equal((await start()).status,409);
  db.sqlite.exec('DELETE FROM cws_files');
  db.sqlite.prepare(`INSERT INTO cws_4d_models(company_id,project_id,id,state_version,name,size_bytes,csv_name,csv_bytes,settings_bytes,created_by,expires_at)
      VALUES(?,'P1','gone',2,'file.ifc',1,'',0,1,?,unixepoch()-1)`).run(country,owner);
  assert.equal((await start()).status,200);
  assert.equal(count(),1);
});

test('Binaire delen blijven afgeschermd na intrekken van project of wijzigen van actieve context',async t=>{
  const {state,db,who}=await setup(t);
  const {id}=await saveModel('P1',ifc,null,defaults);
  await assert.rejects(loadModel('P1',id,n=>{if(n>0) who.companyId=other;}),/gewijzigd/);
  who.companyId=country;
  state.projects.byId.P1.deleted=true;
  assert.equal((await writeStateCAS(scopedDatabase(db,country),{state,baseVersion:2,email:owner})).ok,true);
  await assert.rejects(loadModel('P1',id),{status:404});
});

test('Toegangsverlies bij publicatie en falende audit draaien de hele transactie terug',async t=>{
  const {db,start,put,commit}=await setup(t);
  const {id}=await (await start()).json();
  await put(id);await put(id,'settings',JSON.stringify(defaults));
  const batch=db.batch.bind(db);
  db.batch=async statements=>{
    db.sqlite.prepare('UPDATE cws_companies SET status=? WHERE id=?').run('paused',country);
    return batch(statements);
  };
  assert.equal((await commit(id)).status,409);
  db.batch=batch;
  db.sqlite.prepare('UPDATE cws_companies SET status=? WHERE id=?').run('active',country);
  db.failBatchAt=2;
  t.mock.method(console,'error',()=>{});
  assert.equal((await commit(id)).status,503);
  db.failBatchAt=null;
  assert.deepEqual(await listModels('P1'),[]);
  assert.equal((await commit(id)).status,200);
  assert.equal((await listModels('P1')).length,1);
});

test('Documenten, bedrijfsbeheer en platformcontrole tonen hetzelfde quotum zonder modelgegevens in documenten',async t=>{
  const {db,start,abort}=await setup(t);
  const context=(url,body)=>makeContext(db,makeRequest(base+url,{email:owner,body,method:body?'PATCH':'GET',
    headers:{Cookie:'cws_company='+country,'X-CWS-Company':country}}),{CWS_PLATFORM_ADMIN_EMAILS:owner});
  const docs=async()=>await (await files(context('/api/files'))).json();
  const reserved=await (await start()).json();
  assert.equal((await docs()).usedBytes,ifc.size+JSON.stringify(defaults).length);
  assert.equal((await platform.companyUsage(db,country)).categories[0].name,'Gereserveerd voor 4D');
  await abort(reserved.id);
  const saved=await saveModel('P1',ifc,null,defaults);
  const used=ifc.size+saved.settingsSize;
  const listing=await docs();
  assert.equal(listing.usedBytes,used);
  assert.deepEqual(listing.files,[]);
  assert.equal(listing.total,0);
  const summary=await (await platform.onRequestGet(context('/api/platform?companyId='+country))).json();
  assert.equal(summary.usage.usedBytes,used);
  assert.deepEqual(summary.usage.categories,[{name:'4D-modellen',fileCount:1,usedBytes:used}]);
  assert.equal(summary.companies.find(c=>c.id===country).usedBytes,used);
  assert.equal(summary.companies.find(c=>c.id===other).usedBytes,0);
  assert.equal(summary.summary.usedBytes,used);
  const setQuota=bytes=>platform.onRequestPatch(context('/api/platform',{companyId:country,fileQuotaBytes:bytes}));
  assert.equal((await setQuota(used-1)).status,409);
  assert.throws(()=>db.sqlite.prepare('UPDATE cws_companies SET file_quota_bytes=? WHERE id=?').run(used-1,country),/CWS_FILE_QUOTA_BELOW_USAGE/);
  assert.equal((await setQuota(used)).status,200);
  const report=await (await operations.onRequestGet(context('/api/platform-operations'))).json();
  assert.ok(report.attention.some(item=>item.kind==='storage' && item.companyId===country));
  await deleteModel('P1',saved.id);
  assert.equal((await docs()).usedBytes,0);
});

test('Vóór migratie 9125 blijven bestaande documenten en het opslagoverzicht werken',async t=>{
  const db=new D1Sqlite();
  t.after(()=>db.close());
  for (const name of readdirSync('migrations').filter(x=>/^\d+.*\.sql$/.test(x) && x<'9125').sort())
    db.sqlite.exec(readFileSync('migrations/'+name,'utf8'));
  await provisionCompany(db,{id:country,name:'Werkplaats',ownerEmail:owner,status:'active'});
  db.sqlite.prepare("INSERT INTO cws_files(id,company_id,object_key,name,content_type,size_bytes,sha256,created_by) VALUES ('D',?,'obj','1.csv','text/plain',8,'0',?)").run(country,owner);
  const context=makeContext(db,makeRequest(base+'/api/files',{email:owner,headers:{Cookie:'cws_company='+country,'X-CWS-Company':country}}));
  assert.equal((await (await files(context)).json()).usedBytes,8);
  assert.equal((await platform.companyUsage(db,country)).usedBytes,8);
});

test('Projectmodellen vraagt toestemming vóór upload en opent bij een tweede medewerker dezelfde koppelingen',async t=>{
  const {library}=await import('../../../js/4d/store-panel.js');
  const {count,who}=await setup(t);
  const file=new File([JSON.stringify({format:'CWS-4D',version:1,source:'Revit',units:'m',
    objects:[{id:'element',mark:'K1',vertices:[0,0,0,3,0,0,0,5,0],indices:[0,1,2]}]})],'hal.cws4d.json');
  function panel(data) {
    const buttons=new Map(),error={},share={checked:false};
    const d={open:true,addEventListener(){},querySelectorAll:()=>[...buttons.values()],close(){this.open=false;}};
    const env={data,ctx:{pid:'P1',scope:'steel-a/P1',project:'Hal',editable:!!data,lang:'nl'},alive:()=>true,t:nl=>nl,
      modal:()=>({body:{},foot:{},error,d}),node:()=>({replaceChildren(){}}),check:()=>share,
      btn:(_,name,click)=>{const button={click,dataset:{}};buttons.set(name,button);return button;},
      openStored:model=>{env.opened=model;}};
    library(env);
    return {env,error,share,buttons};
  }
  const input={file,filename:file.name,manual:new Map([['element','A']]),stages:{production:new Map([['element','B']])},
    rate:0.8,unit:'piece',bookmarks:[]};
  const source=panel(input);
  await t.waitFor(()=>assert.ok(!source.buttons.get('Versie opslaan').disabled));
  await source.buttons.get('Versie opslaan').click();
  assert.ok(source.error.textContent);
  assert.equal(count(),0);
  source.share.checked=true;
  await source.buttons.get('Versie opslaan').click();
  assert.equal(source.error.textContent,'');
  assert.equal(source.share.checked,false);
  assert.equal(count(),1);
  who.email=viewer;
  const reader=panel(null);
  await t.waitFor(()=>assert.ok(reader.buttons.has('Open')));
  assert.ok(!reader.buttons.has('Verwijder') && !reader.buttons.has('Versie opslaan'));
  await reader.buttons.get('Open').click();
  await t.waitFor(()=>assert.ok(reader.env.opened));
  assert.equal(reader.env.opened.objects[0].mark,'K1');
  assert.equal(reader.env.opened.manual.get('element'),'A');
  assert.equal(reader.env.opened.stages.production.get('element'),'B');
  assert.equal(reader.env.opened.rate,0.8);
});

test('Gedeelde RVT blijft binair gelijk, ook over een deelgrens met stuklijst',async t=>{
  await setup(t);
  const bytes=new Uint8Array(chunk+20);
  bytes.set([208,207,17,224,161,177,26,225]);
  bytes[chunk+19]=42;
  const file=new File([bytes],'project.RVT');
  const csv=new File(['ElementId;Merk;Fase'], 'lijst.csv');
  const saved=await saveModel('P1',file,csv,defaults);
  const version=await loadModel('P1',saved.id);
  assert.deepEqual(new Uint8Array(await version.file.arrayBuffer()),bytes);
  assert.equal(await version.csv.text(),await csv.text());
});
