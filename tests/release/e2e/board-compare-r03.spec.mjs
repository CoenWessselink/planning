import {test, expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage,viewport:{width:1600,height:1000}});
test('Vergelijk twee bordvensters onafhankelijk of met gekoppelde verticale schuifbalken',async({page},info)=>{
  await page.goto('/index.html?app=planbord');
  const f=page.frameLocator('#appFrame');
  await f.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const dialog=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const action=id=>dialog.locator('[data-act="'+id+'"]');
  await action('new').click();
  await dialog.locator('[name=name]').fill('Montage · werkverdeling');
  await dialog.locator('[name=template]').selectOption('Montage');
  await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await action('row').click();
  await dialog.getByRole('gridcell').first().evaluate(cell=>{
    const data=new DataTransfer();
    const tasks=['Ankers uitzetten','Kolommen plaatsen','Dakliggers monteren','Maatvoering controleren'];
    const means=['Meetset','Hoogwerker','Kraan','Laser'];
    data.setData('text/plain',Array.from({length:120},(_,i)=>[
      (i%2?'Zuid':'Noord')+' · '+String(i+1).padStart(3,'0'),['Bram, Sam','Kim, Joost','Noor, Lisa','Jan, Piet'][i%4],
      'Bus '+((i%4)+1),i%2?'08.00 – 16.30':'07.00 – 15.30',tasks[i%4],means[i%4]
    ].join('\t')).join('\r\n'));
    cell.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:data}));
  });
  const a=dialog.locator('.pb-grid-scroll'),b=dialog.locator('.pb-second-content');
  await expect(a.locator('tbody tr')).toHaveCount(120);
  await action('split').click();
  await dialog.getByRole('searchbox',{name:'Filter tweede planbord'}).fill('Zuid');
  await expect(b.locator('tbody tr')).toHaveCount(60);
  await expect(a.locator('tbody tr')).toHaveCount(120);
  const fraction=el=>el.scrollTop/(el.scrollHeight-el.clientHeight);
  const scroll=(el,n)=>el.evaluate((node,value)=>node.scrollTop=value*(node.scrollHeight-node.clientHeight),n);
  await scroll(a,.4);await expect.poll(()=>a.evaluate(fraction)).toBeCloseTo(.4,2);
  expect(await b.evaluate(fraction)).toBe(0);
  const sync=dialog.getByRole('checkbox',{name:'Samen scrollen'});
  await sync.check();await expect.poll(()=>b.evaluate(fraction)).toBeCloseTo(.4,2);
  await scroll(b,.75);await expect.poll(()=>a.evaluate(fraction)).toBeCloseTo(.75,2);
  await sync.uncheck();await scroll(b,0);await expect.poll(()=>b.evaluate(fraction)).toBe(0);
  expect(await a.evaluate(fraction)).toBeCloseTo(.75,2);
  await scroll(a,0);
  await page.screenshot({path:info.outputPath('compare.png')});
  await action('split').click();
  await expect(b).toHaveCount(0);
  for(const [type,locator] of [['cel',a.locator('[data-r="2"][data-c="1"]')],['kolom',a.locator('[data-col="1"]')],['rij',a.locator('[data-row="3"]')]]){
    await locator.click({button:'right'});
    await expect(dialog.locator('.pb-grid-menu')).toBeVisible();
    await page.screenshot({path:info.outputPath('menu-'+type+'.png')});
    await page.keyboard.press('Escape');
  }
  await action('fullscreen').click();
  await expect.poll(()=>dialog.evaluate(n=>document.fullscreenElement===n.parentElement)).toBe(true);
  await expect(action('fullscreen')).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>dialog.evaluate(node=>node.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)))).toBe(true);
  await dialog.getByRole('gridcell').first().click();
  await page.screenshot({path:info.outputPath('monitor.png')});
  await action('theme').click();
  await expect(dialog).toHaveClass(/pb-dark/);
  await page.screenshot({path:info.outputPath('monitor-dark.png')});
  await action('fullscreen').click();
  await expect(action('fullscreen')).toHaveAttribute('aria-pressed','false');
  await expect.poll(()=>dialog.evaluate(()=>document.fullscreenElement===null)).toBe(true);
});
