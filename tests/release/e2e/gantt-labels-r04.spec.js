import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PROJECT='LABELS-R04';
const iso=offset=>new Date(Date.UTC(2026,11,1+offset)).toISOString().slice(0,10);
function fixture(){
  const st=JSON.parse(DEFAULT_STATE_JSON);
  st.settings.tables.departments=[{id:'D',name:'Engineering',active:true}];st.departments={order:['D'],byId:{D:{id:'D',name:'Engineering',active:true}}};
  st.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
  st.projects={order:[PROJECT],byId:{[PROJECT]:{id:PROJECT,nr:PROJECT,name:'Leesbare tekenplanning',status:'Ingepland',start:'01-12-2026',needHours:0,deptHours:{D:0}}},deptHours:[]};
  st.resources={order:['OPDR'],byId:{OPDR:{id:'OPDR',name:'Opdrachtgever / architect',dept:'D',daily:8}}};
  const task=(id,name,predecessor='')=>({id,name,predecessor,type:'task',department:'D',resourceId:'OPDR',parent:'PH',level:1,manualHours:0,hoursMode:'manual',hours:0,colorKey:'c1'});
  const rows=[{id:'PH',name:'Tekenwerk en controles',type:'summary',department:'D',level:0},task('A','Werktekeningen ontvangen van opdrachtgever'),task('B','Tekenwerk gecontroleerd en vrijgegeven','AFS'),task('C','Detailberekeningen ter controle','ASS-2'),task('D','Werkplaatstekeningen voor productie','AFF-1'),task('E','Tekenwerk ter uitvoering','ASF-4'),{...task('M','Definitieve vrijgave tekenwerk','BFS+2'),milestone:true,duration:0}];
  const dates={A:[0,4],B:[8,12],C:[2,7],D:[5,11],E:[1,3],M:[14,14]};
  const sched=Object.fromEntries(Object.entries(dates).map(([id,[start,end]])=>[id,{start:iso(start),end:iso(end),workdays:id==='M'?0:end-start+1,explicitRange:true}]));
  st.ganttV2.byProject={[PROJECT]:{rows,sched,revisions:[]}};st.ganttV2.ui={projectId:PROJECT};return st;
}
async function seed(request,baseURL,state){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},before=await request.get('/api/state?payload=raw-state',{headers}),version=Number(before.headers()['x-cws-version']);
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{state,baseVersion:version}});expect(response.ok(),await response.text()).toBe(true);
}
async function open(page,expectedRows=7,waitForFonts=true){
  await page.addInitScript(()=>{if(window!==window.top)return;localStorage.setItem('cws.gantt.barLabels.v25',JSON.stringify({before:['resource'],inside:['duration'],after:['name']}));localStorage.setItem('cws.gantt.r02.preferences',JSON.stringify({zoom:'week',showDeps:true}));});
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.frameLocator('#appFrame').locator('#tableRows tr[data-id]')).toHaveCount(expectedRows);
  const frame=page.frames().find(item=>item.url().includes('laag4_gantt.html'));if(waitForFonts)await frame.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});return frame;
}
async function geometry(frame){
  return frame.evaluate(()=>{
    const root=document.querySelector('#lanes').getBoundingClientRect();
    const labels=Array.from(document.querySelectorAll('#lanes .bar-text-before,#lanes .bar-text-after,#lanes .bar.milestone .bar-label,#lanes .bar.summary .bar-label')).map(node=>{const r=node.getBoundingClientRect(),s=getComputedStyle(node),kind=node.classList.contains('bar-text-before')?'before':node.classList.contains('bar-text-after')?'after':node.closest('.milestone')?'milestone':'summary';return {id:(node.closest('.lane')?.dataset.id||'')+':'+kind,kind,left:r.left-root.left,right:r.right-root.left,top:r.top-root.top,bottom:r.bottom-root.top,width:r.width,height:r.height,color:s.color,background:s.backgroundColor,fontSize:parseFloat(s.fontSize),fontWeight:Number(s.fontWeight),shadow:s.boxShadow,textShadow:s.textShadow,opacity:Number(s.opacity),text:node.textContent,title:node.title,hidden:s.display==='none'||s.visibility==='hidden'};}).filter(r=>r.width>0&&r.height>0&&!r.hidden&&r.text.trim());
    const routes=CWS_GanttFrameAPI.getDependencyRoutes(),collisions=[];
    const crosses=(a,b,r)=>Math.abs(a.y-b.y)<.01?a.y>r.top+.1&&a.y<r.bottom-.1&&Math.min(a.x,b.x)<r.right-.1&&Math.max(a.x,b.x)>r.left+.1:a.x>r.left+.1&&a.x<r.right-.1&&Math.min(a.y,b.y)<r.bottom-.1&&Math.max(a.y,b.y)>r.top+.1;
    for(const route of routes){for(let i=1;i<route.points.length;i++)for(const label of labels)if(crosses(route.points[i-1],route.points[i],label))collisions.push({from:route.from,to:route.to,type:route.type,label:label.id,segment:i});
      const end=route.points.at(-1),previous=route.points.at(-2);if(end&&previous){const sign=Math.sign(end.x-previous.x),arrow={left:Math.min(end.x,end.x-sign*6),right:Math.max(end.x,end.x-sign*6),top:end.y-3,bottom:end.y+3};for(const label of labels)if(arrow.left<label.right-.1&&arrow.right>label.left+.1&&arrow.top<label.bottom-.1&&arrow.bottom>label.top+.1)collisions.push({from:route.from,to:route.to,label:label.id,arrow:true});}
    }
    return {labels,routes,collisions,chartWidth:root.width,obstacles:CWS_GanttFrameAPI.getDependencyLabelObstacles?.()||[],rowHeights:Array.from(document.querySelectorAll('#tableRows tr[data-id]'),n=>n.getBoundingClientRect().height),barHeights:Array.from(document.querySelectorAll('.bar.bar-continuous-task'),n=>n.getBoundingClientRect().height),darkBand:getComputedStyle(document.querySelector('.nonwork-shade')||document.documentElement).backgroundColor};
  });
}
function rgb(value){const a=value.startsWith('#')?value.slice(1).match(/../g).map(v=>parseInt(v,16)):value.match(/[\d.]+/g).map(Number);return a.slice(0,3);}
function contrast(a,b){const l=c=>rgb(c).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0),x=l(a),y=l(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function assertReadable(result){
  const outside=result.labels.filter(label=>['before','after'].includes(label.kind));expect(outside.length).toBeGreaterThan(5);expect(result.obstacles.length).toBeGreaterThanOrEqual(outside.length);
  for(const label of outside){expect(label.background).toBe('rgba(0, 0, 0, 0)');expect(label.shadow).toBe('none');expect(label.textShadow).toBe('none');expect(label.opacity).toBe(1);expect(label.fontSize).toBeGreaterThanOrEqual(11);expect(label.fontWeight).toBeGreaterThanOrEqual(600);expect(contrast(label.color,result.darkBand)).toBeGreaterThanOrEqual(4.5);expect(label.left).toBeGreaterThanOrEqual(-.1);expect(label.right).toBeLessThanOrEqual(result.chartWidth+.1);}
  expect(result.collisions).toEqual([]);expect(result.routes).toHaveLength(5);expect(result.routes.every(route=>route.path&&!route.unroutable)).toBe(true);
  expect(new Set(result.routes.map(route=>route.type))).toEqual(new Set(['FS','SS','FF','SF']));
  result.rowHeights.forEach(height=>expect(height).toBeCloseTo(34,0));result.barHeights.forEach(height=>expect(height).toBeCloseTo(24,0));
}
test.use({viewport:{width:1440,height:1000}});

test('external Gantt labels stay readable and every dependency avoids text in day, week and month views',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL,fixture());const frame=await open(page);
  for(const zoom of ['week','day','month']){await frame.locator(`[data-zoom="${zoom}"]`).click();const result=await geometry(frame);assertReadable(result);await testInfo.attach('gantt-labels-r04-'+zoom,{body:await page.screenshot(),contentType:'image/png'});}
});

test('late font arrival remeasures the actual label bounds and reroutes without saving planning',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL,fixture());
  const heldFonts=[],writes=[];let releaseFonts;const fontGate=new Promise(resolve=>{releaseFonts=resolve;});
  await page.route(/\.(?:woff2?|ttf|otf)(?:\?.*)?$/i,async route=>{heldFonts.push(route.request().url());await fontGate;await route.continue();});
  page.on('request',req=>{if(!['GET','HEAD','OPTIONS'].includes(req.method())&&new URL(req.url()).pathname.startsWith('/api/'))writes.push(req.method()+' '+new URL(req.url()).pathname);});
  try{
    const frame=await open(page,7,false);await expect(frame.locator('#depSvg .dep-line')).toHaveCount(5);
    // The main document and iframe may share in-flight requests. Hold every real
    // font file without requiring the browser to request each file twice.
    await expect.poll(()=>[...new Set(heldFonts.map(value=>new URL(value).pathname))]).toEqual(expect.arrayContaining([
      '/assets/fonts/open-sans-regular-latin.woff2','/assets/fonts/open-sans-semibold-latin.woff2','/assets/fonts/open-sans-bold-latin.woff2',
    ]));expect(await frame.evaluate(()=>document.fonts.status)).toBe('loading');
    const before=await geometry(frame),stored=await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['LABELS-R04']));
    releaseFonts();await frame.evaluate(()=>document.fonts.ready);
    const cacheError=result=>Math.max(0,...result.labels.map(label=>{const box=result.obstacles.find(item=>item.id===label.id);return box?Math.max(...['left','right','top','bottom'].map(key=>Math.abs(label[key]-box[key]))):Infinity;}));
    await expect.poll(async()=>cacheError(await geometry(frame))).toBeLessThan(.05);
    const after=await geometry(frame),changedWidths=after.labels.filter(label=>{const old=before.labels.find(item=>item.id===label.id);return old&&Math.abs(label.width-old.width)>.1;}).length;
    expect(changedWidths,'The real delayed font must actually change measured text width').toBeGreaterThan(0);
    expect(after.collisions).toEqual([]);expect(after.routes).toHaveLength(5);expect(after.routes.every(route=>route.path&&!route.unroutable)).toBe(true);
    expect(await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['LABELS-R04']))).toBe(stored);expect(writes).toEqual([]);
    await testInfo.attach('gantt-late-font-r04-measurements.json',{body:JSON.stringify({delayedFontRequests:heldFonts.length,labels:after.labels.length,changedWidths,maxCacheError:cacheError(after),routes:after.routes.length,collisions:after.collisions.length,businessWrites:writes.length},null,2),contentType:'application/json'});
  }finally{releaseFonts();}
});

test('dependency preview moves labels and their obstacles without saving, then restores them on Escape',async({page,request,baseURL})=>{
  await seed(request,baseURL,fixture());const frame=await open(page),before=await geometry(frame),stored=await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['LABELS-R04']));
  await frame.evaluate(()=>{window.__labelTestPath=document.querySelector('#depSvg .dep-line');});
  const bar=await frame.locator('.bar[data-id="C"]').boundingBox(),day=Number(await frame.locator('#timeline').getAttribute('data-day-width'));
  await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);await page.mouse.down();await page.mouse.move(bar.x+bar.width/2+day*4,bar.y+bar.height/2,{steps:10});
  const moved=await geometry(frame),oldLabel=before.labels.find(label=>label.id==='C:after'),newLabel=moved.labels.find(label=>label.id==='C:after');
  expect(newLabel.left-oldLabel.left).toBeGreaterThan(day*2);expect(moved.collisions).toEqual([]);expect(moved.routes.every(route=>route.path)).toBe(true);
  expect(await frame.evaluate(()=>window.__labelTestPath===document.querySelector('#depSvg .dep-line'))).toBe(true);expect(await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['LABELS-R04']))).toBe(stored);
  await page.keyboard.press('Escape');await expect(frame.locator('body')).not.toHaveClass(/gantt-dragging/);await page.mouse.up();const restored=await geometry(frame);expect(restored.labels.find(label=>label.id==='C:after').left).toBeCloseTo(oldLabel.left,1);expect(restored.collisions).toEqual([]);expect(await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['LABELS-R04']))).toBe(stored);
});

test('moving an unrelated label into a dependency reroutes it even while the moved bar stays clear',async({page,request,baseURL},testInfo)=>{
  const st=fixture(),model=st.ganttV2.byProject[PROJECT];model.rows=[model.rows[0],model.rows[1],{...model.rows[3],id:'U',predecessor:'',name:'Los tekenpakket zonder relatie'},model.rows[2]];
  model.sched={A:model.sched.A,U:{start:iso(30),end:iso(31),workdays:2,explicitRange:true},B:{start:iso(10),end:iso(12),workdays:3,explicitRange:true}};
  await seed(request,baseURL,st);const frame=await open(page,4);
  // Keep the 16-week scale, with enough chart room for an internal route.
  // A route outside x=0 cannot be crossed by a label clipped to the chart.
  await frame.locator('[data-view="diagram"]').click();
  const before=await geometry(frame),label=before.labels.find(item=>item.id==='U:before');
  const route=before.routes[0],segment=route.points.slice(1).map((point,index)=>[route.points[index],point]).find(([a,b])=>Math.abs(a.x-b.x)<.01&&a.x>0&&a.x<before.chartWidth&&Math.min(a.y,b.y)<label.bottom-2&&Math.max(a.y,b.y)>label.top+2);
  expect(segment,'The fixture has a reachable vertical dependency inside the chart through the unrelated row').toBeTruthy();
  await frame.locator('.bar[data-id="U"]').scrollIntoViewIfNeeded();
  const bar=await frame.locator('.bar[data-id="U"]').boundingBox(),root=await frame.locator('#lanes').boundingBox(),targetLeft=segment[0].x+label.width/2+12,delta=targetLeft-(bar.x-root.x),path=frame.locator('#depSvg .dep-line');
  const viewport=await frame.locator('#boardWrap').boundingBox();expect(root.x+segment[0].x).toBeGreaterThan(viewport.x+1);expect(root.x+segment[0].x).toBeLessThan(viewport.x+viewport.width-1);
  const crossesOldRoute=box=>route.points.slice(1).some((b,i)=>{const a=route.points[i];return a.y===b.y?a.y>box.top&&a.y<box.bottom&&Math.min(a.x,b.x)<box.right&&Math.max(a.x,b.x)>box.left:a.x>box.left&&a.x<box.right&&Math.min(a.y,b.y)<box.bottom&&Math.max(a.y,b.y)>box.top;});
  const saved=await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['LABELS-R04']));await frame.evaluate(()=>window.__unrelatedLabelPath=document.querySelector('#depSvg .dep-line'));
  await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);await page.mouse.down();await page.mouse.move(bar.x+bar.width/2+delta,bar.y+bar.height/2,{steps:10});
  await expect.poll(async()=>{const movedLabel=(await geometry(frame)).labels.find(item=>item.id==='U:before');return !!movedLabel&&crossesOldRoute(movedLabel);},{message:'The moved label must really cross the old dependency route'}).toBe(true);
  const movedBar=await frame.locator('.bar[data-id="U"]').boundingBox();expect(movedBar.x-root.x).toBeGreaterThan(segment[0].x+20);
  const box={left:movedBar.x-root.x,right:movedBar.x+movedBar.width-root.x,top:movedBar.y-root.y,bottom:movedBar.y+movedBar.height-root.y};
  expect(crossesOldRoute(box),'Only the moved label intersects the old route, not the bar').toBe(false);
  await expect.poll(()=>path.getAttribute('d')).not.toBe(route.path);const moved=await geometry(frame);expect(moved.collisions).toEqual([]);expect(moved.routes[0].path).toBeTruthy();
  expect(await frame.evaluate(()=>window.__unrelatedLabelPath===document.querySelector('#depSvg .dep-line'))).toBe(true);expect(await frame.evaluate(()=>JSON.stringify(CWS.getState().ganttV2.byProject['LABELS-R04']))).toBe(saved);
  await testInfo.attach('gantt-unrelated-label-reroute.json',{body:JSON.stringify({zoom:await frame.locator('#timeline').evaluate(()=>CWS_GanttFrameAPI.getUi().zoom),segment,oldRoute:route.path,newRoute:moved.routes[0].path,movedLabel:moved.labels.find(item=>item.id==='U:before'),movedBar:box,collisions:moved.collisions},null,2),contentType:'application/json'});
  await testInfo.attach('gantt-unrelated-label-reroute',{body:await page.screenshot(),contentType:'image/png'});
  await page.keyboard.press('Escape');await page.mouse.up();
});

test('A3 SVG dependencies avoid actual rendered external, milestone and phase text bounds',async({page,request,baseURL},testInfo)=>{
  await seed(request,baseURL,fixture());const frame=await open(page);
  for(const [layout,paper]of [['single','A3'],['pages','A3'],['pages','A4']]){
    const html=await frame.evaluate(options=>CWS_BWS_A3_PRINT.buildPrintHtml(CWS_BWS_A3_PRINT.buildPrintModel(),options),{layout,paper,scale:'week'});
    const printed=await page.context().newPage();await printed.setContent(html);await printed.evaluate(()=>document.fonts.ready);
    await expect(printed.locator('.gantt-print-page')).toHaveCount(1);await expect(printed.locator('svg')).toHaveAttribute('data-print-layout','single');
    const result=await printed.evaluate(()=>{
    const labels=Array.from(document.querySelectorAll('[data-label-before],[data-label-after],[data-label-milestone],[data-label-summary]')).map(node=>{const r=node.getBBox();return {text:node.textContent,left:r.x,right:r.x+r.width,top:r.y,bottom:r.y+r.height};});
    const paths=Array.from(document.querySelectorAll('path[data-dependency]')),collisions=[];
    for(const path of paths){const values=(path.getAttribute('d').match(/-?\d+(?:\.\d+)?/g)||[]).map(Number),points=[];for(let i=0;i<values.length;i+=2)points.push({x:values[i],y:values[i+1]});for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];for(const label of labels){const cross=Math.abs(a.y-b.y)<.001?a.y>label.top+.01&&a.y<label.bottom-.01&&Math.min(a.x,b.x)<label.right-.01&&Math.max(a.x,b.x)>label.left+.01:a.x>label.left+.01&&a.x<label.right-.01&&Math.min(a.y,b.y)<label.bottom-.01&&Math.max(a.y,b.y)>label.top+.01;if(cross)collisions.push({type:path.dataset.dependency,text:label.text,segment:i});}}}
    const cellOverflow=[...document.querySelectorAll('[data-print-cell]')].filter(node=>node.getBBox().width>Number(node.dataset.cellWidth)+.05).map(node=>({cell:node.dataset.printCell,text:node.textContent}));
    return {labels,types:paths.map(p=>p.dataset.dependency),collisions,cellOverflow,fonts:[...document.querySelectorAll('svg text')].filter(node=>node.textContent).map(node=>Number(node.getAttribute('font-size')))};
    });
    expect(result.labels.length).toBeGreaterThan(8);expect(result.types).toHaveLength(5);expect(new Set(result.types)).toEqual(new Set(['FS','SS','FF','SF']));expect(result.collisions).toEqual([]);
    expect(result.cellOverflow).toEqual([]);
    const physicalScale=paper==='A4'?Math.min(297/420,210/297):1;
    expect(Math.min(...result.fonts)*physicalScale*72/25.4).toBeGreaterThanOrEqual(7);
    await testInfo.attach(`gantt-labels-r04-print-${layout}-${paper}`,{body:await printed.screenshot({fullPage:true}),contentType:'image/png'});await printed.close();
  }
});
