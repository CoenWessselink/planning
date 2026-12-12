import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
test.use({storageState:internalCompanyStorage});

test('open a durable Gantt comparison without editing live state', async({page,request,baseURL},info)=>{
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:baseURL};
  const source=await request.get('/api/state?payload=raw-state',{headers});
  const baseVersion=Number(source.headers()['x-cws-version']),state=JSON.parse(DEFAULT_STATE_JSON);
  const projectId='compare-'+crypto.randomUUID();
  state.settings.tables.departments=[{id:'D1',name:'Montage',active:true}];state.departments={order:['D1'],byId:{D1:state.settings.tables.departments[0]}};
  state.settings.tables.employees=[];
  state.projects.deptHours=[{id:'H1',projectId,deptId:'D1',hours:8}];
  state.projects.order=[projectId];
  state.projects.byId={[projectId]:{id:projectId,nr:'PR-10',name:'Montage A',status:'Ingepland',start:'30-11-2026'}};
  state.ui.selectedProjectId=projectId;
  const snapshot=(i)=>({rows:[{id:'m',name:'Montage',department:'D1',type:'task',hoursMode:'manual',manualHours:8,hours:8}],sched:{m:{start:'2026-12-0'+i,end:'2026-12-0'+i,explicitRange:true}}});
  state.ganttV2.byProject={[projectId]:{...snapshot(4),revisions:[]}};
  const response=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
  expect(response.ok(),await response.text()).toBe(true);
  await page.goto('/index.html?app=gantt');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];
  for(const [index,id] of ids.entries()){
    const r=await request.post('/api/revision-save',{headers,data:{projectId,revision:{id,snapshot:snapshot(index+1),description:'Montage '+(index+1)}}});
    expect(r.ok(),await r.text()).toBe(true);
  }
  const f=page.frameLocator('#appFrame');
  await f.locator('.r02-menu>summary').filter({hasText:'Revisies'}).click();
  await f.locator('#revisionsBtn').click();
  const button=f.locator('[data-rev="'+ids[2]+'"] [data-r02-rev-action="compare"]');
  await expect(button).toBeVisible();
  const prior=await page.evaluate(()=>JSON.stringify(CWS.getState()));
  await button.click();
  const dialog=f.locator('.cws-revision-comparison');
  await expect(dialog).toContainText('2026-12-02');
  await dialog.getByRole('combobox').selectOption(ids[0]);
  await expect(dialog).toContainText('2026-12-01');
  await expect(dialog).toContainText('2026-12-03');
  await expect(dialog).not.toContainText('2026-12-04');
  await dialog.screenshot({path:info.outputPath('gantt-compare.png')});
  await dialog.getByRole('button',{name:'Sluiten'}).click();
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(prior);
});
