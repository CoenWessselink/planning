import { internalCompanyStorage } from '../helpers/internal-company.mjs';
import {test,expect} from '@playwright/test';

test.use({storageState:internalCompanyStorage});
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const ANCHOR='2026-11-30';
const LONG_PROJECT='Uitbreiding productiehal met overdekte laadplaats en technische installatieruimte';
const LONG_DEPARTMENT='Werkvoorbereiding en engineering voor speciale staalconstructies en verbindingen';
async function seed(request,baseURL,{longNames=false}={}){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']||0),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=['Productie','Montage','Engineering'].map(name=>({id:name,name,active:true}));state.settings.tables.employees=[];state.projects.order=['geometry'];state.projects.byId={geometry:{id:'geometry',nr:'R08-GRID',name:'Projectkolommen en zichtbare uren',status:'Ingepland'}};
  state.projects.deptHours=[{id:'P',projectId:'geometry',deptId:'Productie',hours:40323.5},{id:'M',projectId:'geometry',deptId:'Montage',hours:7100},{id:'E',projectId:'geometry',deptId:'Engineering',hours:4212.9}];
  state.ganttV2.byProject={geometry:{rows:[['P','Productie',39171.2],['M','Montage',6668],['E','Engineering',3000]].map(([id,department,hours])=>({id,name:department+' werk',department,type:'task',hoursMode:'manual',manualHours:hours,hours})),sched:Object.fromEntries(['P','M','E'].map(id=>[id,{start:ANCHOR,end:'2026-12-02',explicitRange:true}])),revisions:[]}};state.planningAssignments=[];
  if(longNames){
    state.projects.byId.geometry.name=LONG_PROJECT;state.projects.order.push('short');state.projects.byId.short={id:'short',nr:'R09-KORT',name:'Korte klus',status:'In te plannen'};
    state.settings.tables.departments.push({id:'LONG',name:LONG_DEPARTMENT,active:true});state.projects.deptHours.push({id:'S',projectId:'short',deptId:'LONG',hours:20});state.ganttV2.byProject.short={rows:[{id:'S',name:'Voorbereiding',department:'LONG',type:'task',hoursMode:'manual',manualHours:10,hours:10}],sched:{S:{start:ANCHOR,end:ANCHOR,explicitRange:true}},revisions:[]};
  }
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});expect(response.ok(),await response.text()).toBe(true);
}
async function geometry(frame){
  return frame.locator('#matrix').evaluate(table=>{
    const css=getComputedStyle(table),label=Number.parseFloat(css.getPropertyValue('--label-width')),status=Number.parseFloat(css.getPropertyValue('--status-width')),total=Number.parseFloat(css.getPropertyValue('--total-width'));
    const names=['sticky',...(table.querySelector('#headRow .status-column')?['status-column']:[]),'available-column','total-column','remaining-column'],expected=[label,...(names.includes('status-column')?[status]:[]),total,total,total];
    const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,top:r.top,bottom:r.bottom};};
    const headers=names.map(name=>box(table.querySelector('#headRow .'+name))),rows=[...table.querySelectorAll('#bodyRows>tr')].slice(0,8).map(row=>names.map(name=>box(row.querySelector('.'+name))));
    const periodHeaders=[...table.querySelectorAll('#headRow .period-column')].map(cell=>({...box(cell),start:cell.dataset.periodStart})),summaryRows=[...table.querySelectorAll('#capacitySummaryRows>tr')].map(row=>({metric:row.dataset.capacityMetric,labelSpan:row.querySelector('.capacity-summary-label').colSpan,cells:[...row.querySelectorAll('[data-period-start]')].map(cell=>({...box(cell),start:cell.dataset.periodStart}))}));
    const wrap=document.querySelector('#matrixWrap'),wrapBounds=wrap.getBoundingClientRect(),scrollport={left:Math.max(0,wrapBounds.left+wrap.clientLeft),right:Math.min(innerWidth,wrapBounds.left+wrap.clientLeft+wrap.clientWidth),top:Math.max(0,wrapBounds.top+wrap.clientTop),bottom:Math.min(innerHeight,wrapBounds.top+wrap.clientTop+wrap.clientHeight)},bodyViewportTop=Math.max(scrollport.top,...headers.map(header=>header.bottom));
    const clipped=[],covered=[];
    const targets=[...table.querySelectorAll('#headRow .sticky,#headRow .status-column,#headRow .available-column,#headRow .total-column,#headRow .remaining-column'),...[...table.querySelectorAll('#bodyRows>tr')].slice(0,8).flatMap(row=>[...row.querySelectorAll('.available-column,.total-column,.remaining-column')])];
    for(const cell of targets){
      const bounds=cell.getBoundingClientRect(),visibleTop=cell.closest('thead')?scrollport.top:bodyViewportTop;if(bounds.right<=scrollport.left||bounds.left>=scrollport.right||bounds.bottom<=visibleTop||bounds.top>=scrollport.bottom)continue;
      const walker=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){const node=walker.currentNode;if(!node.textContent.trim())continue;const range=document.createRange();range.selectNodeContents(node);
        for(const rect of range.getClientRects()){
          if(rect.left<bounds.left-1||rect.right>bounds.right+1||rect.top<bounds.top-1||rect.bottom>bounds.bottom+1)clipped.push({text:node.textContent.trim(),cell:cell.className,bounds:{left:bounds.left,right:bounds.right},glyph:{left:rect.left,right:rect.right}});
          for(const x of [rect.left+1,(rect.left+rect.right)/2,rect.right-1]){const y=(rect.top+rect.bottom)/2;if(x<scrollport.left||x>=scrollport.right||y<visibleTop||y>=scrollport.bottom)continue;const hit=document.elementFromPoint(x,y);if(hit&&!cell.contains(hit))covered.push({text:node.textContent.trim(),cell:cell.className,cover:hit.className});}
        }
      }
    }
    const offscreenProjectRows=[...table.querySelectorAll('#bodyRows>tr')].filter(row=>row.getBoundingClientRect().top>=scrollport.bottom).map(row=>({id:row.dataset.rowId,...box(row),values:[...row.querySelectorAll('.available-column,.total-column,.remaining-column')].map(cell=>cell.textContent.trim())}));
    return {expected,headers,rows,periodHeaders,summaryRows,scrollport,bodyViewportTop,footer:box(document.querySelector('.cap-footer')),offscreenProjectRows,clipped,covered,prefixScrolls:table.classList.contains('prefix-scrolls'),statusCount:table.querySelectorAll('#headRow .status-column').length,colCount:[...table.querySelectorAll('colgroup col')].reduce((n,col)=>n+(Number(col.span)||1),0),cellCount:table.querySelector('#headRow').children.length,periods:table.querySelectorAll('#headRow .period-column').length,groupSpan:table.querySelector('#weekGroupRow .calendar-group-lead')?.colSpan,scrollLeft:wrap.scrollLeft,maxScroll:wrap.scrollWidth-wrap.clientWidth};
  });
}
function fixedColumnsMatch(data,{glyphs=true}={}){
  expect(data.colCount).toBe(data.cellCount);
  for(const row of [data.headers,...data.rows])for(let i=0;i<row.length;i++){expect(Math.abs(row[i].width-data.expected[i])).toBeLessThan(1);if(i)expect(Math.abs(row[i].left-row[i-1].right)).toBeLessThan(1);}
  expect(data.summaryRows.map(row=>row.metric)).toEqual(['capacity','needed','difference']);
  for(const row of data.summaryRows){expect(row.labelSpan).toBe(data.expected.length);expect(row.cells).toHaveLength(data.periodHeaders.length);for(let i=0;i<row.cells.length;i++){expect(row.cells[i].start).toBe(data.periodHeaders[i].start);expect(Math.abs(row.cells[i].left-data.periodHeaders[i].left)).toBeLessThan(1);expect(Math.abs(row.cells[i].right-data.periodHeaders[i].right)).toBeLessThan(1);}}
  if(glyphs){expect(data.clipped).toEqual([]);expect(data.covered).toEqual([]);}
}

async function intrinsicLabelWidth(frame){
  return frame.locator('#matrix').evaluate(table=>{
    const cells=[...table.querySelectorAll('#bodyRows>tr[data-row-id]>.sticky')],clipped=[],ellipsis=[],width=table.querySelector('#headRow>.sticky').getBoundingClientRect().width;
    let required=0;
    for(const cell of cells){
      const style=getComputedStyle(cell),label=cell.querySelector('.row-label'),sample=label.cloneNode(true);
      // Let the browser lay out a max-content copy independently from the controller's
      // numeric text/control measurement; no configured width is reused here.
      Object.assign(sample.style,{position:'fixed',left:'-10000px',top:'0',visibility:'hidden',display:'inline-flex',width:'max-content',minWidth:'max-content',maxWidth:'none'});cell.appendChild(sample);
      required=Math.max(required,sample.getBoundingClientRect().width+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+parseFloat(style.borderLeftWidth)+parseFloat(style.borderRightWidth));sample.remove();
      const text=label.querySelector('span'),range=document.createRange();range.selectNodeContents(text);const bounds=cell.getBoundingClientRect(),glyph=range.getBoundingClientRect();
      if(glyph.left<bounds.left-1||glyph.right>bounds.right+1)clipped.push(text.textContent);
      if(getComputedStyle(text).textOverflow==='ellipsis')ellipsis.push(text.textContent);
    }
    return {width,required,clipped,ellipsis,prefixScrolls:table.classList.contains('prefix-scrolls')};
  });
}
function exactLabelWidth(data){expect(data.width).toBeGreaterThanOrEqual(data.required-0.1);expect(data.width-data.required).toBeLessThan(1.1);expect(data.clipped).toEqual([]);expect(data.ellipsis).toEqual([]);}

test('project column fits the longest visible label exactly and recalculates on filtering, expansion and smaller screens without clipping text',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL,{longNames:true});await page.setViewportSize({width:1440,height:960});
  await page.addInitScript(anchor=>{if(window.top!==window)return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'day',anchor,weeks:8,status:'Alle',dept:'',open:{},showHeatmap:true,showProjects:true,showSummaries:false,compact:true,columnWidth:64}));},ANCHOR);
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');
  await expect(f.locator('[data-row-id="project:geometry"] .row-label>span')).toHaveText('R08-GRID · '+LONG_PROJECT);const full=await intrinsicLabelWidth(f);exactLabelWidth(full);expect(full.width).toBeGreaterThan(500);await page.screenshot({path:testInfo.outputPath('capacity-auto-width-long-project.png')});
  await f.locator('#statusSel').selectOption('In te plannen');await expect(f.locator('[data-row-id="project:geometry"]')).toHaveCount(0);const short=await intrinsicLabelWidth(f);exactLabelWidth(short);expect(full.width-short.width).toBeGreaterThan(100);
  await f.locator('[data-row-id="project:short"] [data-toggle-row]').click();await expect(f.locator('[data-row-id="projectDept:short|LONG"] .row-label>span')).toHaveText(LONG_DEPARTMENT);const expanded=await intrinsicLabelWidth(f);exactLabelWidth(expanded);expect(expanded.width-short.width).toBeGreaterThan(100);await page.screenshot({path:testInfo.outputPath('capacity-auto-width-department-indent.png')});
  await f.locator('[data-row-id="project:short"] [data-toggle-row]').click();const collapsed=await intrinsicLabelWidth(f);exactLabelWidth(collapsed);expect(Math.abs(collapsed.width-short.width)).toBeLessThan(1);
  await f.locator('#statusSel').selectOption('Ingepland');await page.setViewportSize({width:1024,height:900});await expect.poll(async()=>{const d=await intrinsicLabelWidth(f);return Math.abs(d.width-Math.ceil(d.required));}).toBeLessThan(1);const small=await intrinsicLabelWidth(f);exactLabelWidth(small);
  if(small.prefixScrolls){const before=await f.locator('#headRow>.sticky').boundingBox();await f.locator('#matrixWrap').evaluate(el=>{el.scrollLeft=300;});const after=await f.locator('#headRow>.sticky').boundingBox();expect(before.x-after.x).toBeGreaterThan(100);}
});

test('grouped day header preserves fixed column widths, complete visible numbers and sticky alignment through scales, scrolling and the mobile breakpoint',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL);await page.setViewportSize({width:1440,height:960});
  await page.addInitScript(anchor=>{if(window.top!==window)return;sessionStorage.setItem('cws.capacity.r02',JSON.stringify({mode:'day',anchor,weeks:8,status:'Alle',dept:'',open:{geometry:true},showHeatmap:true,showProjects:true,showSummaries:true,compact:true,columnWidth:64}));},ANCHOR);
  await page.goto('/index.html?app=capaciteit',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.locator('body')).toHaveAttribute('data-capacity-ready','true');
  for(const viewport of [{width:1440,height:960},{width:1280,height:720},{width:1024,height:900}]){
    await page.setViewportSize(viewport);
    for(const mode of ['day','week','month']){
      await f.locator(`[data-cap-view="${mode}"]`).click();await f.locator('#matrixWrap').evaluate(el=>{el.scrollLeft=0;el.scrollTop=0;});
      const before=await geometry(f);fixedColumnsMatch(before);expect(before.statusCount).toBe(1);if(mode==='day')expect(before.groupSpan).toBe(5);
      if(mode==='day'){
        await page.screenshot({path:testInfo.outputPath(`capacity-columns-${viewport.width}-day.png`)});
        const scrollTarget=Math.min(400,Math.floor(before.maxScroll/2));
        await f.locator('#matrixWrap').evaluate((el,left)=>{el.scrollLeft=left;},scrollTarget);const after=await geometry(f);expect(Math.abs(after.scrollLeft-scrollTarget)).toBeLessThan(1);expect(after.scrollLeft).toBeGreaterThan(100);fixedColumnsMatch(after);
        const shift=before.prefixScrolls?before.scrollLeft-after.scrollLeft:0;
        for(let i=0;i<before.headers.length;i++){expect(Math.abs(after.headers[i].left-before.headers[i].left-shift)).toBeLessThan(1);expect(Math.abs(after.rows[0][i].left-before.rows[0][i].left-shift)).toBeLessThan(1);}
        await f.locator('#matrixWrap').evaluate(el=>{el.scrollTop=el.scrollHeight;});const bottom=await geometry(f);fixedColumnsMatch(bottom);
        const lastRow=await f.locator('#bodyRows>tr').last().evaluate(row=>{const bounds=row.getBoundingClientRect();return{top:bounds.top,bottom:bounds.bottom};});expect(lastRow.top).toBeGreaterThanOrEqual(bottom.bodyViewportTop-1);expect(lastRow.bottom).toBeLessThanOrEqual(bottom.scrollport.bottom+1);
        if(viewport.width===1280)await testInfo.attach('matrix-scrollport-diagnosis.json',{body:JSON.stringify({before:{scrollport:before.scrollport,footer:before.footer,offscreenProjectRows:before.offscreenProjectRows},after:{scrollport:bottom.scrollport,lastRow,clipped:bottom.clipped,covered:bottom.covered}},null,2),contentType:'application/json'});
      }
    }
  }
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
  await expect(f.locator('#matrixWrap')).toBeVisible();
  await expect(f.locator('.cap-mobile-cards')).toBeHidden();
  await page.locator('[data-mobile-action=currentMode]').click();
  await page.locator('#mobileSheet [data-mobile-action=mode]').click();
  await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
  await expect(f.locator('#headRow .status-column')).toHaveCount(0);await f.locator('[data-cap-mobile-view="day"]').click();await f.locator('#capMobileMore summary').click();await f.locator('#capMobileMatrix').click();await expect(f.locator('#matrixWrap')).toBeVisible();const mobile=await geometry(f);fixedColumnsMatch(mobile,{glyphs:false});expect(mobile.groupSpan).toBe(4);expect(mobile.cellCount).toBe(mobile.periods+4);
  await page.setViewportSize({width:1440,height:960});await expect(f.locator('#headRow .status-column')).toHaveCount(1);await f.locator('#matrixWrap').evaluate(el=>{el.scrollLeft=0;el.scrollTop=0;});fixedColumnsMatch(await geometry(f));
});
