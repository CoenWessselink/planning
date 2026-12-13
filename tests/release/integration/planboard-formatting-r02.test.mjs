import test from 'node:test';
import assert from 'node:assert/strict';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import * as boards from '../../../functions/api/planboards.js';

test('formatting and conditional rules persist as one version; invalid and foreign rules cannot be saved',async t=>{
  const db=createMigratedDb();t.after(()=>db.close());
  await provisionCompany(db,{id:'excel-company',name:'Montage',ownerEmail:'owner@example.test',status:'active'});
  const ctx=(method,body,query='')=>makeContext(db,makeRequest('http://127.0.0.1/api/planboards'+query,{method,body,email:'owner@example.test',headers:{Cookie:'cws_company=excel-company','X-CWS-Company':'excel-company'}}));
  const document={view:'list',columns:[{id:'status',name:'Status'}],rows:[{id:'r',cells:{status:{text:'Open',style:{fontSize:18,verticalAlign:'bottom',textColor:'#123456'}}}}],conditionalFormats:[{id:'rule',columns:['status'],operator:'equals',value:'Open',style:{color:'#ffcccc'}}]};
  const create=await boards.onRequestPost(ctx('POST',{action:'create',boardId:'test',version:0,requestId:'create',name:'Board',document}));
  assert.equal(create.status,200,await create.text());
  const saved=await boards.onRequestGet(ctx('GET',undefined,'?id=test'));
  assert.deepEqual((await saved.json()).board.document,document);
  const changes=[d=>{d.rows[0].cells.status.style.fontSize=1000;},d=>{d.rows[0].cells.status.style.verticalAlign='stretch';},d=>{d.conditionalFormats[0].columns=['foreign'];},d=>{d.conditionalFormats[0].rows=['foreign'];},d=>{d.conditionalFormats[0].expression='fetch(1)';},d=>{d.conditionalFormats[0].operator='eval';},d=>{d.conditionalFormats[0].style.fontSize='12';},d=>{d.conditionalFormats[0].style.color='url(https://example.test)';},d=>{d.conditionalFormats[0].operator='date-before';d.conditionalFormats[0].value='2026-02-30';},d=>{d.conditionalFormats[0].operator='greater-than';d.conditionalFormats[0].value='Infinity';}];
  for(const [i,change] of changes.entries()){
    const draft=structuredClone(document);change(draft);
    const response=await boards.onRequestPost(ctx('POST',{action:'save',boardId:'test',version:1,requestId:'bad-'+i,name:'Board',document:draft}));
    assert.equal(response.status,400,await response.text());
  }
  const latest=await boards.onRequestGet(ctx('GET',undefined,'?id=test'));
  assert.equal((await latest.json()).board.version,1);
});
