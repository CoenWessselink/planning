import {test,expect} from '@playwright/test';
import {cp,mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(fileURLToPath(new URL('../../../',import.meta.url)));
let temporary;
test.beforeAll(async()=>{
  temporary=await mkdtemp(path.join(os.tmpdir(),'cws-home-r11-'));
  for(const entry of ['website','assets','js/core/locale.js','js/core/trial-start.js','css/trial-start.css','scripts/build-website.mjs','scripts/r07.mjs','scripts/r08.mjs','scripts/r09.mjs',
    'node_modules/jspdf/dist/jspdf.umd.min.js','node_modules/jspdf/LICENSE','js/core/import_excel.js',
    'scripts/growth','functions/_website-routing.js','_headers','package.json']){
    await cp(path.join(root,entry),path.join(temporary,entry),{recursive:true,filter:file=>!file.includes(path.sep+'website'+path.sep+'public')});
  }
  const build=spawnSync(process.execPath,['scripts/build-website.mjs'],{cwd:temporary,env:{...process.env,CWS_PUBLIC_ORIGIN:'https://www.cws-planning.com',CWS_APP_ORIGIN:'https://planning-cop.pages.dev',CWS_PUBLIC_INDEXING:'false'},encoding:'utf8'});
  expect(build.status,build.stdout+'\n'+build.stderr).toBe(0);
});
test.afterAll(async()=>{if(temporary)await rm(temporary,{recursive:true,force:true});});

// Serve the real isolated public build, rather than the application builder's
// earlier website templates. This includes the final homepage transformations.
async function publicBuild(context){
  const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='127.0.0.1'){await route.abort();return;}
    const relative=decodeURIComponent(url.pathname).replace(/^\//,'')+(url.pathname.endsWith('/')?'index.html':'');
    const file=path.resolve(temporary,'dist-website',relative);
    if(!file.startsWith(path.resolve(temporary,'dist-website')+path.sep)){await route.abort();return;}
    try{await route.fulfill({body:await readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}
    catch{await route.fulfill({status:404,body:'Not found'});}
  });
}

for(const language of ['nl','en','de'])for(const width of [320,360,390,1366]){
  test(`P30 first public view shows two projects and phases, enlarge/close at ${width}px · ${language}`,async({page,context})=>{
    await publicBuild(context);
    await page.setViewportSize({width,height:844});
    const prefix=language==='nl'?'':'/'+language;
    await page.goto(prefix+'/');
    const gallery=page.locator('[data-hx-gallery]'),board=gallery.locator('[data-hx-panel="board"]');
    await expect(gallery.locator('[data-hx-tab="board"]')).toHaveAttribute('aria-selected','true');
    await expect(board).toBeVisible();
    await expect(gallery.locator('[data-hx-panel="gantt"]')).toBeHidden();
    const overview=board.locator('[data-example-schedule]'),zoom=overview.locator('.case-zoom'),panel=overview.locator('dialog');
    await page.evaluate(()=>document.fonts.ready);
    if(width<=390){
      // The product gallery follows the introductory sections on the R20 homepage.
      await zoom.scrollIntoViewIfNeeded();
      await expect(zoom.locator('.case-expand')).toBeInViewport({ratio:.95});
      await expect(zoom.locator('.case-track i').first()).toBeInViewport({ratio:.95});
    }
    await expect(zoom.locator('[data-example-project]')).toHaveCount(2);
    await expect(zoom.locator('.case-track i')).toHaveCount(5);
    await expect(zoom.locator('.case-task small')).toHaveText({nl:['Productie','Productie','Controle','Productie','Afwerking'],en:['Production','Production','Inspection','Production','Finishing'],de:['Produktion','Produktion','Prüfung','Produktion','Nachbearbeitung']}[language]);
    await expect(overview.locator('.case-actions a')).toHaveCount(2);
    const origin=new URL(page.url()).origin;
    await expect.poll(async()=>{
      const link=new URL(await overview.locator('.case-actions a').first().getAttribute('href'),origin);
      const next=new URL(link.searchParams.get('next')||'/',link.origin);
      return {origin:link.origin,path:link.pathname,nextOrigin:next.origin,nextPath:next.pathname,nextQuery:Object.fromEntries(next.searchParams)};
    }).toEqual({origin,path:prefix+'/inloggen/',nextOrigin:origin,nextPath:'/beheer/',nextQuery:{trial:'1',lang:language,guided:'1'}});
    await expect(overview.locator('.case-actions a').last()).toHaveAttribute('href',prefix+'/demo/');
    await zoom.click();
    await expect(panel).toBeVisible();
    await expect(panel.locator('.case-grid')).toHaveText(await zoom.locator('.case-grid').innerText(),{useInnerText:true});
    await expect(panel.getByRole('button')).toBeInViewport({ratio:.95});
    await panel.getByRole('button').click();
    await expect(panel).toBeHidden();
    await expect(zoom).toBeFocused();
    if(width===390){
      const sector=page.locator('[data-hx-chooser] select[name="branch"]');
      await sector.selectOption('afbouw');
      const dialog=page.locator('.screen-dialog');
      for(const kind of ['board','projects','gantt','mobile']){
        if(kind==='mobile')await gallery.locator('.hx-mobile-example summary').click();
        else await gallery.locator('[data-hx-tab="'+kind+'"]').click();
        const opener=gallery.locator('[data-product-view="'+kind+'"]');
        await opener.click();
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('button')).toBeInViewport({ratio:.95});
        const links=dialog.locator('.screen-actions a');
        await expect(links).toHaveCount(2);
        for(const link of [links.first(),links.last()])await expect(link).toBeInViewport({ratio:.95});
        const trial=new URL(await links.first().getAttribute('href'),origin);
        const next=new URL(trial.searchParams.get('next'),origin);
        expect(trial.origin+trial.pathname).toBe(origin+prefix+'/inloggen/');
        expect(next.origin+next.pathname).toBe(origin+'/beheer/');
        expect(Object.fromEntries(next.searchParams)).toEqual({trial:'1',lang:language,guided:'1',sector:'afbouw'});
        expect(new URL(await links.last().getAttribute('href'),origin).href).toBe(origin+prefix+'/demo/?sector=afbouw');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(opener).toBeFocused();
      }
    }
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
}
