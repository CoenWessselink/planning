import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const read=f=>readFileSync(new URL('../../../'+f,import.meta.url),'utf8');
const projects=JSON.parse(read('scripts/growth/r15/projects.json'));
const app=createContext({TextEncoder,Blob,document:{getElementById:()=>null},CWSBuildProjects:projects});
app.window=app;
for(const file of ['js/core/gantt-r02-engine.js','js/core/smart-import-layout.js','js/core/smart-import-derived.js','js/core/smart-import-model.js','scripts/growth/r15/model.js','scripts/growth/r15/workbook.js','js/core/smart-import.js']){
  runInContext(read(file),app,{filename:file});
}
const {CWSBuild15:C,CWSSmartImportModel:M,CWSSmartImport:S,CWS_GanttR02:G}=app;
const monday='2027-01-04';
const blank=()=>({projects:{byId:{},order:[]},settings:{calendar:{}},ganttV2:{byProject:{}}});
function review(sheet,confirm=true,state=blank()){
  const offer=S.constructionProposal(sheet);
  assert.ok(offer);
  const a=M.recognize(sheet,{headerRow:1});
  const options={target:'hierarchy',mode:'add',mapping:offer.mapping,hoursMeaning:'total',hierarchyConfirmed:confirm};
  const {records}=M.records(sheet,a,options);
  records.forEach(row=>{row.target='hierarchy';row.key=offer.sourceKey+'-'+row.key;});
  return M.buildPlan(state,records,options);
}
for(const [i,lang] of ['nl','en','de'].entries()){
  test(lang+' · construction templates and website exports preserve dates, hours and predecessor links',()=>{
    assert.equal(projects.length,10);
    for(const p of projects){
      const book=S.constructionBook(p,monday,lang),sheet=book.sheets[0];
      const localized={...p,project:p.project[i],tasks:p.tasks.map(t=>({...t,name:t.name[i]})),crews:p.crews.map(c=>({...c,name:c.name[i]}))};
      const source=C.init(localized,monday);
      assert.equal(JSON.stringify(sheet.rows.map(r=>r.values)),JSON.stringify(C.sheet(source,lang)));
      const state=blank(),plan=review(sheet,true,state);
      assert.ok(plan.ok,JSON.stringify(plan.errors.slice(0,2)));
      assert.equal(plan.counts.add,p.tasks.length+1);
      assert.equal(plan.counts.update,0);
      assert.deepEqual(state,blank());
      const result=M.apply(state,plan);
      assert.equal(result.projects.order.length,1);
      const model=Object.values(result.ganttV2.byProject)[0];
      assert.equal(model.rows.length,p.tasks.length);
      for(const [j,t] of source.tasks.entries()){
        const row=model.rows[j],sched=model.sched[row.id];
        assert.equal(row.name,t.name);
        assert.equal(row.hours,C.sum(t.alloc));
        assert.equal(sched.start,C.date(monday,(t.first-1)*7));
        assert.equal(sched.end,C.date(monday,(t.last-1)*7+4));
        assert.equal(row.predecessor||'',t.after.map(n=>model.rows[n-1].id+'FS').join(';'));
        assert.equal(G.parse(row.predecessor||'').map(link=>link.id).join(','),t.after.map(n=>model.rows[n-1].id).join(','));
        assert.equal(row.customFields[M.hash(C.headers[i][5])],source.crews[t.crew].name);
        assert.equal(row.customFields[M.hash(C.headers[i][10])],source.crews[t.crew].available);
      }
    }
  });
}
test('Review is mandatory and unknown workbook formats have no automatic mapping',()=>{
  const project=projects[0];
  assert.throws(()=>S.constructionBook(project,'2027-01-05','nl'),/maandag/);
  const sheet=S.constructionBook(project,monday,'nl').sheets[0];
  const pending=review(sheet,false);
  assert.ok(!pending.ok&&pending.errors.some(e=>e.code==='HIERARCHY_CONFIRM_REQUIRED'));
  const ready=review(sheet);
  assert.ok(ready.ok);
  const existing=M.apply(blank(),ready);
  const repeated=review(sheet,true,existing);
  assert.equal(repeated.counts.update,0);
  assert.equal(repeated.counts.add,0);
  sheet.rows.slice(1).forEach(r=>{r.values[1]='CWS-LOCAL-20270104';});
  assert.ok(review(sheet).ok);
  sheet.rows[0].values[5]='Employee';
  assert.equal(S.constructionProposal(sheet),null);
});

test('Empty W1 survives a website round-trip and app review, including custom CWS-LOCAL files',()=>{
  const imported=C.readRows([
    ['Task','Crew','Start date','End date','Hours','Predecessors','Task ID'],
    ['Screw piles','A',monday,'2027-01-15',22,'','P'],
    ['Beams','B','2027-01-18','2027-01-22',17,'P','B']
  ],'Custom');
  assert.equal(imported.id,'local');
  const moved=C.edit(imported,0,{first:2});
  moved.tasks[0].alloc=[7,15];
  for(const id of ['local','housing'])for(const lang of ['nl','en','de']){
    const rows=C.sheet({...moved,id},lang);
    const reloaded=C.readRows(rows,'Test');
    assert.equal(reloaded.start,monday);
    assert.equal(reloaded.tasks[0].first,2);
    assert.equal(reloaded.tasks[1].first,4);
    assert.equal(reloaded.tasks[0].alloc.join(','),'7,15');
    assert.equal(reloaded.tasks[1].after.join(','),'1');
    const sheet={name:'CWS Planning',rows:rows.map((values,i)=>({rowNo:i+1,values}))};
    const plan=review(sheet);
    assert.ok(plan.ok,JSON.stringify(plan.errors.slice(0,2)));
    const result=M.apply(blank(),plan),model=Object.values(result.ganttV2.byProject)[0];
    const [a,b]=model.rows;
    assert.equal(model.sched[a.id].start,'2027-01-11');
    assert.equal(model.sched[b.id].start,'2027-01-25');
    assert.equal(b.predecessor,a.id+'FS');
    assert.equal(a.customFields[M.hash('W2')],7);
    assert.equal(a.customFields[M.hash('W3')],15);
    assert.equal(a.hours,22);
    rows[2][1]='CWS-LOCAL-20270105';
    assert.equal(S.constructionProposal(sheet),null);
    rows.slice(1).forEach(row=>{row[1]='CWS-LOCAL-20270105';});
    assert.equal(S.constructionProposal(sheet),null);
    rows.slice(1).forEach(row=>{row[1]='CWS-LOCAL-20270231';});
    assert.equal(S.constructionProposal(sheet),null);
  }
});
