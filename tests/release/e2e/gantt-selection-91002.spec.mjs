import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import { internalCompanyStorage } from '../helpers/internal-company.mjs';

test.use({storageState: internalCompanyStorage});

const PROJECT='DRAG-PERF';
const iso=(offset)=>new Date(Date.UTC(2026,11,1+offset)).toISOString().slice(0,10);
function fixture(count){
  const st=JSON.parse(DEFAULT_STATE_JSON);st.settings.tables.departments=[{id:'D',name:'Engineering',active:true}];st.departments={order:['D'],byId:{D:{id:'D',name:'Engineering',active:true}}};st.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:true,7:true},overrides:{}};
  st.projects={order:[PROJECT],byId:{[PROJECT]:{id:PROJECT,nr:PROJECT,name:count+' taken met afhankelijkheden',status:'Ingepland',start:'01-12-2026',needHours:count*2,deptHours:{D:count*2}}},deptHours:[{id:'HD',projectId:PROJECT,deptId:'D',hours:count*2}]};
  const rows=Array.from({length:count},(_,i)=>({id:'T'+i,type:'task',name:'Werkpakket '+(i+1),department:'D',level:0,duration:2,hoursMode:'manual',manualHours:2,hours:2,colorKey:'c1',predecessor:i?'T'+(i-1)+'FS':''})),sched=Object.fromEntries(rows.map((row,i)=>[row.id,{start:iso(i%15),end:iso(i%15+1),workdays:2,explicitRange:true}]));
  st.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[]}};st.ui.lastApp='gantt';st.ganttV2.ui={projectId:PROJECT};return st;
}
async function seed(request,baseURL,state){const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},before=await request.get('/api/state?payload=raw-state',{headers}),version=Number(before.headers()['x-cws-version']);const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);}
async function open(page,count){await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.frameLocator('#appFrame').locator('#tableRows tr[data-id]')).toHaveCount(count);const frame=page.frames().find(frame=>frame.url().includes('laag4_gantt.html'));await frame.locator('#depsBtn').click();await frame.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});return frame;}

test.use({viewport:{width:1440,height:1000}});
test('selection rectangle shifts two linked tasks as one undoable operation',async({page,request,baseURL})=>{
  const st=fixture(3);
  const model=st.ganttV2.byProject[PROJECT];
  model.sched.T1={start:iso(2),end:iso(3),workdays:2,explicitRange:true};
  model.rows[2].predecessor='';
  model.sched.T2={start:iso(9),end:iso(10),workdays:2,explicitRange:true};
  await seed(request,baseURL,st);
  const f=await open(page,3);
  const bar=id=>f.locator('.bar[data-id="'+id+'"]');
  const box=await bar('T0').boundingBox(),second=await bar('T1').boundingBox();
  const day=Number(await f.locator('#timeline').getAttribute('data-day-width'));
  const drag=async(x,y,x2,y2)=>{
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x2,y2,{steps:10});await page.mouse.up();
  };
  await drag(second.x+second.width+day,box.y+box.height/2,box.x+5,second.y+second.height/2);
  await expect.poll(()=>f.evaluate(()=>CWS_GanttFrameAPI.getUi().selectedRows.sort())).toEqual(['T0','T1']);
  const dates=()=>f.evaluate(()=>Object.values(CWS.getState().ganttV2.byProject['DRAG-PERF'].sched).map(x=>x.start));
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await drag(x,y,x+day,y);
  await f.locator('[data-apply=full]').click();
  await expect.poll(dates).toEqual([iso(1),iso(3),iso(9)]);
  const rows=await f.evaluate(()=>CWS.getState().ganttV2.byProject['DRAG-PERF'].rows);
  expect(rows[1].predecessor).toBe('T0FS');
  expect(rows.slice(0,2).map(row=>[row.duration,row.manualHours])).toEqual([[2,2],[2,2]]);
  await f.locator('#undoBtn').click();
  await expect.poll(dates).toEqual([iso(0),iso(2),iso(9)]);
  await f.locator('#redoBtn').click();
  await expect.poll(dates).toEqual([iso(1),iso(3),iso(9)]);
});
