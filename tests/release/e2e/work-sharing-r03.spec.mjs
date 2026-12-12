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

test('mobile board recipient reads the publication note as plain text with no edit action',async({page})=>{
  await page.setViewportSize({width:320,height:750});
  const methods=[];
  await page.route('**/api/planboard-revisions*',route=>{
    methods.push(route.request().method());
    return route.fulfill({json:{ok:true,acknowledgedAt:'2026-12-11T12:00:00Z',
      revision:{name:'Montage',revNo:'R01',presentation:{scope:'full-board',note:'Controleer <b>hal A</b>.'},
        document:{columns:[{id:'task',name:'Taak',width:650}],rows:[{id:'a',cells:{task:'Montage'}}]}}}});
  });
  await page.goto('/revisie/?kind=planboard&id=demo&lang=nl');
  await expect(page.locator('.revision-message')).toHaveText('Controleer <b>hal A</b>.');
  await expect(page.locator('.revision-message b')).toHaveCount(0);
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('table')).toContainText('Montage');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(methods).toEqual(['GET']);
});
