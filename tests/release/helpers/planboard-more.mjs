import {expect} from '@playwright/test';

// The expanded state survives a board re-render. Never toggle a menu shut
// when a second command in the same workflow needs the same controls.
export async function openPlanboardMore(frame) {
  const more = frame.locator('.dp-header [data-action="more-r05"]');
  await expect(more).toBeVisible();
  if (await more.getAttribute('aria-expanded') !== 'true') await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  return more;
}
