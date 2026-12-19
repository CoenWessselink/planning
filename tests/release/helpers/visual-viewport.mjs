import {expect} from '@playwright/test';
// The overlay is simulated at the browser API, not by resizing the layout viewport.
// Real iOS and Android keyboards remain a separate device acceptance check.
export async function visualArea(page,height,top=0,scale=1){
  await page.evaluate(({height,top,scale})=>{
    if(height===null){
      for(const key of ['height','offsetTop','scale'])delete visualViewport[key];
    }else{
      for(const [key,value] of Object.entries({height,offsetTop:top,scale}))
        Object.defineProperty(visualViewport,key,{configurable:true,value});
    }
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
  },{height,top,scale});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
export async function hitVisible(locator,top,height,min=0){
  await expect.poll(async()=>{
    const r=await locator.boundingBox();
    if(!r)return false;
    const hit=await locator.evaluate(node=>{
      const b=node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
    });
    return {hit,visible:r.y>=top-1&&r.y+r.height<=top+height+1,size:Math.min(r.height,r.width)>=min};
  },{message:'Focused control and actions must fit above the simulated keyboard',timeout:3000}).toEqual({hit:true,visible:true,size:true});
}
