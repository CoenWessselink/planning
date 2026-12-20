import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
const asset=file=>fileURLToPath(new URL('../../../'+file,import.meta.url));
test('directory filters, revision history and partial role changes',async({page})=>{
  const posts=[];
  const data={canManage:true,canReadHistory:true,showActivity:true,departments:[{id:'M',name:'Montage'}],
    members:['member','planner','viewer','member'].map((role,i)=>({
      email:'member'+i+'@example.test',role,updatedAt:'v1',active:i!==3,companyAccount:i===1,
      scopeKind:i?'project':'departments',departmentIds:i?[]:['M']
    }))};
  await page.route('https://directory.test/**',async route=>{
    const req=route.request();
    if(req.isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<iframe hidden id="appFrame"></iframe>'});
    if(req.method()==='POST'){
      posts.push(req.postDataJSON());
      return posts.length===2?route.fulfill({status:409,json:{error:'Conflict'}}):route.fulfill({json:{ok:true}});
    }
    return route.fulfill({json:req.url().includes('historyFor=')?{history:[{rev_no:'R04',mail_status:'sent',created_at:'2026-01-02'}]}:data});
  });
  await page.goto('https://directory.test/');
  await page.addStyleTag({path:asset('css/project-access.css')});
  await page.evaluate(()=>{window.CWS={getCurrentUser:()=>({role:'admin'}),getState:()=>({})};});
  await page.addScriptTag({path:asset('js/core/project-access-dialogs.js')});
  await page.addScriptTag({path:asset('js/core/project-access.js')});
  await page.evaluate(()=>window.CWS_ProjectAccess.open('project'));
  const action=name=>page.locator('[data-pa-action="'+name+'"]').first().click();
  for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:900});
    expect(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await page.locator('.pa-directory-table details summary').first().click();
  await action('history');
  await expect(page.locator('#pa-body')).toContainText('R04');
  await action('overview');
  await page.check('#pa-all');
  await page.selectOption('#pa-types','staff');
  await page.selectOption('#pa-types','');
  await expect(page.locator('tbody input:checked')).toHaveCount(1);
  await page.check('#pa-all');
  await action('batch');
  await expect(page.locator('#pa-new-role option[value=manager]')).toHaveCount(0);
  await page.selectOption('#pa-new-role','planner');
  await action('apply');
  expect(posts).toHaveLength(0);
  await action('apply');
  await expect(page.locator('.pa-outcomes')).toContainText('Conflict');
  expect(posts).toEqual([0,2].map(i=>({action:'update',projectId:'project',email:'member'+i+'@example.test',role:'planner',expectedUpdatedAt:'v1',roleOnly:true})));
});

test('revision options require full project scope and save independently',async({page})=>{
  const posts=[];
  await page.route('https://directory.test/**',async route=>{
    const req=route.request();
    if(req.isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<iframe hidden id="appFrame"></iframe>'});
    if(req.method()==='POST')posts.push(req.postDataJSON());
    return route.fulfill({json:{canManage:true,canReadHistory:true,members:[{email:'member@example.test',role:'viewer',scopeKind:'project',updatedAt:'v1'}]}});
  });
  await page.goto('https://directory.test/');
  await page.addStyleTag({path:asset('css/project-access.css')});
  await page.evaluate(()=>{window.CWS={getCurrentUser:()=>({role:'admin'}),getState:()=>({})};});
  await page.addScriptTag({path:asset('js/core/project-access-dialogs.js')});
  await page.addScriptTag({path:asset('js/core/project-access.js')});
  await page.evaluate(()=>window.CWS_ProjectAccess.open('P1'));
  await page.locator('.pa-directory-table details summary').first().click();
  await page.click('[data-pa-action=edit-member]');
  const updates=page.locator('[name=revisionUpdates]'),forward=page.locator('[name=revisionForward]');
  await expect(updates).not.toBeChecked();await expect(forward).not.toBeChecked();
  await updates.check();await forward.check();await page.selectOption('#pa-scope','own');
  await expect(forward).toBeDisabled();await expect(updates).not.toBeChecked();
  await page.selectOption('#pa-scope','project');await updates.check();
  await page.click('[data-pa-action=save-edit]');
  await expect(page.locator('.pa-directory-table details summary').first()).toBeVisible();
  await page.locator('.pa-directory-table details summary').first().click();
  await expect(page.locator('[data-pa-action=edit-member]')).toBeVisible();
  expect(posts[0]).toMatchObject({revisionUpdates:true,revisionForward:false,projectId:'P1'});
});

test('only an authorized revision reader can request a forward',async({page})=>{
  const posts=[];
  await page.route('https://reader.test/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.isNavigationRequest())return route.fulfill({contentType:'text/html',path:asset('portal/revision-reader.html')});
    if(url.pathname.endsWith('revision-reader.js'))return route.fulfill({path:asset('js/portal/revision-reader.js')});
    if(url.pathname.endsWith('dayplanning-share.css'))return route.fulfill({path:asset('css/dayplanning-share.css')});
    if(url.pathname!='/api/revision-deliveries')return route.abort();
    if(req.method()==='POST'){posts.push(req.postDataJSON());return route.fulfill({json:{mailStatus:'sent'}});}
    return route.fulfill({json:{delivery:{canForward:url.searchParams.get('id')==='ok',acknowledgedAt:'2026-12-12',projectId:'P1'},revision:{revNo:'R04'}}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('https://reader.test/?id=deny&lang=nl');
  await expect(page.locator('#meta')).toContainText('R04');
  await expect(page.locator('details')).toHaveCount(0);
  await page.goto('https://reader.test/?id=ok&lang=nl');
  await page.click('summary');await page.fill('input','member@example.test');await page.click('form button');
  await expect(page.locator('form p')).toContainText('verzonden');
  expect(posts).toEqual([{action:'forward',id:'ok',recipient:'member@example.test',sendEmail:true}]);
});

import assert from 'node:assert/strict';
test('compact invitations, roles, duplicate protection and work package sharing',async({page:p})=>{
 const calls=[],errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 const data={canManage:true,candidates:[{email:'anna@example.org',displayName:'Anna',departmentIds:['d'],companyName:'Tasche'},{email:'direct@example.org',hasCompanyAccess:true}],departments:[{id:'d',name:'Montage'}],members:[{email:'act@example.org',role:'viewer',active:true,updatedAt:'x'}],invitations:[{email:'new@example.org',status:'pending',id:'i'}]}
 await p.route('**/*',r=>{
  if(r.request().url()==='https://test.local/')return r.fulfill({contentType:'text/html',body:'<iframe id="appFrame"></iframe>'})
  if(r.request().method()==='POST'){
   const x=r.request().postDataJSON();calls.push(x)
   if(x.email==='fail@example.org')return r.fulfill({status:400,json:{error:'test failure'}})
   return r.fulfill({json:{ok:true,deliveryStatus:'sent',emailSent:true,shareUrl:'https://test.local/link'}})
  }
  return r.fulfill({json:r.request().url().includes('project-members')?data:{shares:[]}})
 })
 await p.goto('https://test.local/')
 await p.addStyleTag({path:asset('css/project-access.css')})
 await p.evaluate(()=>{window.CWS={getCurrentUser:()=>({role:'admin'}),getState:()=>({projects:{byId:{p:{name:'Indigo te Deventer'}}},planningAssignments:[{id:'a',title:'Montage',projectId:'p',employeeIds:['r']}]})};window.CWS_DayPlanningModel={list:s=>s.planningAssignments,resources:()=>[{id:'r',name:'Anna',email:'anna@example.org'}],addDays:()=>'2030-01-01'};window.CWS_InteractivePlanning={canEditDepartment:()=>true}})
 for(const file of ['project-access-dialogs','project-access','dayplanning_commands','dayplanning_dialogs'])await p.addScriptTag({path:asset('js/core/'+file+'.js')})
 const q=s=>p.locator(s)
 async function snap(name){
  const dims=await q('dialog').evaluate(d=>[d.clientWidth,d.scrollWidth,d.clientHeight,d.scrollHeight])
  assert.equal(dims[0],dims[1])
   }
 await p.evaluate(()=>CWS_ProjectAccess.open('p'))
 await snap('overview')
 await q('[data-pa-action=invite]').click()
 for(const val of ['ACT','direct','new']){
  await q('#pa-search').fill(val+'@example.org')
  assert(await q('#pa-matches button').isDisabled())
 }
 await q('#pa-search').fill('Anna')
 await q('#pa-search').press('Enter')
 await q('#pa-picked select').selectOption('planner')
 await p.evaluate(()=>{let d=new DataTransfer();d.setData('text','ANNA@example.org; fail@example.org, b@example.org');document.querySelector('#pa-search').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d}))})
 await snap('invite')
 assert.equal(await q('#pa-picked select').count(),3)
 await p.setViewportSize({width:375,height:700})
 await snap('phone')
 await q('[data-pa-action=send-invites]').click()
 await p.getByText('test failure',{exact:false}).first().waitFor()
 assert.deepEqual(calls.map(c=>c.projectRole),['planner','viewer','viewer'])
 await q('[data-pa-action=done]').click()
 await p.evaluate(()=>{CWS_DayPlanningDialogs.openShare(['a'])})
 await q('[name=email]').fill('Anna')
 await q('[data-add]').click()
 await q('[name=requireConfirmation]').selectOption('true')
 await q('[name=email]').fill('ANNA@example.org; b@example.org')
 await q('[data-testid=dp-send-share]').click()
 await expect(q('.dp-share-result')).toHaveCount(2)
  assert(calls.length===5&&calls[3].requireConfirmation&&!calls[4].requireConfirmation)
 await q('[data-testid=dp-send-share]').click()
 await expect(q('.dp-dialog-errors')).toBeVisible()
 assert(calls.length===5&&!errors.length)
 await q('.dp-dialog-close').click()
 await p.evaluate(()=>CWS_ProjectAccess.open('p'))
 await snap('mobileOverview')
 await q('[data-pa-action=invite]').click()
 await q('#pa-group summary').click()
 await q('#pa-dept-filter').selectOption('d')
 await q('#pa-matches button').click()
 await q('#pa-options summary').click()
 await q('#pa-scope').selectOption('departments')
 await q('[data-pa-action=send-invites]').click()
 await q('#pa-error').waitFor()
 assert.equal(calls.length,5)
 await q('[name=departmentIds]').check()
 await q('#pa-message').evaluate(n=>n.value='test')
 await q('[data-pa-action=send-invites]').click()
 await q('[data-pa-action=done]').waitFor()
 assert.deepEqual(calls[5].departmentIds,['d'])
 assert.equal(calls[5].personalMessage,'test')
 await q('[data-pa-action=done]').click()
 data.canManage=false
 await p.evaluate(()=>CWS_ProjectAccess.open('p','invite'))
 assert.equal(await q('#pa-search').count(),0)
 assert.equal(await q('[data-pa-action=invite]').count(),0)
 assert.equal(errors.length,0)

});
