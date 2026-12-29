import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
async function fixture({page,request,baseURL},lang='nl'){
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin};
  const source=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(source.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['one','two'],byId:{one:{id:'one',nr:'11',name:'Hal A',status:'Ingepland'},two:{id:'two',nr:'22',name:'Hal B',status:'Ingepland'}},deptHours:[]};
  const task=(id,name)=>({id,type:'task',name,level:0,department:'(Geen)',duration:2});
  const dates={start:'2027-01-04',end:'2027-01-05',workdays:2};
  state.ganttV2.byProject={
    one:{rows:[task('existing','Existing task'),task('private','Internal only')],sched:{existing:dates,private:dates},revisions:[]},
    two:{rows:[task('secret','Private in B')],sched:{secret:dates},revisions:[]}
  };
  state.ui.selectedProjectId='one';
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
  const posts=[],errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  // Real authorised GET, but never let even a simulated send reach the API.
  await page.route('**/api/chain-planning**',async route=>{
    const req=route.request();
    if(req.method()==='GET')return route.continue();
    posts.push(req.postDataJSON());
    return route.fulfill({status:409,json:{ok:false,code:'CHAIN_STALE'}});
  });
  await page.goto('/index.html?app=projecten&lang='+lang);
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await page.evaluate(()=>CWSSmartImport.open());
  const dialog=page.locator('.cws-smart-import:not(.si-image-dialog)');
  await dialog.locator('[data-si-paste]').fill([
    'Projectnummer\tTaak-ID\tTaak\tStart\tEinde',
    '11\texisting\tSlijpwerk\t2027-01-04\t2027-01-05',
    '11\tT2\tMontage\t2027-01-06\t2027-01-07',
    '11\tT3\tSchilderen\t2027-01-07\t2027-01-08',
    '11\tT4\tNiet gepland\t\t',
    '22\tT5\tDakwerk\t2027-01-04\t2027-01-05'
  ].join('\n'));
  await dialog.locator('[data-si-use-paste]').click();
  const next=dialog.locator('[data-si-next]');
  await next.click();await dialog.locator('[data-si-option=target]').selectOption('tasks');
  await next.click();await next.click();await next.click();
  const area=dialog.locator('[data-si-partners]');
  await expect(area).toHaveCount(0);
  await expect(next).toBeEnabled();await next.click();
  await expect(area).toBeVisible();
  return {dialog,area,project:area.locator('[data-si-partner-project]'),launch:area.locator('[data-si-partner-invite]'),posts,errors};
}
test('only selected, saved, dated import tasks reach the native Gantt partner form',async({page,request,baseURL})=>{
  const {area,project,launch,posts,errors}=await fixture({page,request,baseURL});
  const form=page.locator('[data-invite-form]'),rows=area.locator('[data-si-partner-task]');
  await expect(project).toHaveValue('');await expect(launch).toBeDisabled();
  await project.selectOption('one');await expect(rows).toHaveCount(3);
  await expect(area).not.toContainText(/Internal only|Niet gepland|Private in B/);
  await area.getByLabel(/Slijpwerk/).check();await area.getByLabel(/Montage/).check();
  await launch.click();await expect(form).toBeVisible();
  await expect(form.locator('[name=tasks]:checked')).toHaveCount(2);
  await expect(form).not.toContainText(/Internal only|Schilderen|Dakwerk|Niet gepland/);
  await form.locator('[name=tasks]').last().uncheck();
  await form.locator('[name=remaining]').check();
  await form.locator('[data-action=preview-guest]').click();
  await expect(page.locator('.ch-sample')).not.toContainText(/Internal only|Schilderen|Dakwerk|Niet gepland/);
  await page.locator('.ch-sample [data-action=resume]').click();
  await form.locator('[data-action=back]').click();
  await expect(area).toBeVisible();await project.selectOption('two');await expect(launch).toBeDisabled();
  await expect(rows).toHaveCount(1);await area.getByLabel(/Dakwerk/).check();const key=await rows.inputValue();
  await launch.click();await expect(form).toBeVisible();
  await expect(page.locator('#chainTitle')).toHaveText('Hal B');
  await expect(form.locator('[name=tasks]')).toHaveCount(1);
  await expect(form.locator('[name=tasks]')).toHaveValue(key);
  await expect(form).not.toContainText(/Private in B|Slijpwerk/);
  await form.locator('[name=email]').fill('fixture@example.test');
  expect(posts).toHaveLength(0);
  await form.locator('button[type=submit]').click();
  await expect.poll(()=>posts.length).toBe(1);
  expect(posts[0]).toMatchObject({action:'invite',projectId:'two',taskIds:[key],contextTaskIds:[]});
  expect(errors).toEqual([]);
});
for(const [lang,title] of [['de','Partner einladen'],['en','Invite partner']]){
  test('partner entry is scoped, localised and removed on undo in '+lang,async({page,request,baseURL})=>{
    await page.setViewportSize({width:390,height:850});
    const {area,project,launch,posts,dialog,errors}=await fixture({page,request,baseURL},lang);
    await expect(area.locator('h3')).toHaveText(title);
    await project.selectOption('two');await area.locator('[data-si-partner-all]').check();
    await launch.click();await expect(page.locator('[data-invite-form]')).toBeVisible();
    await page.locator('.chain-dialog [data-action=close]').click();
    await dialog.locator('[data-si-undo]').click();await expect(area).toHaveCount(0);
    expect(posts).toHaveLength(0);expect(errors).toEqual([]);
  });
}
