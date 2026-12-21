import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {encodeProjectUrl} from '../../../assets/project-qr/encoder-r15.js';

const source=readFileSync(new URL('../../../js/core/project-qr.js',import.meta.url),'utf8');

function fixture() {
  const identity={companyId:'co_test'};
  const state={projects:{order:['A'],byId:{A:{id:'A',name:'Project A'}}}};
  const document={body:{dataset:{}},getElementById:()=>({dataset:{loadedApp:'gantt'}})};
  const window={
    CWS:{storageStatus:{stateSource:'remote-d1'},getState:()=>state,hasPermission:p=>p==='view_planning'},
    CWSCompany:{get:()=>identity,moduleAllowed:app=>app==='gantt',planningOnly:()=>false},
    CWS_ProjectAccess:{selectedProject:()=>'A',canManage:()=>true}
  };
  vm.runInNewContext(source,{window,document,URL});
  const link=new URL('https://planning.example/app/?app=gantt&projectId=A&qrCompany=co_test');
  return {window,document,identity,state,api:window.CWSProjectQR,link};
}

test('QR display and opening require an active project, live model and current company',()=>{
  const {window,document,identity,state,api,link}=fixture();
  assert.equal(api.canShow(),true);
  assert.equal(api.accepts(link),true);
  for (const [object,field,value] of [
    [window,'CWSDemo',{}],[document.body.dataset,'companyBlocked','true'],
    [identity,'companyId','co_other'],[identity,'supportSession',{}],
    [window.CWS.storageStatus,'stateSource','local-fallback'],
    [state.projects.byId.A,'deletedAt','2026-12-01'],[state.projects,'order',[]],
    [window.CWSCompany,'moduleAllowed',()=>false],[window.CWS,'hasPermission',()=>false],
  ]) {
    const before=object[field]; object[field]=value;
    assert.equal(api.accepts(link),false,field);
    object[field]=before;
  }
  assert.equal(api.accepts(new URL(link+'&sharedCompany=co_test')),false);
  assert.equal(api.accepts(new URL(link+'&qrCompany=co_test')),false);
});

test('project-only users need an active matching grant even if they can open Gantt',()=>{
  const {window,api,link}=fixture();
  window.CWSCompany.planningOnly=()=>true;
  window.CWS_ProjectAccess.canManage=()=>false;
  assert.equal(api.accepts(link),false);
  window.CWS_ProjectAccess.grantFor=id=>id==='A'?{role:'viewer'}:null;
  assert.equal(api.accepts(link),true);
  assert.equal(api.canShow(),false);
});

test('local QR encoder handles percent-encoded URLs in byte mode and bounds input',()=>{
  for (const id of ['P-A','stál 12 / +?', 'a'.repeat(140)]) {
    const url=new URL('https://planning.example/app/?app=gantt&qrCompany=co_test');
    url.searchParams.set('projectId',id);
    const matrix=encodeProjectUrl(url.href);
    assert.ok(matrix.length>=21 && (matrix.length-17)%4===0);
    assert.ok(matrix.every(row=>row.length===matrix.length&&row.every(cell=>typeof cell==='boolean')));
  }
  assert.throws(()=>encodeProjectUrl('x'.repeat(2049)));
});
