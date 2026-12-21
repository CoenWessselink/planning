import {test,expect} from '@playwright/test';
import {setupWork} from '../helpers/mobile-work.mjs';

test.use({viewport:{width:1540,height:980}});
const formats=['Volledig leeg planbord','Vrij Excel-planbord','Montage','Installatie','Service','Transport',
  'Tekenkamer','Werkvoorbereiding','Werkplaats','Machines','Personeel','Productie','Directie','Inspectie','Magazijn','Onderhoud'];

for(const format of formats){
  test(format+' | rijen en kolommen verplaatsen, verwijderen, bewaren, blokkeren en ontgrendelen',async({page,context,request,baseURL})=>{
    expect(new URL(baseURL).hostname).toBe('127.0.0.1');
    const {headers}=await setupWork({page,context,request,baseURL});
    const bookings=async()=> (await (await request.get('/api/state?payload=raw-state',{headers})).json()).planningAssignments;
    const before=await bookings(),name=format+' '+crypto.randomUUID().slice(0,6);
    expect(before).toHaveLength(1);
    await page.goto('/index.html?app=projecten');
    const frame=page.frameLocator('#appFrame');
    await frame.locator('[data-cws-row-key="P1"] [data-key="nr"] button.smallbtn').click();
    await frame.locator('#npDestinations').getByRole('button',{name:'Bedrijfsplanbord kiezen'}).click();
    const dialog=frame.locator('dialog.cws-board-editor');
    const action=key=>dialog.locator('.pb-actions [data-act="'+key+'"]');
    const row=index=>dialog.locator('th[data-row="'+index+'"]');
    const column=index=>dialog.locator('th[data-col="'+index+'"]');
    const cell=(index,c=0)=>dialog.locator('td[data-r="'+index+'"][data-c="'+c+'"]');
    const move=async(header,direction)=>{
      await header.click({button:'right'});
      await dialog.getByRole('menu').locator('[data-act="move-'+direction+'"]').click();
    };
    await action('new').click();
    await dialog.locator('[name=name]').fill(name);
    await dialog.locator('[name=template]').selectOption(format);
    await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
    await expect(dialog.getByRole('grid',{name,exact:true})).toBeVisible();
    if(format==='Volledig leeg planbord')await action('column').click();
    if(await column(1).count()===0)await action('column').click();
    for(const [index,value] of ['Ochtend','Middag'].entries()){
      await action('row').click();
      await cell(index).dblclick();
      const editor=cell(index).locator('textarea');
      await editor.fill(value);await editor.press('Enter');
    }
    await move(column(0),'right');await expect(cell(0,1)).toHaveText('Ochtend');
    await move(column(1),'left');await expect(cell(1)).toHaveText('Middag');
    await move(row(0),'down');await expect(cell(0)).toHaveText('Middag');
    await move(row(1),'up');await expect(cell(0)).toHaveText('Ochtend');
    await row(0).dragTo(row(1));await expect(cell(0)).toHaveText('Middag');
    await row(1).click({button:'right'});
    await dialog.getByRole('menu').locator('[data-act=remove-row]').click();
    const popup=page.getByRole('alertdialog',{name:'Rij verwijderen?',exact:true});
    await expect(popup.locator('#cws-delete-name')).toHaveText('Ochtend');
    await popup.locator('[data-delete-cancel]').click();
    await expect(cell(1)).toHaveText('Ochtend');
    await row(1).click({button:'right'});
    await dialog.getByRole('menu').locator('[data-act=remove-row]').click();
    await expect(popup.locator('#cws-delete-name')).toHaveText('Ochtend');
    await popup.locator('[data-delete-confirm]').click();
    await expect(row(1)).toHaveCount(0);
    await action('undo').click();await expect(cell(1)).toHaveText('Ochtend');
    await action('redo').click();await expect(row(1)).toHaveCount(0);
    await action('save').click();await expect(dialog.getByRole('status')).toContainText('v2');
    const id=await dialog.locator('select[data-board]').inputValue();
    const board=async()=> (await (await request.get('/api/planboards?id='+encodeURIComponent(id),{headers})).json()).board;
    await action('lock').click();await expect(action('save')).toHaveCount(0);
    expect((await board()).locked).toBe(true);
    await action('lock').click();await expect(action('row')).toBeEnabled();
    await action('reload').click();await expect(cell(0)).toHaveText('Middag');
    const saved=await board();
    expect(saved.locked).toBe(false);expect(saved.document.rows).toHaveLength(1);
    expect(saved.document.rows[0].cells[saved.document.columns[0].id]).toEqual('Middag');
    expect(await bookings()).toEqual(before);
  });
}
