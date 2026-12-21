import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test,expect} from '@playwright/test';

import fs from 'node:fs/promises';
import path from 'node:path';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT='department-column-layout';
const auth={'X-CWS-Local-User-Email':'local-admin@cws.test'};
const longDepartment='Engineering en werkvoorbereiding: detailberekeningen voor samengestelde staalconstructies en definitieve montageafspraken';
const columns=['actions','rowno','name','resource','department','start','end','duration','color'];
async function seed(request,baseURL){
  const response=await request.get('/api/state?payload=raw-state',{headers:auth});expect(response.ok()).toBe(true);
  const version=Number(response.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  const departments=[{id:'D1',name:'Detailberekeningen',code:'DET',color:'#db2777',active:true},{id:'D2',name:'Werkvoorbereiding',code:'WVB',color:'#2f6fbd',active:true},{id:'D3',name:longDepartment,code:'LONG',color:'#16a34a',active:true}];
  state.settings.tables.departments=departments;state.departments={order:departments.map(row=>row.id),byId:Object.fromEntries(departments.map(row=>[row.id,{...row}]))};
  state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  state.projects={order:[PROJECT],byId:{[PROJECT]:{id:PROJECT,nr:'UI-014',name:'Afdeling en startdatum',status:'Ingepland',start:'30-11-2026',needHours:48,deptHours:{D1:16,D2:16,D3:16}}},deptHours:[]};
  const rows=[{id:'PH',name:'Nieuwe fase',type:'summary',level:0,department:'D1'},...departments.map((dept,index)=>({id:'T'+index,name:['Detailberekeningen ter controle','Werkplaatstekeningen','Lange afdeling behouden'][index],type:'task',parent:'PH',level:1,department:dept.id,resourceId:'TSA',hoursMode:'manual',manualHours:16,hours:16,colorKey:'c1'}))];
  const sched=Object.fromEntries(departments.map((_,index)=>['T'+index,{start:'2026-11-30',end:'2026-12-01',workdays:2,explicitRange:true}]));
  state.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[]}};
  const saved=await request.put('/api/state',{headers:{...auth,Origin:new URL(baseURL).origin,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(columns=>{
    localStorage.setItem('cws.gantt.visibleColumns.v20',JSON.stringify(columns));
    localStorage.setItem('cws.gantt.columnOrder.v28',JSON.stringify(columns));
    localStorage.setItem('cws.gantt.r02.preferences',JSON.stringify({view:'table',zoom:'week'}));
  },columns);
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  const frame=await (await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(4);return frame;
}
async function screenshot(page,testInfo,name){
  const bytes=await page.screenshot();await testInfo.attach(name,{body:bytes,contentType:'image/png'});
  if(process.env.CWS_GANTT_LAYOUT_SCREENSHOTS){await fs.mkdir(process.env.CWS_GANTT_LAYOUT_SCREENSHOTS,{recursive:true});await fs.writeFile(path.join(process.env.CWS_GANTT_LAYOUT_SCREENSHOTS,name+'.png'),bytes);}
}
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));
test.use({viewport:{width:1920,height:1080}});

test('department and colour labels stay within their cells beside complete dates, including long names and resized/scrolled panels',async({page},testInfo)=>{
  const frame=await open(page),before=await frame.evaluate(()=>CWS_GanttFrameAPI.getModel()),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const geometry=()=>frame.locator('#tableRows tr[data-id]').evaluateAll(rows=>{
    const box=node=>{const b=node.getBoundingClientRect();return{left:b.left,right:b.right,width:b.width};};
    return rows.map(row=>{
      const cell=row.querySelector('[data-col="department"]'),button=cell.querySelector('.cws-color-trigger'),label=button.querySelector('.cws-color-label'),start=row.querySelector('[data-col="start"]'),date=start.querySelector('input');
      const colour=row.querySelector('[data-col="color"] .cws-color-trigger'),colourLabel=colour.querySelector('.cws-color-label');
      return{cell:box(cell),button:box(button),label:box(label),start:box(start),date:box(date),title:button.title,text:label.textContent,clip:getComputedStyle(label).overflow,textOverflow:getComputedStyle(label).textOverflow,dateValue:date.value,colour:box(colour),colourLabel:box(colourLabel)};
    });
  });
  for(const viewport of [{width:1920,height:1080},{width:1024,height:900}]){
    await page.setViewportSize(viewport);await frame.locator('[data-view="table"]').click();
    // Resizing can replace the rows during the responsive layout pass.
    // Resolve the current cell and scroll it in one browser operation.
    await frame.locator('#tableRows tr[data-id="T0"] [data-col="start"]').evaluate(cell=>cell.scrollIntoView({block:'nearest',inline:'nearest'}));
    for(const entry of await geometry()){
      expect(entry.button.left).toBeGreaterThanOrEqual(entry.cell.left);expect(entry.button.right).toBeLessThanOrEqual(entry.cell.right+1);
      expect(entry.label.right).toBeLessThanOrEqual(entry.button.right-1);expect(entry.label.left).toBeGreaterThan(entry.button.left+22);
      expect(entry.button.right).toBeLessThan(entry.start.left);expect(entry.date.left).toBeGreaterThanOrEqual(entry.start.left);
      expect(entry.clip).toBe('hidden');expect(entry.textOverflow).toBe('ellipsis');expect(entry.title).toBe(entry.text);
      expect(entry.dateValue).toMatch(/2026/);expect(entry.colourLabel.right).toBeLessThanOrEqual(entry.colour.right-1);
    }
    await screenshot(page,testInfo,'gantt-departments-'+viewport.width);
  }
  await page.setViewportSize({width:1440,height:1000});await frame.locator('[data-view="both"]').click();
  const panel=frame.locator('.table-pane'),width=await panel.evaluate(node=>node.clientWidth);
  await frame.locator('#ganttSplitter').focus();await frame.locator('#ganttSplitter').press('ArrowLeft');
  await expect.poll(()=>panel.evaluate(node=>node.clientWidth)).toBe(width-20);
  await panel.evaluate(node=>{node.scrollLeft=node.scrollWidth-node.clientWidth;});
  expect(await panel.evaluate(node=>node.scrollLeft)).toBeGreaterThan(0);
  for(const entry of await geometry())expect(entry.label.right).toBeLessThanOrEqual(entry.button.right-1);
  expect((await frame.evaluate(()=>CWS_GanttFrameAPI.getModel())).sched).toEqual(before.sched);
  expect(errors).toEqual([]);
});

test('long department names remain available in the dropdown and mobile editor; choosing one preserves task dates and colour meaning',async({page},testInfo)=>{
  const frame=await open(page),before=await frame.evaluate(()=>CWS_GanttFrameAPI.getModel());
  const row=frame.locator('#tableRows tr[data-id="T0"]');
  await row.locator('[data-col="department"] .cws-color-trigger').click();
  const choice=frame.locator('.cws-color-menu').getByRole('option',{name:longDepartment,exact:true});await expect(choice).toBeVisible();
  expect(await choice.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true);
  await choice.click();await expect.poll(()=>frame.evaluate(()=>CWS_GanttFrameAPI.getModel().rows.find(row=>row.id==='T0').department)).toBe('D3');
  await expect(row.locator('[data-col="department"] .cws-color-trigger')).toHaveAttribute('title',longDepartment);
  await expect(row.locator('[data-col="department"] .cws-color-swatch')).toHaveCSS('background-color','rgb(22, 163, 74)');
  expect((await frame.evaluate(()=>CWS_GanttFrameAPI.getModel())).sched).toEqual(before.sched);
  expect(await page.evaluate(()=>CWS.persistNow('department-layout-proof'))).toBe(true);
  await page.setViewportSize({width:390,height:844});await enableMobileEditing(page);await frame.locator('[data-mobile-view="list"]').click();await expect(frame.locator('#mobileGanttList')).toBeVisible();await frame.locator('[data-mobile-open="T0"]').click();
  const department=frame.locator('.cws-color-picker').filter({has:frame.locator('#mDept')});
  await expect(department.locator('.cws-color-trigger')).toHaveAttribute('title',longDepartment);
  const dimensions=await department.evaluate(node=>{
    const trigger=node.querySelector('button'),label=trigger.querySelector('.cws-color-label'),box=element=>{const b=element.getBoundingClientRect();return{left:b.left,right:b.right,width:b.width};};
    return{wrapper:box(node),button:box(trigger),label:box(label),viewport:innerWidth,clipped:label.scrollWidth>label.clientWidth,overflow:getComputedStyle(label).overflow};
  });
  expect(dimensions.button.right).toBeLessThanOrEqual(dimensions.wrapper.right+1);expect(dimensions.label.right).toBeLessThanOrEqual(dimensions.button.right-1);
  expect(dimensions.button.right).toBeLessThanOrEqual(dimensions.viewport);expect(dimensions.clipped).toBe(true);expect(dimensions.overflow).toBe('hidden');
  await screenshot(page,testInfo,'gantt-department-mobile-editor');
  await department.locator('.cws-color-trigger').click();await expect(frame.locator('.cws-color-menu').getByRole('option',{name:longDepartment,exact:true})).toBeVisible();
  await frame.locator('.cws-color-menu').getByRole('option',{name:'Werkvoorbereiding',exact:true}).click();await frame.locator('#modalSave').click();
  await expect.poll(()=>frame.evaluate(()=>CWS_GanttFrameAPI.getModel().rows.find(row=>row.id==='T0').department)).toBe('D2');
  expect((await frame.evaluate(()=>CWS_GanttFrameAPI.getModel())).sched).toEqual(before.sched);
});
