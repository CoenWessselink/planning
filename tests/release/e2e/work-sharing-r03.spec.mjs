import {test, expect} from '@playwright/test';

async function fixture(page, width, lang='nl'){
  await page.setViewportSize({width,height:750});
  await page.route('**/cws-work-fixture/',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<link rel="stylesheet" href="/css/r02.css"><body class="r02-workflow" data-cp-module="mijnwerk"><div id="cpRoot"></div><iframe hidden id="appFrame"></iframe>'}));
  await page.goto('/cws-work-fixture/');
  await page.evaluate(lang=>{
    window.CWSLocale={get:()=>lang};
    window.CWSCompany={get:()=>({companyId:'demo'}),fetch:fetch.bind(window)};
  },lang);
}

test('small screens keep work fields readable and only save hours after explicit submission',async({page},info)=>{
  await fixture(page,320);
  await page.addStyleTag({url:'/css/workflows-r02.css'});
  await page.addStyleTag({url:'/css/personal-work.css'});
  await page.addScriptTag({url:'/js/core/personal-work.js'});
  const work={project:{name:'Montagehal Noord',nr:'24'},title:'Dakliggers monteren',departmentName:'Montage',location:'Hal A',date:'2026-12-16',
    people:[{name:'Bram Vos'}],resources:[{id:'H01',name:'Hoogwerker',quantity:1,unit:'st.'}],requirements:[]};
  const records=[{kind:'receipt',current:false,recorded_at:'2026-12-14T09:00:00Z'}],posts=[];
  await page.route('**/api/personal-work*',async route=>{
    if(route.request().method()==='POST'){
      const input=route.request().postDataJSON();posts.push(input);
      records.push({...input,recorded_at:'2026-12-16T12:15:00Z',current:true});
    }
    await route.fulfill({json:{ok:true,work,fingerprint:'work-1',records}});
  });
  await page.evaluate(()=>{
    document.querySelector('#cpRoot').innerHTML='<div class="cp-scroll"><table class="cp-table"><thead><tr><th>Taak</th></tr></thead><tbody><tr data-assignment-id="a"><td>Dakliggers monteren</td></tr></tbody></table></div>';
  });
  await expect(page.locator('td')).toHaveAttribute('data-work-field','Taak');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(()=>CWSPersonalWork.open('a'));
  const workOrder=page.getByRole('dialog');
  await expect(workOrder).toContainText('Planning gewijzigd');
  await expect(workOrder).toContainText('Montagehal Noord');
  await page.screenshot({path:info.outputPath('work-order-320.png')});
  expect(await workOrder.evaluate(e=>e.scrollWidth-e.clientWidth)).toEqual(0);
  expect(posts).toHaveLength(0);
  await workOrder.getByRole('button',{name:'Opslaan'}).click();
  await expect(workOrder.locator('.pw-summary')).toContainText('Ontvangst bevestigd');
  await expect(workOrder.getByRole('combobox')).toHaveValue('hours');
  await workOrder.getByRole('spinbutton').fill('90');
  await expect(workOrder.locator('form')).toContainText('1:30');
  await workOrder.getByRole('button',{name:'Opslaan'}).click();
  await expect(workOrder.locator('.pw-summary')).toContainText('1:30');
  expect(posts.map(p=>[p.kind,p.assignmentId,p.fingerprint,p.minutes])).toEqual([['receipt','a','work-1',null],['hours','a','work-1',90]]);
});

test('filtering project members and invitations never grants management rights',async({page})=>{
  await fixture(page,360,'de');
  await page.addStyleTag({url:'/css/project-access.css'});
  await page.route('**/api/project-members?**',r=>r.fulfill({json:{ok:true,canManage:false,
    members:[{email:'worker@example.test',role:'viewer',active:true}],
    invitations:[{email:'other@example.test',status:'pending'}]}}));
  await page.addScriptTag({url:'/js/core/project-access.js'});
  await page.evaluate(()=>CWS_ProjectAccess.open('project'));
  const dialog=page.getByRole('dialog');
  await expect(dialog.locator('.pa-person:visible')).toHaveCount(2);
  await dialog.getByRole('searchbox').fill('worker');
  await expect(dialog.locator('.pa-person:visible')).toHaveCount(1);
  await expect(dialog.locator('[data-pa-action="invite"], [data-pa-action="edit-member"], [data-pa-action="revoke-invite"]')).toHaveCount(0);
  await dialog.getByRole('searchbox').fill('');
  await expect(dialog.locator('.pa-person:visible')).toHaveCount(2);
  expect(await dialog.evaluate(e=>e.scrollWidth-e.clientWidth)).toBe(0);
});

test('revision comparison presents authorised before and after values',async({page})=>{
  await fixture(page,360,'en');
  await page.addScriptTag({url:'/js/core/revision-sharing.js'});
  await page.addScriptTag({url:'/js/core/revision-comparison.js'});
  await page.route('**/api/revisions?**',r=>r.fulfill({json:{ok:true,changes:{
    previousId:'prev',rows:{edited:[{id:'t',fields:['duration']}],added:[],removed:[]}}}}));
  await page.evaluate(async()=>{
    const row=(id,revNo,duration)=>({id,revNo,snapshot:{rows:[{id:'t',name:'Montage',duration}]}});
    const old=row('prev','R01',2),next=row('now','R02',3);
    await CWSCompareRevision(document,'p',next,[old,next]);
  });
  await expect(page.getByRole('dialog')).toContainText('R01 → R02');
  await expect(page.getByRole('dialog')).toContainText('duration · 2 → 3');
});

test('full-board notice and optional recipient note stay separate from access scope',async({page},info)=>{
  await fixture(page,390);
  await page.addStyleTag({url:'/css/planboard-grid.css'});
  await page.addScriptTag({url:'/js/core/planboard-publication.js'});
  await page.evaluate(()=>{
    window.submissions=[];
    CWSBoardPublication.open({board:{boardId:'demo',name:'Montage',version:4,document:{view:'list'}},
      owner:document.body,email:'planner@example.test',contextValid:()=>true,api:async(path,body)=>{
        if(body){submissions.push(body);return {revision:{sequence:1,revNo:'R01'},deliveries:[]};}
        return path.startsWith('/api/files')?{files:[]}:{revisions:[]};
      }});
  });
  const form=page.locator('dialog form').first();
  await form.locator('[name=recipients]').fill('user@example.test,USER@example.test');
  await expect(form).toContainText('Ontvangers · 1');
  await form.locator('summary').filter({hasText:'Toelichting voor ontvangers'}).click();
  await form.locator('textarea').fill('Controleer de ochtendploeg.');
  expect(await form.evaluate(f=>f.checkValidity())).toBe(false);
  await form.locator('input[required]').check();
  await page.screenshot({path:info.outputPath('board-share-390.png')});
  expect(await page.locator('dialog').evaluate(e=>e.scrollWidth-e.clientWidth)).toEqual(0);
  await form.getByRole('button',{name:'Volledig bord publiceren'}).click();
  const result=await page.evaluate(()=>window.submissions);
  expect(result).toHaveLength(1);
  expect(result[0].originalRecipients).toEqual(['user@example.test']);
  expect(result[0].presentation).toEqual({scope:'full-board',view:'list',note:'Controleer de ochtendploeg.'});
});

test('mobile board recipient reads the publication note as plain text with no edit action',async({browser,request,baseURL})=>{
  const boardId=crypto.randomUUID(),recipient='reader-'+boardId+'@example.test';
  const note='Controleer <b>hal A</b>.',endpoint='/api/planboard-revisions';
  const post=async(path,data,status=200)=>{
    const response=await request.post(path,{headers:{Origin:baseURL},data});
    expect(response.status(),await response.text()).toBe(status);
    return response.json();
  };
  const {company}=await post('/api/platform',{name:'Read-only '+boardId,ownerEmail:'local-admin@cws.test',status:'active'},201);
  await post('/api/companies',{action:'select',companyId:company.id});
  const headers={Origin:baseURL,'X-CWS-Company':company.id};
  const board={name:'Montage',boardId,version:0,action:'create',requestId:crypto.randomUUID(),
    document:{view:'list',columns:[{id:'task',name:'Taak',width:650}],rows:[{id:'a',cells:{task:'Montage'}}]}};
  const created=await request.post('/api/planboards',{headers,data:board});
  expect(created.status(),await created.text()).toBe(200);
  const published=await request.post(endpoint,{headers,data:{action:'publish',boardId,requestId:crypto.randomUUID(),
    version:1,originalRecipients:[recipient],sendEmail:false,presentation:{scope:'full-board',view:'list',note}}});
  expect(published.status(),await published.text()).toBe(201);
  const {id}= (await published.json()).deliveries[0],url=endpoint+'?id='+id;
  const guest=await browser.newContext({baseURL,viewport:{width:320,height:750},extraHTTPHeaders:{'X-CWS-Local-User-Email':recipient}});
  try{
    const ack=await guest.request.post(endpoint,{headers:{Origin:baseURL},data:{action:'acknowledge',id}});
    expect(ack.status()).toBe(200);
    expect((await ack.json()).acknowledgedAt).toBeTruthy();
    const page=await guest.newPage(),api=[];
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(path.startsWith('/api/'))api.push([req.method(),path]);
    });
    await page.goto('/revisie/?kind=planboard&id='+id+'&lang=nl');
    await expect(page.locator('.revision-message')).toHaveText(note);
    await expect(page.locator('.revision-message b')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('Ontvangst bevestigd');
    await expect(page.getByRole('table')).toContainText('Montage');
    const toolbar=page.getByRole('toolbar',{name:'Planningweergave en zoom'});
    await expect(page.getByRole('button')).toHaveCount(5);
    expect(await toolbar.locator('button').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label'))))
      .toEqual(['Uitzoomen','Inzoomen','Normaal','Passend','Volledig scherm']);
    await expect(page.locator('input,textarea,[contenteditable=true],form')).toHaveCount(0);
    await toolbar.getByRole('button',{name:'Inzoomen'}).click();
    await expect(toolbar.locator('[data-board-zoom-value]')).toHaveText('125%');
    await toolbar.getByRole('button',{name:'Normaal'}).click();
    await expect(toolbar.locator('[data-board-zoom-value]')).toHaveText('100%');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(api).toEqual([['GET',endpoint]]);
    const denied=await guest.request.post('/api/planboards',{headers,data:{
      ...board,action:'save',requestId:crypto.randomUUID(),version:1,name:'Unauthorized'
    }});
    expect(denied.status()).toBe(403);
    const wrong=await guest.request.get(url,{headers:{'X-CWS-Local-User-Email':'other-'+recipient}});
    expect(wrong.status()).toBe(404);
    expect(await wrong.text()).not.toContain(note);
    const revoked=await request.post(endpoint,{headers,data:{action:'revoke',id}});
    expect(revoked.status(),await revoked.text()).toBe(200);
    expect((await guest.request.get(url)).status()).toBe(404);
    await page.reload();
    await expect(page.getByRole('status')).toContainText('niet beschikbaar');
    await expect(page.locator('.revision-message,table,[data-board-reader-controls]')).toHaveCount(0);
    expect(api).toEqual([['GET',endpoint],['GET',endpoint]]);
  }finally{await guest.close();}
});
