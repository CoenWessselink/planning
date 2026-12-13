import path from 'node:path';
import {test,expect} from '@playwright/test';

test('sender picks approved groups, sees distinct recipients and never sends after a company switch',async({page})=>{
  const posts=[];
  await page.route('**/rev-fixture/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.route('**/api/project-members?**',route=>route.fulfill({json:{ok:true,
    candidates:[{email:'one@example.test',displayName:'Eva',departmentIds:['D1'],hasCompanyAccess:true},
      {email:'TWO@example.test',displayName:'Max',hasCompanyAccess:true},
      {email:'hidden@example.test',displayName:'Excluded',hasCompanyAccess:false}],
    members:[{email:'One@example.test',active:true,scopeKind:'project'},{email:'guest@example.test',active:true,scopeKind:'project'},
      {email:'old@example.test',active:true,scopeKind:'project',expiresAt:'2000-01-01'}],
    departments:[{id:'D1',name:'Montage'}]}}));
  await page.route('**/api/revision-deliveries*',route=>{
    if(route.request().method()==='GET')return route.fulfill({json:{ok:true,deliveries:posts.map((post,i)=>({
      recipient:post.recipient,mailStatus:i===0?'delivered':'sent',expiresAt:'2099-12-01',acknowledgedAt:i===1?'2026-01-01':null
    }))}});
    const data=route.request().postDataJSON();posts.push(data);
    return route.fulfill({json:{ok:true,delivery:{mailStatus:'not_requested'}}});
  });
  await page.goto('/rev-fixture/');
  await page.addScriptTag({path:path.resolve('js/core/revision-sharing.js')});
  await page.evaluate(()=>{
    window.scope='c1';
    window.CWSCompany={get:()=>({companyId:window.scope,email:'a@example.test'}),fetch:window.fetch.bind(window)};
    window.CWS={getState:()=>({settings:{tables:{employees:[{id:'a',email:'one@example.test'},{id:'b',email:'two@example.test'},{id:'c',email:'hidden@example.test'}]},
      datasets:{teams:{order:['t'],byId:{t:{name:'Team Zuid',employeeIds:['a','b','c']}}}}}})};
    window.CWSRevisionSharing.open(document,'project',{id:'rev2',revNo:'R02'});
  });
  const group=page.getByRole('combobox'),add=page.getByRole('button',{name:'Ontvangers toevoegen'});
  await group.selectOption({label:'Afdeling · Montage (1)'});
  await add.click();
  await group.selectOption({label:'Ploeg · Team Zuid (2)'});
  await add.click();
  await expect(page.getByText('Geselecteerd · 2 / 3')).toBeVisible();
  await expect(page.getByText('Excluded')).toHaveCount(0);
  await page.getByRole('button',{name:'Delen',exact:true}).click();
  await expect(page.getByText(/Ontvangers 2 · Aflevering bevestigd 1 · Ontvangst bevestigd 1/)).toBeVisible();
  expect(posts.map(p=>p.recipient)).toEqual(['one@example.test','two@example.test']);
  expect(posts.every(p=>p.action==='share'&&p.revisionId==='rev2'&&!p.sendEmail)).toBe(true);
  await page.getByRole('button',{name:'Delen',exact:true}).click();
  await page.evaluate(()=>{window.scope='c2'});
  await page.getByRole('button',{name:'Delen',exact:true}).click();
  expect(posts.length).toBe(2);
});
for(const [locale,compare] of [['nl','Vergelijken met'],['de','Vergleichen mit'],['en','Compare with']]){
  test('compare preserved schedule, names and order against an earlier revision '+locale,async({page})=>{
    const make=(i,rows)=>({id:'r'+i,sequence:i,revNo:'R0'+i,snapshot:{rows,sched:{a:{start:'2026-12-0'+i,hours:i}}}});
    const a={id:'a',name:'Montage'},b={id:'b',name:'Hijsen'};
    const revisions=[make(3,[b,{...a,name:'Montage Noord'},{id:'x',name:'<img onerror=alert()>'}]),make(2,[a,b]),make(1,[a,b,{id:'z',name:'Tekenen'}])];
    await page.route('**/rev-fixture/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await page.route('**/api/revisions?**',route=>route.fulfill({json:{ok:true,projectId:'P',revisions}}));
    await page.goto('/rev-fixture/');
    await page.addScriptTag({path:path.resolve('js/core/revision-comparison.js')});
    await page.evaluate(async lang=>{
      window.CWSLocale={get:()=>lang};window.CWSCompany={fetch:window.fetch.bind(window)};
      await window.CWSCompareRevision(document,'P',{id:'r3',revNo:'R03'});
    },locale);
    const dialog=page.getByRole('dialog');
    await expect(dialog).toContainText('R02 → R03');
    await expect(dialog).toContainText('2026-12-02');
    await expect(dialog).toContainText('2026-12-03');
    await expect(dialog.locator('img')).toHaveCount(0);
    await dialog.getByRole('combobox',{name:compare}).selectOption('r1');
    await expect(dialog).toContainText('R01 → R03');
    await expect(dialog).toContainText('Tekenen');
    await dialog.getByRole('searchbox').fill('2026-12-01');
    await expect(dialog.locator('tbody tr')).toHaveCount(1);
    await expect(dialog.locator('tbody')).toContainText('2026-12-03');
  });
}

test('comparison seeks an archived Gantt revision directly and appends older choices on demand',async({page})=>{
  const revisions=[3,2,1].map(n=>({id:'r'+n,sequence:n,revNo:'R0'+n,snapshot:{rows:[{id:'m',name:'Montage '+n}]}}));
  const requests=[];
  await page.route('**/rev-fixture/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.route('**/api/revisions?**',route=>{
    const before=new URL(route.request().url()).searchParams.get('before');
    requests.push(before);
    return route.fulfill({json:{ok:true,projectId:'P',revisions:before==='4'?revisions.slice(0,2):revisions.slice(2),nextBefore:before==='4'?2:null}});
  });
  await page.goto('/rev-fixture/');
  await page.addScriptTag({path:path.resolve('js/core/revision-comparison.js')});
  await page.evaluate(async()=>{
    window.CWSCompany={fetch:window.fetch.bind(window)};
    await window.CWSCompareRevision(document,'P',{id:'r3',revNo:'R03',sequence:3});
  });
  const modal=page.getByRole('dialog');
  await modal.getByRole('button',{name:'Oudere revisies laden'}).click();
  await modal.getByRole('combobox').selectOption('r1');
  await expect(modal).toContainText('Montage 1');
  await expect(modal).toContainText('Montage 3');
  await expect(modal.getByRole('button',{name:'Oudere revisies laden'})).toHaveCount(0);
  expect(requests).toEqual(['4','2']);
});
