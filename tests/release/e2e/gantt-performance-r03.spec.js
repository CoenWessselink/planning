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
for(const count of [100,300,1000])test(`${count} tasks keep dependency drag incremental and responsive`,async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL,fixture(count));const frame=await open(page,count);await expect(frame.locator('#depSvg .dep-line')).toHaveCount(count-1);
  await frame.evaluate(()=>{
    const source=window.CWS_GanttDependencyRouting;window.__routeSamples=[];window.__svgNode=document.querySelector('#depSvg .dep-line');
    window.CWS_GanttDependencyRouting={route(...args){const start=performance.now(),result=source.route(...args);window.__routeSamples.push({ms:performance.now()-start,edges:args[1].length,nodes:args[0].length});return result;}};
    window.addEventListener('pointerdown',event=>window.__perfPointer={pointerId:event.pointerId,x:event.clientX,y:event.clientY},{once:true});
  });
  const before=await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['DRAG-PERF']));const bar=await frame.locator('.bar[data-id="T5"]').boundingBox();await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);await page.mouse.down();
  const metrics=await frame.evaluate(async()=>{
    const pointer=window.__perfPointer,dayWidth=Number(document.querySelector('#timeline').dataset.dayWidth),frames=[];let previous=0,index=0;
    await new Promise(resolve=>requestAnimationFrame(function tick(timestamp){
      if(previous)frames.push(timestamp-previous);previous=timestamp;
      if(index===61){requestAnimationFrame(resolve);return;}
      const shift=Math.round(Math.sin(index/4)*6);window.dispatchEvent(new PointerEvent('pointermove',{pointerId:pointer.pointerId,clientX:pointer.x+shift*dayWidth,clientY:pointer.y,bubbles:true}));index++;requestAnimationFrame(tick);
    }));
    const percentile=(list,p)=>{const a=[...list].sort((a,b)=>a-b);return a[Math.floor((a.length-1)*p)]||0;},samples=window.__routeSamples;
    return {samples:samples.length,routeMsP50:percentile(samples.map(s=>s.ms),.5),routeMsP95:percentile(samples.map(s=>s.ms),.95),routeMsMax:Math.max(...samples.map(s=>s.ms)),frameMsP50:percentile(frames,.5),frameMsP95:percentile(frames,.95),frameMsMax:Math.max(...frames),maxEdges:Math.max(...samples.map(s=>s.edges)),domReused:window.__svgNode===document.querySelector('#depSvg .dep-line'),totalNodes:samples[0]?.nodes};
  });
  console.log("gantt-profile",count,JSON.stringify(metrics));
  expect(metrics.samples).toBeGreaterThan(15);expect(metrics.maxEdges).toBeLessThan(count/3);expect(metrics.domReused).toBe(true);expect(metrics.routeMsP95).toBeLessThan(50);expect(metrics.frameMsP95).toBeLessThan(60);expect(await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['DRAG-PERF']))).toBe(before);
  await page.keyboard.press('Escape');await page.mouse.up();await testInfo.attach('gantt-drag-'+count+'-measurements.json',{body:JSON.stringify({environment:'isolated local API, Chromium, no CPU/network throttling',tasks:count,dependencies:count-1,...metrics},null,2),contentType:'application/json'});
});

test('moving an unrelated obstacle reroutes crossing dependencies without recreating SVG nodes or saving a preview',async({page,request,baseURL})=>{
  const st=fixture(3),model=st.ganttV2.byProject[PROJECT];model.rows[1].predecessor='';model.rows[2].predecessor='T0FS';model.sched={T0:{start:iso(0),end:iso(1),workdays:2,explicitRange:true},T1:{start:iso(16),end:iso(17),workdays:2,explicitRange:true},T2:{start:iso(6),end:iso(7),workdays:2,explicitRange:true}};
  await seed(request,baseURL,st);const frame=await open(page,3),path=frame.locator('#depSvg .dep-line[data-to="T2"]'),before=await path.getAttribute('d');await frame.evaluate(()=>window.__oldDependencyNode=document.querySelector('#depSvg .dep-line'));
  const handle=await frame.locator('.bar[data-id="T1"] .handle.left').boundingBox(),width=Number(await frame.locator('#timeline').getAttribute('data-day-width'));await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(handle.x+handle.width/2-width*15,handle.y+handle.height/2,{steps:10});await expect.poll(()=>path.getAttribute('d')).not.toBe(before);
  const result=await frame.evaluate(()=>{const grid=document.querySelector('#lanes').getBoundingClientRect(),bar=document.querySelector('.bar[data-id="T1"]').getBoundingClientRect(),box={left:bar.left-grid.left,right:bar.right-grid.left,top:bar.top-grid.top,bottom:bar.bottom-grid.top},route=CWS_GanttFrameAPI.getDependencyRoutes()[0];let crossed=false;for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i];if(a.y===b.y&&a.y>box.top&&a.y<box.bottom&&Math.min(a.x,b.x)<box.right&&Math.max(a.x,b.x)>box.left)crossed=true;if(a.x===b.x&&a.x>box.left&&a.x<box.right&&Math.min(a.y,b.y)<box.bottom&&Math.max(a.y,b.y)>box.top)crossed=true;}return {crossed,reused:window.__oldDependencyNode===document.querySelector('#depSvg .dep-line'),savedStart:CWS.getState().ganttV2.byProject['DRAG-PERF'].sched.T1.start};});
  expect(result).toEqual({crossed:false,reused:true,savedStart:iso(16)});await page.keyboard.press('Escape');await page.mouse.up();
});

test('R21 keeps the header fixed, reuses unchanged cells on zoom and prepares complete print rows on demand',async({page,request,baseURL})=>{
  const count=100;
  await seed(request,baseURL,fixture(count));
  const frame=await open(page,count);
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal'};
  const get=async suffix=>{
    const response=await request.get('/api/chain-planning?projectId='+PROJECT+suffix,{headers});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  expect((await get('&markers=1')).tasks).toEqual([]);
  expect((await get('')).tasks).toHaveLength(count);
  const header=frame.locator('#ganttTable thead'),wrap=frame.locator('#boardWrap');
  const top=(await header.boundingBox()).y;
  await wrap.evaluate(w=>{w.scrollTop=900;});
  await expect.poll(()=>header.evaluate(h=>h.style.getPropertyValue('--cws-gantt-scroll-y'))).toBe('900px');
  expect(Math.abs((await header.boundingBox()).y-top)).toBeLessThan(1);
  expect(await wrap.evaluate(w=>w.style.getPropertyValue('--cws-gantt-scroll-y'))).toBe('');
  await frame.evaluate(()=>{window.firstTask=document.querySelector('#tableRows tr[data-id]');});
  await frame.locator('[data-zoom="day"]').click();
  expect(await frame.evaluate(()=>document.querySelector('#tableRows tr[data-id]')===window.firstTask)).toBe(true);
  await expect(frame.locator('#mobileGanttList > *,#printTaskTable > *')).toHaveCount(0);
  await frame.evaluate(()=>dispatchEvent(new Event('beforeprint')));
  await expect(frame.locator('#printTaskTable tbody tr')).toHaveCount(count);
  await frame.evaluate(()=>dispatchEvent(new Event('afterprint')));
  await expect(frame.locator('#printTaskTable > *')).toHaveCount(0);
});
