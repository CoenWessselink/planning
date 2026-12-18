import {test,expect} from '@playwright/test';
test('unchanged source lists retain actual option nodes, filtering, selection and scroll while new data and callbacks stay current',async({page})=>{
 await page.goto('/api/health');await page.setContent('<html lang="nl"><body></body></html>');await page.addScriptTag({url:'/js/core/resource-lists.js'});
 await page.evaluate(()=>{
  const keys=['people','resources','machines','projects'];window.groups=Object.fromEntries(keys.map(key=>[key,{label:key,items:Array.from({length:100},(_,i)=>({id:'R'+i,label:'Resource '+i,filter:'Productie',detail:'8 uur'}))}]));
  window.currentConfig={layout:{open:true,visible:keys,height:200},heading:'Bronnen',chooseLists:'Lijsten kiezen',resetLists:'Herstellen',all:'Alle',filter:'Afdeling',search:'Zoeken',writable:true,open:()=>window.callback='original'};
  const el=document.createElement('cws-resource-lists');document.body.append(el);el.configure(groups,currentConfig);window.lists=el;
 });
 const component=page.locator('cws-resource-lists'),options=component.locator('[role=listbox]').first().getByRole('option');await expect(options).toHaveCount(100);
 await options.nth(3).click();await expect(options.nth(3)).toHaveAttribute('aria-selected','true');await component.getByRole('searchbox').first().fill('Resource 3');await expect(options).toHaveCount(11);
 await component.getByRole('searchbox').first().fill('');await expect(options).toHaveCount(100);
 const retained=await page.evaluate(()=>{const list=lists.panels.get('people').list;list.scrollTop=400;const before=list.scrollTop,node=list.querySelector('[data-id=R3]');lists.configure(groups,{...currentConfig,open:()=>window.callback='current'});return {same:node===list.querySelector('[data-id=R3]'),before,after:list.scrollTop,selected:lists.panels.get('people').selection.has('R3')};});
 expect(retained.same).toBe(true);expect(retained.selected).toBe(true);expect(retained.after).toBe(retained.before);expect(retained.before).toBeGreaterThan(0);
 await options.nth(3).press('Enter');expect(await page.evaluate(()=>window.callback)).toBe('current');
 await page.evaluate(()=>{groups.people.items[3]={...groups.people.items[3],label:'Bijgewerkte medewerker'};lists.configure(groups,{...currentConfig,writable:false});});
 await expect(options.nth(3)).toContainText('Bijgewerkte medewerker');await expect(options.nth(3)).toHaveAttribute('aria-selected','true');await expect(options.nth(3)).toHaveAttribute('draggable','false');
 await component.getByRole('searchbox').first().fill('Bijgewerkte');await expect(options).toHaveCount(1);await expect(options.first()).toHaveAttribute('data-id','R3');
});
