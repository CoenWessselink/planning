import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import '../../../js/core/planboard-work-model.js';
const M=globalThis.CWSPlanboardWorkModel;
test.use({storageState:internalCompanyStorage});
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin},response=await request.get('/api/state?payload=raw-state',{headers}),baseVersion=Number(response.headers()['x-cws-version']);
  let state=JSON.parse(DEFAULT_STATE_JSON);state.projects={order:['P'],byId:{P:{id:'P',nr:'PW-01',name:'Hal Noord',client:'Noord BV',status:'In te plannen',needHours:100}},deptHours:[]};state.ganttV2.byProject={};state.planningAssignments=[];
  const people=[{id:'JAN',name:'Jan',type:'employee',active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];people.push({...people[0],id:'PIET',name:'Piet'});state.settings.tables.employees=people;state.resources={order:['JAN','PIET','SAW'],byId:{JAN:people[0],PIET:people[1],SAW:{id:'SAW',name:'Zaagmachine',type:'machine',active:true,planningMode:'unique',quantity:1}}};
  state=M.add(state,{id:'W:ONE',projectId:'P',title:'Tekening Noord',hours:40});state=M.add(state,{id:'W:TWO',projectId:'P',title:'Tekening Zuid',hours:null});
  for(const id of ['W:ONE','W:TWO'])state=M.update(state,{id,projectId:'P',patch:{resourceIds:['JAN'],ownerIds:['PIET'],action:''}});
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const frame=page.frameLocator('#appFrame');await expect(frame.locator('[data-testid=dayplanning-board]')).toBeVisible();return frame;}
const facts=page=>page.evaluate(()=>JSON.stringify({gantt:CWS.getState().ganttV2,assignments:CWS.getState().planningAssignments}));
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));


test('A29 check owners before and after a pure reordering',async({page})=>{
 let frame=await open(page);
 const snapshots=()=>page.evaluate(()=>['W:ONE','W:TWO'].map(id=>CWS.getState().projects.byId.P.planWork.byId[id].ownerIds));
 const before=await facts(page);const owners=await snapshots();expect(owners).toEqual([['PIET'],['PIET']]);
 await frame.locator('[data-dp=layout]').selectOption('work-sequence');const group=frame.locator('[data-work-resource=JAN]');await expect(group.locator('[data-work-row]')).toHaveCount(2);
 await group.locator('[data-work-row="W:TWO"] [data-work-act=previous]').click();await expect(group.locator('[data-work-row]').first()).toHaveAttribute('data-work-row','W:TWO');
 expect(await facts(page)).toBe(before);expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);
 frame=await open(page);expect(await facts(page)).toBe(before);
 expect(await snapshots()).toEqual(owners);
})

test('A28/A30 stock grips and inline edits retain owners, queues and booking facts after reload',async({page},info)=>{
 await page.setViewportSize({width:1600,height:1100});const f=await open(page),before=await facts(page);
 await f.locator('[data-dp=layout]').selectOption('work-stock');
 await f.locator('[data-work-filter=workOwner]').selectOption('PIET');
 const rows=f.locator('tbody [data-work-row]'),one=f.locator('[data-work-row="W:ONE"]'),two=f.locator('[data-work-row="W:TWO"]');
 await expect(rows).toHaveCount(2);
 await expect(one.locator('[data-work-cell=client]')).toHaveText('Noord BV');
 await expect(one.locator('[data-work-cell=projectNumber]')).toHaveText('PW-01');
 await expect(one.locator('[data-work-cell=order]')).toHaveText('1');
 await two.locator('[data-work-grip]').dragTo(one,{targetPosition:{x:130,y:5}});
 await expect(rows.first()).toHaveAttribute('data-work-row','W:TWO');
 await expect(two.locator('[data-work-cell=order]')).toHaveText('1');
 await one.locator('[data-work-edit=workStatus]').selectOption('In behandeling');
 await expect.poll(()=>page.evaluate(()=>CWS.getState().projects.byId.P.planWork.byId['W:ONE'].workStatus)).toBe('In behandeling');
 await page.screenshot({path:info.outputPath('stock.png')});
 expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);
 await open(page);
 await expect(rows.first()).toHaveAttribute('data-work-row','W:TWO');
 await expect(one.locator('[data-work-edit=workStatus]')).toHaveValue('In behandeling');
 expect(await facts(page)).toBe(before);
 expect(await page.evaluate(()=>CWS.getState().projects.byId.P.planWork.byId['W:TWO'])).toMatchObject({ownerIds:['PIET'],resourceIds:['JAN'],rankByResource:{all:0}});
});

test('A43 header actions pin, filter, clear and insert an editable field to the right',async({page})=>{
 const f=await open(page);await f.locator('[data-dp=layout]').selectOption('work-stock');
 await f.locator('[data-work-filter=workOwner]').selectOption('');
 const action=async(key,name)=>{await f.locator('[data-work-column-menu="'+key+'"]').click();await f.getByRole('menuitem',{name,exact:true}).click();};
 const d=f.locator('dialog.dp-dialog');
 await action('owners','Kolom vastzetten');await expect(f.locator('[data-work-column=owners]')).toHaveClass(/pw-pinned/);
 await action('title','Filter op kolom');await d.locator('[name=contains]').fill('Tekening Zuid');await d.locator('[data-save]').click();
 await expect(f.locator('tbody [data-work-row]')).toHaveCount(1);await f.locator('[data-work-act=clear-filter]').click();await expect(f.locator('tbody [data-work-row]')).toHaveCount(3);
 await action('owners','Kolom rechts invoegen');await d.locator('[name=label]').fill('Tekennummer');await d.locator('[data-save]').click();await expect(d).toHaveCount(0);
 await expect(f.locator('[data-work-column=owners] + th > span')).toHaveText('Tekennummer');
 const cell=f.locator('[data-work-row="W:ONE"] [data-work-cell^="field:"]');
 await cell.dblclick();await cell.locator('input').fill('NOORD-12');await cell.locator('input').press('Enter');
 await expect(cell).toHaveText('NOORD-12');expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);
 await open(page);await expect(cell).toHaveText('NOORD-12');
});

test('A44 resource and booking fields stay with the selected source, booking hours stay read-only',async({page},info)=>{
 const f=await open(page);await f.locator('[data-dp=layout]').selectOption('work-stock');
 await page.evaluate(()=>document.querySelector('#appFrame').contentWindow.CWS_DayPlanningBoard.setState({date:'2026-12-14'}));
 const one=f.locator('[data-work-row="W:ONE"]'),two=f.locator('[data-work-row="W:TWO"]');
 await one.locator('[data-work-act=schedule]').click();const booking=f.getByTestId('dp-assignment-dialog');
 await booking.locator('[name=startTime]').fill('08:00');await booking.locator('[name=endTime]').fill('12:00');await booking.locator('[name=hours]').fill('4');await booking.getByTestId('dp-save').click();await expect(booking).toHaveCount(0);
 const d=f.locator('dialog.dp-dialog'),before=await facts(page);
 for(const [label,scope]of [['Vak','resource'],['Opmerking','booking'],['Bronuren','data']]){
   await f.locator('[data-work-act=field]').click();await d.locator('[name=label]').fill(label);
   if(scope==='data'){await d.locator('[name=kind]').selectOption('data');await d.locator('[name=binding]').selectOption('booking.hours');}
   else await d.locator('[name=scope]').selectOption(scope);
   await d.locator('[data-save]').click();await expect(d).toHaveCount(0);
 }
 await one.locator('[data-work-act=edit]').click();
 await d.locator('label').filter({hasText:'Vak'}).filter({hasText:'Jan'}).locator('input').fill('Laswerk');
 await d.locator('label').filter({hasText:'Vak'}).filter({hasText:'Piet'}).locator('input').fill('Calculatie');
 await d.locator('label').filter({hasText:'Opmerking'}).locator('input').fill('Alleen maandag');
 await d.locator('[data-save]').click();await expect(d).toHaveCount(0);
 expect(await page.evaluate(()=>CWS.persistNow())).toBe(true);await open(page);
 await expect(one).toContainText('Alleen maandag');await expect(two).not.toContainText('Alleen maandag');await expect(two).toContainText('Laswerk');
 await expect(one.locator('[data-work-cell^="field:"]').last()).toHaveText('4');
 await expect(one.locator('[data-work-cell^="field:"]').last().locator('input')).toHaveCount(0);
 await f.locator('[data-dp=layout]').selectOption('work-sequence');
 const jan=f.locator('[data-work-resource=JAN] [data-work-row="W:ONE"]');
 await expect(jan).toContainText('Laswerk');await expect(jan).not.toContainText('Calculatie');
 await expect(jan.locator('svg').first()).toBeVisible();
 const csv=await page.evaluate(()=>document.querySelector('#appFrame').contentWindow.CWSPlanboardWork.exportRows().rows);
 expect(JSON.stringify(csv)).toContain('Laswerk');expect(JSON.stringify(csv)).not.toContain('Calculatie');
 await page.screenshot({path:info.outputPath('sequence.png')});
 expect(await facts(page)).toBe(before);
});

test('A30 grouping is a presentation choice and engineering statuses do not change project status',async({page})=>{
 const f=await open(page);await f.locator('[data-dp=layout]').selectOption('work-stock');
 await f.locator('[data-work-filter=workOwner]').selectOption('');
 const group=f.locator('[data-work-filter=workGroup]'),first=f.locator('[data-work-row="W:ONE"]');
 await first.locator('[data-work-edit=workStatus]').selectOption('Ter controle');
 await expect.poll(()=>page.evaluate(()=>CWS.getState().projects.byId.P.planWork.byId['W:ONE'].workStatus)).toBe('Ter controle');
 const before=await page.evaluate(()=>JSON.stringify(CWS.getState().projects));
 for(const [key,count]of [['owners',2],['departmentId',1],['projectId',1],['workStatus',2]]){
   await group.selectOption(key);
   await expect(f.locator('[data-work-group]')).toHaveCount(count);
   await expect(f.locator('[data-work-row]')).toHaveCount(3);
 }
 await expect(f.locator('[data-work-group]').filter({hasText:'Ter controle'})).toHaveCount(1);
 await group.selectOption('');await expect(f.locator('[data-work-group]')).toHaveCount(0);
 expect(await page.evaluate(()=>JSON.stringify(CWS.getState().projects))).toBe(before);
 expect(await page.evaluate(()=>CWS.getState().projects.byId.P.status)).toBe('In te plannen');
});

test('H06 inline owner editing supports multiple people and cancellation without changing resource bookings',async({page})=>{
  const f=await open(page),before=await facts(page);
  await f.locator('[data-dp=layout]').selectOption('work-stock');
  const cell=f.locator('[data-work-row="W:ONE"] [data-work-cell=owners]');
  await cell.dblclick();
  await expect(f.locator('dialog[open]')).toHaveCount(0);
  await cell.getByLabel('Jan',{exact:true}).check();
  await page.keyboard.press('Escape');
  await expect(cell).toHaveText('Piet');
  await cell.press('F2');
  await cell.getByLabel('Jan',{exact:true}).check();
  await cell.locator('[data-confirm-owners]').click();
  await expect(cell).toHaveText('Piet, Jan');
  await expect.poll(()=>page.evaluate(()=>CWS.hasPendingChanges())).toBe(false);
  await page.reload();
  await expect(cell).toHaveText('Piet, Jan');
  expect(await page.evaluate(()=>CWS.getState().projects.byId.P.planWork.byId['W:ONE'])).toMatchObject({ownerIds:['PIET','JAN'],resourceIds:['JAN']});
  expect(await facts(page)).toBe(before);
});
