import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
for(const [width,lang] of [[1440,'nl'],[390,'en'],[360,'de']]){
  test('Review the visual schedule before importing · '+lang+' '+width,async({page})=>{
    await page.setViewportSize({width:1440,height:900});
    await page.goto('/index.html?app=gantt&lang='+lang);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await page.locator('#workspaceImport').click();
    await expect(page.locator('.cws-smart-import[open] [data-si-file]')).toBeAttached();
    await page.waitForFunction(()=>document.querySelector('[data-si-style]')?.sheet!=null);
    await page.setViewportSize({width,height:830});
    const before=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=500;canvas.height=170;
      const rows=[
        {name:'Montage',group:true,level:0,y:30,h:20,from:null,to:null},
        {name:'Dak',level:1,y:50,h:20,from:0,to:2,actualStart:2,actualDuration:2,progress:55}
      ];
      const chart={crop:{x:0,y:0,w:500,h:170},axis:{x:210,step:27},rows};
      const review=()=>window.CWSVision.review({fileName:'Test.png',vision:{canvas,chart}},{rows,unit:'week',first:''},{})
        .then(result=>{window.visionResult=result;});
      window.reviewTest=review;
      review();
      return JSON.stringify(window.CWS.getState().projects);
    });
    const dialog=page.locator('.sv-dialog');
    const control=k=>dialog.locator('[data-vision="'+k+'"]');
    const action=k=>dialog.locator('[data-vision-action="'+k+'"]');
    await expect(dialog).toBeVisible();
    await expect(control('first')).toHaveValue('');
    await action('accept').click();
    await expect(dialog.locator('.sv-error')).not.toBeEmpty();
    await control('first').fill('2028-01-03');await control('first').blur();
    await action('zoom').click();
    await expect(dialog.locator('.sv-canvas')).toHaveCSS('width',/px/);
    await dialog.locator('[data-vision-row="1"]').click();
    await expect(control('name')).toHaveValue('Dak');
    await expect(control('start')).toHaveValue('2028-01-03');
    await expect(control('end')).toHaveValue('2028-01-23');
    await expect(control('realStart')).toHaveValue('2028-01-10');
    await expect(control('progress')).toHaveValue('55');
    await expect(dialog.locator('.sv-real')).toHaveCount(1);
    expect(await dialog.evaluate(el=>[el,el.querySelector('main')].every(x=>x.scrollWidth<=x.clientWidth+1))).toBe(true);
    await control('start').fill('2028-01-22');await control('start').blur();
    await action('accept').click();
    await expect(dialog.locator('.sv-closed')).toHaveCount(1);
    await action('restore').click();
    await expect(control('start')).toHaveValue('2028-01-03');
    await control('checked').check();
    await control('name').fill('Dakligger');
    await expect(control('checked')).not.toBeChecked();
    await action('add').click();
    await expect(control('start')).toHaveValue('');
    await control('include').uncheck();
    await control('checked').check();
    await action('accept').click();
    await expect(dialog).toHaveCount(0);
    const sheet=await page.evaluate(()=>window.visionResult);
    expect(sheet.visionHierarchy).toBe(true);
    expect(sheet.rows.at(-1).values.slice(4,10)).toEqual(['Dakligger','2028-01-03','2028-01-23','2028-01-10','2028-01-23','55%']);
    await page.evaluate(()=>{window.reviewTest();});
    await action('back').click();
    expect(await page.evaluate(()=>window.visionResult)).toBeNull();
    expect(await page.evaluate(()=>JSON.stringify(window.CWS.getState().projects))).toBe(before);
  });
}
