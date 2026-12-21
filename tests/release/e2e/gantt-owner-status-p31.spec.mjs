import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

test.use({viewport:{width:1500,height:1000},hasTouch:true});

for(const [lang,unset] of [['nl','Status niet ingesteld'],['en','Status not set'],['de','Status nicht festgelegt']]){
  test('P31 resource keys and unregistered statuses survive desktop edits and phone notes in '+lang,async({page,context,request,baseURL})=>{
    const headers={Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':'local-admin@cws.test'};
    const created=await request.post('/api/platform',{headers,data:{name:'Planning '+lang,ownerEmail:'local-admin@cws.test',status:'active'}});
    expect(created.status()).toBe(201);
    const id=(await created.json()).company.id;
    const scoped={...headers,'X-CWS-Company':id,Cookie:'cws_company='+id};
    const before=await request.get('/api/state?payload=raw-state',{headers:scoped});
    const state=dayPlanningB0(),pid='P-26041',model=state.ganttV2.byProject[pid];
    for(const row of model.rows){
      row.parent=row.type==='summary'?'':'F-'+pid;
      row.level=row.type==='summary'?0:1;
    }
    for(const key of ['E-103','E-104']){
      const person={...state.resources.byId.JAN,id:key,name:'Nora',email:''};
      state.resources.byId[key]=person;
      state.resources.order.push(key);
      state.settings.tables.employees.push({...person});
    }
    const task=(source,key)=>source.ganttV2.byProject[pid].rows.find(r=>r.id===key);
    Object.assign(task(state,'T-N01'),{resourceId:'E-103',status:'In uitvoering',progress:40});
    Object.assign(task(state,'T-N02'),{resourceId:'E-103',progress:100});
    delete task(state,'T-N02').status;
    Object.assign(task(state,'T-N03'),{resourceId:'Externe ploeg',status:'Legacy',progress:0});
    const saved=await request.put('/api/state',{headers:scoped,data:{state,baseVersion:Number(before.headers()['x-cws-version'])}});
    expect(saved.ok(),await saved.text()).toBe(true);
    expect((await context.request.post('/api/companies',{headers,data:{action:'select',companyId:id}})).ok()).toBe(true);
    const read=async key=>{
      const raw=await request.get('/api/state?payload=raw-state',{headers:scoped});
      expect(raw.ok()).toBe(true);
      return task(await raw.json(),key);
    };
    await page.goto('/index.html?app=gantt&lang='+lang);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    const f=page.frameLocator('#appFrame');
    const row=key=>f.locator('#tableRows tr[data-id="'+key+'"]');
    const summary=f.locator('#ganttExecutionSummary [data-progress-status="Status niet ingesteld"]');
    await expect(summary).toHaveAttribute('data-count','2');
    await f.locator('#columnsBtn').evaluate(b=>b.click());
    for(const key of ['resource','taskStatus','progress'])await f.locator('#colsGrid [data-col='+key+']').check();
    await f.locator('#modalSave').click();
    const owner=row('T-N01').locator('[data-k=resourceId]');
    await expect(owner).toHaveValue('Nora (E-103)');
    await expect(row('T-N01').locator('[data-k=status]')).toHaveValue('In uitvoering');
    await expect(row('T-N02').locator('[data-k=status] option:checked')).toHaveText(unset);
    await expect(row('T-N03').locator('[data-k=status] option:checked')).toHaveText(unset);
    await expect(f.locator('#resourceOptions option[value=E-104]')).toHaveText('Nora');
    await owner.fill('E-104');
    await owner.press('Tab');
    await expect(owner).toHaveValue('Nora (E-104)');
    await expect.poll(async()=> (await read('T-N01')).resourceId).toBe('E-104');
    await page.setViewportSize({width:390,height:844});
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await enableMobileEditing(page);
    const open=async key=>{
      await row(key).locator('.mobile-gantt-timeline-name').tap();
      await expect(f.locator('#modalBack')).toBeVisible();
    };
    await open('T-N01');
    await expect(f.locator('#mResource')).toHaveValue('Nora (E-104)');
    await expect(f.locator('#mStatus')).toHaveValue('In uitvoering');
    await f.locator('#modalClose').tap();
    for(const [key,name,resourceId,status] of [['T-N02','Nora (E-103)','E-103',undefined],['T-N03','Externe ploeg','Externe ploeg','Legacy']]){
      await open(key);
      await expect(f.locator('#mResource')).toHaveValue(name);
      await expect(f.locator('#mStatus option:checked')).toHaveText(unset);
      await f.locator('#mNotes').fill('P31 '+key);
      await f.locator('#modalSave').tap();
      await expect(f.locator('#modalBack')).not.toBeVisible();
      await expect.poll(async()=> (await read(key)).notes).toBe('P31 '+key);
      const updated=await read(key);
      expect(updated.status).toBe(status);
      expect(updated.resourceId).toBe(resourceId);
      expect(updated.progress).toBe(task(state,key).progress);
    }
    await page.reload();
    await enableMobileEditing(page);
    await expect(summary).toHaveAttribute('data-count','2');
    await open('T-N02');
    await f.locator('#mStatus').selectOption('Gereed');
    await f.locator('#modalSave').tap();
    await expect.poll(async()=> (await read('T-N02')).status).toBe('Gereed');
    await expect(summary).toHaveAttribute('data-count','1');
    expect((await read('T-N02')).resourceId).toBe('E-103');
  });
}
