import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
async function open(page){
  await page.goto('/index.html?app=projecten');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await page.locator('#workspaceImport').click();
  return page.locator('.cws-smart-import:not(.si-image-dialog)');
}
async function pictures(page){
  return page.evaluate(()=>['A','B','C'].map((name,index)=>{
    const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=300;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1100,300);ctx.fillStyle='black';ctx.font='30px Arial';ctx.fillText('Projectnummer     Projectnaam               Uren',30,65);ctx.fillText('101                     Voorbeeld                      80',30,155);ctx.fillStyle=['red','blue','green'][index];ctx.fillRect(0,0,2,2);
    return {name:name+'.png',base64:canvas.toDataURL('image/png').split(',')[1]};
  }));
}
async function controlledReader(page){
  // Queue and cancellation tests control OCR timing. The existing complete
  // import suite separately exercises the real same-origin Tesseract worker.
  await page.evaluate(()=>{
    window.__imageCalls=[];window.__holdImage=true;
    window.Tesseract={createWorker:async()=>({terminate:async()=>{},recognize:async canvas=>{
      const pixel=canvas.getContext('2d').getImageData(0,0,1,1).data,id=pixel[2]>pixel[0]?'B':'A';window.__imageCalls.push(id);
      if(window.__holdImage)await new Promise(resolve=>{window.__continueImage=resolve;});
      const word=(text,x,y,width=100)=>({text,confidence:98,bbox:{x0:x,y0:y,x1:x+width,y1:y+20}});
      return {data:{blocks:[{paragraphs:[{lines:[{words:[word('Projectnummer',10,10,140),word('Projectnaam',220,10,140),word('Uren',500,10,70)]},{words:[word(id==='B'?'102':'101',10,60,60),word(id==='B'?'Beta':'Alpha',220,60,110),word('80',500,60,40)]}]}]}]}};
    }})};
  });
}

test('images can be reordered and removed, exact duplicates are visible, and handwriting stays subject to field review',async({page})=>{
  const dialog=await open(page),before=await page.evaluate(()=>JSON.stringify(CWS.getState()));
  await controlledReader(page);const photos=await pictures(page);
  await dialog.locator('[data-si-file]').setInputFiles([...photos,{...photos[0],name:'A-duplicate.png'}].map(photo=>({name:photo.name,mimeType:'image/png',buffer:Buffer.from(photo.base64,'base64')})));
  const image=page.locator('.si-image-dialog'),rows=image.locator('.si-image-queue tbody tr');
  await expect(rows).toHaveCount(3);await expect(image.locator('[data-image-duplicates]')).toContainText('A-duplicate.png');
  await rows.filter({hasText:'B.png'}).locator('[data-image-move=up]').click();
  await expect(rows.locator('[data-image-show]')).toHaveText(['B.png','A.png','C.png']);
  await rows.filter({hasText:'C.png'}).locator('[data-image-move=remove]').click();
  await expect(rows).toHaveCount(2);await rows.first().locator('[data-image-show]').click();
  await image.locator('[data-image-handwriting]').check();
  await image.locator('[data-image-recognize]').click();
  await expect.poll(()=>page.evaluate(()=>typeof window.__continueImage)).toBe('function');
  for(const button of await rows.locator('button').all())await expect(button).toBeDisabled();
  await page.evaluate(()=>{window.__holdImage=false;window.__continueImage();});
  await expect(image.locator('[data-image-title]')).toContainText('A.png');
  await image.locator('[data-image-recognize]').click();await expect(image).toHaveCount(0);
  expect(await page.evaluate(()=>window.__imageCalls)).toEqual(['B','A']);
  await expect(dialog.locator('[data-si-sheet]:checked')).toHaveCount(2);
  await dialog.locator('[data-si-next]').click();
  const source=dialog.locator('[data-source-sheet="B.png"]');await source.locator('summary').click();
  await expect(source.locator('[data-si-reviewed]')).toHaveCount(3);
  await expect(source.locator('[data-si-image-source] img')).toBeVisible();
  await source.locator('[data-si-cell][data-row="2"]').first().focus();
  await expect(source.locator('[data-si-image-source] rect')).toHaveCount(1);
  await dialog.locator('[data-si-close]').first().click();
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);
});

test('unsupported phone image formats show a conversion route and cannot silently finish a partially invalid queue',async({page})=>{
  const dialog=await open(page),before=await page.evaluate(()=>JSON.stringify(CWS.getState()));
  await controlledReader(page);await page.evaluate(()=>{window.__holdImage=false;});const [photo]=await pictures(page);
  await dialog.locator('[data-si-file]').setInputFiles([{name:photo.name,mimeType:'image/png',buffer:Buffer.from(photo.base64,'base64')},{name:'phone.heic',mimeType:'image/heic',buffer:Buffer.from('unsupported HEIC file bytes')}]);
  const image=page.locator('.si-image-dialog');await image.locator('[data-image-recognize]').click();await expect(image.locator('[data-image-error]')).toContainText('Exporteer HEIC/HEIF');
  await expect(image.locator('[data-image-recognize]')).toBeDisabled();
  await image.locator('[data-image-queue-id]').filter({hasText:'phone.heic'}).locator('[data-image-move=remove]').click();await expect(image.locator('.si-image-queue tbody tr')).toHaveCount(1);await expect(image.locator('[data-image-recognize]')).toBeEnabled();await expect(image.locator('[data-image-recognize]')).toHaveText('Afbeeldingen overnemen');
  await image.locator('[data-image-close]').first().click();await dialog.locator('[data-si-close]').first().click();
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);
});

test('a photo raster requires explicit color meanings and keeps its pixel provenance and unknown hours in Gantt',async({page,request,baseURL})=>{
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test','X-CWS-Company':'internal',Origin:new URL(baseURL).origin},response=await request.get('/api/state?payload=raw-state',{headers}),state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['IMAGE'],byId:{IMAGE:{id:'IMAGE',nr:'42',name:'Fotoproject',status:'Ingepland',deptHours:{}}},deptHours:[]};state.ganttV2.byProject={};state.ui.selectedProjectId='IMAGE';
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':response.headers()['x-cws-version']},data:{baseVersion:Number(response.headers()['x-cws-version']),state}});expect(saved.ok(),await saved.text()).toBe(true);
  const dialog=await open(page);
  const png=await page.evaluate(()=>{
    const word=(text,x,y,width)=>({text,confidence:98,bbox:{x0:x,y0:y,x1:x+width,y1:y+20}}),data={blocks:[{paragraphs:[{lines:[{words:[word('Projectnummer',10,10,140),word('Taak',200,10,80),word('2026-12-07',350,10,100),word('2026-12-08',500,10,100)]},{words:[word('42',10,100,60),word('Laswerk',200,100,100)]}]}]}]};
    window.Tesseract={createWorker:async()=>({terminate:async()=>{},recognize:async()=>({data})})};
    const canvas=document.createElement('canvas');canvas.width=680;canvas.height=220;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,680,220);ctx.fillStyle='#c82828';ctx.fillRect(320,94,350,32);ctx.fillStyle='black';ctx.font='20px Arial';ctx.fillText('Projectnummer',10,30);ctx.fillText('Taak',200,30);ctx.fillText('2026-12-07',350,30);ctx.fillText('2026-12-08',500,30);ctx.fillText('42',10,120);ctx.fillText('Laswerk',200,120);return canvas.toDataURL('image/png').split(',')[1];
  });
  await dialog.locator('[data-si-file]').setInputFiles({name:'fotoplanning.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  const image=page.locator('.si-image-dialog');await image.locator('[data-image-recognize]').click();await expect(image).toHaveCount(0);
  await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-layout]').selectOption('grid');
  await expect(dialog.locator('[data-si-color]')).toHaveCount(1);await dialog.locator('[data-si-color]').selectOption('planning');
  const source=dialog.locator('[data-source-sheet="fotoplanning.png"]');await source.locator('summary').click();await source.locator('[data-si-cell][data-row="2"][data-column="2"]').focus();await expect(source.locator('[data-si-image-source] rect')).toHaveCount(1);
  await source.locator('[data-si-image-layout]').check();
  await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-next]').click();await expect(dialog).toContainText('Bevestig het datumgebied');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.IMAGE)).toBeUndefined();
  await dialog.locator('[data-si-back]').click();await dialog.locator('[data-si-grid=confirmed]').check();await dialog.locator('[data-si-next]').click();await expect(dialog).toContainText('1 toevoegen');
  await dialog.locator('[data-si-gantt-show]').click();await expect(dialog.locator('[data-si-reader] .reader-bars [data-task-bar]')).toHaveCount(1);
  await dialog.locator('[data-si-next]').click();await dialog.locator('[data-si-next]').click();await expect(dialog).toContainText('Import centraal opgeslagen.');
  const model=await page.evaluate(()=>CWS.getState().ganttV2.byProject.IMAGE),task=model.rows.find(row=>row.type==='task');expect(task.manualHours).toBeNull();expect(model.sched[task.id]).toMatchObject({start:'2026-12-07',end:'2026-12-08'});expect(task.importSource.grid.regions).toHaveLength(2);expect(task.importSource.grid.regions[0]).toMatchObject({column:2,x0:315,x1:475});
  expect(await page.evaluate(()=>CWS.getState().planningAssignments||[])).toHaveLength(0);
  await dialog.locator('[data-si-undo]').click();await expect(dialog.locator('[data-si-error]')).toContainText('Import teruggedraaid');
  await page.reload();await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>CWS.getState().ganttV2.byProject.IMAGE)).toBeUndefined();
});
