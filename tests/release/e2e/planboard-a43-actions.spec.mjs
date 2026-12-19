import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const admin='local-admin@cws.test';
const north='P-26041',south='P-26042',boardId='A43-board';
const headers=(baseURL,id='',email=admin)=>({
  Origin:baseURL,'X-CWS-Local-User-Email':email,
  ...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})
});

async function setup({request,baseURL},role,{grid=false}={}){
  // Never run these synthetic company/booking scenarios outside the local e2e server.
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{
    name:'A43 '+crypto.randomUUID(),ownerEmail:admin,status:'active'
  }});
  expect(created.status()).toBe(201);
  const {company}=await created.json(),owner=headers(baseURL,company.id);
  const email=role==='admin'?admin:'a43-'+crypto.randomUUID()+'@example.test';
  if(role!=='admin'){
    const member=await request.put('/api/users',{headers:owner,data:{email,role,displayName:'Lezer A43',active:true}});
    expect(member.ok(),await member.text()).toBe(true);
  }
  async function read(){
    const response=await request.get('/api/state?payload=raw-state',{headers:owner});
    expect(response.ok()).toBe(true);
    const {planningAssignments,projects,ganttV2}=await response.json();
    return {planningAssignments,projects,ganttV2,version:Number(response.headers()['x-cws-version'])};
  }
  const state=dayPlanningB0();
  state.projects.byId[north].planWork={version:1,byId:{
    'W:A43':{loose:true,title:'Controle ankerplan',hours:2,departmentId:'PR',workStatus:'Open'}
  }};
  const save=await request.put('/api/state',{headers:owner,data:{state,baseVersion:(await read()).version}});
  expect(save.ok(),await save.text()).toBe(true);
  if(grid){
    const board=await request.post('/api/planboards',{headers:owner,data:{
      action:'create',boardId,version:0,requestId:crypto.randomUUID(),name:'Vrije week A43',
      document:{view:'list',columns:[{id:'a',name:'Maandag'},{id:'b',name:'Dinsdag'}],rows:[
        {id:'one',cells:{a:'Hal Noord',b:'Losplaats'}},{id:'two',cells:{a:'Hal Zuid',b:'Kraan 2'}}
      ]}
    }});
    expect(board.status(),await board.text()).toBe(200);
  }
  async function readBoard(){
    const r=await request.get('/api/planboards?id='+boardId,{headers:owner});
    expect(r.status()).toBe(200);
    return (await r.json()).board;
  }
  return {company,email,read,readBoard};
}

async function scenario(args,role,run,{app='capaciteit-dagplanning',grid=false}={}){
  const {baseURL,browser}=args,fixture=await setup(args,role,{grid});
  const {company,email}=fixture;
  const context=await browser.newContext({baseURL,viewport:{width:1680,height:1200},hasTouch:true,
    extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const selected=await context.request.post('/api/companies',{headers:headers(baseURL,'',email),data:{action:'select',companyId:company.id}});
    expect(selected.ok(),await selected.text()).toBe(true);
    const page=await context.newPage(),f=page.frameLocator('#appFrame');
    await page.goto('/index.html?app='+app+'&lang=nl',{waitUntil:'domcontentloaded'});
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
    if(app==='capaciteit-dagplanning')await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready'&&!CWS.hasPendingChanges());
    const writes=[];
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(!['GET','HEAD','OPTIONS'].includes(req.method())&&
        /^\/api\/(board-participants|invitations|project-members|planboards|planboard-revisions|project-split|dayplanning-command)$/.test(path))writes.push(path);
    });
    await run({...fixture,page,f,context,writes,actor:headers(baseURL,company.id,email)});
  }finally{await context.close();}
}

const item=(menu,name)=>menu.getByRole('menuitem',{name,exact:true});
const escape=async(page,menu)=>{await page.keyboard.press('Escape');await expect(menu).toHaveCount(0);};
const labels=menu=>menu.getByRole('menuitem').allTextContents();

for(const role of ['admin','viewer']){
  const edit=role==='admin';
  test('A43 project menu keeps the chosen project, keyboard focus and permitted actions for '+role,async({browser,request,baseURL})=>{
    await scenario({browser,request,baseURL},role,async({page,f,read,writes})=>{
      const row=id=>f.locator('#rows tr[data-cws-row-key="'+id+'"]'),menu=f.locator('.cws-table-contextmenu');
      const before=await read();
      await row(north).click({button:'right'});
      await expect(menu.locator('.cws-context-title')).toContainText('Hal Noord');
      await expect(item(menu,'Project splitsen')).toHaveCount(edit?1:0);
      await expect(menu.locator('.cws-context-danger')).toHaveCount(edit?1:0);
      await escape(page,menu);
      const trigger=row(south).locator('.cws-row-menu');
      await trigger.press('Shift+F10');
      await expect(menu.locator('.cws-context-title')).toContainText('Hal Zuid');
      await expect(row(north)).toHaveAttribute('aria-selected','false');
      await expect(row(south)).toHaveAttribute('aria-selected','true');
      const choices=await labels(menu);
      await page.keyboard.press('End');
      await expect(menu.getByRole('menuitem').last()).toBeFocused();
      await escape(page,menu);
      await expect(trigger).toBeFocused();
      await trigger.tap();
      await expect(menu).toBeVisible();
      expect(await labels(menu)).toEqual(choices);
      if(edit){
        const [response]=await Promise.all([
          page.waitForResponse(r=>new URL(r.url()).pathname==='/api/project-members'&&r.request().method()==='GET'),
          menu.getByRole('menuitem',{name:/^(Leden|Deelnemers) en rechten$/}).click()
        ]);
        expect(response.ok()).toBe(true);
        expect(new URL(response.url()).searchParams.get('projectId')).toBe(south);
        const dialog=page.locator('#projectAccessDialog');
        await expect(dialog).toHaveAttribute('data-project-id',south);
        await expect(dialog.locator('#pa-subtitle')).toHaveText('Hal Zuid');
        await dialog.locator('[data-pa-action=close]').click();
      }else{
        await item(menu,'Projectgegevens').click();
        await expect(f.locator('#npNr')).toHaveValue(south);
        await expect(f.locator('#npNr')).toBeDisabled();
        await expect(f.locator('#npSave')).toBeHidden();
        await expect(f.locator('#npDestinations').getByRole('button',{name:'Project splitsen'})).toHaveCount(0);
        await f.locator('#npClose').click();
      }
      const after=await read();
      expect(after.projects).toEqual(before.projects);
      expect(after.planningAssignments).toEqual(before.planningAssignments);
      expect(writes).toEqual([]);
    },{app:'projecten'});
  });

  test('A43 work and column menus distinguish personal order from editing the source for '+role,async({browser,request,baseURL})=>{
    await scenario({browser,request,baseURL},role,async({page,f,read,writes})=>{
      await f.locator('[data-dp=layout]').selectOption('work-stock');
      const row=f.locator('tr[data-work-row="W:A43"]'),menu=f.locator('.pw-menu');
      const before=await read();
      await row.locator('strong').click({button:'right'});
      await expect(menu).toHaveAccessibleName('Werkitemacties');
      await expect(item(menu,'Gegevens')).toBeFocused();
      for(const name of ['Inplannen','Naam wijzigen','Project splitsen'])await expect(item(menu,name)).toHaveCount(edit?1:0);
      const commands=await labels(menu);
      await escape(page,menu);
      await row.press('Shift+F10');
      await expect(item(menu,'Gegevens')).toBeFocused();
      expect(await labels(menu)).toEqual(commands);
      await page.keyboard.press('Enter');
      const d=f.locator('dialog.dp-dialog');
      await expect(d.locator('[name=title]')).toHaveValue('Controle ankerplan');
      await expect(d.locator('[name=projectName]')).toHaveValue('Hal Noord');
      if(edit){
        await expect(d.locator('[data-save]')).toBeVisible();
        await d.locator('[name=title]').fill('Ongeslagen concept');
      }else{
        await expect(d.locator('[name=title]')).toBeDisabled();
        await expect(d.locator('[name=projectName]')).toBeDisabled();
        await expect(d.locator('[data-save]')).toBeHidden();
      }
      await d.locator('[data-close]').click();
      await expect(row).toContainText('Controle ankerplan');
      await row.locator('[data-work-act=menu]').tap();
      await expect(menu).toBeVisible();
      expect(await labels(menu)).toEqual(commands);
      await escape(page,menu);
      const header=f.locator('th[data-work-column=title]');
      const order=()=>f.locator('.pw-table th[data-work-column]').evaluateAll(nodes=>nodes.map(el=>el.dataset.workColumn));
      const original=await order();
      expect(original.slice(0,2)).toEqual(['title','owners']);
      await header.press('Shift+F10');
      await expect(menu).toHaveAccessibleName('Kolomacties');
      await expect(item(menu,'Kolom naar links')).toBeDisabled();
      await expect(item(menu,'Kolom links invoegen')).toHaveCount(edit?1:0);
      await item(menu,'Kolom naar rechts').click();
      await expect.poll(order).toEqual(['owners','title',...original.slice(2)]);
      await header.locator('[data-work-column-menu]').tap();
      await item(menu,'Kolom naar links').click();
      await expect.poll(order).toEqual(original);
      const after=await read();
      expect(after.projects).toEqual(before.projects);
      expect(after.planningAssignments).toEqual(before.planningAssignments);
      expect(writes).toEqual([]);
    });
  });

  test('A43 a booking action targets only the intended selection and enforces transfer rights for '+role,async({browser,request,baseURL})=>{
    await scenario({browser,request,baseURL},role,async({page,f,context,read,writes,actor})=>{
      await f.locator('[data-dp=layout]').selectOption('table');
      const row=id=>f.locator('.dp-table tbody tr[data-assignment-id="'+id+'"]');
      const menu=f.locator('.dp-context-menu'),action=key=>menu.locator('[data-context-action="'+key+'"]');
      const selected=()=>f.locator('.dp-table tbody tr.is-selected').evaluateAll(nodes=>nodes.map(n=>n.dataset.assignmentId).sort());
      await expect(row('N03')).toContainText('Maatcontrole');
      const before=await read();
      for(const id of ['N01','N02'])await row(id).locator('[data-select-id]').check();
      await row('N02').click({button:'right'});
      await expect(action('details')).toBeVisible();
      await expect.poll(selected).toEqual(['N01','N02']);
      await expect(action('edit')).toHaveCount(0);
      await expect(action('transfer')).toHaveCount(edit?1:0);
      await escape(page,menu);
      await row('N03').locator('[data-action=block-menu]').tap();
      await expect(action('details')).toBeFocused();
      await expect.poll(selected).toEqual(['N03']);
      const actions=await labels(menu);
      await escape(page,menu);
      await row('N03').press('Shift+F10');
      await expect(action('details')).toBeVisible();
      expect(await labels(menu)).toEqual(actions);
      if(!edit){
        await expect(menu.getByRole('menuitem')).toHaveCount(1);
        await expect(f.locator('[data-action=print-selection]')).toBeEnabled();
        await action('details').click();
        const dialog=f.getByTestId('dp-assignment-dialog');
        await expect(dialog.locator('[name=title]')).toHaveValue('Maatcontrole');
        await expect(dialog.locator('[name=title]')).not.toBeEditable();
        await expect(dialog.getByTestId('dp-save')).toHaveCount(0);
        await dialog.locator('.dp-dialog-close').click();
        const blocked=await context.request.post('/api/dayplanning-command',{headers:actor,data:{
          type:'transfer',operationId:crypto.randomUUID(),baseVersion:before.version,
          assignmentIds:['N03'],targetProjectId:south,detachTask:true
        }});
        expect(blocked.status()).toBe(403);
        expect((await read()).planningAssignments).toEqual(before.planningAssignments);
        expect(writes).toEqual([]);
        return;
      }
      const dialog=f.getByTestId('dp-transfer');
      await action('transfer').click();
      await expect(dialog.locator('[name=targetProjectId]')).toHaveValue(south);
      await expect(dialog.locator('[data-transfer-preview]')).toContainText('Maatcontrole');
      await expect(dialog.locator('[data-transfer-preview]')).toContainText('Hal Zuid');
      await expect(dialog.getByTestId('dp-transfer-save')).toBeEnabled();
      await dialog.getByRole('button',{name:'Annuleren',exact:true}).click();
      expect((await read()).planningAssignments).toEqual(before.planningAssignments);
      expect(writes).toEqual([]);
      await row('N03').click({button:'right'});
      await action('transfer').click();
      const [response]=await Promise.all([
        page.waitForResponse(r=>new URL(r.url()).pathname==='/api/dayplanning-command'&&r.request().method()==='POST'),
        dialog.getByTestId('dp-transfer-save').click()
      ]);
      // A successful transfer reloads the board. Chromium can discard the
      // response body before the click resolves. Verify the status, original
      // command and persisted assignments through the independent read below.
      expect(response.status()).toBe(200);
      expect(response.request().postDataJSON()).toMatchObject({type:'transfer',assignmentIds:['N03'],targetProjectId:south});
      await expect(dialog).toHaveCount(0);
      const after=await read(),source=before.planningAssignments.find(row=>row.id==='N03');
      expect(after.planningAssignments.find(row=>row.id==='N03')).toMatchObject({
        projectId:south,ganttTaskId:'',demandMode:'reservation',hours:1,employeeIds:['JAN'],startTime:'13:00'
      });
      const retained=after.planningAssignments.filter(row=>row.sourceAssignmentId===source.sourceAssignmentId);
      expect(retained).toHaveLength(1);
      expect(retained[0]).toMatchObject({projectId:north,hours:1,employeeIds:[],startTime:'',endTime:''});
      for(const old of before.planningAssignments.filter(row=>row.id!=='N03')){
        expect(after.planningAssignments.find(row=>row.id===old.id)).toEqual(old);
      }
      expect(after.projects.deptHours).toEqual(before.projects.deptHours);
      expect(writes).toEqual(['/api/dayplanning-command']);
    });
  });

  test('A43 free cells and column headers expose only applicable actions and participant rights for '+role,async({browser,request,baseURL})=>{
    await scenario({browser,request,baseURL},role,async({page,f,context,readBoard,writes,actor})=>{
      const before=await readBoard();
      await openPlanboardMore(f);
      await f.locator('[data-action=company-boards]').click();
      const grid=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
      const cell=grid.locator('td[data-r="1"][data-c="1"]'),menu=grid.locator('.pb-grid-menu');
      await expect(cell).toHaveText('Kraan 2');
      await expect(grid.locator('[data-act=print]')).toBeEnabled();
      await cell.click();
      await cell.press('Shift+F10');
      if(edit){
        await expect(menu.locator('[data-act=comment]')).toBeVisible();
        await expect(cell).toHaveAttribute('aria-selected','true');
        await escape(page,menu);
        await expect(cell).toBeFocused();
        await grid.locator('th[data-col="1"]').click({button:'right'});
        await expect(menu.locator('[data-act=rename]')).toBeVisible();
        await expect(menu.locator('[data-act=remove-column]')).toBeVisible();
        await expect(menu.locator('[data-act=remove-row],[data-act=link]')).toHaveCount(0);
        await escape(page,menu);
        const [response]=await Promise.all([
          page.waitForResponse(r=>new URL(r.url()).pathname==='/api/board-participants'&&r.request().method()==='GET'),
          grid.locator('[data-act=participants]').tap()
        ]);
        expect(response.status()).toBe(200);
        expect(new URL(response.url()).searchParams.get('boardId')).toBe(boardId);
        const participants=f.locator('[data-board-participants]');
        await expect(participants.getByRole('heading').first()).toContainText('Vrije week A43');
        await expect(participants.locator('[name=sendEmail]')).not.toBeChecked();
        await participants.getByRole('button',{name:'Sluiten',exact:true}).click();
      }else{
        await expect(menu).toHaveCount(0);
        await cell.click({button:'right'});
        await expect(menu).toHaveCount(0);
        await expect(grid.locator('[data-act=participants],[data-act=share],[data-act=save],[data-act=column]')).toHaveCount(0);
        const denied=await context.request.get('/api/board-participants?boardId='+boardId,{headers:actor});
        expect(denied.status()).toBe(403);
      }
      expect(await readBoard()).toEqual(before);
      expect(writes).toEqual([]);
    },{grid:true});
  });
}
