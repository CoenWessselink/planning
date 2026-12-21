import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const DAY=86400000;
// The long fixture starts its two-week margin on a month end and its year
// includes leap day. Calendar-year zoom must cover 365 or 366 days as needed.
const PLANS={
  short:{start:'2026-12-01',end:'2026-12-07',rangeStart:'2026-11-17',rangeEnd:'2026-12-21',targets:{day:28,week:112,month:365}},
  long:{start:'2027-09-14',end:'2029-12-10',rangeStart:'2027-08-31',rangeEnd:'2029-12-24',targets:{day:28,week:112,month:366}}
};
const headers=baseURL=>({'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin});

async function seed(request,baseURL){
  const hs=headers(baseURL),response=await request.get('/api/state?payload=raw-state',{headers:hs});expect(response.ok()).toBe(true);
  const version=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'PR',name:'Productie',active:true}];
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects={order:Object.keys(PLANS),byId:{},deptHours:[]};state.ganttV2.byProject={};state.ui.selectedProjectId='short';
  for(const [id,plan] of Object.entries(PLANS)){
    state.projects.byId[id]={id,nr:'OVERZICHT-'+id,name:id==='short'?'Korte planning':'Planning over meerdere jaren',status:'Ingepland',start:plan.start};
    const row=(id,name,predecessor='')=>({id,name,predecessor,type:'task',parent:'PH',level:1,department:'PR',hoursMode:'manual',manualHours:16,hours:16});
    const rows=[{id:'PH',name:'Productiefase',type:'summary',level:0,department:'PR'},row('A','Voorbereiding'),row('B','Uitwerking','AFS')];
    const sched=id==='short'?{A:{start:'2026-12-01',end:'2026-12-02',workdays:2},B:{start:'2026-12-03',end:'2026-12-07',workdays:3}}:{A:{start:'2027-09-14',end:'2027-09-15',workdays:2},B:{start:'2027-09-16',end:'2027-09-20',workdays:3}};
    if(id==='long'){rows.push(row('L','Latere oplevering'));sched.L={start:'2029-11-29',end:plan.end,workdays:8};}
    Object.values(sched).forEach(item=>{item.explicitRange=true;});
    state.ganttV2.byProject[id]={rows,sched,revisions:[]};
  }
  const saved=await request.put('/api/state',{headers:{...hs,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(()=>{if(window===window.top)localStorage.setItem('cws.gantt.r02.preferences',JSON.stringify({view:'both',zoom:'day',panelWidth:520,showDeps:true}));});
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  const frame=await(await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(3);await frame.evaluate(()=>document.fonts.ready);return frame;
}
async function geometry(frame){
  return frame.evaluate(()=>{
    const wrap=document.querySelector('#boardWrap'),bounds=wrap.getBoundingClientRect(),timeline=document.querySelector('#timeline'),top=timeline.getBoundingClientRect(),bottom=document.querySelector('#timelineBottom');
    const pane=document.querySelector('.table-pane').getBoundingClientRect(),splitter=document.querySelector('#ganttSplitter').getBoundingClientRect();
    const viewportLeft=bounds.left+wrap.clientLeft,viewportRight=viewportLeft+wrap.clientWidth;
    const left=Math.max(viewportLeft,pane.width?pane.right:viewportLeft,splitter.width?splitter.right:viewportLeft,top.left),right=Math.min(viewportRight,top.right);
    // Measure the actual grid against its ISO dates. A declared target or a
    // data-day-width value alone would not detect a clipped/covered chart.
    const lines=[...document.querySelectorAll('.gantt-grid .day-grid-line')],first=lines[0],last=lines.at(-1),firstDate=Date.parse(first.dataset.iso+'T00:00:00Z');
    const days=(Date.parse(last.dataset.iso+'T00:00:00Z')-firstDate)/86400000,firstX=first.getBoundingClientRect().left,dayWidth=(last.getBoundingClientRect().left-firstX)/days;
    const labels=[...timeline.querySelectorAll('.tl-row')].flatMap((row,rowIndex)=>[...row.children].map(cell=>{
      const box=cell.getBoundingClientRect(),text=cell.textContent.trim(),range=document.createRange();range.selectNodeContents(cell);const textBox=range.getBoundingClientRect();
      return{row:rowIndex,day:cell.classList.contains('day'),span:Number(cell.style.gridColumn.match(/span\s+(\d+)/)?.[1]||1),text,title:cell.title,left:box.left,right:box.right,textLeft:textBox.left,textRight:textBox.right,visible:box.right>left+1&&box.left<right-1,whole:box.left>=left-.5&&box.right<=right+.5};
    }));
    const bars=[...document.querySelectorAll('#lanes .bar.bar-continuous-task')].map(bar=>{
      const box=bar.getBoundingClientRect(),at=iso=>(Date.parse(iso+'T00:00:00Z')-firstDate)/86400000;
      return{id:bar.dataset.id,left:box.left-firstX,right:box.right-firstX,expectedLeft:at(bar.dataset.start)*dayWidth,expectedRight:(at(bar.dataset.end)+1)*dayWidth};
    });
    return{left,right,dayWidth,visibleDays:(right-left)/dayWidth,leftDate:firstDate+(left-firstX)/dayWidth*86400000,rangeStart:timeline.dataset.rangeStart,rangeEnd:timeline.dataset.rangeEnd,identical:timeline.innerHTML===bottom.innerHTML,labels,bars,paneWidth:pane.width,scrollLeft:wrap.scrollLeft,scrollWidth:wrap.scrollWidth,clientWidth:wrap.clientWidth};
  });
}
async function expectOverview(frame,plan,zoom,anchor){
  await expect.poll(async()=>Math.abs((await geometry(frame)).visibleDays-plan.targets[zoom]),{message:`${zoom}: the uncovered chart must display ${plan.targets[zoom]} calendar days`}).toBeLessThan(1.1);
  const actual=await geometry(frame);expect(actual.right-actual.left).toBeGreaterThan(100);expect(actual.identical).toBe(true);
  expect(actual.rangeStart).toBe(plan.rangeStart);expect(Date.parse(actual.rangeEnd)).toBeGreaterThanOrEqual(Date.parse(plan.rangeEnd));
  for(const bar of actual.bars){expect(Math.abs(bar.left-bar.expectedLeft),`${bar.id}: bar starts at its calendar date`).toBeLessThan(1);expect(Math.abs(bar.right-bar.expectedRight),`${bar.id}: bar ends at its calendar date`).toBeLessThan(1);}
  if(anchor!==undefined)expect(Math.abs(actual.leftDate-anchor)/DAY,'Zoom or layout must keep the left visible date').toBeLessThan(1.1);
  return actual;
}
const businessState=page=>page.evaluate(()=>JSON.stringify({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2}));
function observe(page){
  const errors=[],writes=[],preferences=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{
    const url=new URL(request.url()), method=request.method();
    if(['GET','HEAD','OPTIONS'].includes(method)||!url.pathname.startsWith('/api/'))return;
    if(method==='PUT' && url.pathname==='/api/preferences' && url.search==='?screen=gantt-appearance'){
      preferences.push(request.postDataJSON());return;
    }
    writes.push(method+' '+url.pathname);
  });
  return{errors,writes,preferences};
}
function verifyAppearanceOnly(observed){
  expect(observed.writes).toEqual([]);
  expect(observed.errors).toEqual([]);
  expect(observed.preferences.length).toBeGreaterThan(0);
  for(const payload of observed.preferences){
    expect(Object.keys(payload).sort()).toEqual(['settings','version']);
    expect(Number.isSafeInteger(payload.version)).toBe(true);
    expect(Object.keys(payload.settings)).toEqual(['boardLayout']);
    const layout=payload.settings.boardLayout;
    expect(['day','week','month']).toContain(layout.zoom);
    expect(['focus','standard','expert']).toContain(layout.toolbarMode);
    expect(Object.keys(layout).filter(k=>!['zoom','view','toolbarMode','showDeps','showCritical','showBaseline','panelWidth','columns','order','labels'].includes(k))).toEqual([]);
  }
}
async function moveSplitter(page,frame,delta){
  const before=await frame.locator('.table-pane').boundingBox(),handle=await frame.locator('#ganttSplitter').boundingBox();
  await page.mouse.move(handle.x+handle.width/2,handle.y+30);await page.mouse.down();await page.mouse.move(handle.x+handle.width/2+delta,handle.y+30,{steps:8});await page.mouse.up();
  await expect.poll(async()=>Math.abs((await frame.locator('.table-pane').boundingBox()).width-before.width-delta)).toBeLessThan(1);
}

test.describe('Gantt overview scales',()=>{
  test.use({viewport:{width:1440,height:960}});
  test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

  // Keep the full scale/layout matrix, but give each independent scenario its
  // own normal test budget instead of accumulating all 54 checks in one case.
  for(const [id,plan] of Object.entries(PLANS)){
    test(`${id} plan shows 28 days, 16 weeks and one calendar year through chart/table, resize and splitter changes without modifying planning`,async({page},testInfo)=>{
      // The long journey includes 18 geometry checks, six drags and screenshots.
      // Its total budget is separate from individual action and speed limits.
      if(id==='long')test.setTimeout(120_000);
      // The former combined case reached the long plan at the wide viewport.
      if(id==='long')await page.setViewportSize({width:1920,height:1080});
      const frame=await open(page),before=await businessState(page),observed=observe(page),measurements=[];
      await frame.locator('#projectSel').selectOption(id);await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(id==='short'?3:4);
      if(id==='long'){
        await frame.locator('[data-view="both"]').click();
        await frame.locator('[data-zoom="month"]').click();
      }
      await frame.locator('#boardWrap').evaluate(wrap=>{wrap.scrollLeft=0;});
      for(const zoom of ['day','week','month']){
        await frame.locator(`[data-zoom="${zoom}"]`).click();await expect(frame.locator(`[data-zoom="${zoom}"]`)).toHaveClass(/active/);
        const anchor=Date.parse(plan.rangeStart+'T00:00:00Z');
        for(const view of ['diagram','both']){
          await frame.locator(`[data-view="${view}"]`).click();measurements.push({id,zoom,view,...await expectOverview(frame,plan,zoom,anchor)});
        }
        await page.setViewportSize({width:1280,height:900});await expectOverview(frame,plan,zoom,anchor);
        await moveSplitter(page,frame,160);await expectOverview(frame,plan,zoom,anchor);
        await page.setViewportSize({width:1920,height:1080});await expectOverview(frame,plan,zoom,anchor);
        await moveSplitter(page,frame,-160);await expectOverview(frame,plan,zoom,anchor);
        // Extending an on-screen overview must not extend the print plan.
        const printRange=await frame.evaluate(()=>CWS_GANTT_PRINT_SOURCE.getBwsPrintModel().range);
        expect(printRange.start).toBe(plan.rangeStart);expect(printRange.end).toBe(plan.rangeEnd);
        if(id==='short'||zoom==='month')await testInfo.attach(`gantt-overview-${id}-${zoom}`,{body:await page.screenshot(),contentType:'image/png'});
      }
      await expect.poll(()=>businessState(page)).toBe(before);verifyAppearanceOnly(observed);
      await testInfo.attach(`gantt-overview-${id}-geometry.json`,{body:JSON.stringify(measurements,null,2),contentType:'application/json'});
    });
  }

  test('a middle-date anchor survives all three scales, chart/table, resize and splitter changes without modifying planning',async({page},testInfo)=>{
    // Same long plan and resize matrix, measured from a different anchor.
    test.setTimeout(120_000);
    await page.setViewportSize({width:1920,height:1080});
    const frame=await open(page),before=await businessState(page),observed=observe(page),measurements=[];
    await frame.locator('#projectSel').selectOption('long');await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(4);
    await frame.locator('[data-view="both"]').click();
    await frame.locator('[data-zoom="month"]').click();await expect(frame.locator('[data-zoom="month"]')).toHaveClass(/active/);
    // Keep a full year available after this middle date, so preserving the
    // anchor is possible without clamping against the final planning date.
    await frame.locator('#boardWrap').evaluate(wrap=>{
      const line=document.querySelector('.day-grid-line[data-iso="2028-03-01"]'),pane=document.querySelector('#ganttSplitter');
      wrap.scrollLeft+=line.getBoundingClientRect().left-pane.getBoundingClientRect().right;
    });
    const anchor=(await geometry(frame)).leftDate;expect(Math.abs(anchor-Date.parse('2028-03-01T00:00:00Z'))/DAY).toBeLessThan(1);
    for(const zoom of ['day','week','month']){
      await frame.locator(`[data-zoom="${zoom}"]`).click();measurements.push({zoom,...await expectOverview(frame,PLANS.long,zoom,anchor)});
      await frame.locator('[data-view="diagram"]').click();await expectOverview(frame,PLANS.long,zoom,anchor);
      await page.setViewportSize({width:1280,height:900});await expectOverview(frame,PLANS.long,zoom,anchor);
      await frame.locator('[data-view="both"]').click();await expectOverview(frame,PLANS.long,zoom,anchor);
      await moveSplitter(page,frame,100);await expectOverview(frame,PLANS.long,zoom,anchor);
      await moveSplitter(page,frame,-100);await page.setViewportSize({width:1920,height:1080});await expectOverview(frame,PLANS.long,zoom,anchor);
    }
    await expect.poll(()=>businessState(page)).toBe(before);verifyAppearanceOnly(observed);
    await testInfo.attach('gantt-overview-anchor-geometry.json',{body:JSON.stringify(measurements,null,2),contentType:'application/json'});
  });
});

test.describe('Gantt mobile overview',()=>{
  test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  test('all three scales retain readable compact calendar labels and the original dates on a phone',async({page,request,baseURL},testInfo)=>{
    await seed(request,baseURL);const frame=await open(page),before=await businessState(page),observed=observe(page);
    await enableMobileEditing(page);
    await frame.locator('[data-mobile-view="timeline"]').tap();
    for(const zoom of ['day','week','month']){
      await frame.locator(`[data-mobile-zoom="${zoom}"]`).tap();
      const actual=await expectOverview(frame,{...PLANS.short,targets:{day:1,week:7,month:28}},zoom),monthLabels=actual.labels.filter(label=>label.row===0&&label.visible&&label.text);
      expect(monthLabels.length).toBeGreaterThanOrEqual(1);
      for(const label of monthLabels){
        // A narrow yearly overview may use month numbers, but its tooltip
        // still identifies the complete month and year.
        expect(label.title).toMatch(/^\p{L}{3,}\s+\d{4}$/u);
        if(/^\d+$/.test(label.text)){expect(Number(label.text)).toBeGreaterThanOrEqual(1);expect(Number(label.text)).toBeLessThanOrEqual(12);}
      }
      const readable=actual.labels.filter(label=>label.whole&&label.text);expect(readable.length).toBeGreaterThan(0);
      for(const label of readable){
        expect(label.title).toBeTruthy();expect(label.textLeft).toBeGreaterThanOrEqual(label.left-.5);expect(label.textRight).toBeLessThanOrEqual(label.right+.5);
        if(label.day&&label.span>1||label.row===1&&label.span>7){expect(label.textLeft-label.left,'A grouped tick labels the first date/week at its start').toBeLessThan(4);expect(label.title).toContain(' – ');}
      }
      expect(await frame.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      await testInfo.attach(`gantt-overview-mobile-${zoom}`,{body:await page.screenshot(),contentType:'image/png'});
    }
    expect(await businessState(page)).toBe(before);verifyAppearanceOnly(observed);
  });
});
