import {test, expect} from '@playwright/test';
import {setupWork} from '../helpers/mobile-work.mjs';

async function openGrid({page,context,request,baseURL},project=false){
  const {headers}=await setupWork({page,context,request,baseURL});
  const boardId=crypto.randomUUID();
  const document={view:'list',columns:['Naam','Uren','Ploeg'].map(name=>({id:name,name})),
    rows:['Noord','Midden','Zuid'].map((Naam,i)=>({id:'r'+i,cells:{Naam,Uren:String(i+1)},...(project&&i!==1?{assignmentId:'A1'}:{})})),merges:[]};
  const created=await request.post('/api/planboards',{headers,data:{
    action:'create',boardId,version:0,requestId:crypto.randomUUID(),name:'Rooster',document}});
  expect(created.ok(),await created.text()).toBe(true);
  await page.goto('/index.html?app=projecten');
  const f=page.frameLocator('#appFrame'),dialog=f.locator('dialog.cws-board-editor');
  await f.locator('[data-cws-row-key="P1"] [data-key="nr"] button.smallbtn').click();
  await f.locator('#npDestinations').getByRole('button',{name:'Bedrijfsplanbord kiezen'}).click();
  await dialog.locator('[data-board]').selectOption(boardId);
  const cell=(r,c=0)=>dialog.locator('td[data-r="'+r+'"][data-c="'+c+'"]');
  const row=r=>dialog.locator('th[data-row="'+r+'"]'),col=c=>dialog.locator('th[data-col="'+c+'"]');
  const act=id=>dialog.locator('.pb-actions [data-act="'+id+'"]');
  const menu=async (target,id,input,approve=true)=>{
    await target.click({button:'right'});
    if(input!=null)page.once('dialog',d=>d.accept(input));
    await dialog.getByRole('menu').locator('[data-act="'+id+'"]').click();
    if(id==='remove-row'||id==='remove-column'){
      const popup=page.getByRole('alertdialog');
      if(project){await expect(popup).toHaveCount(0);return;}
      await expect(popup).toHaveAccessibleName(id==='remove-row'?/^(Rij|Selectie) verwijderen[?]$/:/^(Kolom|Selectie) verwijderen[?]$/);
      await expect(popup.locator('#cws-delete-name')).toHaveText(/\S/);
      await expect(popup).toContainText('Celtekst wijzigt geen boekingen of uren.');
      await popup.locator(approve?'[data-delete-confirm]':'[data-delete-cancel]').click();
      await expect(popup).toHaveCount(0);
    }
  };
  await expect(cell(0)).toHaveText('Noord');
  return {dialog,cell,row,col,act,menu};
}

test('rechtsklik in de actieve editor behoudt de invoer en opent het celmenu',async({page,context,request,baseURL})=>{
  const {cell,dialog}=await openGrid({page,context,request,baseURL});
  await cell(1).dblclick();
  await cell(1).locator('textarea').fill('West');
  await cell(1).locator('textarea').click({button:'right'});
  await expect(dialog.getByRole('menu').locator('[data-act=bold]')).toBeVisible();
  await expect(cell(1)).toHaveText('West');
  await expect(cell(1)).toHaveAttribute('aria-selected','true');
});

test('een klik buiten de editor bevestigt de invoer én selecteert de bedoelde cel',async({page,context,request,baseURL})=>{
  const {cell,act,dialog}=await openGrid({page,context,request,baseURL});
  await cell(0).dblclick();
  await cell(0).locator('textarea').fill('West');
  await cell(2,1).click();
  await expect(cell(0)).toHaveText('West');
  await expect(cell(2,1)).toBeFocused({timeout:1500});
  await cell(2,1).dblclick();
  await cell(2,1).locator('textarea').fill('8');
  await act('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2',{timeout:2000});
  await act('reload').click();
  await expect(cell(2,1)).toHaveText('8');
});

test('Tab, Shift+Tab en Enter volgen na bewerken dezelfde zichtbare cellen als navigatie',async({page,context,request,baseURL})=>{
  const {cell,row,col,menu,act}=await openGrid({page,context,request,baseURL});
  await menu(row(1),'hide');
  await cell(0,2).dblclick();
  await cell(0,2).locator('textarea').fill('Kraan');
  await page.keyboard.press('Tab');
  await expect(cell(2,0)).toBeFocused({timeout:1500});
  await page.keyboard.press('F2');
  await page.keyboard.press('Shift+Tab');
  await expect(cell(0,2)).toBeFocused();
  await page.keyboard.press('F2');
  await page.keyboard.press('Enter');
  await expect(cell(2,2)).toBeFocused();
  await page.keyboard.press('F2');
  await page.keyboard.press('Shift+Enter');
  await expect(cell(0,2)).toBeFocused();
  await act('unhide').click();
  await cell(0,0).click();
  await page.keyboard.press('Shift+ArrowRight');
  await menu(cell(0,0),'merge');
  await cell(0,0).dblclick();
  await page.keyboard.press('Tab');
  await expect(cell(0,2)).toBeFocused({timeout:1500});
  await menu(col(2),'options','Kraan | Montage');
  await cell(0,2).dblclick();
  await expect(cell(0,2).locator('select')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cell(1)).toBeFocused();
});

test('projectfilter houdt verborgen regels intact bij meervoudig verwijderen en plakken',async({page,context,request,baseURL})=>{
  const {cell,act,menu,dialog}=await openGrid({page,context,request,baseURL},true);
  await expect(cell(1)).toBeHidden();
  await cell(0).click();
  await page.keyboard.press('Shift+ArrowDown');
  await expect(cell(2)).toBeFocused({timeout:1500});
  await menu(cell(2),'remove-row');
  await expect(dialog.locator('th[data-row]')).toHaveCount(3);
  await cell(0).click();
  await cell(0).evaluate(el=>{
    const data=new DataTransfer();
    data.setData('text/plain','A\nB\nC');
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:data}));
  });
  await act('project-scope').click();
  await expect(cell(1)).toHaveText('Midden');
  await expect(cell(2)).toHaveText('Zuid');
});

test('koppen selecteren een zichtbare reeks, contextmenu verwijdert die reeks, Ongedaan herstelt deze',async({page,context,request,baseURL})=>{
  const {cell,row,col,act,dialog,menu}=await openGrid({page,context,request,baseURL});
  await row(1).click();
  await row(2).click({modifiers:['Shift']});
  await expect(dialog.locator('td[aria-selected="true"]')).toHaveCount(6,{timeout:1500});
  await menu(row(1),'remove-row',null,false);
  await expect(dialog.locator('th[data-row]')).toHaveCount(3);
  await expect(dialog.locator('td[aria-selected="true"]')).toHaveCount(6);
  await menu(row(1),'remove-row');
  await expect(dialog.locator('th[data-row]')).toHaveCount(1);
  await expect(cell(0)).toHaveText('Noord');
  await act('undo').click();
  await col(1).click();
  await col(2).click({modifiers:['Shift']});
  await expect(dialog.locator('td[aria-selected="true"]')).toHaveCount(6);
  await menu(col(2),'remove-column');
  await expect(dialog.locator('th[data-col]')).toHaveCount(1);
  await expect(cell(2)).toHaveText('Zuid');
  await act('undo').click();
  await expect(cell(2,1)).toHaveText('3');
  await expect(act('save')).toBeDisabled();
});

test('invoegen, dupliceren, verslepen, hernoemen, verwijderen en herladen behouden de juiste inhoud',async({page,context,request,baseURL})=>{
  const {cell,row,col,act,dialog,menu}=await openGrid({page,context,request,baseURL});
  await menu(row(1),'above');
  await expect(cell(1)).toHaveText('');
  await menu(row(1),'remove-row');
  await menu(row(1),'below');
  await expect(cell(2)).toHaveText('');
  await menu(row(2),'remove-row');
  await menu(row(1),'duplicate');
  await expect(cell(2)).toHaveText('Midden');
  await menu(row(2),'remove-row');
  await row(0).dragTo(row(2));
  await expect(cell(2)).toHaveText('Noord');
  await expect(cell(2,1)).toHaveText('1');
  await menu(col(1),'left');
  await expect(col(1)).toHaveText('');
  await menu(col(1),'remove-column');
  await menu(col(1),'right');
  await expect(col(2)).toHaveText('');
  await menu(col(2),'remove-column');
  await col(1).dragTo(col(0));
  await expect(cell(2)).toHaveText('1');
  await menu(col(0),'rename','Aantal');
  await menu(col(0),'width','236');
  await expect(col(0)).toHaveCSS('min-width','236px');
  await menu(cell(2,1),'comment','Volgende week');
  await menu(cell(2,1),'color','#ffcc44');
  await menu(cell(2,1),'bold');
  await act('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2');
  await act('reload').click();
  await expect(col(0)).toHaveText('Aantal');
  await expect(cell(2,1)).toHaveText('Noord');
  await expect(cell(2,1)).toHaveAttribute('title','Volgende week');
  await expect(cell(2,1)).toHaveCSS('background-color','rgb(255, 204, 68)');
  await expect(cell(2,1)).toHaveCSS('font-weight','700');
});

test('Ctrl+S in geopende cel bewaart de invoer en lokale undo verwijdert de wijzigingsmarkering',async({page,context,request,baseURL})=>{
  const {cell,act,dialog}=await openGrid({page,context,request,baseURL});
  await cell(0).dblclick();
  await cell(0).locator('textarea').fill('West');
  await page.keyboard.press('Control+s');
  await expect(dialog.getByRole('status')).toContainText('v2',{timeout:2000});
  await expect(cell(0)).toHaveText('West');
  await cell(0).click();
  await page.keyboard.press('Delete');
  await expect(cell(0)).toHaveText('');
  await page.keyboard.press('Control+z');
  await expect(cell(0)).toHaveText('West');
  await expect(act('save')).toBeDisabled();
  await expect(act('revisions')).toBeEnabled();
  await page.keyboard.press('Control+y');
  await expect(cell(0)).toHaveText('');
});

test('knippen en plakken in het menu verwerken alleen de oorspronkelijke selectie',async({page,context,request,baseURL})=>{
  const {cell,menu,act,dialog}=await openGrid({page,context,request,baseURL});
  // Control the browser permission delay without touching the system clipboard.
  await dialog.evaluate(el=>{
    const nav=el.ownerDocument.defaultView.navigator;
    let text='';
    Object.defineProperty(nav,'clipboard',{value:{
      writeText:async value=>{text=value;await el.waitForPermission?.();},
      readText:async()=>{await el.waitForPermission?.();return text;}
    }});
  });
  await menu(cell(0),'copy');
  await menu(cell(2,2),'paste');
  await expect(cell(2,2)).toHaveText('Noord');
  await menu(cell(2,2),'cut');
  await expect(cell(2,2)).toHaveText('');
  await act('undo').click();
  await expect(cell(2,2)).toHaveText('Noord');
  for(const id of ['cut','paste']){
    await dialog.evaluate(el=>{el.waitForPermission=()=>new Promise(resolve=>{el.complete=resolve;});});
    await menu(cell(0),id);
    await cell(1).click();
    await dialog.evaluate(el=>el.complete());
    await expect(dialog.getByRole('status')).toContainText('selectie is gewijzigd');
    await expect(cell(0)).toHaveText('Noord');
    await expect(cell(1)).toHaveText('Midden');
  }
});

test('rijen en kolommen verschuiven in beide richtingen, met toetsen, herladen en een geblokkeerd bord',async({page,context,request,baseURL})=>{
  const {cell,row,col,act,dialog,menu}=await openGrid({page,context,request,baseURL});
  await row(0).click({button:'right'});
  await expect(dialog.getByRole('button',{name:'Rij omhoog'})).toBeDisabled();
  await dialog.getByRole('button',{name:'Rij omlaag'}).click();
  await expect(cell(1)).toHaveText('Noord');
  await menu(row(1),'move-up');
  await expect(cell(0)).toHaveText('Noord');
  await menu(col(0),'move-right');
  await expect(cell(0,1)).toHaveText('Noord');
  await menu(col(1),'move-left');
  await expect(cell(0,1)).toHaveText('1');
  await cell(1).click();
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await expect(cell(0)).toHaveText('Midden');
  await expect(cell(0)).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect(cell(0,1)).toHaveText('Midden');
  await expect(cell(0,1)).toBeFocused();
  await act('undo').click();
  await expect(cell(0)).toHaveText('Midden');
  await act('redo').click();
  await expect(cell(0,1)).toHaveText('Midden');
  await act('row').click();
  await expect(cell(3,1)).toHaveText('');
  await act('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2');
  await act('reload').click();
  await expect(col(1)).toHaveText('Naam');
  await expect(cell(0,1)).toHaveText('Midden');
  await expect(cell(0)).toHaveText('2');
  await expect(cell(3,1)).toHaveText('');
  await cell(3,1).dblclick();
  await cell(3,1).locator('textarea').fill('Later toegevoegd');
  await page.keyboard.press('Enter');
  await act('save').click();
  await expect(dialog.getByRole('status')).toContainText('v3');
  await act('lock').click();
  await expect(row(3)).toHaveAttribute('draggable','false');
  await cell(3,1).click();
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await expect(cell(3,1)).toHaveText('Later toegevoegd');
  await expect(act('save')).toHaveCount(0);
});

test('projectfilter en verborgen regels bewaren de oorspronkelijke posities bij slepen en verplaatsen',async({page,context,request,baseURL})=>{
  const {cell,row,col,act,menu}=await openGrid({page,context,request,baseURL},true);
  await expect(cell(1)).toBeHidden();
  await menu(row(2),'move-up');
  await expect(cell(0)).toHaveText('Zuid');
  await col(0).dragTo(cell(0,1));
  await expect(cell(0,1)).toHaveText('Zuid');
  await act('project-scope').click();
  await expect(cell(1,1)).toHaveText('Midden');
  await menu(row(1),'hide');
  await row(0).dragTo(row(2));
  await expect(cell(0,1)).toHaveText('Noord');
  await expect(cell(2,1)).toHaveText('Zuid');
  await act('unhide').click();
  await expect(cell(1,1)).toHaveText('Midden');
  await expect(cell(1)).toHaveText('2');
});

test('meervoudige kopselectie en samengevoegde cellen verplaatsen als geheel',async({page,context,request,baseURL})=>{
  const {cell,row,col,act,dialog,menu}=await openGrid({page,context,request,baseURL});
  await row(0).click();
  await row(1).click({modifiers:['Shift']});
  await menu(row(0),'move-down');
  await expect(cell(0)).toHaveText('Zuid');
  await expect(cell(1)).toHaveText('Noord');
  await expect(cell(2)).toHaveText('Midden');
  await expect(dialog.locator('td[aria-selected="true"]')).toHaveCount(6);
  await col(0).click();
  await col(1).click({modifiers:['Shift']});
  await col(0).dragTo(col(2));
  await expect(col(0)).toHaveText('Ploeg');
  await expect(col(1)).toHaveText('Naam');
  await expect(col(2)).toHaveText('Uren');
  await cell(1,1).click();
  await cell(2,2).click({modifiers:['Shift']});
  await menu(cell(1,1),'merge');
  await expect(cell(1,1)).toHaveAttribute('rowspan','2');
  await menu(row(2),'move-up');
  await menu(col(2),'move-left');
  await expect(cell(0)).toHaveText('Noord');
  await expect(cell(0)).toHaveAttribute('rowspan','2');
  await expect(cell(0)).toHaveAttribute('colspan','2');
  await act('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2');
  await act('reload').click();
  await expect(cell(0)).toHaveAttribute('colspan','2');
  await menu(cell(0),'unmerge');
  await expect(cell(1)).toHaveText('Midden');
  await expect(cell(1,1)).toHaveText('2');
  await expect(cell(2)).toHaveText('Zuid');
});

test('een kop direct na celinvoer aanklikken of verslepen houdt de juiste rij vast',async({page,context,request,baseURL})=>{
  const {cell,row}=await openGrid({page,context,request,baseURL});
  await cell(0).dblclick();
  await cell(0).locator('textarea').fill('West');
  await row(1).click();
  await expect(cell(1,2)).toHaveAttribute('aria-selected','true');
  await expect(cell(0)).toHaveText('West');
  await cell(0).dblclick();
  await cell(0).locator('textarea').fill('Oost');
  await row(1).dragTo(row(0));
  await expect(cell(0)).toHaveText('Midden');
  await expect(cell(1)).toHaveText('Oost');
  await expect(cell(2)).toHaveText('Zuid');
});
