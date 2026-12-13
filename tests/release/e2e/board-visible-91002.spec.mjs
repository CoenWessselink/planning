import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});

async function board(page){
  await page.goto('/index.html?app=planbord');
  const f=page.frameLocator('#appFrame');
  await f.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const dialog=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  const action=id=>dialog.locator('[data-act="'+id+'"]');
  const cell=(r,c=0)=>dialog.locator('td[data-r="'+r+'"][data-c="'+c+'"]');
  await action('new').click();
  await dialog.locator('[name=name]').fill('Montageblad R07');
  await dialog.locator('[name=template]').selectOption('Montage');
  await dialog.getByRole('button',{name:'Aanmaken',exact:true}).click();
  await action('row').click();
  const paste=async (target,text)=>{
    await target.click();
    await target.evaluate((el,text)=>{
      const data=new DataTransfer();
      data.setData('text/plain',text);
      el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:data}));
    },text);
  };
  return {dialog,action,cell,paste};
}

test('zichtbare rijen blijven één reeks bij plakken, vullen en verplaatsen',async({page})=>{
  const {dialog,action,cell,paste}=await board(page);
  await paste(cell(0),'A\tNoord\nB\tZuid\nC\tNoord\nD\tNoord');
  const filter=dialog.getByRole('searchbox');
  await filter.fill('Noord');
  await paste(cell(0),'M1\nM2\nM3');
  await expect(cell(2)).toHaveText('M2');
  await cell(0).click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+d');
  await expect(cell(2)).toHaveText('M1');
  await filter.fill('');
  await expect(cell(1)).toHaveText('B');
  await dialog.locator('th[data-row="1"]').click({button:'right'});
  await action('hide').click();
  const drag=async (from,to,fill)=>{
    const a=await from.boundingBox(),b=await to.boundingBox();
    await page.mouse.move(a.x+(fill?a.width-3:2),a.y+(fill?a.height-3:a.height/2));
    await page.mouse.down();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10});
    await page.mouse.up();
  };
  await cell(0).click();
  await drag(cell(0),cell(3),true);
  await expect(cell(3)).toHaveText('M1');
  await cell(0).click();
  await page.keyboard.press('Shift+ArrowDown');
  await drag(cell(2),cell(2,2),false);
  await expect(cell(2,2)).toHaveText('M1');
  await expect(cell(0,2)).toHaveText('M1');
  await action('unhide').click();
  await expect(cell(1)).toHaveText('B');
  await expect(cell(1,2)).toHaveText('');
  await cell(0).click();await page.keyboard.press('Shift+ArrowRight');
  await cell(0).click({button:'right'});await action('merge').click();
  await cell(0).click();await page.keyboard.press('ArrowRight');
  await expect(cell(0,2)).toBeFocused();
  await paste(cell(2,3),'Lassen');
  await cell(2,3).click();await drag(cell(2,3),cell(3,3),true);
  await expect(cell(3,3)).toHaveText('Lassen');
  await paste(cell(0),'Fout\tFout');
  await expect(cell(0)).toHaveText('');
  await cell(0).click({button:'right'});await action('unmerge').click();
  await expect(cell(0,1)).toHaveText('Noord');
});

test('groot planbord houdt weinig rijen in beeld en bewaart een afzonderlijk vervolgblad',async({page},info)=>{
  const {dialog,action,cell,paste}=await board(page);
  await paste(cell(0),Array.from({length:5000},(_,i)=>'Hal '+i).join('\n'));
  await expect(dialog.locator('tbody tr')).toHaveCount(250);
  await cell(0).click();
  await page.keyboard.press('Control+End');
  await expect(cell(4999,5)).toBeFocused();
  await expect(cell(4999)).toHaveText('Hal 4999');
  await expect(dialog.locator('[data-sheet-usage=near]')).toContainText('5000/5000');
  await action('save').click();
  await expect(dialog.getByRole('status')).toContainText('v2');
  const search=dialog.getByRole('searchbox');
  await search.fill('Hal 4999');
  await expect(cell(4999)).toBeVisible();
  await search.fill('');
  await dialog.getByRole('button',{name:'Volgende regels'}).click();
  await expect(cell(250)).toHaveText('Hal 250');
  await dialog.screenshot({path:info.outputPath('bladeren.png')});
  await action('split').click();
  const second=dialog.locator('.pb-second-content');
  await expect(second.locator('tbody tr')).toHaveCount(250);
  await second.getByRole('button',{name:'Volgende regels'}).click();
  await expect(second.locator('tbody tr').first()).toContainText('Hal 250');
  await action('split').click();
  await action('row').click();
  await expect(dialog.getByRole('status')).toContainText('Bord vol');
  await expect(action('save')).toBeDisabled();
  page.once('dialog',d=>d.accept('Montageblad vervolg'));
  await action('continue-sheet').click();
  await expect(dialog.locator('[data-sheet-usage=ok]')).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText('v1');
  await expect(cell(0)).toHaveText('');
  await expect(dialog.locator('th[data-col="1"]')).toHaveText('Monteurs');
  await expect(dialog.locator('tbody tr')).toHaveCount(1);
});
