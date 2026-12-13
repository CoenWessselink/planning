import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

test('all sixteen formats are available and the three new templates save and reload without changing planning',async({page,request})=>{
  const initial=await request.get('/api/state?payload=raw-state');
  expect(initial.ok(),await initial.text()).toBe(true);
  const state=await initial.json();
  await page.goto('/index.html?app=planbord');
  const frame=page.frameLocator('#appFrame');
  await frame.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const dialog=frame.getByRole('dialog',{name:'Bedrijfsplanborden'}),action=id=>dialog.locator('[data-act="'+id+'"]');
  for(const [name,columns] of [
    ['Inspectie',['Project','Werkpakket','Inspecteur','Controlepunt','Status','Bewijs','Vrijgave']],
    ['Magazijn',['Datum','Artikel','Aantal','Project','Uitgifte','Retour','Verantwoordelijke']],
    ['Onderhoud',['Middel','Onderhoud','Uitvoerder','Gepland','Gereed','Volgende beurt']]
  ]){
    await action('new').click();
    await expect(dialog.locator('[name=template] option')).toHaveCount(16);
    await dialog.locator('[name=name]').fill(name+' R02');
    await dialog.locator('[name=template]').selectOption(name);
    await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
    await expect(dialog.getByRole('grid',{name:name+' R02',exact:true})).toBeVisible();
    for(const column of columns)await expect(dialog.getByRole('columnheader',{name:column,exact:true})).toBeVisible();
    await action('row').click();
    const cell=dialog.locator('[data-r="0"][data-c="0"]');
    await cell.dblclick();await cell.locator('textarea').fill('Controle R02');await cell.locator('textarea').press('Enter');
    await action('save').click();await expect(dialog.getByRole('status')).toContainText('v2');
    await action('reload').click();await expect(cell).toHaveText('Controle R02');
  }
  const after=await request.get('/api/state?payload=raw-state');
  expect((await after.json()).planningAssignments).toEqual(state.planningAssignments);
});
