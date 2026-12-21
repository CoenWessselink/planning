import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

test('dark mode is a personal, screen-only option on all nine views and the four lower lists',async({page,context,request,baseURL})=>{
  const ownerEmail='board-theme-'+crypto.randomUUID()+'@cws.test',Origin=new URL(baseURL).origin;
  const created=await request.post('/api/platform',{headers:{Origin,'X-CWS-Local-User-Email':'local-admin@cws.test'},data:{name:'Theme '+crypto.randomUUID(),ownerEmail,status:'active'}});
  expect(created.status()).toBe(201);
  const {company}=await created.json(),user={Origin,'X-CWS-Local-User-Email':ownerEmail};
  const headers={...user,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const before=await request.get('/api/state?payload=raw-state',{headers});
  const saved=await request.put('/api/state',{headers,data:{state:dayPlanningB0(),baseVersion:Number(before.headers()['x-cws-version'])}});
  expect(saved.ok()).toBeTruthy();
  await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':ownerEmail});
  await context.request.post('/api/companies',{headers:user,data:{action:'select',companyId:company.id}});
  await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl',{waitUntil:'domcontentloaded'});
  const f=page.frameLocator('#appFrame'),board=f.getByTestId('dayplanning-board');
  const theme=f.locator('[data-action=dark-mode]'),layout=f.locator('[data-dp=layout]');
  await openPlanboardMore(f);
  await expect(theme).toHaveAttribute('aria-pressed','false');
  await expect(theme).toHaveAccessibleName('Donkere modus');
  await theme.click();
  await expect(board).toHaveCSS('background-color','rgb(16, 28, 42)');
  const panels=f.locator('cws-resource-lists section');
  await expect(panels).toHaveCount(4);
  for(const panel of await panels.all())await expect(panel).toHaveCSS('background-color','rgb(25, 43, 62)');
  for(const key of ['board','table','classic','calendar','kanban','heatmap','map','split','monitor']){
    await layout.selectOption(key);
    await expect(theme).toHaveAttribute('aria-pressed','true');
    const lowContrast=await board.evaluate(root=>{
      const rgb=s=>s.match(/[\d.]+/g).map(Number);
      const luminance=channels=>channels.slice(0,3).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
      const failures=[];
      for(const node of [...root.querySelectorAll('*'),...root.querySelector('cws-resource-lists')?.shadowRoot.querySelectorAll('*')||[]]){
        if(!node.getClientRects().length||node.matches(':disabled,svg *,option')||!Array.from(node.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
        let parent=node;
        while(parent&&rgb(getComputedStyle(parent).backgroundColor)[3]===0)parent=parent.parentElement||parent.getRootNode().host;
        if(!parent)continue;
        const l1=luminance(rgb(getComputedStyle(node).color)),l2=luminance(rgb(getComputedStyle(parent).backgroundColor));
        if((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)<4.5)failures.push(node.tagName+'.'+node.className);
      }
      return [...new Set(failures)];
    });
    expect(lowContrast,key).toEqual([]);
  }
  await layout.selectOption('classic');
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(theme).toHaveAttribute('aria-pressed','true');
  await f.locator('[data-print-current]').click();
  await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();
  await expect(f.frameLocator('#cwsPrintPreview').locator('body')).toHaveCSS('background-color','rgb(255, 255, 255)');
  await f.getByRole('button',{name:'Annuleren',exact:true}).click();
  await openPlanboardMore(f);
  await theme.click();
  await expect(board).toHaveCSS('background-color','rgb(255, 255, 255)');
  await expect(panels.first()).toHaveCSS('background-color','rgb(255, 255, 255)');
  await page.setViewportSize({width:390,height:844});
  for(const [lang,name] of [['en','Dark mode'],['de','Dunkler Modus']]){
    await page.goto('/index.html?app=capaciteit-dagplanning&lang='+lang,{waitUntil:'domcontentloaded'});
    await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
    await expect(f.locator('.dp-reader-bar')).toBeVisible();
    await expect(f.locator('.dp-mobile-list')).toBeHidden();
    await page.locator('[data-mobile-action=currentMode]').click();
    await page.locator('#mobileSheet [data-mobile-action=mode]').click();
    await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','edit');
    await openPlanboardMore(f);
    await expect(theme).toHaveAccessibleName(name);
    await expect(theme).toHaveAttribute('aria-pressed','false');
    await expect(theme).toBeInViewport();
  }
});
