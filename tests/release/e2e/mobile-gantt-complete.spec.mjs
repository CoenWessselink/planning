import {visualArea,hitVisible} from '../helpers/visual-viewport.mjs';
import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:390,height:844},hasTouch:true});
const pid='mobile-complete';
async function seed(request,baseURL,grouped=false){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const response=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:[pid],byId:{[pid]:{id:pid,nr:'MOB-01',name:'Montagehal',status:'Ingepland',start:'2026-12-14'}},deptHours:[]};
  const rows=Array.from({length:18},(_,i)=>({id:'T'+i,name:'Werkpakket '+(i+1),type:'task',level:0,department:'Engineering',hoursMode:'manual',manualHours:8,hours:8}));
  if(grouped){
  Object.assign(rows[0],{type:"summary",name:"Werkvoorbereiding"}); for(let i=1;i<=3;i++)Object.assign(rows[i],{level:1,parent:"T0",parentId:"T0"});Object.assign(rows[2],{progress:20,resourceId:"Fictief",status:"In uitvoering",predecessor:"T1"});
  }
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
async function enableEditing(page){
  const root=page.locator('html');
  await expect(root).toHaveAttribute('data-mobile-mode','view');
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(root).toHaveAttribute('data-mobile-mode','edit');
  await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('data-mobile-mode','edit');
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
test('phone can show a whole week, retains names and date through zoom/rotation/fullscreen, and saves a distinct task note',async({page},testInfo)=>{
  let frame=await open(page);
  await expect(frame.locator('#mobileAgenda')).toBeVisible();
  await frame.locator('#agendaSwitch').tap();
  await expect(frame.locator('#boardWrap')).toBeVisible();
  await expect(frame.locator('body')).toHaveAttribute('data-mobile-gantt-view','timeline');
  await expect.poll(async()=>Math.abs((await geometry(frame)).days-7)).toBeLessThan(.4);
  expect((await frame.locator('#boardWrap').boundingBox()).height).toBeGreaterThan(260);
  const before=await business(page),first=await geometry(frame);
  await frame.locator('body').evaluate(()=>window.CWSMobileActions.legend());
  await expect(frame.locator('#ganttViewSheet .gantt-view-key').first()).toContainText('Werkpakket 1');
  await frame.locator('#ganttViewSheet .gantt-sheet-head button').tap();
  await expect(frame.locator('#mobileNewProject')).toBeHidden();
  await frame.locator('#tableRows tr[data-id=T0] .mobile-gantt-timeline-name').tap();
  await expect(frame.locator('#ganttViewTitle')).toHaveText('Werkpakket 1');
  await expect(frame.locator('#ganttViewSheet :is(input,textarea,[contenteditable=true])')).toHaveCount(0);
  await frame.locator('#ganttViewSheet .gantt-sheet-head button').tap();
  expect(await business(page)).toBe(before);
  await enableEditing(page);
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
  await frame.locator('#ganttProgressPanel summary').tap();
  await summary.scrollIntoViewIfNeeded();
  await expect(summary).toBeInViewport({ratio:.95});
  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded','false');
  await expect(summary).toBeHidden();
  await expect(frame.locator('#boardWrap')).toBeInViewport({ratio:.9});
  expect(Math.abs((await geometry(frame)).left-next.left)/86400000).toBeLessThan(1.1);
  await page.locator('#mobileGrip').tap();
  await page.locator('#mobileDock [data-mobile-action=full]').tap();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-full','');
  await page.locator('#mobileGrip').tap();
  await page.locator('#mobileDock [data-mobile-action=full]').tap();
  await expect(page.locator('html')).not.toHaveAttribute('data-mobile-full','');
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
  await enableEditing(page);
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
  await enableEditing(page);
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
    await enableEditing(page);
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

test('phone keyboard in a task dialog keeps the note and actions reachable and cancel discards the draft',async({page})=>{
  const frame=await open(page),before=await business(page);
  await enableEditing(page);
  await frame.locator('#tableRows tr[data-id=T0] .mobile-gantt-timeline-name').tap();
  const note=frame.locator('#mNotes');
  await note.fill('Testnotitie, nog niet opgeslagen');
  await visualArea(page,390,32);
  await hitVisible(note,32,390);
  await hitVisible(frame.locator('#modalClose'),32,390,44);
  await hitVisible(frame.locator('#modalSave'),32,390,44);
  await frame.locator('#modalClose').tap();
  await visualArea(page,null);
  await expect(frame.locator('#modalBack')).toBeHidden();
  await expect(page.locator('#appFrame')).not.toHaveAttribute('data-cws-keyboard-frame','');
  expect(await business(page)).toBe(before);
  await frame.locator('#tableRows tr[data-id=T0] .mobile-gantt-timeline-name').tap();
  await expect(note).toHaveValue('');
  await note.fill('Montage voor 08.00 uur.');
  await visualArea(page,366);
  await hitVisible(note,0,366);
  await frame.locator('#modalSave').tap();
  await visualArea(page,null);
  await expect(frame.locator('#modalBack')).toBeHidden();
  expect(await page.evaluate(()=>CWS.persistNow('keyboard-save'))).toBe(true);
  const reopened=await open(page);
  const saved=await reopened.evaluate(()=>CWS_GanttFrameAPI.getModel());
  expect(saved.rows.find(row=>row.id==='T0').notes).toBe('Montage voor 08.00 uur.');
  expect(saved.sched).toEqual(JSON.parse(before).gantt.byProject[pid].sched);
});

test('project cancellation and paste cancellation with a phone keyboard preserve all business data and native zoom',async({page})=>{
  const frame=await open(page),before=await business(page);
  await enableEditing(page);
  await frame.locator('#mobileNewProject').tap();
  const name=frame.locator('#npName');
  await name.fill('Geen echte klant');
  await visualArea(page,405,0,2);
  await expect(page.locator('#appFrame')).not.toHaveAttribute('data-cws-keyboard-frame','');
  await visualArea(page,320,20);
  await hitVisible(name,20,320);
  await hitVisible(frame.locator('#npCancel'),20,320,44);
  await hitVisible(frame.locator('#npSave'),20,320,44);
  await frame.locator('#npCancel').tap();await visualArea(page,null);
  await expect(frame.locator('#npBackdrop')).toBeHidden();
  await page.locator('[data-mobile-action=currentMode]').tap();
  await page.locator('#mobileSheet [data-mobile-action=import]').tap();
  const importer=page.locator('.cws-smart-import'),paste=importer.locator('[data-si-paste]');
  await paste.fill('Projectnummer\tProjectnaam\n123\tVoorbeeld');
  await visualArea(page,322,24);
  await hitVisible(paste,24,322);
  await hitVisible(importer.locator('footer [data-si-close]'),24,322,44);
  await hitVisible(importer.locator('footer [data-si-next]'),24,322,44);
  await importer.locator('footer [data-si-close]').tap();await visualArea(page,null);
  await expect(importer).toBeHidden();expect(await business(page)).toBe(before);
});

test('touch plus and minus use whole days, keep the same anchor and never change task data',async({page})=>{
  const frame=await open(page),before=await business(page),first=await geometry(frame);
  await enableEditing(page);
  const plus=frame.locator('[data-mobile-step="1"]'),minus=frame.locator('[data-mobile-step="-1"]');
  for(const [button,days]of [[plus,4],[minus,7],[minus,14],[plus,7]]){
    await hitVisible(button,0,844,44);await button.tap();
    await expect.poll(async()=>Math.abs((await geometry(frame)).days-days)).toBeLessThan(.4);
    expect(Math.abs((await geometry(frame)).left-first.left)/86400000).toBeLessThan(1.1);
  }
  await expect(frame.locator('[data-mobile-zoom=week]')).toHaveAttribute('aria-pressed','true');
  await frame.locator('#mobileGanttFit').tap();
  await expect.poll(async()=>Math.abs((await geometry(frame)).days-5)).toBeLessThan(.4);
  await frame.locator('#mobileGanttNormal').tap();
  await expect.poll(async()=>Math.abs((await geometry(frame)).days-7)).toBeLessThan(.4);
  await frame.locator('#mobileGanttToday').tap();
  expect(await business(page)).toBe(before);
});

test('tap details, collapse a phase, choose custom zoom and reload preserves the visible group and dates',async({page,request,baseURL})=>{
  await seed(request,baseURL,true);
  let f=await open(page);
  const original=await business(page);
  await enableEditing(page);
  const row=f.locator('#tableRows tr[data-id=T2] .mobile-gantt-timeline-name');
  await row.tap();
  await expect(f.locator('#modalBack')).toBeVisible();
  for(const [field,value] of Object.entries({mName:'Werkpakket 3',mStart:'2026-12-14',mEnd:'2026-12-18',mHours:'8',mResource:'Fictief',mProg:'20',mStatus:'In uitvoering'}))await expect(f.locator('#'+field)).toHaveValue(value,{timeout:2000});
  await expect(f.locator('#mPredSel option:checked')).toHaveAttribute('value','T1',{timeout:2000});
  await f.locator('#modalClose').tap();
  const collapse=f.locator('[data-collapse=T0]');
  await collapse.tap();
  await expect(collapse).toHaveAttribute('aria-expanded','false');
  await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(15);
  await f.locator('[data-mobile-step="1"]').tap();
  await expect.poll(async()=>Math.abs((await geometry(f)).days-4)).toBeLessThan(.4);
  const anchor=(await geometry(f)).left;
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  f=await(await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(15);
  await expect.poll(async()=>Math.abs((await geometry(f)).days-4)).toBeLessThan(.4);
  await f.locator('#agendaSwitch').tap();
  await f.locator('[data-collapse=T0]').tap();
  await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(18);
  expect(Math.abs((await geometry(f)).left-anchor)/86400000).toBeLessThan(1.1);
  expect(await business(page)).toBe(original);
});

test('R15 agenda keeps the chosen task, day and scale across rotations and fits the entire project',async({page},info)=>{
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
  const f=await open(page),before=await business(page);
  const agenda=f.locator('#mobileAgenda'),board=f.locator('#boardWrap');
  await expect(agenda).toBeVisible();
  await expect(board).toBeHidden();
  await expect(agenda.locator('[data-period=today]')).toHaveAttribute('aria-pressed','true');
  await expect(agenda.locator('[data-agenda-id]')).toHaveCount(18);
  await agenda.locator('[data-period=week]').tap();
  await expect(agenda.locator('.agenda-day strong')).toContainText('14');
  await agenda.locator('[data-period=tomorrow]').tap();
  await expect(agenda.locator('.agenda-day strong')).toContainText('16');
  await info.attach('R15-day',{body:await page.screenshot(),contentType:'image/png'});
  const selected=agenda.locator('[data-agenda-id=T15]');
  await selected.tap();
  await expect(f.locator('#ganttViewTitle')).toHaveText('Werkpakket 16');
  await page.setViewportSize({width:844,height:390});
  await expect(agenda).toBeHidden();
  await expect(board).toBeVisible();
  await f.locator('#ganttViewSheet .gantt-sheet-head button').tap();
  await expect(f.locator('#tableRows tr.agenda-current[data-id=T15]')).toBeInViewport();
  await expect.poll(async()=>Math.abs((await geometry(f)).left-Date.parse('2026-12-16'))/86400000).toBeLessThan(.2);
  await info.attach('R15-landscape',{body:await page.screenshot(),contentType:'image/png'});
  await page.locator('#mobileGrip').tap();
  await page.locator('#mobileDock [data-mobile-action=zoom]').tap();
  await page.locator('#mobileSheet [data-mobile-action=zoomIn]').tap();
  await expect.poll(async()=>Math.abs((await geometry(f)).days-4)).toBeLessThan(.1);
  await page.setViewportSize({width:390,height:844});
  await expect(agenda).toBeVisible();
  await expect(selected).toBeInViewport();
  await expect(agenda.locator('[data-period=tomorrow]')).toHaveAttribute('aria-pressed','true');
  await page.setViewportSize({width:844,height:390});
  await expect(board).toBeVisible();
  await expect.poll(async()=>Math.abs((await geometry(f)).days-4)).toBeLessThan(.2);
  await expect.poll(async()=>Math.abs((await geometry(f)).left-Date.parse('2026-12-16'))/86400000).toBeLessThan(.2);
  await page.setViewportSize({width:390,height:844});
  await expect(agenda).toBeVisible();
  await f.locator('#agendaFit').tap();
  await expect(board).toBeVisible();
  await expect.poll(async()=>Math.abs((await geometry(f)).days-5)).toBeLessThan(.2);
  await expect.poll(async()=>Math.abs((await geometry(f)).left-Date.parse('2026-12-14'))/86400000).toBeLessThan(.2);
  expect(await business(page)).toBe(before);
});

test('R15 narrow portrait agenda handles an empty period and uses the selected language',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'));
  await page.setViewportSize({width:320,height:680});
  for(const [lang,day,show] of [['de','Heute','Gantt anzeigen'],['en','Today','Show Gantt'],['nl','Vandaag','Gantt tonen']]){
    await page.goto('/index.html?app=gantt&lang='+lang);
    const f=page.frameLocator('#appFrame');
    const agenda=f.locator('#mobileAgenda');
    await expect(agenda.locator('[data-period=today]')).toHaveText(day);
    await expect(f.locator('#agendaSwitch')).toHaveAccessibleName(show);
    await expect(agenda.locator('[data-agenda-id]')).toHaveCount(0);
    await expect(agenda.locator('.agenda-empty button')).toBeVisible();
    for(const node of ['#agendaFit','#agendaSwitch','#mobileProjectSel','[data-period=week]']){
      await expect(f.locator(node)).toBeInViewport({ratio:.99});
    }
    await agenda.locator('.agenda-empty button').tap();
    await expect(agenda.locator('[data-agenda-id=T0]')).toBeVisible();
    await f.locator('#agendaSwitch').tap();
    await expect(f.locator('#boardWrap')).toBeVisible();
  }
});
