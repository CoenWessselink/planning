import {test,expect} from '@playwright/test';
import {setupWork} from '../helpers/mobile-work.mjs';

test.use({viewport:{width:1440,height:1000}});
async function open(page,context,request,baseURL){
  const fixture=await setupWork({page,context,request,baseURL},st=>{
    st.templates={activeTaskSetId:'FIRST',taskSets:[
      {id:'FIRST',name:'Eerste template',phases:[{id:'P',name:'Start',tasks:[{id:'A',name:'Eerste taak',hours:0,days:1,dept:''}]}]},
      {id:'SECOND',name:'Tweede template',phases:[{id:'Q',name:'Andere fase',tasks:[{id:'B',name:'Tweede taak',hours:0,days:1,dept:''}]}]}
    ]};
    st.projects.byId.P1.templateId='FIRST';
    st.ganttV2.byProject={P1:{rows:[{id:'KEEP',name:'Bestaande taak',type:'task',level:0,parent:'',department:'EN',hours:8,hoursMode:'manual',manualHours:8}],sched:{KEEP:{start:'2026-12-16',end:'2026-12-16',workdays:1,explicitRange:true}},revisions:[]}};
  });
  await page.goto('/index.html?app=gantt');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  const frame=page.frameLocator('#appFrame');
  await expect(frame.locator('#projectSel')).toHaveValue('P1');
  return {frame,...fixture};
}
const rows=page=>page.evaluate(()=>CWS.getState().ganttV2.byProject.P1.rows.map(r=>r.name));

test('visible template picker previews the expanded library, cancel preserves data, apply persists the selected template',async({page,context,request,baseURL})=>{
  const {frame}=await open(page,context,request,baseURL);
  const before=await rows(page);
  await frame.locator('#chooseTemplateBtn').click();
  const dialog=page.getByRole('dialog',{name:'Template kiezen',exact:true});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox',{name:'Template zoeken'}).fill('engineering tot montage');
  await expect(dialog.locator('select[size] option')).toHaveCount(1);
  await expect(dialog).toContainText('Montage en oplevering');
  page.once('dialog',d=>d.dismiss());
  await dialog.getByRole('button',{name:'Template toepassen',exact:true}).click();
  expect(await rows(page)).toEqual(before);
  expect(await page.evaluate(()=>CWS.getState().templates.taskSets.some(t=>t.id==='catalog-detail-1'))).toBe(false);
  page.once('dialog',d=>d.accept());
  await dialog.getByRole('button',{name:'Template toepassen',exact:true}).click();
  await expect(dialog).not.toBeVisible();
  await expect.poll(()=>rows(page)).toContain('Hoofdconstructie modelleren');
  expect(await page.evaluate(()=>CWS.persistNow('template-picker-proof'))).toBe(true);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  expect(await page.evaluate(()=>CWS.getState().projects.byId.P1.templateId)).toBe('catalog-detail-1');
  expect(await rows(page)).toContain('Eindcontrole en certificatenboek opleveren');
});

test('dropdown choice survives a Gantt redraw and generation uses that exact template',async({page,context,request,baseURL})=>{
  const {frame}=await open(page,context,request,baseURL);
  await frame.locator('details.r02-menu>summary').filter({hasText:'Taken & fasen'}).click();
  await frame.locator('#templateSel').selectOption('SECOND');
  await frame.locator('[data-zoom="week"]').first().click();
  await expect(frame.locator('#templateSel')).toHaveValue('SECOND');
  if(!await frame.locator('#generateBtn').isVisible())await frame.locator('details.r02-menu>summary').filter({hasText:'Taken & fasen'}).click();
  page.once('dialog',d=>d.accept());
  await frame.locator('#generateBtn').click();
  await expect.poll(()=>rows(page)).toEqual(['Andere fase','Tweede taak']);
});

test('standard tasks library selects a template back into the open Gantt',async({page,context,request,baseURL})=>{
  const {frame}=await open(page,context,request,baseURL);
  await frame.locator('#standardTasksBtn').click();
  const settings=page.frameLocator('iframe[data-planning-settings="taken"]');
  await expect(settings.locator('#tplSelect')).toBeVisible();
  await settings.locator('#tplCatalog').click();
  await settings.getByRole('searchbox').fill('ankerplan en funderingscontrole');
  const entry=settings.locator('details').filter({hasText:'Staalbouw – ankerplan en funderingscontrole'});
  await entry.locator('summary').click();
  await entry.locator('fieldset input[type=number]').first().fill('3.25');
  page.once('dialog',d=>d.accept());
  await entry.getByRole('button',{name:'Template selecteren',exact:true}).click();
  await expect(page.locator('iframe[data-planning-settings="taken"]')).toHaveCount(0);
  await expect.poll(()=>rows(page)).toContain('Ankerplan vrijgeven');
  expect(await page.evaluate(()=>CWS.getState().templates.taskSets.find(t=>t.id==='catalog-detail-6').phases[0].tasks[0].hours)).toBe(3.25);
});
