import {test, expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const admin='local-admin@cws.test';
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

async function setup({request,context,baseURL}){
  const headers={Origin:baseURL,'X-CWS-Local-User-Email':admin};
  const created=await request.post('/api/platform',{headers,data:{name:'R15 Taakbestanden '+Date.now(),ownerEmail:admin,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const company=(await created.json()).company;
  const api=context.request;
  expect((await api.post('/api/companies',{headers,data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  headers['X-CWS-Company']=company.id;
  const initial=await api.get('/api/state?payload=raw-state',{headers});
  const state=JSON.parse(DEFAULT_STATE_JSON);
  const dept={id:'PR',name:'Productie',code:'PRO',active:true,color:'#548235'};
  state.settings.tables.departments=[dept];
  state.departments={order:['PR'],byId:{PR:dept}};
  const project=id=>({id,nr:id,name:'Hal '+id,status:'Ingepland',start:'30-11-2026',needHours:8,deptHours:{PR:8}});
  state.projects={order:['A','B'],byId:{A:project('A'),B:project('B')},deptHours:[{id:'p1',projectId:'A',deptId:'PR',hours:8}]};
  const task={id:'task1',name:'Monteren',type:'task',level:0,department:'PR',hoursMode:'manual',hoursSource:'manual',manualHours:8,hours:8,colorKey:'c1'};
  state.ganttV2.byProject={A:{rows:[task],sched:{task1:{start:'2026-11-30',end:'2026-11-30',workdays:1,explicitRange:true}},revisions:[]}};
  const stored=await api.put('/api/state',{headers,data:{baseVersion:Number(initial.headers()['x-cws-version']),state}});
  expect(stored.ok(),await stored.text()).toBeTruthy();
  const upload=async(id,name)=>{
    const res=await api.post('/api/files?category=tekening&projectId='+id+'&name='+name,{headers,data:Buffer.from('%PDF-1.4\n'+name)});
    expect(res.status(),await res.text()).toBe(201);
    return (await res.json()).file;
  };
  return {api,headers,first:await upload('A','Hal-A.pdf'),second:await upload('B','Hal-B.pdf')};
}

test('R15 drawings and photos respect project boundaries, persist as links and open from the mobile viewer',async({request,context,baseURL,page})=>{
  const {api,headers,first,second}=await setup({request,context,baseURL});
  const links=await api.get('/api/files?projectId=A&linkedIds='+first.id+','+second.id,{headers});
  expect((await links.json()).files.map(file=>file.id)).toEqual([first.id]);
  expect((await api.get('/api/files?projectId=A&id='+second.id,{headers})).status()).toBe(404);
  expect((await api.get('/api/files?linkedIds='+first.id,{headers})).status()).toBe(400);
  const visit=async()=>{
    await page.goto('/app/?app=gantt');
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
    return page.frameLocator('#appFrame');
  };
  await page.setViewportSize({width:1400,height:980});
  let frame=await visit();
  await frame.locator('#tableRows tr[data-id="task1"] .taskname').dblclick();
  const panel=frame.locator('#modalBody .cws-task-files');
  await panel.locator(':scope > summary').click();
  await panel.locator('.ctf-picker summary').click();
  await expect(panel.locator('.ctf-candidates')).toContainText(first.name);
  await expect(panel).not.toContainText(second.name);
  await panel.getByRole('button',{name:'Koppelen',exact:true}).click();
  await panel.locator('input[type=file]').setInputFiles({name:'Montage.png',mimeType:'image/png',buffer:pixel});
  const uploaded=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/files');
  await panel.getByRole('button',{name:'Uploaden voor het hele bedrijf'}).click();
  const photo=(await (await uploaded).json()).file;
  await expect(panel.locator('.ctf-linked')).toContainText('Montage.png');
  await frame.locator('#modalSave').click();
  await expect(frame.locator('#modalBack')).not.toHaveClass(/show/);
  expect(await page.evaluate(()=>CWS.persistNow('r15-task-files'))).toBe(true);
  const snapshot=await (await api.get('/api/state?payload=raw-state',{headers})).json();
  const row=snapshot.ganttV2.byProject.A.rows[0];
  expect(row.taskFileIds).toEqual([first.id,photo.id]);
  expect(JSON.stringify(row)).not.toContain(first.name);
  await page.setViewportSize({width:390,height:844});
  frame=await visit();
  if (await frame.locator('#agendaSwitch').isVisible()) await frame.locator('#agendaSwitch').click();
  await frame.locator('#tableRows tr[data-id="task1"] .mobile-gantt-timeline-name').click();
  const mobile=frame.locator('#ganttViewSheet .cws-task-files');
  await expect(mobile).toContainText('Montage.png');
  await expect(mobile).toContainText(first.name);
  await expect(mobile.locator('.ctf-picker')).toHaveCount(0);
  await mobile.getByRole('button',{name:'Bekijken'}).click();
  await expect.poll(()=>mobile.locator('img').evaluate(img=>img.naturalWidth)).toBe(1);
  const download=page.waitForEvent('download');
  await mobile.locator('.ctf-item').filter({hasText:first.name}).getByRole('button',{name:'Downloaden'}).click();
  expect((await download).suggestedFilename()).toBe(first.name);
  expect(await mobile.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBeTruthy();
  await page.setViewportSize({width:1400,height:980});
  frame=await visit();
  await frame.locator('#tableRows tr[data-id="task1"] .taskname').dblclick();
  await frame.locator('#modalBody .ctf-item').filter({hasText:first.name}).getByRole('button',{name:'Ontkoppelen'}).click();
  await frame.locator('#modalSave').click();
  expect(await page.evaluate(()=>CWS.persistNow('r15-task-unlinked'))).toBe(true);
  const after=await (await api.get('/api/state?payload=raw-state',{headers})).json();
  expect(after.ganttV2.byProject.A.rows[0].taskFileIds).toEqual([photo.id]);
  expect((await api.get('/api/files?projectId=A&id='+first.id,{headers})).ok()).toBeTruthy();
});
