import {test, expect} from '@playwright/test';

test('live drag labels avoid global rescans while inserted controls, tables and replaced dialog heads still work',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route('**/observer-shell-r04/',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <body><div class="r02-module-actions"></div><iframe id="appFrame" src="/layers/observer-frame-r04.html"></iframe>
    <script src="/js/core/workspace-presentation.js"></script>
    <script src="/js/core/mobile_adapter.js"></script>
    <script src="/js/core/responsive.js"></script></body>`}));
  await page.route('**/layers/observer-frame-r04.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body><main></main></body>'}));
  await page.goto('/observer-shell-r04/');
  const frame=page.frameLocator('#appFrame');
  await page.evaluate(()=>{
    CWS_MobileAdapter.bind();
    CWS_Responsive.enhanceDocument(document.getElementById('appFrame').contentDocument);
  });
  await expect(frame.locator('body')).toHaveClass(/is-mobile/);
  const proof=await page.evaluate(async()=>{
    const doc=document.getElementById('appFrame').contentDocument;
    const queries=[],original=doc.querySelectorAll;
    const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await settle();
    doc.querySelectorAll=function(selector){queries.push(selector);return original.call(this,selector);};
    try{
      const output=doc.createElement('output');
      doc.body.append(output);
      for(let i=0;i<61;i++){
        output.textContent=String(i);
        await Promise.resolve();
      }
      const detached=doc.createElement('button');
      doc.body.append(detached);
      detached.remove();
      await settle();
      const duringDrag=queries.splice(0);
      const section=doc.createElement('section');
      section.innerHTML='<div class="board-wrap"><table><thead><tr><th>Taak</th></tr></thead><tbody><tr><td>Montage</td></tr></tbody></table></div><div class="modal"><div class="modal-head">Taak</div><input></div>';
      doc.body.append(section);
      await settle();
      return {duringDrag,afterInsertion:queries};
    }finally{delete doc.querySelectorAll;}
  });
  expect(proof.duringDrag).toEqual([]);
  expect(proof.afterInsertion.length).toBeGreaterThan(0);
  await expect(frame.locator('td')).toHaveAttribute('data-label','Taak');
  await expect(frame.locator('.board-wrap')).toHaveClass(/v100-scroll-container/);
  await expect(frame.locator('input')).toHaveCSS('font-size','16px');
  await expect(frame.locator('input')).toHaveCSS('touch-action','manipulation');
  const expand=frame.locator('[data-cws-dialog-expand]');
  await expect(expand).toHaveCount(1);
  await frame.locator('.modal-head').evaluate(head=>{head.textContent='Heropend';});
  await expect(expand).toHaveCount(1);
  await expand.evaluate(button=>button.click());
  await expect(frame.locator('.modal')).toHaveClass(/cws-expanded-dialog/);
  await page.setViewportSize({width:1280,height:720});
  await expect(frame.locator('body')).toHaveClass(/is-desktop/);
  await expect(frame.locator('body')).not.toHaveClass(/is-mobile/);
});
