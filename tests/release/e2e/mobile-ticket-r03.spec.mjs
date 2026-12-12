import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {randomUUID} from 'node:crypto';
test('local employee can read own ticket, register time, scan QR and confirm',async({page,context,request,baseURL},info)=>{
  const origin=new URL(baseURL).origin;
  const ownerEmail='employee-'+randomUUID()+'@example.test';
  const tenant=await request.post('/api/platform',{
    headers:{Origin:origin,'X-CWS-Local-User-Email':'local-admin@cws.test'},
    data:{name:'Werkbon demo',ownerEmail,status:'active'}
  });
  expect(tenant.ok(),await tenant.text()).toBe(true);
  const {company}=await tenant.json();
  const enabled=await request.patch('/api/platform',{
    headers:{Origin:origin,'X-CWS-Local-User-Email':'local-admin@cws.test'},
    data:{companyId:company.id,moduleIds:['*','mijnwerk']}
  });
  expect(enabled.ok(),await enabled.text()).toBe(true);
  const identity={'X-CWS-Local-User-Email':ownerEmail};
  await context.setExtraHTTPHeaders(identity);
  const selected=await context.request.post('/api/companies',{headers:{...identity,Origin:origin},data:{action:'select',companyId:company.id}});
  expect(selected.ok(),await selected.text()).toBe(true);
  const headers={...identity,Origin:origin,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const old=await request.get('/api/state?payload=raw-state',{headers});
  const version=Number(old.headers()['x-cws-version']);
  const st=JSON.parse(DEFAULT_STATE_JSON);
  const depts=[{id:'EN',name:'Montage',active:true}];
  st.settings.tables.departments=depts;st.departments={order:['EN'],byId:{EN:depts[0]}};
  const people=[{id:'E1',name:'Monteur',email:ownerEmail,dept:'EN',daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];
  st.resources={order:['E1'],byId:{E1:people[0]}};st.settings.tables.employees=people;
  const today='2026-12-16';await page.clock.setFixedTime(new Date('2026-12-16T08:00:00Z'));
  st.projects={order:['P1'],byId:{P1:{id:'P1',nr:'Z1',name:'Sporthal Zernike',status:'Ingepland',start:today}},deptHours:[]};
  st.planningAssignments=[{id:'A1',projectId:'P1',title:'Dakliggers monteren',date:today,startTime:'07:00',endTime:'15:00',location:'Bouwdeel A',hours:8,departmentId:'EN',employeeIds:['E1'],requirements:[{id:'DEMO-HW-014',label:'Hoogwerker',status:'ready',type:'material',quantity:1,unit:'st.'}],source:'manual',hoursSource:'manual-assignment',status:'gepland'}];
  const saved=await request.put('/api/state',{headers,data:{state:st,baseVersion:version}});expect(saved.ok(),await saved.text()).toBe(true);
  await page.setViewportSize({width:390,height:844});await page.goto('/index.html?app=mijnwerk');
  const f=page.frameLocator('#appFrame');
  await expect(f.locator('[data-work-ticket]').first()).toBeVisible();
  await page.screenshot({path:info.outputPath('mobile-own.png')});
  await f.locator('[data-work-ticket]').first().click();
  const dialog=f.getByRole('dialog'),save=dialog.getByRole('button',{name:'Opslaan'});
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toContainText('Dakliggers monteren');
  await save.click();await expect(dialog.locator('.pw-summary')).toContainText('Ontvangst bevestigd');
  await dialog.getByRole('spinbutton').fill('90');await save.click();
  await expect(dialog.locator('.pw-summary')).toContainText('1:30');
  await dialog.getByRole('combobox').selectOption('scan');
  await dialog.locator('[type=file]').setInputFiles('tests/release/fixtures/demo-hw-014.png');
  await expect(dialog.getByRole('textbox')).toHaveValue('DEMO-HW-014');
  await save.click();await expect(dialog).toContainText('Registraties · 3');
  await page.screenshot({path:info.outputPath('mobile-hours.png')});
  await page.reload();await f.locator('[data-work-ticket]').first().click();
  await expect(dialog).toContainText('Registraties · 3');
});
