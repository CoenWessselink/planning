import {expectPrintBounds} from '../helpers/gantt-print-bounds.mjs';
import {test,expect} from '@playwright/test';

import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

const PAPERS=[['A4',297,210],['A3',420,297],['A2',594,420],['A1',841,594],['A0',1189,841]];
const PROJECTS=[['small',1],['ordinary',8],['dense',160]];
async function seed(request,baseURL){
  const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin};
  const response=await request.get('/api/state?payload=raw-state',{headers});expect(response.ok()).toBe(true);
  const version=Number(response.headers()['x-cws-version']||0),state=JSON.parse(DEFAULT_STATE_JSON);
  state.settings.tables.departments=[{id:'PR',name:'Productie',active:true,color:'#176be8'}];
  state.projects={order:PROJECTS.map(([id])=>id),byId:{},deptHours:[]};state.ganttV2.byProject={};
  for(const [id,count] of PROJECTS){
    state.projects.byId[id]={id,nr:'R09-'+id,name:'Regelhoogte '+id,client:'Testklant',status:'Ingepland',start:'01-12-2026'};
    const rows=[{id:'PH',name:'Productiefase',type:'summary',level:0,department:'PR'}],sched={};
    for(let i=0;i<count;i++){
      rows.push({id:'T'+i,name:'Werkregel '+i,type:'task',parent:'PH',level:1,department:'PR',hoursMode:'manual',manualHours:8,hours:8,colorKey:'c1'});
      sched['T'+i]={start:'2026-12-01',end:'2026-12-14',workdays:10,explicitRange:true};
    }
    state.ganttV2.byProject[id]={rows,sched,revisions:[]};
  }
  const saved=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(version)},data:{baseVersion:version,state}});
  expect(saved.ok(),await saved.text()).toBe(true);
}
async function open(page){
  await page.addInitScript(()=>{window.print=()=>{window.top.__r09NativePrints=(window.top.__r09NativePrints||0)+1;};});
  await page.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  await expect.poll(()=>page.evaluate(()=>CWS.storageStatus.liveReadiness?.lightweight===true)).toBe(true);
  const frame=await (await page.locator('#appFrame').elementHandle()).contentFrame();
  await expect(frame.locator('#printBtn')).toBeEnabled();return frame;
}
async function geometry(output){
  return output.evaluate(()=>{
    const svg=document.querySelector('svg'),matrix=svg.getScreenCTM();
    const rows=[...svg.querySelectorAll('rect[stroke="#555"]')].filter(row=>Number(row.getAttribute('x'))===4);
    const names=[...svg.querySelectorAll('[data-print-cell="name"]')];
    const toMm=value=>value*matrix.d*25.4/96;
    const nameGaps=names.slice(1).map((node,index)=>toMm(Number(node.getAttribute('y'))-Number(names[index].getAttribute('y'))));
    const overflowing=[...svg.querySelectorAll('text,rect,line,polygon,path[data-dependency]')].filter(node=>{const box=node.getBBox();return box.x<-.05||box.y<-.05||box.x+box.width>420.05||box.y+box.height>297.05;}).map(node=>node.outerHTML.slice(0,160));
    return {rowMm:rows.map(row=>toMm(Number(row.getAttribute('height')))),nameGaps,overflowing,rangeStart:svg.dataset.rangeStart,rangeEnd:svg.dataset.rangeEnd,blankRows:rows.length-names.length,pageWidthMm:document.querySelector('.gantt-print-page').getBoundingClientRect().width*25.4/96,pageHeightMm:document.querySelector('.gantt-print-page').getBoundingClientRect().height*25.4/96};
  });
}

test.use({viewport:{width:1440,height:960}});
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

test('small and ordinary Gantt rows print at 8 mm on A4–A0; dense plans only shrink and every PDF remains one complete page',async({page},testInfo)=>{
  test.setTimeout(180_000); // 15 real PDFs on one worker, including the dense A0 sheet.
  const frame=await open(page),errors=[],writes=[],measurements=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(request.method()==='PUT'&&new URL(request.url()).pathname==='/api/state')writes.push(request.url());});
  const before=await page.evaluate(()=>JSON.stringify(CWS.getState()));
  const output=await page.context().newPage();await output.emulateMedia({media:'print'});
  for(const [id,count] of PROJECTS){
    await frame.locator('#projectSel').selectOption(id);
    await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(count+1);
    await frame.locator('#printBtn').click();await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();
    for(const [paper,width,height] of PAPERS){
      await frame.locator('#cwsPrint-paper').selectOption(paper);
      await expect(frame.locator('#cwsPrintStatus')).toContainText(paper+' liggend');
      await expect(frame.locator('#cwsPrintConfirm')).toBeEnabled();
      const preview=frame.frameLocator('#cwsPrintPreview');
      await expect(preview.locator('[data-print-cell="name"]')).toHaveCount(count+1);
      await expect(preview.locator('[data-task-bar]')).toHaveCount(count);
      await expect(preview.locator(`[data-task-bar="T${count-1}"]`)).toHaveCount(1);
      await expect(preview.locator('.gantt-print-page')).toHaveCount(1);
      const html=await frame.locator('#cwsPrintPreview').getAttribute('srcdoc');
      await output.setContent(html);await output.evaluate(()=>document.fonts.ready);
      const dimensions=await geometry(output);measurements.push({project:id,paper,...dimensions});
      await expectPrintBounds(output,'2026-12-01','2026-12-14');
      expect(dimensions.rowMm).toHaveLength(count+2);expect(dimensions.blankRows).toBe(1);expect(dimensions.overflowing).toEqual([]);
      expect(Math.abs(dimensions.pageWidthMm-width)).toBeLessThan(.02);expect(Math.abs(dimensions.pageHeightMm-height)).toBeLessThan(.02);
      for(const rowMm of [...dimensions.rowMm,...dimensions.nameGaps]){
        if(id==='dense'){expect(rowMm).toBeGreaterThan(0);expect(rowMm).toBeLessThan(8);}
        else expect(Math.abs(rowMm-8),`${id} on ${paper} must not stretch`).toBeLessThan(.02);
      }
      const pdf=await output.pdf({preferCSSPageSize:true,printBackground:true}),pdfText=pdf.toString('latin1');
      expect((pdfText.match(/\/Type\s*\/Page\b/g)||[])).toHaveLength(1);
      const mediaBox=pdfText.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);expect(mediaBox).not.toBeNull();
      expect(Math.abs(Number(mediaBox[1])-width*72/25.4)).toBeLessThan(1);expect(Math.abs(Number(mediaBox[2])-height*72/25.4)).toBeLessThan(1);
      await testInfo.attach(`gantt-${id}-${paper}-one-page.pdf`,{body:pdf,contentType:'application/pdf'});
      if(id==='small'&&paper==='A3')await page.screenshot({path:testInfo.outputPath('gantt-small-fixed-height-preview.png')});
    }
    await frame.getByRole('button',{name:'Afdrukvoorbeeld sluiten'}).click();
  }
  for(const [paper] of PAPERS){
    const small=measurements.find(row=>row.project==='small'&&row.paper===paper),ordinary=measurements.find(row=>row.project==='ordinary'&&row.paper===paper);
    expect(Math.abs(small.rowMm[0]-ordinary.rowMm[0])).toBeLessThan(.001);
  }
  await testInfo.attach('physical-gantt-row-heights.json',{body:JSON.stringify(measurements,null,2),contentType:'application/json'});
  await output.close();expect(await page.evaluate(()=>window.__r09NativePrints||0)).toBe(0);
  expect(await page.evaluate(()=>JSON.stringify(CWS.getState()))).toBe(before);expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('Nieuwe fase and Nieuwe taak use the existing blue primary action style and retain edit protection in a revision',async({page},testInfo)=>{
  const frame=await open(page);await frame.locator('#projectSel').selectOption('small');
  for(const [id,label] of [['generateBtn','Genereer fasen'],['printBtn','Print'],['saveRevisionBtn','Revisie opslaan'],['addPhaseBtn','Nieuwe fase'],['addTaskBtn','Nieuwe taak']]){
    const button=frame.locator('#'+id);await expect(button).toBeVisible();await expect(button).toBeEnabled();await expect(button).toHaveText(label);await expect(button).toHaveClass(/\bprimary\b/);
    await expect(button).toHaveCSS('background-color','rgb(23, 107, 232)');await expect(button).toHaveCSS('color','rgb(255, 255, 255)');
  }
  await page.screenshot({path:testInfo.outputPath('gantt-five-blue-primary-actions.png')});
  // The added emphasis is visual; it must not grant editing of a historical snapshot.
  await page.evaluate(()=>CWS.mutate('r09_revision_fixture',state=>{const model=state.ganttV2.byProject.small;model.revisions=[{id:'r09-fixed-height',revNo:'R09',revisionDate:'2026-11-30',status:'Definitief',snapshot:{project:structuredClone(state.projects.byId.small),rows:structuredClone(model.rows),sched:structuredClone(model.sched)}}];}));
  await frame.evaluate(()=>CWS_GanttFrameAPI.setRevisionId('r09-fixed-height'));
  for(const id of ['generateBtn','saveRevisionBtn','addPhaseBtn','addTaskBtn'])await expect(frame.locator('#'+id)).toBeDisabled();
  await expect(frame.locator('#printBtn')).toBeEnabled();
});
