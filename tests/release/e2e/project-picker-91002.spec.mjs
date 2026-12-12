import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
test('gedeeld projectveld behoudt selectie tot Enter en herstelt bij Escape',async({page})=>{
  await page.setContent('<cws-project-search label="Project"></cws-project-search>');
  await page.addScriptTag({path:fileURLToPath(new URL('../../../js/core/project-search.js',import.meta.url))});
  await page.locator('cws-project-search').evaluate(el=>{
    el.setItems([{id:'A',label:'Montage A'},{id:'B',label:'Hal B',keywords:'Staal'},{id:'C',label:'Hal C'}],'A');
    el.addEventListener('cws-project',e=>el.dataset.choice=e.detail);
  });
  const input=page.getByRole('combobox');
  await input.focus();
  await page.keyboard.type('staal');
  await expect(input).toHaveValue('staal');
  await expect(page.getByRole('option')).toHaveText('Hal B');
  await input.press('Escape');
  await expect(input).toHaveValue('Montage A');
  await page.getByRole('button',{name:'×'}).click();
  await expect(input).toHaveValue('');
  await expect(page.getByRole('option')).toHaveCount(3);
  await page.keyboard.type('hal');
  await input.press('ArrowDown');await input.press('ArrowDown');await input.press('Enter');
  await expect(input).toHaveValue('Hal C');
  await expect(page.locator('cws-project-search')).toHaveAttribute('data-choice','C');
});
