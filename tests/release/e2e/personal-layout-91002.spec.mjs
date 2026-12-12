import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});
test('capacity layout survives a new tab without copying a forecast or a different company',async({page,context})=>{
  const open=async target=>{
    await target.goto('/index.html?app=capaciteit');
    const f=target.frameLocator('#appFrame');
    await expect(f.locator('#columnWidth')).toBeAttached();
    await expect.poll(()=>f.locator('body').evaluate(()=>!!window.CWS_CapacityR02?.getModel())).toBe(true);
    return f;
  };
  const frame=await open(page);
  await frame.locator('#columnWidth').selectOption({value:'144'},{force:true});
  await frame.locator('#statusSel').selectOption({value:'In te plannen'},{force:true});
  await expect(frame.locator('#statusSel')).toHaveValue('In te plannen');
  const next=await context.newPage(),reopened=await open(next);
  await expect(reopened.locator('#columnWidth')).toHaveValue('144');
  await expect(reopened.locator('#statusSel')).toHaveValue('Ingepland');
  expect(await reopened.locator('body').evaluate(()=>{
    const key=window.CWSLayoutKey('cws.capacity.layout');
    const settings=JSON.parse(localStorage.getItem(key));
    return [key.includes('internal'),settings.columnWidth,'status' in settings,'dept' in settings];
  })).toEqual([true,144,false,false]);
  await next.close();
});
