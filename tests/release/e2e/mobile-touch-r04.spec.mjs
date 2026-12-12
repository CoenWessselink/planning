import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {setupWork} from '../helpers/mobile-work.mjs';

function week(st) {
  const colleague={...st.resources.byId.E1,id:'E2',name:'Monteur 2',email:'colleague@example.test'};
  st.resources.byId.E2=colleague;
  st.resources.order.push('E2');
  st.settings.tables.employees.push(colleague);
  const own=st.planningAssignments[0];
  own.employeeIds=['E1','E2'];
  st.planningAssignments.push(
    {...own,id:'A2',date:'2026-12-18',title:'Montage kolommen'},
    {...own,id:'A3',date:'2026-12-21',title:'Controle verbindingen'},
    {...own,id:'A4',date:'2026-12-17',title:'Ander werkpakket',employeeIds:['E2']}
  );
}

// Exercise the capture input with a scaled and rotated camera-like JPEG.
// No device or camera permission is needed and the photo must stay local.
async function capturePhoto(page) {
  const png=await readFile(new URL('../fixtures/demo-hw-014.png',import.meta.url));
  const b64=await page.evaluate(async src=>{
    const img=new Image();
    img.src='data:image/png;base64,'+src;
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=960;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#dededa';ctx.fillRect(0,0,1280,960);
    ctx.translate(660,500);ctx.rotate(.12);
    ctx.drawImage(img,-230,-230,460,460);
    return canvas.toDataURL('image/jpeg',.85).split(',')[1];
  },png.toString('base64'));
  return {name:'demo-label.jpg',mimeType:'image/jpeg',buffer:Buffer.from(b64,'base64')};
}

for (const [width,height] of [[320,640],[390,844],[820,1180],[1024,768]]) {
  test.describe('touch '+width,()=>{
    test.use({viewport:{width,height},hasTouch:true,isMobile:true});
    test('own day, week, work log, receipt, camera input and access',async({page,context,request,baseURL},info)=>{
      const {st,headers,save}=await setupWork({page,context,request,baseURL},week);
      const posts=[],errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',req=>{
        if(req.method()==='POST'&&req.url().endsWith('/api/personal-work'))posts.push(req.postDataJSON());
      });
      const f=page.frameLocator('#appFrame');
      await page.goto('/index.html?app=mijnwerk');
      const day=f.locator('article.cp-card').first(),thisWeek=f.locator('article.cp-card').nth(1);
      const ticket=day.locator('[data-work-ticket="A1"]');
      await expect(ticket).toBeVisible();
      await expect(day.locator('[data-work-ticket]')).toHaveCount(1);
      await expect(thisWeek.locator('[data-work-ticket]')).toHaveCount(2);
      await expect(thisWeek).toContainText('Montage kolommen');
      await expect(f.locator('#cpRoot')).not.toContainText('Ander werkpakket');
      const denied=await request.get('/api/personal-work?assignmentId=A4',{headers});
      expect(denied.status()).toBe(404);
      const shot=async label=>page.screenshot({path:info.outputPath(label+'.png')});
      await expect(f.locator('#cpRoot')).not.toContainText('@example.test');
      expect(await ticket.evaluate(b=>b.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
      expect(await day.locator('.cp-scroll').evaluate(e=>e.scrollWidth-e.clientWidth)).toBe(0);
      await shot('dag');
      const next=f.locator('details.cp-card').first();
      await expect(next.locator('summary')).toContainText('Volgende week · 1 taak');
      await next.locator('summary').tap();
      await expect(next.locator('[data-work-ticket="A3"]')).toBeVisible();
      await shot('week');
      await ticket.tap();
      const dlg=f.locator('dialog.personal-work');
      const submit=dlg.getByRole('button',{name:'Opslaan'}),kind=dlg.getByRole('combobox');
      await expect(dlg).toContainText('Dakliggers monteren');
      const crew=dlg.locator('details').first();
      await crew.locator('summary').tap();await expect(crew.locator('li')).toHaveCount(2);
      await crew.locator('summary').tap();
      await dlg.locator('details').nth(3).locator('summary').tap();
      await expect(dlg).toContainText('Geen documenten');
      await submit.tap();
      await expect(dlg.locator('.pw-summary')).toContainText('Ontvangst bevestigd');
      await dlg.getByRole('spinbutton').fill('90');
      await submit.tap();
      await expect(dlg.locator('.pw-summary')).toContainText('1:30');
      await kind.selectOption('scan');
      const input=dlg.locator('input[type=file]'),code=dlg.locator('input[type=text],input:not([type])');
      await expect(input).toHaveAttribute('capture','environment');
      await code.fill('NIET-GEKOPPELD');await submit.tap();
      await expect(dlg).toContainText('Geen passend label gevonden');
      await input.setInputFiles({name:'invalid.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid')});
      await expect(code).toHaveValue('');
      await expect(dlg.locator('.pw-capture [role=status]')).toContainText('Geen passend label gevonden');
      const cameraFile=await capturePhoto(page);
      const fileArrival=page.waitForEvent('filechooser');
      await input.tap();
      await (await fileArrival).setFiles(cameraFile);
      await expect(code).toHaveValue('DEMO-HW-014');
      expect(posts).toHaveLength(2);
      await shot('label');
      await submit.tap();
      await expect(dlg).toContainText('Registraties · 3');
      for(const [key,note,total] of [['workorder','Bouwdeel A gereed',4],['issue','Accu vervangen',5]]){
        await kind.selectOption(key);
        await dlg.locator('textarea').fill(note);
        await submit.tap();
        await expect(dlg).toContainText('Registraties · '+total);
      }
      expect(posts.map(p=>p.kind)).toEqual(['receipt','hours','scan','workorder','issue']);
      expect(posts[2].note).toBe('DEMO-HW-014');
      expect(JSON.stringify(posts[2]).length).toBeLessThan(512);
      await page.reload();await ticket.tap();
      await expect(dlg).toContainText('Registraties · 5');
      await dlg.locator('details').last().locator('summary').tap();
      await expect(dlg).toContainText('Bouwdeel A gereed');
      await expect(dlg).toContainText('Accu vervangen');
      await shot('werkbon');
      st.planningAssignments[0].location='Bouwdeel B';
      await save();
      await page.reload();await ticket.tap();
      await expect(dlg.locator('.pw-summary')).toContainText('Planning gewijzigd');
      await expect(dlg.locator('.pw-place')).toContainText('Bouwdeel B');
      await shot('wijziging');
      await submit.tap();
      await expect(dlg.locator('.pw-summary')).toContainText('Ontvangst bevestigd');
      await expect(dlg.locator('.pw-summary')).toContainText('1:30');
      await expect(dlg).toContainText('Registraties · 6');
      expect(await dlg.evaluate(e=>e.scrollWidth-e.clientWidth)).toBe(0);
      await dlg.getByRole('button',{name:'Sluiten'}).tap();
      await expect(dlg).toHaveCount(0);
      expect(await f.locator('html').evaluate(e=>e.scrollWidth-e.clientWidth)).toBe(0);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('translated touch document viewer',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  for(const [lang,title,next] of [['de','Arbeitsauftrag','Nächste Woche · 1 Aufgabe'],['en','Work order','Next week · 1 task']]){
    test('open a project document in '+lang,async({page,context,request,baseURL},info)=>{
      const {headers}=await setupWork({page,context,request,baseURL},week);
      const bytes=await readFile(new URL('../fixtures/demo-hw-014.png',import.meta.url));
      const uploaded=await request.post('/api/files?name=Hoogwerker-014.png&projectId=P1',{
        headers:{...headers,'Content-Type':'image/png'},data:bytes
      });
      expect(uploaded.ok(),await uploaded.text()).toBe(true);
      await page.goto('/index.html?app=mijnwerk&lang='+lang);
      const f=page.frameLocator('#appFrame');
      await expect(f.locator('details.cp-card summary').first()).toHaveText(next);
      await f.locator('[data-work-ticket]').first().tap();
      const dlg=f.getByRole('dialog',{name:title});
      await dlg.locator('details summary').nth(3).tap();
      const file=dlg.getByRole('button',{name:'Hoogwerker-014.png'});
      await expect(file).toBeVisible();
      await page.screenshot({path:info.outputPath('document-'+lang+'.png')});
      const download=page.waitForEvent('download',{timeout:10000});
      await file.tap();
      const document=await download;
      expect(document.suggestedFilename()).toBe('Hoogwerker-014.png');
      expect(await readFile(await document.path())).toEqual(bytes);
    });
  }
});

test.describe('tablet returning to Work',()=>{
  test.use({viewport:{width:1024,height:768},hasTouch:true,isMobile:true});
  test('refreshing an open ticket never leaves the loading document on screen',async({page,context,request,baseURL})=>{
    await setupWork({page,context,request,baseURL});
    const frame=page.frameLocator('#appFrame');
    await page.goto('/index.html?app=mijnwerk');
    for(let i=0;i<5;i++){
      if(i)await page.reload();
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','mijnwerk');
      await frame.locator('[data-work-ticket]').first().tap();
      await expect(frame.locator('.pw-summary')).toBeVisible();
    }
  });
});
