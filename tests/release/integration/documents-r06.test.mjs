import assert from 'node:assert/strict';
import test from 'node:test';
import { createMigratedDb } from '../helpers/d1-sqlite.mjs';
import { makeContext,makeRequest,jsonBody } from '../helpers/context.mjs';
import { provisionCompany,scopedDatabase } from '../../../functions/api/_tenancy.js';
import { DEFAULT_STATE_JSON } from '../../../functions/api/_shared.js';
import { writeStateCAS } from '../../../functions/api/_state_storage.js';
import * as files from '../../../functions/api/files.js';

const A='docs_a',B='docs_b',ADMIN='admin-docs@example.test',PLANNER='planner-docs@example.test',READER='reader-docs@example.test',OTHER='other-docs@example.test';
function context(db,path,{email=ADMIN,companyId=A,method='GET',body}={}){
  return makeContext(db,makeRequest('http://127.0.0.1/api/files'+path,{email,method,body,headers:{Cookie:'cws_company='+companyId,'X-CWS-Company':companyId}}));
}
async function fixture(t){
  const db=createMigratedDb();t.after(()=>db.close());
  await provisionCompany(db,{id:A,name:'Documentenbedrijf A',ownerEmail:ADMIN,status:'active'});
  await provisionCompany(db,{id:B,name:'Documentenbedrijf B',ownerEmail:OTHER,status:'active'});
  for(const [email,role] of [[PLANNER,'planner'],[READER,'viewer'],[OTHER,'viewer']])await db.prepare('INSERT INTO cws_memberships(company_id,email,display_name,role) VALUES(?,?,?,?)').bind(A,email,email,role).run();
  const state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P1','P2'],byId:{P1:{id:'P1',nr:'T-100',name:'Hal Atlas',status:'Ingepland'},P2:{id:'P2',nr:'T-200',name:'Hal Orion',status:'In te plannen'}},deptHours:[]};
  await writeStateCAS(scopedDatabase(db,A),{state,baseVersion:1,email:ADMIN});
  return db;
}
async function upload(db,{name='document.txt',text='inhoud',email=ADMIN,companyId=A,...meta}={}){
  const query=new URLSearchParams({name,...meta});
  const req=new Request('http://127.0.0.1/api/files?'+query,{method:'POST',headers:{Origin:'http://127.0.0.1','X-CWS-Local-User-Email':email,Cookie:'cws_company='+companyId,'X-CWS-Company':companyId},body:text});
  return files.onRequestPost(makeContext(db,req));
}
async function put(db,options){const response=await upload(db,options);assert.equal(response.status,201,await response.clone().text());return (await response.json()).file;}

test('documentmetadata filters en paginering behouden de originele bytes',async t=>{
  const db=await fixture(t);
  const first=await put(db,{name:'Atlas-uitvoering.txt',text:'onveranderde bytes',projectId:'P1',revision:'R02',category:'tekening'});
  await put(db,{name:'Atlas-berekening.txt',projectId:'P1',revision:'R01',category:'berekening'});
  await put(db,{name:'Orion-planning.csv',projectId:'P2',revision:'A',category:'planning'});
  const filtered=await jsonBody(await files.onRequestGet(context(db,'?q=Atlas%20R02&type=txt&projectId=P1&category=tekening')));
  assert.equal(filtered.companyName,'Documentenbedrijf A');assert.deepEqual(filtered.files.map(x=>x.id),[first.id]);assert.equal(filtered.files[0].projectLabel,'T-100 - Hal Atlas');
  const page=await jsonBody(await files.onRequestGet(context(db,'?limit=1')));assert.equal(page.total,3);assert.equal(page.files.length,1);assert.equal(page.hasMore,true);
  assert.equal((await jsonBody(await files.onRequestGet(context(db,'?limit=1&offset=2')))).hasMore,false);
  const download=await files.onRequestGet(context(db,'?id='+first.id));assert.equal(await download.text(),'onveranderde bytes');
  assert.equal((await files.onRequestGet(context(db,'?type=sql'))).status,400);
  assert.equal((await files.onRequestGet(context(db,'?limit=10000'))).status,400);
});

test('Projectteam en Beheerders zijn afgedwongen voor lijst zoeken download en preview',async t=>{
  const db=await fixture(t);
  const company=await put(db,{name:'bedrijfsdocument.txt'});
  const project=await put(db,{name:'projectgeheim.txt',projectId:'P1',audience:'project',readers:READER});
  const admins=await put(db,{name:'beheerdergeheim.txt',audience:'admins'});
  const own=await jsonBody(await files.onRequestGet(context(db,'',{email:READER})));assert.deepEqual(new Set(own.files.map(x=>x.id)),new Set([company.id,project.id]));
  const other=await jsonBody(await files.onRequestGet(context(db,'',{email:OTHER})));assert.deepEqual(other.files.map(x=>x.id),[company.id]);
  assert.equal((await jsonBody(await files.onRequestGet(context(db,'?q=geheim',{email:OTHER})))).total,0);
  for(const id of [project.id,admins.id])for(const suffix of ['', '&preview=1'])assert.equal((await files.onRequestGet(context(db,'?id='+id+suffix,{email:OTHER}))).status,404);
  assert.equal((await files.onRequestGet(context(db,'?id='+project.id,{email:READER}))).status,200);
  assert.equal((await files.onRequestDelete(context(db,'?id='+admins.id,{email:PLANNER,method:'DELETE'}))).status,404);
  assert.equal((await files.onRequestGet(context(db,'?id='+company.id,{email:OTHER,companyId:B}))).status,404);
  assert.equal((await jsonBody(await files.onRequestGet(context(db,'')))).total,3);
});

test('Projectteam vereist bestaand eigen project en expliciete actieve bedrijfsleden',async t=>{
  const db=await fixture(t);
  for(const meta of [
    {audience:'project',readers:READER},
    {audience:'project',projectId:'foreign',readers:READER},
    {audience:'project',projectId:'P1'},
    {audience:'project',projectId:'P1',readers:'foreign@example.test'},
    {audience:'project',projectId:'P1',readers:READER,email:PLANNER}
  ])assert.equal((await upload(db,meta)).status,400,JSON.stringify(meta));
  assert.equal((await upload(db,{audience:'admins',email:PLANNER})).status,403);
  assert.equal((await upload(db,{projectId:'foreign'})).status,400);
  const project=await put(db,{projectId:'P1',audience:'project',readers:PLANNER+','+READER,email:PLANNER});
  assert.deepEqual(new Set(project.readerEmails),new Set([PLANNER,READER]));
  await db.prepare('UPDATE cws_memberships SET active=0 WHERE company_id=? AND email=?').bind(A,READER).run();
  assert.equal((await files.onRequestGet(context(db,'?id='+project.id,{email:READER}))).status,403);
});

test('metadata bewerken gebruikt versiecontrole en logt oude en nieuwe waarden',async t=>{
  const db=await fixture(t),file=await put(db,{projectId:'P1',revision:'R01',category:'tekening'});
  const update=await files.onRequestPatch(context(db,'?id='+file.id,{method:'PATCH',body:{baseVersion:file.metadataVersion,revision:'R02',category:'montage',audience:'project',readerEmails:[READER]}}));
  assert.equal(update.status,200,await update.clone().text());const edited=(await update.json()).file;
  assert.equal(edited.revision,'R02');assert.equal(edited.metadataVersion,file.metadataVersion+1);assert.equal(edited.sha256,file.sha256);
  const stale=await files.onRequestPatch(context(db,'?id='+file.id,{method:'PATCH',body:{baseVersion:file.metadataVersion,revision:'R03'}}));assert.equal(stale.status,409);
  const audit=await db.prepare("SELECT metadata_json FROM audit_log WHERE tenant_id=? AND action='file_metadata_updated'").bind(A).first();
  const meta=JSON.parse(audit.metadata_json);assert.equal(meta.before.revision,'R01');assert.equal(meta.after.revision,'R02');
  assert.equal((await files.onRequestPatch(context(db,'?id='+file.id,{method:'PATCH',email:READER,body:{baseVersion:edited.metadataVersion,revision:'R03'}}))).status,403);
  assert.equal((await files.onRequestPatch(context(db,'?id='+file.id,{method:'PATCH',body:{revision:'R03'}}))).status,428);
});

test('documentopties blijven binnen het actieve bedrijf en geven lezers geen beheerkeuzes',async t=>{
  const db=await fixture(t);
  const options=await jsonBody(await files.onRequestGet(context(db,'?action=options')));
  assert.deepEqual(options.projects.map(x=>x.id),['P1','P2']);assert.equal(options.canUpload,true);assert.equal(options.members.length,4);
  const other=await jsonBody(await files.onRequestGet(context(db,'?action=options',{companyId:B,email:OTHER})));assert.equal(other.projects.length,0);assert.equal(other.members.length,1);
  const reader=await jsonBody(await files.onRequestGet(context(db,'?action=options',{email:READER})));assert.equal(reader.members.length,0);assert.equal(reader.canUpload,false);
});

test('gelijktijdige toegangsbeperking kan niet met een voorspelde documentversie worden overschreven',async t=>{
  const db=await fixture(t),prepare=db.prepare.bind(db);
  for(const requestedVersion of [1,2]){
    const file=await put(db,{name:'concurrent-'+requestedVersion+'.txt',email:PLANNER});
    let restricted=false;
    db.prepare=sql=>{
      const statement=prepare(sql);
      if(sql==='SELECT * FROM cws_files WHERE company_id=? AND id=?'){
        const bind=statement.bind.bind(statement);
        statement.bind=(...values)=>{
          const bound=bind(...values),first=bound.first.bind(bound);
          bound.first=async(...args)=>{
            const row=await first(...args);
            if(!restricted&&row?.id===file.id){
              restricted=true;
              await prepare("UPDATE cws_files SET audience='admins',metadata_version=metadata_version+1 WHERE company_id=? AND id=?").bind(A,file.id).run();
            }
            return row;
          };
          return bound;
        };
      }
      return statement;
    };
    const response=await files.onRequestPatch(context(db,'?id='+file.id,{method:'PATCH',email:PLANNER,body:{baseVersion:requestedVersion,revision:'UNSAFE',audience:'company'}}));
    db.prepare=prepare;
    assert.equal(restricted,true,'the access change must occur after the authorizing read');
    assert.equal(response.status,409,await response.clone().text());
    const row=await prepare('SELECT audience,revision,metadata_version FROM cws_files WHERE company_id=? AND id=?').bind(A,file.id).first();
    assert.equal(row.audience,'admins');assert.equal(row.revision,'');assert.equal(row.metadata_version,2);
    assert.equal((await files.onRequestGet(context(db,'?id='+file.id,{email:PLANNER}))).status,404);
  }
});

test('actief bedrijfslogo kan niet tot afgeschermd projectdocument worden gemaakt',async t=>{
  const db=await fixture(t),file=await put(db);
  await db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').bind(JSON.stringify({logoFileId:file.id}),A).run();
  for(const update of [{audience:'admins'},{projectId:'P1'}])assert.equal((await files.onRequestPatch(context(db,'?id='+file.id,{method:'PATCH',body:{baseVersion:file.metadataVersion,...update}}))).status,409);
});

test('gelijktijdige logokeuze voorkomt afschermen en verwijderen van het nu actieve logo',async t=>{
  const db=await fixture(t),run=db._runBound.bind(db);
  for(const action of ['PATCH','DELETE']){
    await db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').bind('{}',A).run();
    const file=await put(db,{name:'logo-'+action.toLowerCase()+'.png',text:Buffer.from([137,80,78,71,13,10,26,10,0])});
    let activated=false;
    db._runBound=bound=>{
      if(!activated&&bound.sql.startsWith(action==='PATCH'?'UPDATE cws_files SET':'DELETE FROM cws_files WHERE')){
        activated=true;
        // The company selects the already validated file after the file API's
        // initial company/file reads, immediately before its write executes.
        db.sqlite.prepare('UPDATE cws_companies SET settings_json=? WHERE id=?').run(JSON.stringify({logoFileId:file.id}),A);
      }
      return run(bound);
    };
    const ctx=context(db,'?id='+file.id,{method:action,body:action==='PATCH'?{baseVersion:file.metadataVersion,audience:'admins'}:undefined});
    const response=await(action==='PATCH'?files.onRequestPatch(ctx):files.onRequestDelete(ctx));
    db._runBound=run;
    assert.equal(activated,true,'the logo selection must happen after authorization and before the write');
    assert.equal(response.status,409,await response.clone().text());
    const stored=await db.prepare('SELECT audience,project_id,metadata_version FROM cws_files WHERE company_id=? AND id=?').bind(A,file.id).first();
    assert.ok(stored);assert.equal(stored.audience,'company');assert.equal(stored.project_id,'');assert.equal(stored.metadata_version,file.metadataVersion);
    assert.equal((await files.onRequestGet(context(db,'?id='+file.id,{email:READER}))).status,200);
  }
});

test('R15 taakbestanden beperken links, downloads en voorvertoningen tot bedrijf, project en huidige leesrechten',async t=>{
  const db=await fixture(t);
  const a=await put(db,{name:'Tekening.txt',projectId:'P1',audience:'project',readers:READER});
  const b=await put(db,{name:'Ander project.txt',projectId:'P2'});
  const c=await put(db,{name:'Intern.txt',projectId:'P1',audience:'admins'});
  await put(db,{name:'Niet gekoppeld.txt',projectId:'P1'});
  const query='?projectId=P1&linkedIds='+[a.id,b.id,c.id].join(',');
  const get=(path,email=READER,companyId=A)=>files.onRequestGet(context(db,path,{email,companyId}));
  assert.deepEqual((await jsonBody(await get(query))).files.map(f=>f.id),[a.id]);
  assert.equal((await jsonBody(await get(query,OTHER))).total,0);
  assert.equal((await jsonBody(await get(query,OTHER,B))).total,0);
  assert.equal((await get('?projectId=P2&id='+a.id+'&preview=1')).status,404);
  assert.equal((await get('?projectId=P1&id='+a.id)).status,200);
  assert.equal((await get('?projectId=P1&linkedIds=bad,')).status,400);
  const patch=context(db,'?id='+a.id,{method:'PATCH',body:{baseVersion:a.metadataVersion,audience:'admins'}});
  assert.equal((await files.onRequestPatch(patch)).status,200);
  assert.equal((await jsonBody(await get(query))).total,0);
  assert.equal((await get('?projectId=P1&id='+a.id)).status,404);
  await db.prepare("UPDATE cws_memberships SET access_scope='projects' WHERE company_id=? AND email=?").bind(A,READER).run();
  assert.equal((await get(query)).status,403);
});
