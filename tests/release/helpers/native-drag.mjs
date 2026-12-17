import {expect} from '@playwright/test';

// Start the browser's native drag before scrolling its destination. Playwright's
// dragTo otherwise scrolls the target after mousedown but before dragstart, which
// can put a different card or a sticky header underneath the held pointer.
export async function nativeDragAcrossScroll(page,source,target) {
  await source.hover();
  await source.evaluate(node=>{
    node.__cwsNativeDragStarted=false;
    document.addEventListener('dragstart',event=>{node.__cwsNativeDragStarted=node===event.target||node.contains(event.target);},{capture:true,once:true});
  });
  const from=await source.boundingBox();
  expect(from,'native drag source has visible geometry').not.toBeNull();
  const x=from.x+from.width/2,y=from.y+from.height/2;
  await page.mouse.down();
  await page.mouse.move(x+6,y+6,{steps:4});
  expect(await source.evaluate(node=>node.__cwsNativeDragStarted),'native drag starts on the requested source before target scrolling').toBe(true);
  await target.hover();
  await page.mouse.up();
}
