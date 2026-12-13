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
