import {test,expect} from '@playwright/test';
import {setupWork} from '../helpers/mobile-work.mjs';

test('Private project and selection stay local while Gantt and Capacity layout follow the account',async({browser,page,context,request,baseURL})=>{
  const {headers}=await setupWork({page,context,request,baseURL});
  const other=await browser.newContext({baseURL,storageState:await context.storageState().then(s=>({...s,origins:[]})),extraHTTPHeaders:{'X-CWS-Local-User-Email':headers['X-CWS-Local-User-Email']}});
  try {
    const second=await other.newPage();
    for(const [app,screen] of [['gantt','gantt-appearance'],['capaciteit','capacity-appearance']]){
      const api='/api/preferences?screen='+screen;
      const open=async p=>{
        const loaded=p.waitForResponse(r=>r.url().includes(api)&&r.request().method()==='GET',{timeout:10000});
        await p.goto('/index.html?app='+app);
        expect((await loaded).ok()).toBe(true);
        return p.frameLocator('#appFrame');
      };
      const f=await open(page);
      const put=page.waitForResponse(r=>r.url().includes(api)&&r.request().method()==='PUT',{timeout:10000});
      if(app==='gantt'){
        const search=f.locator('#projectSearch');
        await expect(search).toHaveValue(/Zernike/);
        const initial=await search.inputValue();
        await search.click();await search.press('z');
        await expect(search).toHaveValue('z');
        await search.press('Escape');
        await expect(search).toHaveValue(initial);
        await f.locator('[data-zoom="month"]').first().click();
      }
      else {await f.locator('#viewMenuBtn').click();await f.locator('#columnWidth').selectOption('144');}
      const saved=await put;
      expect(saved.ok()).toBe(true);
      const payload=saved.request().postDataJSON().settings.boardLayout;
      expect(payload).not.toHaveProperty('projectId');
      expect(payload).not.toHaveProperty('selected');
      const next=await open(second);
      if(app==='gantt')await expect(next.locator('[data-zoom="month"]').first()).toHaveClass(/active/);
      else await expect(next.locator('#columnWidth')).toHaveValue('144');
    }
  }finally{await other.close();}
});
