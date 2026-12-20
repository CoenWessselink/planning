import {test,expect} from '@playwright/test';

test('opening participants loads the actual dialog only on demand and retains its invitation controls',async({page})=>{
  const downloads=[],posts=[];
  page.on('request',request=>{if(request.url().includes('/project-access-dialogs.js'))downloads.push(request.url());});
  await page.route('**/cws-project-access-fixture/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><iframe hidden id="appFrame"></iframe>'}));
  await page.route('**/api/project-members*',route=>route.fulfill({json:{canManage:true,departments:[{id:'M',name:'Montage'}],members:[{email:'member@example.test',displayName:'Bram Vos',role:'viewer',scopeKind:'project',active:true}],invitations:[],candidates:[{email:'planner@example.test',displayName:'Anna de Vries',departmentIds:['M']}],seats:{limit:5,active:1,pending:0,available:4}}}));
  await page.route('**/api/invitations*',async route=>{posts.push(route.request().postDataJSON());await route.fulfill({json:{ok:true,deliveryStatus:'sent',emailSent:true}});});
  await page.goto('/cws-project-access-fixture/');
  await page.addStyleTag({url:'/css/project-access.css'});
  await page.evaluate(()=>{
    window.CWSCompany={get:()=>({companyId:'test',email:'admin@example.test'})};
    window.CWS={getCurrentUser:()=>({role:'admin',email:'admin@example.test'}),getState:()=>({projects:{byId:{P:{id:'P',name:'Hal Noord'}}}})};
  });
  await page.addScriptTag({url:'/js/core/project-access.js'});
  expect(downloads).toEqual([]);expect(await page.evaluate(()=>CWS_ProjectAccess.canManage('P'))).toBe(true);
  await page.evaluate(()=>CWS_ProjectAccess.open('P'));
  const dialog=page.locator('#projectAccessDialog');await expect(dialog).toBeVisible();await expect(dialog).toContainText('Bram Vos');expect(downloads).toHaveLength(1);
  await dialog.locator('[data-pa-action=invite]').click();await expect(dialog.locator('#pa-search')).toBeVisible();expect(posts).toEqual([]);
  await dialog.locator('[data-pa-action=close]').click();
  await page.evaluate(()=>CWS_ProjectAccess.open('P','invite'));await expect(dialog).toBeVisible();await expect(dialog).toContainText('Hal Noord');expect(downloads).toHaveLength(1);expect(posts).toEqual([]);
});
