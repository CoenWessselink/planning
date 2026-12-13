import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../../../js/core/dayplanning_model.js';

const cockpit=readFileSync(new URL('../../../layers/laag3_projecten.html',import.meta.url),'utf8');
const body=cockpit.slice(cockpit.indexOf('function projectInspections('),cockpit.indexOf('function projectDestinations('));
const qa='https://r05-staging.planning-cop.pages.dev';
const weld='https://app.weldinspectpro.com', preview='https://qa-910-1312.nen-1090-app.pages.dev';
const path='/projecten/10101010-0000-4000-8000-000000000001/lassen/12121212-0000-4000-8000-000000000001/inspectie';
function render(origin,url) {
  const links=[];
  const projectId='P1',job={projectId,title:'Weld',requirements:[{type:'weld-inspection',url}]};
  const state={projects:{byId:{P1:{name:'Example'}}},planningAssignments:[job,{...job,projectId:'P2'}]};
  const document={createElement(tag){const el={append(){},childElementCount:1};if(tag==='a')links.push(el);return el;}};
  runInNewContext(body+';projectInspections("P1")',{location:{origin},document,CWS:{getState:()=>state},CWSL:{t:t=>t},window:{parent:{CWS_DayPlanningModel:globalThis.CWS_DayPlanningModel}},UI:{openModal(){}}});
  return links.map(item=>item.href);
}
test('Project inspection links use the same environment as day planning and never forward search or fragment',()=>{
  assert.deepEqual(render(qa,weld+path+'?lang=nl#x'),[preview+path]);
  assert.deepEqual(render(qa,preview+path),[preview+path]);
  assert.deepEqual(render('https://app.cws-planning.com',weld+path),[weld+path]);
  assert.deepEqual(render('https://app.cws-planning.com',preview+path),[]);
  assert.deepEqual(render(qa,preview+'.invalid'+path),[]);
});
