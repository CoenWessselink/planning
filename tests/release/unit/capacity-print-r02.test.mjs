import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let live;
const context=vm.createContext({window:{CWS:{getState:()=>live,getCurrentUser:()=>({name:'Testgebruiker'})},location:{origin:'https://planning.example.test'},addEventListener(){}},document:{querySelector(){return null;}},console,Date,Map,Set,Math,URL,structuredClone});
for(const file of ['capacity-r02-model.js','capacity_print_tasche_a3_v161_core.js'])vm.runInContext(fs.readFileSync(new URL('../../../js/core/'+file,import.meta.url),'utf8'),context);
const M=context.window.CWS_CapacityModel,P=context.window.CWS_CapacityPrintTascheA3,plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){return live={settings:{tables:{departments:[{id:'D1',name:'Steel'},{id:'D2',name:'Site'}],employees:[{id:'E1',dept:'D1',active:true,ma:8,di:8,wo:8,do:8,vr:8},{id:'E2',dept:'D2',active:true,ma:4,di:4,wo:4,do:4,vr:4}]}},projects:{order:['P'],byId:{P:{id:'P',name:'Hal',nr:'101',status:'Ingepland',deptHours:{Steel:5}}},deptHours:[{projectId:'P',deptId:'D1',hours:5}]},resources:{order:[],byId:{}},gantt:{sourcesByDay:{'2026-12-01':{Steel:[{projectId:'P',taskId:'T',hours:5},{projectId:'missing-project',taskId:'old-task',hours:3}]},'2026-12-02':{Steel:[{projectId:'',hours:2},{projectId:'',hours:2}]}},hoursByDay:{'2026-12-01':{Steel:8},'2026-12-02':{Steel:4},'2026-12-03':{Steel:7}}},planningAssignments:[]};}

test('A3 shows orphan and historical daily demand explicitly, including anonymous sources',()=>{
  const st=fixture(),before=JSON.stringify(st),print=P.buildPrintModel({today:'2026-12-01'}),screen=M.build(st,{mode:'week',anchor:'2026-11-09',weeks:29,status:'Alle'});
  assert.equal(screen.plannedTotal,19);assert.equal(print.grandTotals.plannedTotal,screen.projectTotals.needed);
  assert.equal(print.grandTotals.availableTotal,5);assert.equal(print.grandTotals.overTekortTotal,-14);
  const steel=print.selectedDepartments.find(d=>d.name==='Steel'),unlinked=steel.projects.find(p=>p.unlinked);
  assert.equal(unlinked.name,'Ongekoppelde bronregels');assert.equal(unlinked.plannedTotal,14);assert.equal(steel.projects.find(p=>p.id==='P').plannedTotal,5);
  assert.equal(unlinked.availableTotal,0);assert.equal(JSON.stringify(st),before);
  const html=P.renderHtml(print);assert.match(html,/Ongekoppelde bronregels/);assert.match(html,/Geen gekoppeld projectbudget/);
});

test('A3 includes staffing-only capacity in the period summary while excluding it from project budgets',()=>{
  const st=fixture(),print=P.buildPrintModel({today:'2026-12-01'}),screen=M.build(st,{mode:'week',anchor:'2026-11-09',weeks:29,status:'Alle'});
  const site=print.selectedDepartments.find(d=>d.name==='Site');assert.ok(site);assert.equal(site.periodTotals.availableTotal,580);assert.equal(site.totals.availableTotal,0);assert.equal(site.projects.length,0);
  assert.equal(screen.availableTotal,1740,'staffing remains available to explicitly labelled staffing reports');
  assert.equal(screen.departmentTotals.find(d=>d.id==='D2').available,580);
  assert.equal(print.periodTotals.availableTotal,1740);assert.equal(print.grandTotals.availableTotal,screen.projectTotals.available);assert.equal(print.grandTotals.availableTotal,5);
  const only=P.buildPrintModel({today:'2026-12-01',selectedDept:'D2'});assert.deepEqual(plain(only.selectedDepartments.map(d=>d.name)),['Site']);assert.equal(only.grandTotals.availableTotal,0);assert.equal(only.grandTotals.plannedTotal,0);assert.equal(only.selectedDepartments[0].projects.length,0);
  assert.match(P.renderHtml(only),/data-summary-department="SITE"/);assert.match(P.renderHtml(only),/Beschikbaar<br>project<wbr>budget/);
});
