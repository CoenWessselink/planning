import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import {test,expect} from '@playwright/test';
import {execFileSync,spawnSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {cwsPdfText} from '../helpers/pdf-text.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

// This acceptance test inspects actual Chromium PDFs independently of the
// application renderer. Poppler is an explicit optional local prerequisite;
// a runner without it reports a skip, never a synthetic PDF-text success.
const tools=Object.fromEntries(['pdfinfo','pdftotext'].map(name=>{const result=spawnSync(name,['-v'],{encoding:'utf8'});return [name,{available:!result.error&&result.status===0,version:(result.stderr||result.stdout||'').split('\n')[0]}];}));
const ADMIN='local-admin@cws.test',MONDAY='2026-12-07';
const auth=(baseURL,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':ADMIN,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
const addDays=n=>new Date(Date.parse(MONDAY+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
function fixture(){
 const state=JSON.parse(DEFAULT_STATE_JSON),department={id:'PR',name:'Productie',active:true},roster={daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:8,zo:8,workIntervals:[{start:'08:00',end:'16:00'}],active:true,dept:'PR'};
 state.departments={order:['PR'],byId:{PR:department}};state.settings.tables.departments=[department];state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:true,7:true},overrides:{}};
 const jan={...roster,id:'JAN',name:'Jan Multipage',type:'employee'},saw={...roster,id:'SAW',name:'Printzaag',type:'machine',planningMode:'unique',quantity:1,unit:'st'};
 state.settings.tables.employees=[jan];state.resources={order:['JAN','SAW'],byId:{JAN:jan,SAW:saw}};
 state.projects={order:['P'],byId:{P:{id:'P',nr:'A18-PRINT',name:'Multipage acceptatie',status:'Ingepland',needHours:25}},deptHours:[]};state.ganttV2.byProject={};state.gantt.sourcesByDay={};state.gantt.hoursByDay={};
 state.planningAssignments=Array.from({length:100},(_,index)=>{
  const day=index%7,slot=Math.floor(index/7),number=String(index+1).padStart(3,'0'),start=8*60+slot*30,time=minutes=>String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  return {id:'A18-'+number,title:'A18BOOK'+number,projectId:'P',departmentId:'PR',date:addDays(day),startTime:time(start),endTime:time(start+15),hours:.25,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[{resourceId:'SAW',quantity:1}],requirements:[],source:'manual',hoursSource:'manual-assignment',dayPlanningVersion:1,status:'gepland',releaseStatus:'concept',actualHours:null,remainingHours:null,notes:Array.from({length:4},(_,line)=>'Inspectie '+number+' stap '+String(line+1).padStart(2,'0')+' gecontroleerd.').join('\n')};
 });
 state.ui={...state.ui,lastApp:'capaciteit-dagplanning',departmentPlanningDate:MONDAY,departmentPlanningDept:'PR',dayPlanningBoard:{date:MONDAY,scale:'detail',lens:'work',layout:'board',departmentId:'PR',query:'',weekend:true,groups:['project','activity']}};
 return state;
}

test('A18 actual multipage A0/A1/A4/A3 PDFs include the whole seven-day week from one visible day and repeat real column/day headers',async({page,context,request,baseURL,browserName},info)=>{
 test.setTimeout(120000);test.skip(browserName!=='chromium','Native Chromium PDF printing is required.');test.skip(!Object.values(tools).every(tool=>tool.available),'Independent A18 PDF proof requires Poppler pdfinfo and pdftotext on PATH.');
 const state=fixture(),expected=new Map(state.planningAssignments.map(row=>[row.title,row.date]));
 const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'A18 multipage local fixture '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
 const previous=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)}),saved=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{baseVersion:Number(previous.headers()['x-cws-version']),state}});expect(saved.ok(),await saved.text()).toBe(true);
 expect((await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
 await page.setViewportSize({width:1680,height:1100});await page.goto('/app/?app=capaciteit-dagplanning&lang=nl');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
 await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.setState({date:'2026-12-07',scale:'detail',timeAxis:'top',layout:'board',lens:'work',weekend:true,departmentId:'PR',projectId:'P',resourceId:'',resourceType:'',query:'',status:'all'}));
 expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getRange().start)).toBe(MONDAY);expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getRange().end)).toBe(MONDAY);
 expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getFilteredAssignments().length)).toBe(15);
 const business=()=>page.evaluate(()=>JSON.stringify({projects:CWS.getState().projects,gantt:CWS.getState().ganttV2,bookings:CWS.getState().planningAssignments})),before=await business(),writes=[];page.on('request',request=>{if(request.method()!=='GET'&&new URL(request.url()).pathname==='/api/state')writes.push(request.method());});
 await f.locator('[data-print-current]').click();await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('[data-print-row]')).toHaveCount(15);
 await f.locator('#cwsPrint-period').selectOption('week');await f.locator('#cwsPrint-layout').selectOption('week');await expect(preview.locator('.cp-week-day')).toHaveCount(7);await expect(preview.locator('[data-print-row]')).toHaveCount(100);await expect(preview.locator('.cp-week-day').last()).toContainText('13-12-2026');
 const evidence={browser:await page.context().browser().version(),tools,visibleDay:MONDAY,visibleBookings:15,printedBookings:100,printedDays:[...new Set(expected.values())].sort(),documents:[]};
 for(const [paper,width,height]of [['A0',1189,841],['A1',841,594],['A4',297,210],['A3',420,297]]){
  await f.locator('#cwsPrint-paper').selectOption(paper);await f.locator('#cwsPrint-orientation').selectOption('landscape');await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();await expect.poll(async()=>/size:\s*([^;]+)/.exec(await f.locator('#cwsPrintPreview').getAttribute('srcdoc'))?.[1].trim()).toMatch(new RegExp('^(?:'+paper+' landscape|'+width+'mm '+height+'mm)$'));await expect(preview.locator('[data-print-row]')).toHaveCount(100);
  // Use the exact HTML produced by the current application printer, including
  // its own print CSS. No parallel PDF model or hand-built document is used.
  const output=await context.newPage();await output.goto('/api/health');await output.setContent(await f.locator('#cwsPrintPreview').getAttribute('srcdoc'));await output.evaluate(()=>document.fonts.ready);const pdf=await output.pdf({path:info.outputPath('planbord-multipage-'+paper+'.pdf'),preferCSSPageSize:true,printBackground:true});await output.close();
  const metadata=execFileSync('pdfinfo',['-'],{input:pdf,encoding:'utf8'}),text=execFileSync('pdftotext',['-layout','-','-'],{input:pdf,encoding:'utf8'}),pageCount=Number(/^Pages:\s+(\d+)/m.exec(metadata)?.[1]),geometry=/^Page size:\s+([\d.]+) x ([\d.]+) pts/m.exec(metadata);
  expect(pageCount,paper+' must be genuinely multipage').toBeGreaterThan(1);expect(geometry).not.toBeNull();expect(Math.abs(Number(geometry[1])-width*72/25.4)).toBeLessThan(2);expect(Math.abs(Number(geometry[2])-height*72/25.4)).toBeLessThan(2);
  const pages=text.split('\f');if(!pages.at(-1).trim())pages.pop();expect(pages).toHaveLength(pageCount);const seen=[],proof=[];
  for(const [index,contents]of pages.entries()){
   const markers=[...contents.matchAll(/\bA18BOOK\d{3}\b/g)].map(match=>match[0]);expect(markers.length,paper+' page '+(index+1)+' has real booking content').toBeGreaterThan(0);expect(contents,paper+' page '+(index+1)+' repeats project header').toMatch(/Project\s*\/\s*werk/);expect(contents,paper+' page '+(index+1)+' repeats date header').toMatch(/Datum\s*\/\s*tijd/);expect(contents,paper+' page '+(index+1)+' repeats weekday/date header').toMatch(/(?:ma|di|wo|do|vr|za|zo)\s+\d{2}-12-2026\s+·\s+W50/);
   for(const marker of markers){expect(expected.has(marker)).toBe(true);expect(contents,paper+' page '+(index+1)+' retains the booking date for '+marker).toContain(expected.get(marker));}seen.push(...markers);proof.push({page:index+1,bookings:markers.length,markers,dates:[...new Set(markers.map(marker=>expected.get(marker)))].sort(),columnHeaders:true,weekdayHeader:true});
  }
  expect(seen.sort()).toEqual([...expected.keys()].sort());expect(new Set(seen).size).toBe(100);for(const value of ['Jan Multipage','Printzaag','07-12-2026','13-12-2026'])expect(text).toContain(value);
  await writeFile(info.outputPath('planbord-multipage-'+paper+'.txt'),text);await info.attach('planbord-multipage-'+paper+'.pdf',{body:pdf,contentType:'application/pdf'});await info.attach('planbord-multipage-'+paper+'.txt',{body:text,contentType:'text/plain'});evidence.documents.push({paper,widthMm:width,heightMm:height,pages:pageCount,bookings:seen.length,perPage:proof});
 }
 await f.getByRole('button',{name:'Annuleren',exact:true}).click();expect(await business()).toBe(before);expect(writes).toEqual([]);await writeFile(info.outputPath('A18-independent-multipage-proof.json'),JSON.stringify(evidence,null,2));await info.attach('A18-independent-multipage-proof.json',{body:JSON.stringify(evidence,null,2),contentType:'application/json'});
});


test('A19 concurrent frozen-publication PDF read and canonical state write retain the same immutable long revision',async({request,baseURL},info)=>{
 const state=fixture(),created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'A19 concurrent local fixture '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
 const readState=async()=>{const response=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);return {state:await response.json(),version:Number(response.headers()['x-cws-version'])};};
 const previous=await readState(),saved=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{state,baseVersion:previous.version}});expect(saved.ok(),await saved.text()).toBe(true);const source=await readState();
 const post=body=>request.post('/api/planboard-revisions',{headers:auth(baseURL,company.id),data:body});
 const preparedResponse=await post({action:'prepare-workboard',requestId:'a19-prepare-'+crypto.randomUUID(),source:{kind:'dayplanning',stateVersion:source.version,lang:'nl',view:{projectId:'P',periodStart:MONDAY,periodEnd:addDays(6),columns:['activity','date','time','hours','people','resources','notes']},ids:state.planningAssignments.map(row=>row.id)}});expect(preparedResponse.status(),await preparedResponse.text()).toBe(201);const prepared=await preparedResponse.json(),recipient='a19-reader@example.test';
 const published=await post({action:'publish-selection',requestId:'a19-publish-'+crypto.randomUUID(),boardId:prepared.board.boardId,version:prepared.board.version,presentation:prepared.presentation,originalRecipients:[recipient]});expect(published.status(),await published.text()).toBe(201);const publication=await published.json(),delivery=publication.deliveries[0].id,readerHeaders={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':recipient},url='/api/planboard-revisions?id='+encodeURIComponent(delivery);
 const readPdf=()=>request.get(url+'&format=pdf',{headers:readerHeaders}),baselineResponse=await readPdf();expect(baselineResponse.ok(),await baselineResponse.text()).toBe(true);const baseline=await baselineResponse.body(),text=cwsPdfText(baseline),pages=text.split('\f').length;
 expect(pages).toBeGreaterThan(1);expect([...text.matchAll(/\bA18BOOK\d{3}\b/g)]).toHaveLength(100);expect(text).toContain('A18BOOK001');expect(text).not.toContain('AFTER_CONCURRENT_WRITE');
 const originalJson=await request.get(url,{headers:readerHeaders});expect(originalJson.ok()).toBe(true);const originalDocument=(await originalJson.json()).revision.document;
 const candidate=structuredClone(source.state);candidate.projects.byId.P.name='Actual concurrent canonical write';candidate.planningAssignments[0].title='AFTER_CONCURRENT_WRITE';candidate.planningAssignments[0].notes='Committed while the frozen PDF is requested.';
 // Launch real HTTP requests together. This proves concurrent requests and
 // snapshot isolation; it deliberately makes no CPU-handler-overlap claim.
 const [pdfResponse,writeResponse]=await Promise.all([readPdf(),request.put('/api/state',{headers:auth(baseURL,company.id),data:{state:candidate,baseVersion:source.version}})]);
 expect(pdfResponse.ok(),await pdfResponse.text()).toBe(true);expect(writeResponse.ok(),await writeResponse.text()).toBe(true);const concurrent=await pdfResponse.body();expect(Buffer.compare(concurrent,baseline)).toBe(0);
 const actual=await readState();expect(actual.version).toBeGreaterThan(source.version);expect(actual.state.projects.byId.P.name).toBe('Actual concurrent canonical write');expect(actual.state.planningAssignments[0].title).toBe('AFTER_CONCURRENT_WRITE');expect(actual.state.planningAssignments).toHaveLength(100);
 const afterResponse=await readPdf();expect(afterResponse.ok()).toBe(true);expect(Buffer.compare(await afterResponse.body(),baseline)).toBe(0);const afterJson=await request.get(url,{headers:readerHeaders});expect(afterJson.ok()).toBe(true);expect((await afterJson.json()).revision.document).toEqual(originalDocument);expect(cwsPdfText(concurrent)).not.toContain('AFTER_CONCURRENT_WRITE');
 const digest=bytes=>createHash('sha256').update(bytes).digest('hex'),evidence={method:'Actual Promise.all HTTP GET frozen PDF and PUT canonical state; no CPU handler overlap assertion',bookings:100,pdfPages:pages,sourceVersion:source.version,committedVersion:actual.version,pdfStatus:pdfResponse.status(),stateWriteStatus:writeResponse.status(),canonicalTitleAfter:actual.state.planningAssignments[0].title,baselineSha256:digest(baseline),concurrentSha256:digest(concurrent),unchangedDocument:true};
 await writeFile(info.outputPath('A19-frozen-publication-baseline.pdf'),baseline);await writeFile(info.outputPath('A19-concurrent-http-proof.json'),JSON.stringify(evidence,null,2));await info.attach('A19-concurrent-http-proof.json',{body:JSON.stringify(evidence,null,2),contentType:'application/json'});
});

test('A19 the source changes halfway through the first PDF build and every page still belongs to the saved revision',async({request,baseURL},info)=>{
 const state=fixture(),created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'A19 concurrent local fixture '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
 const readState=async()=>{const response=await request.get('/api/state?payload=raw-state',{headers:auth(baseURL,company.id)});expect(response.ok(),await response.text()).toBe(true);return {state:await response.json(),version:Number(response.headers()['x-cws-version'])};};
 const previous=await readState(),saved=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{state,baseVersion:previous.version}});expect(saved.ok(),await saved.text()).toBe(true);const source=await readState();
 const post=body=>request.post('/api/planboard-revisions',{headers:auth(baseURL,company.id),data:body});
 const preparedResponse=await post({action:'prepare-workboard',requestId:'a19-prepare-'+crypto.randomUUID(),source:{kind:'dayplanning',stateVersion:source.version,lang:'nl',view:{projectId:'P',periodStart:MONDAY,periodEnd:addDays(6),columns:['activity','date','time','hours','people','resources','notes']},ids:state.planningAssignments.map(row=>row.id)}});expect(preparedResponse.status(),await preparedResponse.text()).toBe(201);const prepared=await preparedResponse.json(),recipient='a19-reader@example.test';
 const signal=new Int32Array(new SharedArrayBuffer(4)),createdAt=new Date().toISOString();
 const worker=new Worker(new URL('../helpers/a19-pdf-worker.mjs',import.meta.url),{workerData:{...prepared,signal,createdAt}});
 try{
   const [midpoint]=await once(worker,'message');
   expect(midpoint).toEqual({processed:50,total:100});
   const candidate=structuredClone(source.state);
   for(const row of candidate.planningAssignments) row.title='CHANGED_DURING_PDF_'+row.id;
   const written=await request.put('/api/state',{headers:auth(baseURL,company.id),data:{state:candidate,baseVersion:source.version}});
   expect(written.ok(),await written.text()).toBe(true);
   const changed=await readState();
   expect(changed.version).toBeGreaterThan(source.version);
   expect(changed.state.planningAssignments.filter(row=>row.title.startsWith('CHANGED_DURING_PDF_'))).toHaveLength(100);
   const done=once(worker,'message');Atomics.store(signal,0,1);Atomics.notify(signal,0);
   const [{bytes}]=await done;
   const original=Buffer.from(bytes),text=cwsPdfText(original);
   expect(text.split('\f').length).toBeGreaterThan(1);
   expect(text).not.toContain('CHANGED_DURING_PDF');
   for(let id=1;id<=100;id++)expect(text).toContain('A18BOOK'+String(id).padStart(3,'0'));
   // Publish the exact same saved version over HTTP after the source write.
   const published=await post({action:'publish-selection',requestId:'a19-publish-'+crypto.randomUUID(),boardId:prepared.board.boardId,version:prepared.board.version,presentation:prepared.presentation,originalRecipients:[recipient]});
   expect(published.status(),await published.text()).toBe(201);
   const publication=await published.json(),url='/api/planboard-revisions?id='+encodeURIComponent(publication.deliveries[0].id)+'&format=pdf';
   const received=await request.get(url,{headers:{Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':recipient}});
   expect(received.ok()).toBe(true);
   // The system-generated publication date can change around midnight.
   const deliveryText=cwsPdfText(await received.body());
   const withoutDate=value=>value.replace(/\d{2}-\d{2}-\d{4}(?=\s+Kol)/gi,'');
   expect(withoutDate(deliveryText)).toBe(withoutDate(text));
   await info.attach('A19-first-generation-proof',{body:JSON.stringify({midpoint,originalVersion:source.version,changedVersion:changed.version,pages:text.split('\f').length}),contentType:'application/json'});
 }finally{Atomics.store(signal,0,1);Atomics.notify(signal,0);await worker.terminate();}
});

for(const axis of ['top','left'])test('A26/H12 sparse weeks, calendar and monthly timeline retain every date on paper, time '+axis,async({page,context,request,baseURL})=>{
 test.setTimeout(90000);
 test.skip(!tools.pdftotext.available,'This PDF check needs Poppler pdftotext on PATH.');
 const state=fixture();
 state.planningAssignments=state.planningAssignments.slice(0,3);
 state.planningAssignments[1].date='2026-12-27';
 state.planningAssignments[2].date='2027-01-01';
 const created=await request.post('/api/platform',{headers:auth(baseURL),data:{name:'A26 empty weeks '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);
 const company=(await created.json()).company,headers=auth(baseURL,company.id);
 const previous=await request.get('/api/state?payload=raw-state',{headers});
 const saved=await request.put('/api/state',{headers,data:{baseVersion:Number(previous.headers()['x-cws-version']),state}});
 expect(saved.ok(),await saved.text()).toBe(true);
 expect((await context.request.post('/api/companies',{headers:auth(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
 await page.setViewportSize({width:1680,height:1100});await page.goto('/app/?app=capaciteit-dagplanning&lang=nl');
 const frame=page.frameLocator('#appFrame');
 await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
 await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
 await frame.locator('#cpRoot').evaluate((_,axis)=>CWS_DayPlanningBoard.setState({date:'2026-12-07',scale:'detail',timeAxis:axis,layout:'board',lens:'work',weekend:true,departmentId:'PR',projectId:'P',resourceId:'',resourceType:'',query:'',status:'all'}),axis);
 const before=await page.evaluate(()=>JSON.stringify(CWS.getState().planningAssignments));
 await frame.locator('[data-print-current]').click();
 const preview=frame.frameLocator('#cwsPrintPreview'),ready=frame.locator('#cwsPrintConfirm');
 await expect(ready).toBeEnabled();
 await frame.locator('#cwsPrint-paper').selectOption('A3');await frame.locator('#cwsPrint-orientation').selectOption('landscape');
 const output=await context.newPage();await output.goto('/api/health');
 for(const period of ['week','month']){
  const month=period==='month';
  await frame.locator('#cwsPrint-period').selectOption(period);
  if(month)await frame.locator('#cwsPrint-extend').check();
  for(const layout of ['calendar','week','timeline']){
   await frame.locator('#cwsPrint-layout').selectOption(layout);
   await expect(ready).toBeEnabled();
   await expect(preview.locator('[data-print-row]')).toHaveCount(month?2:1);
   const count=month?31:7;
   if(layout==='timeline')await expect(preview.locator('[data-print-date]')).toHaveCount(count);
   if(layout==='week')await expect(preview.locator('.cp-week-day')).toHaveCount(count);
   if(layout==='calendar')await expect(preview.locator('.cp-day')).toHaveCount(month?35:7);
   await output.setContent(await frame.locator('#cwsPrintPreview').getAttribute('srcdoc'));await output.evaluate(()=>document.fonts.ready);
   const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true});
   const text=execFileSync('pdftotext',['-layout','-','-'],{input:pdf,encoding:'utf8'});
   expect((text.match(/A18BOOK\d{3}/g)||[]).sort()).toEqual(month?['A18BOOK001','A18BOOK002']:['A18BOOK001']);
   expect([...new Set(text.match(/\bW\d+\b/g))].sort()).toEqual(month?['W49','W50','W51','W52','W53']:['W50']);
   for(let day=month?1:7;day<=(month?31:13);day++)expect(text,layout+' day '+day).toContain(String(day).padStart(2,'0')+'-12-2026');
  }
 }
 await output.close();
 await frame.getByRole('button',{name:'Annuleren',exact:true}).click();
 expect(await page.evaluate(()=>JSON.stringify(CWS.getState().planningAssignments))).toBe(before);
});
