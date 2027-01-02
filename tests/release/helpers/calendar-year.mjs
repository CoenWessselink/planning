import {expect} from '@playwright/test';

export async function showCalendarYear(frame,target){
  const label=frame.locator('#calendarYear');
  await expect(label).toHaveText(/^\d{4}$/);
  const current=Number(await label.textContent());
  const step=Math.sign(target-current);
  for(let year=current;year!==target;year+=step){
    await frame.locator(step<0?'#calendarPrev':'#calendarNext').click();
    await expect(label).toHaveText(String(year+step));
  }
}
