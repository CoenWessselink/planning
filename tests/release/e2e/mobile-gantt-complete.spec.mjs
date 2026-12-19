import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:390,height:844},hasTouch:true});
const pid='mobile-complete';
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const response=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:[pid],byId:{[pid]:{id:pid,nr:'MOB-01',name:'Montagehal',status:'Ingepland',start:'2026-12-14'}},deptHours:[]};
  const rows=Array.from({length:18},(_,i)=>({id:'T'+i,name:'Werkpakket '+(i+1),type:'task',level:0,department:'Engineering',hoursMode:'manual',manualHours:8,hours:8}));
  const sched=Object.fromEntries(rows.map(row=>[row.id,{start:'2026-12-14',end:'2026-12-18',workdays:5,explicitRange:true}]));
  state.ganttV2.byProject={[pid]:{rows,sched,revisions:[]}};state.ui.selectedProjectId=pid;
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.goto('/index.html?app=gantt');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const frame=await(await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(18);return frame;
}
async function geometry(frame){
  return frame.evaluate(()=>{
    const wrap=document.querySelector('#boardWrap'),pane=document.querySelector('.table-pane'),axis=document.querySelector('#timeline');
    const lines=[...document.querySelectorAll('.gantt-grid .day-grid-line')];
    const dw=(lines[1].getBoundingClientRect().left-lines[0].getBoundingClientRect().left);
    const names=pane.getBoundingClientRect();
    return {days:(wrap.clientWidth-names.width)/dw,left:Date.parse(axis.dataset.rangeStart+'T00:00:00Z')+wrap.scrollLeft/dw*86400000,nameLeft:names.left,top:axis.getBoundingClientRect().top,y:wrap.scrollTop};
  });
}
const business=page=>page.evaluate(()=>JSON.stringify({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2}));

test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
test('phone opens a whole week, retains names and date through zoom/rotation/fullscreen, and saves a distinct task note',async({page},testInfo)=>{
  let frame=await open(page);
  await expect(frame.locator('body')).toHaveAttribute('data-mobile-gantt-view','timeline');
  await expect.poll(async()=>Math.abs((await geometry(frame)).days-7)).toBeLessThan(.4);
  expect((await frame.locator('#boardWrap').boundingBox()).height).toBeGreaterThan(260);
  const before=await business(page),first=await geometry(frame);
  for(const [zoom,days]of [['day',1],['month',28],['week',7]]){
    await frame.locator(`[data-mobile-zoom=${zoom}]`).click();
    await expect.poll(async()=>Math.abs((await geometry(frame)).days-days)).toBeLessThan(.4);
    expect(Math.abs((await geometry(frame)).left-first.left)/86400000).toBeLessThan(1.1);
  }
  await frame.locator('#mobileGanttNext').click();
  const next=await geometry(frame);expect(Math.abs((next.left-first.left)/86400000-7)).toBeLessThan(1.1);
  expect(Math.abs(next.nameLeft-first.nameLeft)).toBeLessThan(1);
  await frame.locator('#boardWrap').evaluate(wrap=>{wrap.scrollTop=180;});
  const scrolled=await geometry(frame);expect(scrolled.y).toBeGreaterThan(0);expect(Math.abs(scrolled.top-next.top)).toBeLessThan(1);
  await page.setViewportSize({width:844,height:390});
  await expect.poll(async()=>Math.abs((await geometry(frame)).days-7)).toBeLessThan(.4);
  expect(await frame.locator('#boardWrap').evaluate(node=>{const r=node.getBoundingClientRect();return Math.min(innerHeight,r.bottom)-Math.max(0,r.top);})).toBeGreaterThan(90);
  expect(Math.abs((await geometry(frame)).left-next.left)/86400000).toBeLessThan(1.1);
  const scales=await frame.locator('.mobile-gantt-segments:not(.mobile-gantt-view) button').evaluateAll(nodes=>nodes.map(node=>{
    const {top,width,height}=node.getBoundingClientRect();return {top,width,height};
  }));
  expect(scales).toHaveLength(4);
  expect(scales.every(scale=>scale.height>=44&&scale.width>=44&&Math.abs(scale.top-scales[0].top)<1)).toBe(true);
  await testInfo.attach('mobile-gantt-landscape',{body:await page.screenshot(),contentType:'image/png'});
  const more=frame.locator('#mobileGanttMore'),summary=frame.locator('#ganttExecutionSummary');
  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded','true');
  await expect(summary.locator('[data-progress-scope=project]')).toHaveAttribute('data-total','18');
  await summary.scrollIntoViewIfNeeded();
  await expect(summary).toBeInViewport({ratio:.95});
  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded','false');
  await expect(summary).toBeHidden();
  await expect(frame.locator('#boardWrap')).toBeInViewport({ratio:.9});
  expect(Math.abs((await geometry(frame)).left-next.left)/86400000).toBeLessThan(1.1);
  await page.locator('#workspaceFullscreen').click();
  await expect(frame.locator('.cws-fullscreen-strip')).toBeVisible();
  await frame.locator('.cws-fullscreen-strip button').click();
  await expect(frame.locator('.cws-fullscreen-strip')).toBeHidden();
  expect(await business(page)).toBe(before);
  await page.setViewportSize({width:390,height:844});
  await frame.locator('#boardWrap').evaluate(wrap=>{wrap.scrollTop=0;});
  await frame.locator('#tableRows tr[data-id=T0] .mobile-gantt-timeline-name').click();
  // The row menu exposes task details; a double tap also opens the editor.
  if(!await frame.locator('#modalBack').evaluate(node=>node.classList.contains('show')))
    await frame.locator('#tableRows tr[data-id=T0] .mobile-gantt-timeline-name').dblclick();
  await expect(frame.locator('#mNotes')).toBeVisible();
  await frame.locator('#mNotes').fill('Levering vooraf controleren.');
  await frame.locator('#modalBack [data-cws-dialog-expand]').click();
  await page.keyboard.press('Escape');
  await expect(frame.locator('#mNotes')).toHaveValue('Levering vooraf controleren.');
  await frame.locator('#modalSave').click();
  expect(await page.evaluate(()=>CWS.persistNow('mobile-complete-proof'))).toBe(true);
  frame=await open(page);
  const model=await frame.evaluate(()=>CWS_GanttFrameAPI.getModel());
  expect(model.rows.find(row=>row.id==='T0').notes).toBe('Levering vooraf controleren.');
  expect(model.rows.find(row=>row.id==='T0').feedback||'').toBe('');
  expect(model.sched).toEqual(JSON.parse(before).gantt.byProject[pid].sched);
  const actions=frame.locator('#pa-project-toolbar [data-pa-open]');
  await expect(actions).toHaveCount(2);
  const selector=await frame.locator('#mobileProjectSel').boundingBox();
  for(const action of await actions.all()){
    const box=await action.boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(selector.y);
    await expect(action).toBeInViewport({ratio:.99});
  }
  await testInfo.attach('mobile-gantt-week',{body:await page.screenshot(),contentType:'image/png'});
});

test('short landscape phone retains the project action, schedule and translated button name',async({page},testInfo)=>{
  const frame=await open(page),before=await business(page);
  await page.setViewportSize({width:667,height:375});
  await expect.poll(async()=>Math.abs((await geometry(frame)).days-7)).toBeLessThan(.4);
  const create=frame.locator('#mobileNewProject');
  await expect(create).toHaveAccessibleName('Nieuw project');
  await expect(create).toBeInViewport({ratio:.99});
  const box=await create.boundingBox();
  expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(44);
  await testInfo.attach('mobile-gantt-short-landscape',{body:await page.screenshot(),contentType:'image/png'});
  await create.tap();
  await expect(frame.locator('#npBackdrop')).toBeVisible();
  await frame.locator('#npCancel').tap();
  await expect(frame.locator('#npBackdrop')).toBeHidden();
  expect(await business(page)).toBe(before);
});

test('translated view labels, zoom controls and import symbol fit narrow phones',async({page})=>{
  for(const lang of ['nl','de','en']){
    await page.goto('/index.html?app=gantt&lang='+lang);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    const chart=page.frameLocator('#appFrame');
    await expect(chart.locator('#tableRows tr[data-id]')).toHaveCount(18);
    await expect.poll(()=>page.locator('#workspaceImport').evaluate(node=>getComputedStyle(node,'::before').maskImage)).toContain('image/svg+xml');
    for(const width of [361,390]){
      await page.setViewportSize({width,height:844});
      await expect.poll(()=>chart.locator('.mobile-gantt-view button,.mobile-gantt-zoom button').evaluateAll(buttons=>{
        const boxes=buttons.map(button=>button.getBoundingClientRect());
        return buttons.length===6 && buttons.every((button,i)=>{
          const r=boxes[i];
          return r.width>0 && r.height>0 && button.scrollWidth<=button.clientWidth+1 &&
            r.left>=0 && r.right<=innerWidth+1 &&
            boxes.every((other,j)=>i===j || other.right<=r.left+1 || other.left>=r.right-1 ||
              other.bottom<=r.top+1 || other.top>=r.bottom-1) &&
            button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        });
      }),{message:lang+' '+width+'px has six distinct undivided controls'}).toBe(true);
    }
  }
});
