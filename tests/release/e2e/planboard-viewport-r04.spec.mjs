import {test,expect} from '@playwright/test';
import {planboardProfileFixture} from '../performance/planboard-fixture.mjs';
for(const axis of ['top','left'])for(const zoom of [1,2])test('timeline window preserves all500logical rows, scroll geometry and printing with time '+axis+' at '+zoom*100+'%',async({page})=>{
 await page.goto('/api/health');await page.setContent('<html><body><div id="cpRoot" class="dp-board"></div></body></html>');
 for(const path of ['dayplanning.css','planboard-axes.css','planboard-viewport.css'])await page.addStyleTag({url:'/css/'+path});await page.addScriptTag({url:'/js/core/planboard-viewport.js'});
 await page.evaluate(({axis,zoom})=>{
  const root=document.getElementById('cpRoot');root.style.cssText='width:800px;--dp-border:#ccc';let position=0;
  const rows=Array.from({length:500},(_,i)=>`<div class="dp-timeline-row dp-resource-row" data-row-key="R${i}" style="min-height:60px;--dp-column-width:220px"><div class="dp-row-label">Resource${i}</div><div class="dp-track" style="height:60px"><div class="dp-block" data-assignment-id="B${i}" data-assignment-ids="[&quot;B${i}&quot;]">Werk${i}</div></div></div>`);
  const draw=()=>{const old=root.querySelector('[data-dp-scroll]');position=old?(axis==='left'?old.scrollLeft:old.scrollTop):position;const content=CWSPlanboardViewport.render(rows,{axis,scroll:old,key:'fixture',zoom});root.innerHTML=`<div data-dp-scroll class="dp-scroll" style="height:350px;max-height:350px"><div class="dp-timeline" data-time-axis="${axis}" style="--dp-left:180px;--dp-min:1000px;--dp-column-head:62px"><div class="dp-axis-row" style="height:${axis==='top'?62:1062}px">As</div>${content}</div></div>`;root.querySelector('.dp-timeline').style.zoom=zoom;const current=root.querySelector('[data-dp-scroll]');if(axis==='left')current.scrollLeft=position;else current.scrollTop=position;CWSPlanboardViewport.bind(root,draw);};window.CWS_DayPlanningBoard={refresh:draw};draw();
 },{axis,zoom});
 const rows=page.locator('.dp-resource-row'),scroll=page.locator('[data-dp-scroll]');expect(await rows.count()).toBeLessThan(40);expect(await page.evaluate(()=>CWSPlanboardViewport.logicalRows(document.getElementById('cpRoot')).length)).toBe(500);
 const windowSize=await scroll.evaluate((el,axis)=>axis==='left'?el.scrollWidth:el.scrollHeight,axis);await scroll.evaluate((el,axis)=>{if(axis==='left')el.scrollLeft=1000000;else el.scrollTop=1000000;},axis);await expect(page.locator('[data-row-key=R499]')).toHaveCount(1);expect(await rows.count()).toBeLessThan(40);
 await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));await expect(rows).toHaveCount(500);const fullSize=await scroll.evaluate((el,axis)=>axis==='left'?el.scrollWidth:el.scrollHeight,axis);expect(Math.abs(fullSize-windowSize)).toBeLessThanOrEqual(2);await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));expect(await rows.count()).toBeLessThan(40);expect(await page.evaluate(()=>CWSPlanboardViewport.logicalRows(document.getElementById('cpRoot')).length)).toBe(500);
});

async function openLargeBoard({page,context,baseURL,request}){
 const email='local-admin@cws.test',headers={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email};
 const response=await request.post('/api/platform',{headers,data:{name:'A24 virtual '+crypto.randomUUID(),ownerEmail:email,status:'active'}});
 expect(response.status()).toBe(201);
 const companyId=(await response.json()).company.id,scope={...headers,'X-CWS-Company':companyId,Cookie:'cws_company='+companyId};
 const current=await request.get('/api/state?payload=raw-state',{headers:scope});
 const state=planboardProfileFixture(100,2000);
 const save=await request.put('/api/state',{headers:scope,data:{state,baseVersion:Number(current.headers()['x-cws-version'])}});
 expect(save.ok(),await save.text()).toBe(true);
 expect((await context.request.post('/api/companies',{headers,data:{action:'select',companyId}})).ok()).toBe(true);
 await page.goto('/index.html?app=capaciteit-dagplanning');
 const frame=page.frameLocator('#appFrame'),board=frame.locator('#cpRoot');
 await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
 await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
 return {board,frame,scope};
}

test('A24 offscreen assignments remain selectable and extend for drag on both axes before printing every row',async({page,context,baseURL,request})=>{
 const {board,frame}=await openLargeBoard({page,context,baseURL,request});
 for(const axis of ['top','left']){
  await board.evaluate((_,timeAxis)=>CWS_DayPlanningBoard.setState({timeAxis}),axis);
  const rows=frame.locator('.dp-resource-row'),first=frame.locator('[data-assignment-id="B0"]');
  await expect(first).toHaveCount(1);
  expect(await rows.count()).toBeLessThan(40);
  await first.press('Control+a');
  expect(await board.evaluate(()=>CWS_DayPlanningBoard.getSelectedIds().length)).toBe(2000);
  const ids=await board.evaluate((root,axis)=>{
   const scroll=root.querySelector('[data-dp-scroll]'),source=root.querySelector('.dp-block');
   const logical=CWSPlanboardViewport.logicalRows(root);
   if(axis==='top')scroll.scrollTop=scroll.scrollHeight;else scroll.scrollLeft=scroll.scrollWidth;
   CWSPlanboardViewport.extendForDrag(scroll);
   return {attached:source.isConnected,selected:root.querySelector('[data-assignment-id="B1999"]')?.getAttribute('aria-pressed'),
     ordered:logical.map(r=>r.dataset.assignmentIds),actual:[...root.querySelectorAll('.dp-block')].map(r=>r.dataset.assignmentIds)};
  },axis);
  expect(ids.attached).toBe(true);
  expect(ids.selected).toBe('true');
  expect(ids.actual).toEqual(ids.ordered);
  expect(ids.actual).toHaveLength(2000);
  await board.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
  await expect(rows).toHaveCount(100);
  await expect(frame.locator('.dp-block')).toHaveCount(2000);
  await board.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  expect(await rows.count()).toBeLessThan(40);
 }
});

test('A24 keyboard move near the end of a tall row keeps the saved booking visible and focused',async({page,context,baseURL,request})=>{
 const {frame,scope}=await openLargeBoard({page,context,baseURL,request});
 const scroll=frame.locator('[data-dp-scroll]').first();
 await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight});
 const last=frame.locator('.dp-block[data-assignment-id="B1999"]');
 await expect(last).toBeVisible();
 await last.focus();
 await page.keyboard.press('Alt+ArrowRight');
 await expect.poll(async()=> (await (await request.get('/api/state?payload=raw-state',{headers:scope})).json()).planningAssignments.find(x=>x.id==='B1999').date).toBe('2026-12-08');
 await expect(last).toBeFocused();
 await expect(last).toBeInViewport();
 await expect(last).toHaveAttribute('data-start-date','2026-12-08');
 expect(await scroll.evaluate(el=>el.scrollTop)).toBeGreaterThan(10000);
 await last.press('Enter');
 const editor=frame.getByTestId('dp-assignment-dialog');
 await expect(editor.locator('[name=date]')).toHaveValue('2026-12-08');
});
