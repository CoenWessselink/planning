import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const admin='local-admin@cws.test';
const identity=(baseURL,email=admin,companyId='')=>({
  Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,
  ...(companyId?{'X-CWS-Company':companyId,Cookie:'cws_company='+companyId}:{})
});
async function create(request,baseURL) {
  const account=await request.post('/api/platform',{
    headers:identity(baseURL),data:{name:'QR '+crypto.randomUUID(),ownerEmail:admin,status:'active'}
  });
  expect(account.status(),await account.text()).toBe(201);
  const {company}=await account.json(),headers=identity(baseURL,admin,company.id);
  const before=await request.get('/api/state?payload=raw-state',{headers});
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P-A','P-B'],byId:{},deptHours:[]};
  state.departments={order:['MONT'],byId:{MONT:{id:'MONT',name:'Montage',active:true,color:'c1'}}};
  state.settings.tables.departments=Object.values(state.departments.byId);
  for (const id of state.projects.order) {
    state.projects.byId[id]={id,nr:id,name:'Project '+id,status:'In te plannen',start:'2026-12-07'};
    state.ganttV2.byProject[id]={rows:[{id:id+'-1',name:'Montage '+id,type:'task',department:'MONT',start:'2026-12-07',end:'2026-12-07',duration:1}],sched:{[id+'-1']:{start:'2026-12-07',end:'2026-12-07',workdays:1}}};
  }
  const saved=await request.put('/api/state',{headers,data:{baseVersion:Number(before.headers()['x-cws-version']),state}});
  expect(saved.ok(),await saved.text()).toBe(true);
  return company;
}

const link=(baseURL,company,id='P-B')=>new URL('/app/?app=gantt&projectId='+id+'&qrCompany='+company.id,baseURL).href;

async function select(context,baseURL,company) {
  const result=await context.request.post('/api/companies',{headers:identity(baseURL),data:{action:'select',companyId:company.id}});
  expect(result.ok(),await result.text()).toBe(true);
}

async function selected(page,id) {
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await expect.poll(()=>page.evaluate(()=>document.querySelector('#appFrame').contentWindow.CWS_GanttFrameAPI?.getProjectId())).toBe(id);
  await expect.poll(()=>new URL(page.url()).searchParams.has('qrCompany')).toBe(false);
  await expect(page.locator('body')).not.toHaveAttribute('data-company-blocked','true');
}

test('QR opens the live project and exports locally on desktop and phone without invitation or session data',async({page,context,request,baseURL},info)=>{
  const company=await create(request,baseURL);
  await select(context,baseURL,company);
  await page.goto('/app/?app=gantt&projectId=P-B&private=keep-out#no-secret');
  await selected(page,'P-B');
  const dialog=page.locator('#cws-project-qr');
  const outbound=[];
  page.on('request',req=>{if(!req.url().startsWith(baseURL+'/')&&!req.url().startsWith('data:'))outbound.push(req.url());});
  await page.frameLocator('#appFrame').locator('[data-project-qr]').click();
  await expect(dialog).toContainText('Project P-B');
  const url=await dialog.locator('a').getAttribute('href');
  expect(url).toBe(link(baseURL,company));
  expect(await dialog.locator('canvas').evaluate(canvas=>canvas.width)).toBeGreaterThanOrEqual(1024);
  const download=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'PNG opslaan'}).click();
  const png=await download;
  expect(png.suggestedFilename()).toBe('CWS-QR-P-B.png');
  await png.saveAs(info.outputPath('qr.png'));
  await page.emulateMedia({media:'print'});
  await expect(dialog.locator('canvas')).toBeVisible();
  await expect(page.locator('#appFrame')).toBeHidden();
  await page.emulateMedia({media:'screen'});
  expect(outbound).toEqual([]);
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});
  await page.goto(url);
  await selected(page,'P-B');
  await page.locator('#mobileDock [data-mobile-action=more]').click();
  await page.locator('#mobileSheet [data-mobile-action=qr]').click();
  await expect(dialog.locator('a')).toHaveAttribute('href',url);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.setViewportSize({width:844,height:390});
  await expect(dialog.locator('canvas')).toBeVisible();
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test('QR cannot switch the selected company or open a missing project, duplicate address or ungranted project',async({page,context,request,baseURL,browser})=>{
  const company=await create(request,baseURL);
  await select(context,baseURL,company);
  for(const url of [link(baseURL,{id:'different'}),link(baseURL,company,'missing'),link(baseURL,company)+'&projectId=P-A']){
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-company-blocked','true');
    await expect(page.locator('#appFrame')).toBeHidden();
  }
  const email='qr-'+crypto.randomUUID()+'@example.test';
  const invitation=await request.post('/api/invitations',{headers:identity(baseURL,admin,company.id),
    data:{email,displayName:'QR guest',projectId:'P-B',projectRole:'viewer',scopeKind:'project'}});
  expect(invitation.status(),await invitation.text()).toBe(201);
  const token=new URL((await invitation.json()).inviteUrl).searchParams.get('token');
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try {
    const accepted=await guest.request.post('/api/invitations',{headers:identity(baseURL,email),data:{action:'accept',token}});
    expect(accepted.ok(),await accepted.text()).toBe(true);
    const phone=await guest.newPage();
    await phone.goto(link(baseURL,company));
    await selected(phone,'P-B');
    expect(await phone.evaluate(()=>CWSProjectQR.canShow())).toBe(false);
    await phone.goto(link(baseURL,company,'P-A'));
    await expect(phone.locator('body')).toHaveAttribute('data-company-blocked','true');
    await expect(phone.locator('#appFrame')).toBeHidden();
  } finally {await guest.close();}
});

test('after sign-in a user with several memberships must confirm selection before opening the QR project',async({page,context,request,baseURL})=>{
  const company=await create(request,baseURL);
  await create(request,baseURL);
  await context.clearCookies();
  await page.goto(link(baseURL,company));
  const choice=page.locator('dialog.cws-project-qr');
  await expect(choice).toContainText(company.name);
  expect((await context.cookies()).find(c=>c.name==='cws_company')).toBeUndefined();
  await choice.getByRole('button',{name:'Openen'}).click();
  await selected(page,'P-B');
  expect(await page.evaluate(()=>CWSCompany.get().companyId)).toBe(company.id);
});
