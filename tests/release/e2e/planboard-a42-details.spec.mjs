import {selectPlanningLens} from '../helpers/planboard-perspective.mjs';
// Copy to tests/release/e2e/ in the isolated release snapshot.
// All edits use visible controls. The API seeds separate companies and verifies resulting storage.
import {test, expect} from '@playwright/test';
import {dayPlanningB0, DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';

const ADMIN='local-admin@cws.test';
const NORTH='P-26041', SOUTH='P-26042';
const TASK='T:P-26041:T-N01', LOOSE='W:QA-N', PROJECT='P:P-26041', OTHER='W:QA-S';
const samples=[
  {id:PROJECT,title:'Voorbereiding project',code:'PRJ-N',quantity:1,project:'Hal Noord',zone:'Vak A'},
  {id:TASK,title:'Samenstellen',code:'GNT-N',quantity:2,project:'Hal Noord',zone:'Vak A'},
  {id:LOOSE,title:'Tekeningen controleren',code:'LOS-N',quantity:0,project:'Hal Noord',zone:'Vak A'},
  {id:OTHER,title:'Tekeningen controleren',code:'LOS-Z',quantity:9,project:'Hal Zuid',zone:'Vak B'}
];
const fields=[
  {id:'drawing',label:'Tekeningreferentie',kind:'free',scope:'work',valueType:'text',binding:'work.action'},
  {id:'pieces',label:'Stuks te keuren',kind:'free',scope:'work',valueType:'number',binding:'work.hours'},
  {id:'area',label:'Montagevak',kind:'free',scope:'project',valueType:'select',options:['Vak A','Vak B','Vak C'],binding:'project.name'},
  {id:'boundName',label:'Project volgens bron',kind:'data',scope:'project',binding:'project.name'}
];

function fixture(){
  const s=dayPlanningB0();
  s.projects.planboardFields=structuredClone(fields);
  for(const [id,area] of [[NORTH,'Vak A'],[SOUTH,'Vak B']])
    s.projects.byId[id].planWork={version:1,projectValues:{area},byId:{}};
  for(const {id,title,code,quantity} of samples){
    const item={departmentId:'PR',action:'Controle '+code,workStatus:'Open',ownerIds:['JAN'],
      resourceIds:id===TASK?['JAN','LB1']:['JAN'],customFields:{drawing:code,pieces:quantity}};
    if(id===PROJECT)item.title=title;
    if(id===LOOSE||id===OTHER)Object.assign(item,{loose:true,title,hours:id===LOOSE?null:0});
    s.projects.byId[id===OTHER?SOUTH:NORTH].planWork.byId[id]=item;
  }
  s.resources.byId.LB1.customProperties={Serienummer:'LB-42'};
  s.resources.byId.KLEMMEN.customProperties={Keuringscode:'KH-42'};
  const crew={name:'Ploeg Noord',employeeIds:['JAN','PIET'],resourceBookings:[{resourceId:'LB1',quantity:1}]};
  s.settings.datasets.teams={order:['CREW'],byId:{CREW:{id:'CREW',active:true,...crew}}};
  Object.assign(s.planningAssignments.find(a=>a.id==='N01'),{
    notes:'Controleer maatvoering N01',teamIds:['CREW'],teamSnapshots:[{version:1,teamId:'CREW',...structuredClone(crew)}]
  });
  return s;
}

const headers=(origin,id,email=ADMIN)=>({Origin:origin,'X-CWS-Local-User-Email':email,
  ...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function read(request,origin,id){
  const res=await request.get('/api/state?payload=raw-state',{headers:headers(origin,id)});
  expect(res.ok(),await res.text()).toBe(true);
  return {version:Number(res.headers()['x-cws-version']),state:await res.json()};
}
async function ready(page){
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit-dagplanning');
  const f=page.frameLocator('#appFrame');
  await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
  return f;
}
async function withCompany({request,browser,baseURL},role,exercise){
  const origin=new URL(baseURL).origin;
  expect(new URL(origin).hostname).toBe('127.0.0.1');
  const creation=await request.post('/api/platform',{headers:headers(origin),data:{
    name:'A42 '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'
  }});
  expect(creation.status(),await creation.text()).toBe(201);
  const {company:{id}}=await creation.json(),get=()=>read(request,origin,id);
  const seeded=await request.put('/api/state',{headers:headers(origin,id),data:{state:fixture(),baseVersion:(await get()).version}});
  expect(seeded.ok(),await seeded.text()).toBe(true);
  const email=role==='admin'?ADMIN:'lezer-'+crypto.randomUUID()+'@example.test';
  if(role==='viewer'){
    const membership=await request.put('/api/users',{headers:headers(origin,id),data:{email,role,active:true,displayName:'Lezer A42'}});
    expect(membership.ok(),await membership.text()).toBe(true);
  }
  const context=await browser.newContext({baseURL,viewport:{width:1760,height:1200},extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const select=await context.request.post('/api/companies',{headers:{Origin:origin},data:{action:'select',companyId:id}});
    expect(select.ok(),await select.text()).toBe(true);
    const page=await context.newPage(),errors=[],writes=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(new URL(req.url()).pathname==='/api/state'&&req.method()==='PUT')writes.push(req.method());});
    await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl',{waitUntil:'domcontentloaded'});
    const frame=await ready(page);
    expect(await page.evaluate(()=>[CWS.getCurrentUser().role,CWSCompany.get().companyId])).toEqual([role,id]);
    const before=await get();
    await exercise({page,frame,get,before,writes});
    if(role==='viewer'){
      const forged=structuredClone(before.state);
      forged.projects.byId[NORTH].planWork.byId[LOOSE].customFields.drawing='Niet toegestaan';
      const denied=await request.put('/api/state',{headers:headers(origin,id,email),data:{state:forged,baseVersion:before.version}});
      expect(denied.status()).toBe(403);
      expect(await get()).toEqual(before);
    }
    expect(errors).toEqual([]);
  }finally{await context.close();}
}

async function layout(f,key){
  await f.locator('[data-dp=layout]').selectOption(key);
  await expect(f.locator('.dp-workspace')).toHaveAttribute('data-layout',key);
}
const workRow=(f,mode,id,resource='JAN')=>f.locator(
  (mode==='work-sequence'?'[data-work-resource="'+resource+'"] ':'.pw-table tbody ')+'[data-work-row="'+id+'"]'
);
async function workDetails(f,mode,sample,role,resource='JAN'){
  const row=workRow(f,mode,sample.id,resource);
  await expect(row).toHaveCount(1);
  await expect(row.locator('strong')).toHaveText(sample.title);
  await expect(row.locator('.pw-muted')).toHaveText((sample.id===OTHER?SOUTH:NORTH)+' · '+sample.project);
  if(mode==='work-stock'){
    await expect(row.getByRole('cell',{name:sample.code,exact:true})).toHaveCount(1);
    await expect(row.getByRole('cell',{name:sample.zone,exact:true})).toHaveCount(1);
    await expect(row.getByRole('cell',{name:sample.project,exact:true})).toHaveCount(1);
  }
  await row.locator('strong').dblclick();
  const d=f.locator('dialog.dp-dialog[open]');
  await expect(d).toHaveCount(1);
  await expect(d.locator('h2')).toHaveText('Werkitemgegevens');
  for(const [key,value] of Object.entries({
    projectName:sample.project,title:sample.title,'custom-drawing':sample.code,'custom-pieces':String(sample.quantity),
    'custom-area':sample.zone,action:sample.action||'Controle '+sample.code
  }))await expect(d.locator('[name="'+key+'"]')).toHaveValue(value);
  await expect(d.locator('[name=custom-boundName]')).toHaveCount(0);
  await expect(d.locator('[name=resource][value=JAN]')).toBeChecked();
  await expect(d.locator('[name=resource][value=LB1]')).toBeChecked({checked:sample.id===TASK});
  if(sample.id===LOOSE)await expect(d).toContainText('Benodigde mensuren: Uren niet ingesteld');
  if(sample.id===OTHER)await expect(d).toContainText('Benodigde mensuren: 0 ·');
  if(role==='viewer'){
    await expect(d.locator('input:enabled,select:enabled,textarea:enabled')).toHaveCount(0);
    await expect(d.locator('[data-save]')).toBeHidden();
    await expect(row.locator('[data-work-act=schedule]')).toHaveCount(0);
  }else{
    await expect(d.locator('[name=projectName]')).toBeEditable();
    await expect(d.locator('[name=title]')).toBeEditable();
    await expect(d.locator('[data-save]')).toBeVisible();
  }
  return d;
}

async function assignmentDetails(f,target,role,bar=false){
  await expect(target).toHaveCount(1);
  if(bar)await target.dblclick({position:{x:35,y:18}});
  else await target.dblclick();
  const d=f.getByTestId('dp-assignment-dialog');
  await expect(d).toBeVisible();
  await expect(f.locator('dialog.dp-dialog[open]')).toHaveCount(1);
  for(const [key,value] of Object.entries({
    projectId:NORTH,ganttTaskId:'T-N01',departmentId:'PR',title:'Samenstellen',date:DAYPLANNING_DATE,
    startTime:'07:00',endTime:'09:00',hours:'4',notes:'Controleer maatvoering N01'
  }))await expect(d.locator('[name="'+key+'"]')).toHaveValue(value);
  await expect(d.locator('[name=projectId]')).toBeDisabled();
  await expect(d.locator('[name=ganttTaskId]')).toBeDisabled();
  await expect(d.locator('[data-team-snapshot=CREW]')).toContainText('Ploeg Noord');
  for(const id of ['JAN','PIET'])await expect(d.locator('[data-employee-id='+id+']')).toBeChecked();
  for(const id of ['LB1','KLEMMEN'])await expect(d.locator('input[data-resource-id='+id+']')).toBeChecked();
  await expect(d.locator('[name="resourceQty:KLEMMEN"]')).toHaveValue('4');
  if(role==='viewer'){
    for(const key of ['title','hours','notes','date'])await expect(d.locator('[name='+key+']')).not.toBeEditable();
    await expect(d.locator('[data-employee-id=JAN]')).toBeDisabled();
    await expect(d.locator('input[data-resource-id=LB1]')).toBeDisabled();
    await expect(d.getByTestId('dp-save')).toHaveCount(0);
  }else{
    await expect(d.locator('[name=title]')).toBeEditable();
    await expect(d.getByTestId('dp-save')).toBeVisible();
  }
  await d.locator('.dp-dialog-close').click();
  await expect(d).toHaveCount(0);
}

async function resourceDetails(f,id,role){
  const row=f.locator('.dp-resource-row[data-resource-id="'+id+'"]');
  await expect(row).toHaveCount(1);
  await row.locator('.dp-row-label strong').dblclick();
  if(id==='CREW'){
    const d=f.getByTestId('dp-team-properties');
    await expect(d.locator('h3')).toHaveText('Ploeg Noord');
    await expect(d).toContainText('Jan, Piet');
    await expect(d).toContainText('Lasbank 1 × 1');
    await expect(d.locator('input,textarea,select,[data-testid=dp-save]')).toHaveCount(0);
    await d.locator('.dp-dialog-close').click();
    await expect(d).toHaveCount(0);
  }else{
    const d=f.getByTestId(id==='JAN'?'dp-employee-dialog':'dp-resource-dialog');
    const expected={
      JAN:{name:'Jan',email:'jan-dayplanning@example.test',dept:'PR',ma:'8'},
      LB1:{name:'Lasbank 1',type:'machine',planningMode:'unique',customProperties:'Serienummer: LB-42'},
      KLEMMEN:{name:'Hijsklemmen',type:'tool',planningMode:'pool',quantity:'6',customProperties:'Keuringscode: KH-42'}
    }[id];
    for(const [key,value] of Object.entries(expected))await expect(d.locator('[name='+key+']')).toHaveValue(value);
    if(role==='viewer'){
      await expect(d.locator('input:enabled,select:enabled,textarea:enabled')).toHaveCount(0);
      await expect(d.getByTestId('dp-save')).toHaveCount(0);
    }else{
      await expect(d.locator('[name=name]')).toBeEditable();
      await expect(d.getByTestId('dp-save')).toBeVisible();
    }
    await d.locator('.dp-dialog-close').click();
    await expect(d).toHaveCount(0);
  }
  await assignmentDetails(f,row.locator('.dp-block[data-assignment-id=N01]'),role,true);
}

for(const role of ['admin','viewer']){
  test('A42 '+role+' double-click resolves project, Gantt task and same-labelled loose work by ID in stock and sequence',async({browser,request,baseURL})=>{
    await withCompany({browser,request,baseURL},role,async({frame:f,get,before,writes})=>{
      for(const mode of ['work-stock','work-sequence']){
        await layout(f,mode);
        for(const sample of samples)await test.step(mode+' '+sample.id,async()=>{
          const d=await workDetails(f,mode,sample,role);
          if(role==='admin'){
            await d.locator('[name=title]').fill('Geannuleerd '+sample.code);
            await d.locator('[name=custom-drawing]').fill('Niet opslaan');
          }
          await d.locator('[data-work-act=cancel]').click();
          await expect(d).toHaveCount(0);
        });
      }
      const sameTask=await workDetails(f,'work-sequence',samples[1],role,'LB1');
      await sameTask.locator('[data-close]').click();
      await expect(sameTask).toHaveCount(0);
      expect(writes).toEqual([]);
      expect(await get()).toEqual(before);
    });
  });
  test('A42 '+role+' double-click distinguishes resource masters from the same booking in timeline, list and classic week',async({browser,request,baseURL})=>{
    await withCompany({browser,request,baseURL},role,async({frame:f,get,before,writes})=>{
      await layout(f,'board');
      await f.locator('button[data-lens=work]').click();
      await expect(f.locator('[data-dp=date]')).toHaveValue(DAYPLANNING_DATE);
      await assignmentDetails(f,f.locator('.dp-block[data-assignment-id=N01]'),role,true);
      await f.locator('button[data-lens=people]').click();
      await test.step('Employee row and assignment',()=>resourceDetails(f,'JAN',role));
      await selectPlanningLens(f,"resources");
      await test.step('Machine row and assignment',()=>resourceDetails(f,'LB1',role));
      await test.step('Pool row and assignment',()=>resourceDetails(f,'KLEMMEN',role));
      await f.locator('[data-action=filters]').click();
      await f.locator('[data-dp=resourceType]').selectOption('team');
      await f.locator('[data-action=filters]').click();
      await test.step('Captured crew and assignment',()=>resourceDetails(f,'CREW',role));
      await f.locator('button[data-lens=work]').click();
      await layout(f,'table');
      await f.locator('[data-action=columns]').click();
      const columns=f.getByTestId('dp-columns-dialog');
      for(const key of ['drawing','area'])await columns.locator('[data-column-key="work:'+key+'"] input[type=checkbox]').check();
      await columns.getByRole('button',{name:'Toepassen',exact:true}).click();
      for(const mode of ['table','classic']){
        if(mode==='classic')await layout(f,mode);
        const row=f.locator('.dp-table tbody tr[data-assignment-id=N01]');
        await expect(row).toHaveCount(1);
        await expect(row).toContainText('Hal Noord');
        await expect(row).toContainText('Vak A');
        await assignmentDetails(f,row.locator('td').filter({hasText:/^GNT-N$/}),role);
      }
      expect(writes).toEqual([]);
      expect(await get()).toEqual(before);
    });
  });
}

test('A42 rename through the employee queue updates project and work independently, with scoped fields after reload',async({browser,request,baseURL})=>{
  await withCompany({browser,request,baseURL},'admin',async({page,frame:f,get,before,writes})=>{
    await layout(f,'work-sequence');
    const d=await workDetails(f,'work-sequence',samples[2],'admin');
    await d.locator('[name=projectName]').fill('Hal Noord fase 2');
    await d.locator('[name=title]').fill('Controle bordessen');
    await d.locator('[name=custom-drawing]').fill('TEK-42');
    await d.locator('[name=custom-pieces]').fill('12,5');
    await d.locator('[name=custom-area]').selectOption('Vak C');
    await d.locator('[data-save]').click();
    await expect(d).toHaveCount(0);
    const saved=await get(),north=saved.state.projects.byId[NORTH];
    expect(writes).toEqual(['PUT']);
    expect(saved.version).toBe(before.version+1);
    expect(north.name).toBe('Hal Noord fase 2');
    expect(north.planWork.projectValues).toEqual({area:'Vak C'});
    expect(north.planWork.byId[LOOSE]).toMatchObject({title:'Controle bordessen',hours:null,customFields:{drawing:'TEK-42',pieces:12.5}});
    for(const id of [PROJECT,TASK])expect(north.planWork.byId[id]).toEqual(before.state.projects.byId[NORTH].planWork.byId[id]);
    expect(saved.state.projects.byId[SOUTH].planWork).toEqual(before.state.projects.byId[SOUTH].planWork);
    expect(saved.state.projects.byId[SOUTH].name).toBe('Hal Zuid');
    expect(saved.state.projects.planboardFields).toEqual(before.state.projects.planboardFields);
    expect(saved.state.ganttV2.byProject[NORTH].rows.find(r=>r.id==='T-N01')).toMatchObject({name:'Samenstellen',manualHours:4});
    expect(saved.state.planningAssignments).toEqual(before.state.planningAssignments);
    await page.reload({waitUntil:'domcontentloaded'});
    const after=await ready(page);
    await layout(after,'work-stock');
    for(const sample of samples){
      const updated=sample.id===OTHER?sample:{...sample,project:'Hal Noord fase 2',zone:'Vak C'};
      if(sample.id===LOOSE)Object.assign(updated,{title:'Controle bordessen',code:'TEK-42',quantity:12.5,action:'Controle LOS-N'});
      const detail=await workDetails(after,'work-stock',updated,'admin');
      await detail.locator('[data-close]').click();
      await expect(detail).toHaveCount(0);
    }
    expect(await get()).toEqual(saved);
    expect(writes).toEqual(['PUT']);
  });
});
