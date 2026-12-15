import {test, expect} from '@playwright/test';

for (const [width,lang,demo] of [[1440,"nl",true],[390,"nl",true]]) {
  test('R03 quick menu  '+lang+' '+width, async ({page,baseURL},info)=>{
    expect(new URL(baseURL).hostname).toBe('127.0.0.1');
    const email='newproject-'+crypto.randomUUID().slice(0,8)+'@example.test';
    const headers={'X-CWS-Local-User-Email':email};
    const created=await page.request.post('/api/companies',{headers:{...headers,Origin:baseURL},data:{
      action:'create',requestId:crypto.randomUUID(),name:'Gantt test',startTrial:true,starterDemo:demo,language:lang
    }});
    expect(created.status()).toBe(201);
    await page.setExtraHTTPHeaders(headers);
    await page.setViewportSize({width,height:width<500?780:900});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)});
    const open=async app=>{
      await page.goto('/app/?lang='+lang+'&app='+app);
      await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);
    };
    await open('gantt');
    const f=page.frameLocator('#appFrame'),button=f.locator(width<761?'#mobileNewProject':'#newProject');
    const id='TEST-'+width;
    await expect(button).toBeVisible();
    await expect(page.locator('#trialR03')).toBeVisible({timeout:8000});
    await expect(page.locator('#trialR03')).toHaveAttribute('href',/betalen.*company=/);
    const save=page.locator('#globalSave'),feedback=page.locator('#saveFeedback');
    await expect(save).toBeVisible();
    await expect(save).toHaveAttribute('data-cws-icon','save');
    await save.click();
    await expect(feedback).toContainText('Alles opgeslagen');
    await page.evaluate(()=>{window.originalSave=CWS.persistNow;CWS.persistNow=async()=>false;});
    await f.locator('body').press('Control+s');
    await expect(feedback).toContainText('Opslaan mislukt');
    await page.evaluate(()=>{CWS.persistNow=window.originalSave;});
    await f.locator('body').press('Control+s');
    await expect(feedback).toContainText('Alles opgeslagen');
    const menu=page.locator('#quickR03'),panel=page.locator('#panelR03');
    await menu.click();await panel.locator('[aria-pressed=false]').first().click();
    await panel.getByText('Rondleiding').click();
    for(let i=1;i<=5;i++){
      await expect(panel).toContainText(i+' / 5');
      await panel.getByRole('button',{name:i===5?'OK':'→'}).click();
    }
    await page.keyboard.press('Escape');
    await page.reload();await expect(button).toBeVisible();await menu.click();
    await expect(panel.locator('[aria-pressed=true]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    if(width>800){
      await expect(f.locator('#printBtn')).toHaveAttribute('data-cws-icon','print');
      await expect(f.locator('#addTaskBtn')).toHaveAttribute('data-cws-icon','task');
      expect(await f.locator('#printBtn').evaluate(b=>getComputedStyle(b,'::before').maskImage)).toContain('svg');
      const rows=f.locator('#tableRows tr[data-id]');
      await expect(rows).toHaveCount(7);
      await f.locator('tr[data-id="CWS-DEMO-T1"] .r02-row-select').click();
      await page.keyboard.press('Control+d');await expect(rows).toHaveCount(8);
      await page.keyboard.press('Control+z');await expect(rows).toHaveCount(7);
      await page.keyboard.press('Control+y');await expect(rows).toHaveCount(8);
      await f.locator('#tableRows .gantt-empty-row').first().dblclick({timeout:3000});await expect(rows).toHaveCount(9);
    }
    await menu.click();
    page.once('dialog',dialog=>dialog.accept());
    await panel.getByText('Voorbeeldproject verwijderen').click();
    await expect(panel.getByText('Voorbeeld openen')).toHaveCount(0);
    expect(await page.evaluate(()=>!!CWS.getState().projectTrash?.['CWS-DEMO-P1'])).toBe(true);
    expect(await page.evaluate(()=>CWS.persistNow('r03-sample-removal'))).toBe(true);
    await page.reload();await expect(button).toBeVisible();
    expect(await page.evaluate(()=>CWS.getState().projects.byId['CWS-DEMO-P1'])).toBeUndefined();
    expect(await page.evaluate(()=>CWS.getState().resources.byId['CWS-DEMO-E1']?.active)).toBe(false);
    expect(errors).toEqual([]);
  });
}
