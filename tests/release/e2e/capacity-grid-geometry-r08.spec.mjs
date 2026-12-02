import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const ANCHOR='2026-11-30';
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers}),version=Number(old.headers()['x-cws-version']||0),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=['Productie','Montage','Engineering'].map(name=>({id:name,name,active:true}));state.settings.tables.employees=[];state.projects.order=['geometry'];state.projects.byId={geometry:{id:'geometry',nr:'R08-GRID',name:'Projectkolommen en zichtbare uren',status:'Ingepland'}};
  state.projects.deptHours=[{id:'P',projectId:'geometry',deptId:'Productie',hours:40323.5},{id:'M',projectId:'geometry',deptId:'Montage',hours:7100},{id:'E',projectId:'geometry',deptId:'Engineering',hours:4212.9}];
  state.ganttV2.byProject={geometry:{rows:[['P','Productie',39171.2],['M','Montage',6668],['E','Engineering',3000]].map(([id,department,hours])=>({id,name:department+' werk',department,type:'task',hoursMode:'manual',manualHours:hours,hours})),sched:Object.fromEntries(['P','M','E'].map(id=>[id,{start:ANCHOR,end:'2026-12-02',explicitRange:true}])),revisions:[]}};state.planningAssignments=[];
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});expect(response.ok(),await response.text()).toBe(true);
}
async function geometry(frame){
  return frame.locator('#matrix').evaluate(table=>{
    const css=getComputedStyle(table),label=Number.parseFloat(css.getPropertyValue('--label-width')),status=Number.parseFloat(css.getPropertyValue('--status-width')),total=Number.parseFloat(css.getPropertyValue('--total-width'));
    const names=['sticky',...(table.querySelector('#headRow .status-column')?['status-column']:[]),'available-column','total-column','remaining-column'],expected=[label,...(names.includes('status-column')?[status]:[]),total,total,total];
    const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,top:r.top,bottom:r.bottom};};
    const headers=names.map(name=>box(table.querySelector('#headRow .'+name))),rows=[...table.querySelectorAll('tbody tr')].slice(0,8).map(row=>names.map(name=>box(row.querySelector('.'+name))));
    const clipped=[],covered=[];
    const targets=[...table.querySelectorAll('#headRow .sticky,#headRow .status-column,#headRow .available-column,#headRow .total-column,#headRow .remaining-column'),...[...table.querySelectorAll('tbody tr')].slice(0,8).flatMap(row=>[...row.querySelectorAll('.available-column,.total-column,.remaining-column')])];
    for(const cell of targets){
      const bounds=cell.getBoundingClientRect();if(bounds.top<0||bounds.bottom>innerHeight)continue;
      const walker=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){const node=walker.currentNode;if(!node.textContent.trim())continue;const range=document.createRange();range.selectNodeContents(node);
        for(const rect of range.getClientRects()){
          if(rect.left<bounds.left-1||rect.right>bounds.right+1||rect.top<bounds.top-1||rect.bottom>bounds.bottom+1)clipped.push({text:node.textContent.trim(),cell:cell.className,bounds:{left:bounds.left,right:bounds.right},glyph:{left:rect.left,right:rect.right}});
          for(const x of [rect.left+1,(rect.left+rect.right)/2,rect.right-1]){const y=(rect.top+rect.bottom)/2;if(x<0||x>=innerWidth||y<0||y>=innerHeight)continue;const hit=document.elementFromPoint(x,y);if(hit&&!cell.contains(hit))covered.push({text:node.textContent.trim(),cell:cell.className,cover:hit.className});}
        }
      }
    }
    const wrap=document.querySelector('#matrixWrap');
    return {expected,headers,rows,clipped,covered,statusCount:table.querySelectorAll('#headRow .status-column').length,colCount:[...table.querySelectorAll('colgroup col')].reduce((n,col)=>n+(Number(col.span)||1),0),cellCount:table.querySelector('#headRow').children.length,periods:table.querySelectorAll('#headRow .period-column').length,groupSpan:table.querySelector('#weekGroupRow .calendar-group-lead')?.colSpan,scrollLeft:wrap.scrollLeft,maxScroll:wrap.scrollWidth-wrap.clientWidth};
  });
}
function fixedColumnsMatch(data,{glyphs=true}={}){
  expect(data.colCount).toBe(data.cellCount);
  for(const row of [data.headers,...data.rows])for(let i=0;i<row.length;i++){expect(Math.abs(row[i].width-data.expected[i])).toBeLessThan(1);if(i)expect(Math.abs(row[i].left-row[i-1].right)).toBeLessThan(1);}
  if(glyphs){expect(data.clipped).toEqual([]);expect(data.covered).toEqual([]);}
}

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
        for(let i=0;i<before.headers.length;i++){expect(Math.abs(after.headers[i].left-before.headers[i].left)).toBeLessThan(1);expect(Math.abs(after.rows[0][i].left-before.rows[0][i].left)).toBeLessThan(1);}
      }
    }
  }
  await page.setViewportSize({width:390,height:844});await expect(f.locator('#headRow .status-column')).toHaveCount(0);await f.locator('[data-cap-mobile-view="day"]').click();await f.locator('#capMobileMore summary').click();await f.locator('#capMobileMatrix').click();await expect(f.locator('#matrixWrap')).toBeVisible();const mobile=await geometry(f);fixedColumnsMatch(mobile,{glyphs:false});expect(mobile.groupSpan).toBe(4);expect(mobile.cellCount).toBe(mobile.periods+4);
  await page.setViewportSize({width:1440,height:960});await expect(f.locator('#headRow .status-column')).toHaveCount(1);await f.locator('#matrixWrap').evaluate(el=>{el.scrollLeft=0;el.scrollTop=0;});fixedColumnsMatch(await geometry(f));
});
