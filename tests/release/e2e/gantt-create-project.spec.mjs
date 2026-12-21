import {enableMobileEditing} from '../helpers/mobile-view.mjs';
import {test, expect} from '@playwright/test';

for (const [width,lang,demo] of [[1440,'nl',true],[390,'nl',true],[1024,'en',false],[360,'de',true]]) {
  test('Create and select a project inside Gantt '+lang+' '+width, async ({page,baseURL},info)=>{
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
    if(width<761){
      await expect(button).toBeHidden();
      await enableMobileEditing(page);
    }
    const id='TEST-'+width;
    await expect(button).toBeVisible({timeout:5000});
    await expect(button).toContainText({nl:'Nieuw project',en:'New project',de:'Neues Projekt'}[lang]);
    const old=await f.locator('#projectSel').inputValue();
    const modal=f.locator('#npBackdrop');
    await button.click();
    await expect(f.locator('#npNr')).toBeFocused();
    await f.locator('#npName').fill('Discard');
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(f.locator('#projectSel')).toHaveValue(old);
    await button.click();
    await f.locator('#npCancel').click();
    await expect(modal).toBeHidden();
    await expect(f.locator('#projectSel')).toHaveValue(old);
    await button.click();
    await expect(f.locator('#npName')).toHaveValue('');
    await f.locator('#npName').fill('Hal 4');
    await f.locator('#npClient').fill('Bouwbedrijf');
    await f.locator('#npStart').fill('17-12-2026');
    if(demo){
      await f.locator('#npDeptHours input').first().fill('8');
      await expect(f.locator('#npTotal')).toContainText('8');
      await f.locator('#npNr').fill(old);
      await f.locator('#npSave').click();
      await expect(modal).toBeVisible();
      await expect(f.locator('#npSaveError')).toBeVisible();
      await expect(f.locator('#npNr')).toBeFocused();
      await expect(f.locator('#npName')).toHaveValue('Hal 4');
    }
    await f.locator('#npNr').fill(id);
    await expect(f.locator('#npSaveError')).toBeHidden();
    await expect(f.locator('#npSave')).toBeInViewport();
    expect(await modal.evaluate(e=>Array.from(e.querySelectorAll('.modal,.modal-body,.np-footer')).every(el=>el.scrollWidth<=el.clientWidth+2))).toBe(true);
    await page.screenshot({path:info.outputPath('dialog.png')});
    await f.locator('#npSave').click();
    await expect(modal).toBeHidden({timeout:8000});
    await expect(f.locator('#projectSel')).toHaveValue(id);
    await expect(f.locator(width<761?'#mobileProjectSel':'#projectSearch')).toHaveValue(width<761?id:/Hal 4/);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-active-app','gantt');
    await expect(button).toBeVisible();
    await page.screenshot({path:info.outputPath('toolbar.png')});
    await open('projecten');
    const project=await page.evaluate(key=>CWS.getState().projects.byId[key],id);
    expect(project).toMatchObject({name:'Hal 4',client:'Bouwbedrijf',nr:id,start:'17-12-2026',needHours:demo?8:0});
    expect(errors).toEqual([]);
  });
}
