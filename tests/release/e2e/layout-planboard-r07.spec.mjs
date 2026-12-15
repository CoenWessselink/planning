import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const admin='local-admin@cws.test';
const headers=(baseURL, id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':admin,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
async function open({page, context, request, baseURL}){
  const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'R07 layout '+crypto.randomUUID(),ownerEmail:admin,status:'active'}});
  expect(created.status(),await created.text()).toBe(201);
  const id=(await created.json()).company.id, auth=headers(baseURL,id), prior=await request.get('/api/state?payload=raw-state',{headers:auth});
  const seed=await request.put('/api/state',{headers:auth,data:{baseVersion:Number(prior.headers()['x-cws-version']),state:dayPlanningB0()}});
  expect(seed.ok(),await seed.text()).toBe(true);
  expect((await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:id}})).ok()).toBe(true);
  await page.goto('/index.html?app=capaciteit-dagplanning');
  const frame=page.frameLocator('#appFrame');
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  const read=async()=>{const r=await request.get('/api/state?payload=raw-state',{headers:auth}); expect(r.ok()).toBe(true); return (await r.json()).planningAssignments;};
  return {frame,read};
}

const layouts=['board','table','classic','calendar','kanban','heatmap','map','split'];
const viewports=[{width:1366,height:768},{width:1280,height:720},{width:1024,height:768},{width:1440,height:900}];

test('R07 desktop: the four source lists and planning area remain visible in eight editable layouts, even with filters open',async ({page,context,request,baseURL})=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:1600,height:1000});
  const {frame,read}=await open({page,context,request,baseURL}),before=await read();
  const lists=frame.locator('cws-resource-lists');
  await lists.locator('[data-id=JAN]').click({button:'right'});
  await lists.getByRole('button',{name:'Toewijzingen tonen'}).click();
  await expect(frame.locator('.dp-filters')).toBeVisible();
  for(const size of viewports){
    await page.setViewportSize(size);
    for(const layout of layouts){
      await frame.locator('[data-dp=layout]').selectOption(layout);
      await expect(frame.locator('.dp-workspace')).toHaveAttribute('data-layout',layout);
      await expect(lists.locator('[role=listbox]')).toHaveCount(4);
      for(const panel of await lists.locator('section').all())
        await expect(panel,`${size.width}x${size.height} ${layout}: source panel`).toBeInViewport({ratio:.99});
      await expect.poll(async()=> (await frame.locator('.dp-workspace').boundingBox())?.height).toBeGreaterThanOrEqual(112);
      const geometry=await frame.locator('body').evaluate(body=>({horizontal:body.ownerDocument.documentElement.scrollWidth-body.ownerDocument.documentElement.clientWidth,vertical:body.ownerDocument.documentElement.scrollHeight-body.ownerDocument.documentElement.clientHeight}));
      expect(geometry.horizontal,`${size.width} ${layout} horizontal overflow`).toBeLessThanOrEqual(2);
      expect(geometry.vertical,`${size.width} ${layout} page overflow`).toBeLessThanOrEqual(2);
    }
  }
  await frame.locator('[data-dp=layout]').selectOption('monitor');
  await expect(frame.locator('cws-resource-lists')).toHaveCount(0);
  await expect(frame.locator('[data-action=add-assignment]')).toHaveCount(0);
  expect(await read()).toEqual(before);
});

test('R07 compact header remains keyboard accessible and preserves scroll/focus during filtering and a reload',async ({page,context,request,baseURL})=>{
  await page.setViewportSize({width:1366,height:768});
  const {frame,read}=await open({page,context,request,baseURL}),before=await read();
  const header=frame.locator('.dp-header'),search=frame.locator('[data-dp=query]'),filters=frame.locator('[data-action=filters]');
  await filters.click();
  const project=frame.locator('[data-dp=projectId]');
  await project.focus(); await project.selectOption('P-26041');
  await expect(project).toBeFocused();
  await expect(project).toBeInViewport({ratio:.99});
  const scrollTop=await header.evaluate(el=>el.scrollTop);
  expect(scrollTop).toBeGreaterThan(0);
  await project.selectOption('P-26042');
  await expect(project).toBeFocused();
  await expect(project).toBeInViewport({ratio:.99});
  expect(await header.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await search.fill('Hal');
  await expect(search).toHaveValue('Hal');
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport({ratio:.99});
  await frame.locator('[data-action=clear-filters]').click();
  await expect(search).toHaveValue('');
  await expect(project).toHaveValue('');
  await page.reload();
  await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  for(const panel of await frame.locator('cws-resource-lists section').all())await expect(panel).toBeInViewport({ratio:.99});
  expect(await read()).toEqual(before);
});
