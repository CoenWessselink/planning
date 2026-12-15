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
  await page.addScriptTag({path:asset('js/core/project-access.js')});
  await page.evaluate(()=>window.CWS_ProjectAccess.open('project'));
  const action=name=>page.locator('[data-pa-action="'+name+'"]').first().click();
  for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:900});
    expect(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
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
  await page.addScriptTag({path:asset('js/core/project-access.js')});
  await page.evaluate(()=>window.CWS_ProjectAccess.open('P1'));
  await page.click('[data-pa-action=edit-member]');
  const updates=page.locator('[name=revisionUpdates]'),forward=page.locator('[name=revisionForward]');
  await expect(updates).not.toBeChecked();await expect(forward).not.toBeChecked();
  await updates.check();await forward.check();await page.selectOption('#pa-scope','own');
  await expect(forward).toBeDisabled();await expect(updates).not.toBeChecked();
  await page.selectOption('#pa-scope','project');await updates.check();
  await page.click('[data-pa-action=save-edit]');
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

test('R04 copies a project role and scope without silently changing expiry or revision settings',async({page})=>{
  const posts=[];
  const data={canManage:true,canReadHistory:true,departments:[{id:'M',name:'Montage'}],
    members:[{email:'target@example.test',role:'viewer',scopeKind:'project',updatedAt:'v1',active:true,expiresAt:'2030-01-15T23:59:59.999Z',revisionUpdates:false,revisionForward:false},
      {email:'source@example.test',role:'planner',scopeKind:'departments',departmentIds:['M'],updatedAt:'v2',active:true},
      {email:'inactive@example.test',role:'manager',scopeKind:'project',active:false}]};
  await page.route('https://directory.test/**',async route=>{
    const req=route.request();
    if(req.isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<iframe hidden id="appFrame"></iframe>'});
    if(req.method()==='POST')posts.push(req.postDataJSON());
    return route.fulfill({json:data});
  });
  await page.goto('https://directory.test/');
  await page.addStyleTag({path:asset('css/project-access.css')});
  await page.evaluate(()=>{window.CWS={getCurrentUser:()=>({role:'admin'}),getState:()=>({})};});
  await page.addScriptTag({path:asset('js/core/project-access.js')});
  await page.evaluate(()=>window.CWS_ProjectAccess.open('P1'));
  await page.locator('[data-pa-action=edit-member]').first().click();
  await expect(page.locator('#pa-copy-rights option')).toHaveCount(2);
  await page.selectOption('#pa-profile','own');
  await expect(page.locator('#pa-role')).toHaveValue('member');
  await expect(page.locator('#pa-scope')).toHaveValue('own');
  await page.selectOption('#pa-copy-rights','0');
  await expect(page.locator('#pa-role')).toHaveValue('planner');
  await expect(page.locator('#pa-scope')).toHaveValue('departments');
  await expect(page.locator('[name=departmentIds][value=M]')).toBeChecked();
  await expect(page.locator('[name=accessExpiresAt]')).toHaveValue('2030-01-15');
  expect(posts).toHaveLength(0);
  await page.click('[data-pa-action=save-edit]');
  await expect.poll(()=>posts.length).toBe(1);
  expect(posts[0]).toMatchObject({email:'target@example.test',role:'planner',scopeKind:'departments',departmentIds:['M'],expiresAt:'2030-01-15T23:59:59.999Z',revisionUpdates:false,revisionForward:false,expectedUpdatedAt:'v1'});
});
