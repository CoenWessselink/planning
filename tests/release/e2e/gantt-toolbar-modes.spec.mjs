import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test, expect} from '@playwright/test';
import {setupWork} from '../helpers/mobile-work.mjs';

const api='/api/preferences?screen=gantt-appearance';
function seed(st) {
  const rows=[
    {id:'PH',name:'Montage',type:'summary',level:0,department:'EN'},
    {id:'A',name:'Dakliggers',type:'task',level:1,parent:'PH',department:'EN',hoursMode:'manual',manualHours:8,hours:8}
  ];
  const sched={A:{start:'2026-12-16',end:'2026-12-16',workdays:1,explicitRange:true}};
  st.ganttV2.byProject={P1:{rows,sched,revisions:[]}};
}
async function open(page,lang='nl') {
  const pref=page.waitForResponse(r=>r.url().includes(api)&&r.request().method()==='GET');
  await page.goto('/index.html?app=gantt&lang='+lang);
  expect((await pref).ok()).toBe(true);
  const frame=page.frameLocator('#appFrame');
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(2);
  return frame;
}
test('Focus reclaims space, keeps the selected task and saves only personal layout',async({page,context,request,baseURL},info)=>{
  await setupWork({page,context,request,baseURL},seed);
  await page.setViewportSize({width:1440,height:950});
  const writes=[];
  page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/state')writes.push(req.url());});
  const f=await open(page), mode=f.locator('#ganttToolbarMode'), more=f.locator('#ganttMoreActions');
  await expect(mode).toHaveValue('standard');
  const height=async()=>f.locator('#ganttToolbar').evaluate(el=>el.offsetHeight);
  const initial=await height();
  await expect(f.locator('.r24-create button')).toHaveText(['Nieuwe fase','Nieuwe taak','Nieuwe mijlpaal']);
  await expect(f.locator('#ganttExecutionSummary')).toBeHidden();
  await expect(f.locator('.r24-create [data-trigger="r02Milestone"]')).toBeEnabled();
  await f.locator('tr[data-id="A"] .r02-row-select').check();
  const saved=page.waitForResponse(r=>r.url().includes(api)&&r.request().method()==='PUT'&&r.request().postDataJSON().settings.boardLayout.toolbarMode==='focus');
  await mode.press('Home');
  await expect(mode).toHaveValue('focus');
  const response=await saved;
  expect(response.ok()).toBe(true);
  const data=response.request().postDataJSON().settings.boardLayout;
  for(const key of ['selected','projectId','expanded'])expect(data).not.toHaveProperty(key);
  await expect(f.locator('#ganttManagement')).toBeHidden();
  await expect(f.locator('#ganttDisplay')).toBeHidden();
  for(const name of ['addTaskBtn','printBtn','deptSel','resourceSel','projectSearch','undoBtn','r02RevisionState'])await expect(f.locator('#'+name)).toBeVisible();
  expect(initial-await height()).toBeGreaterThan(50);
  await page.screenshot({path:info.outputPath('focus.png')});
  await more.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded','true');
  await expect(f.locator('#departmentsBtn')).toBeVisible();
  await f.locator('#depsBtn').click();
  await more.press('Space');
  await expect(more).toHaveAttribute('aria-expanded','false');
  await expect(f.locator('#depsBtn')).toBeVisible();
  await expect(f.locator('#depsBtn')).toHaveAttribute('aria-pressed','true');
  await expect(f.locator('tr[data-id="A"] .r02-row-select')).toBeChecked();
  await more.click();
  const next=await context.newPage();
  const reopened=await open(next);
  await expect(reopened.locator('#ganttToolbarMode')).toHaveValue('focus');
  await expect(reopened.locator('#ganttMoreActions')).toHaveAttribute('aria-expanded','false');
  await expect(reopened.locator('tr[data-id="A"] .r02-row-select')).not.toBeChecked();
  await next.close();
  expect(writes).toEqual([]);
});

test('Advanced shortcuts use the existing commands and do not give viewers editing rights',async({page,context,request,baseURL})=>{
  const {headers}=await setupWork({page,context,request,baseURL},seed);
  const f=await open(page,'en');
  await f.getByLabel('Toolbar',{exact:true}).selectOption({label:'Advanced'});
  const extra=f.locator('.gantt-expert-actions');
  await extra.locator('[data-trigger="r02CollapseAll"]').click();
  await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(1);
  await extra.locator('[data-trigger="r02ExpandAll"]').click();
  await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(2);
  await expect(f.locator('.r24-create [data-trigger="r02Milestone"]')).toBeVisible();
  const email='viewer-'+crypto.randomUUID()+'@example.test';
  const user=await request.put('/api/users',{headers,data:{email,role:'viewer',active:true,displayName:'Lezer'}});
  expect(user.ok(),await user.text()).toBe(true);
  await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':email});
  const selected=await context.request.post('/api/companies',{headers:{Origin:headers.Origin},data:{action:'select',companyId:headers['X-CWS-Company']}});
  expect(selected.ok(),await selected.text()).toBe(true);
  const viewer=await open(page,'en');
  await expect(viewer.locator('#ganttToolbarMode')).toHaveValue('standard');
  await viewer.locator('#ganttToolbarMode').selectOption('expert');
  for(const id of ['r02Milestone','setBaselineBtn','recalcBtn'])await expect(viewer.locator('#ganttToolbar [data-trigger="'+id+'"]')).toBeHidden();
  await expect(viewer.locator('.gantt-expert-actions [data-trigger="r02ExpandAll"]')).toBeVisible();
  await expect(viewer.locator('#printBtn')).toBeEnabled();
});

test('Mobile toolbar in German keeps the filters and full task list accessible',async({page,context,request,baseURL},info)=>{
  await setupWork({page,context,request,baseURL},seed);
  await page.setViewportSize({width:375,height:812});
  const f=await open(page,'de');
  await enableMobileEditing(page);
  await f.locator('[data-mobile-view="list"]').click();await expect(f.locator('#mobileGanttList')).toBeVisible();
  await f.locator('#mobileGanttMore').click();
  const mode=f.getByLabel('Werkzeugleiste',{exact:true});
  await mode.selectOption({label:'Kompakt'});
  await expect(f.locator('#ganttMoreActions')).toHaveText(/Weitere Aktionen/);
  await expect(f.locator('#deptSel')).toBeVisible();
  await f.locator('#ganttMoreActions').click();
  await expect(f.locator('#standardTasksBtn')).toBeVisible();
  await mode.selectOption({label:'Erweitert'});
  await expect(f.locator('.gantt-expert-actions')).toBeVisible();
  await expect(f.locator('[data-mobile-zoom="week"]')).toBeVisible();
  await expect(f.locator('#ganttToolbar [data-zoom="week"]')).toBeHidden();
  for(const width of [320,375,430]){
    await page.setViewportSize({width,height:812});
    const bounds=await f.locator('#ganttToolbar').evaluate(el=>({
      overflow:el.scrollWidth-el.clientWidth,
      overlap:el.getBoundingClientRect().bottom-document.querySelector('#mobileGanttList').getBoundingClientRect().top
    }));
    expect(bounds.overflow).toBeLessThanOrEqual(1);
    expect(bounds.overlap).toBeLessThanOrEqual(0);
  }
  await page.screenshot({path:info.outputPath('mobile-de.png')});
  await mode.press('Escape');
  await expect(f.locator('#ganttToolbar')).toBeHidden();
  await expect(f.locator('#mobileGanttMore')).toBeFocused();
  await expect(f.locator('[data-mobile-row="A"]')).toBeVisible();
});

test('R24 • creation, view and status positions and icon coverage in both toolbar modes',async({page,context,request,baseURL},info)=>{
  await setupWork({page,context,request,baseURL},seed);
  await page.setViewportSize({width:1920,height:1080});
  const f=await open(page);
  for(const mode of ['expert','focus']){
    const control=f.locator('[data-toolbar-mode="'+mode+'"]');
    await control.click();
    await expect(control).toHaveAttribute('aria-pressed','true');
    await expect(f.locator('#ganttToolbarMode')).toHaveValue(mode);
    const geometry=await f.locator('#ganttToolbar').evaluate(toolbar=>{
      const rect=selector=>document.querySelector(selector).getBoundingClientRect();
      const missing=[...document.querySelectorAll('#ganttToolbar button,#ganttToolbar summary,#pa-project-toolbar button')]
        .filter(b=>b.offsetWidth&&b.offsetHeight&&/[a-z]{2}/i.test(b.textContent)&&!b.dataset.cwsIcon&&!b.querySelector('svg,img'))
        .map(b=>b.id||b.textContent.trim());
      return {missing,overflow:toolbar.scrollWidth-toolbar.clientWidth,space:rect('#boardWrap').top-rect('.r24-create').bottom,
        progress:rect('#ganttProgressPanel').top-rect('#boardWrap').bottom,delta:rect('.r24-views').top-rect('.r24-create').top};
    });
    await page.screenshot({path:info.outputPath(mode+'-r24.png')});
    expect(geometry.missing).toEqual([]);
    expect(geometry.overflow).toBeLessThanOrEqual(1);
    expect(geometry.space).toBeLessThan(20);
    expect(geometry.progress).toBeGreaterThanOrEqual(-1);
    if(mode==='expert')expect(Math.abs(geometry.delta)).toBeLessThan(5);
  }
  await f.locator('.r24-create [data-trigger="r02Milestone"]').click();
  await expect(f.locator('#tableRows tr[data-id]')).toHaveCount(3);
});
