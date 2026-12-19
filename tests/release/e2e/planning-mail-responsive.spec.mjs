import {test,expect} from '@playwright/test';
import {productEventMail,productTextMail} from '../../../functions/api/_product_mail.js';
import {customerMailUrl} from '../../../functions/api/_mail_layout.js';

test('Planning mail fits a narrow reading pane without images or media queries',async({page})=>{
  const assets=[];
  await page.route('**/*',route=>{assets.push(route.request().url());return route.abort('blockedbyclient');});
  const login=customerMailUrl('https://planning-cop.pages.dev/beheer/?tab=overzicht&expectedCompany=demo');
  const mails=[
    productTextMail('planning','Your CWS Planning demo is active','Your demo is ready.\n\nDemo access ends on 2026-12-18 17:00:00 UTC.\n\nOpen demo: https://www.cws-planning.com/demo/aanvragen/?resume=1'),
    productTextMail('planning','Welcome to CWS Planning','Your trial is active.\n\nYour free trial ends in 14 days.\n\nOpen your company workspace: '+login),
    productEventMail('planning','sign_in_code',{code:'00000000',expires:'10 minutes'}).html,
    productEventMail('planning','invitation',{details:{Workspace:'Example workspace',Project:'Demo'},url:login}).html
  ];
  for(const width of [280,320,375,494,540,960]){
    await page.setViewportSize({width,height:820});
    for(const html of mails)for(const noMedia of [false,true]){
      // Also exercise a stripped message. No CSS media rule or max-width
      // support is needed for the inline, percentage-based layout.
      await page.setContent(noMedia?html.replace(/<style>[\s\S]*?<\/style>/,'').replaceAll('max-width:35rem;',''):html);
      await expect(page.locator('img')).toHaveCount(0);
      await expect(page.getByText('CWS',{exact:true})).toBeVisible();
      await expect(page.getByText('Planning',{exact:true})).toBeVisible();
      await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
      const clipped=await page.evaluate(()=>{
        const issues=[];
        const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          if(!walker.currentNode.textContent.trim())continue;
          const range=document.createRange();range.selectNodeContents(walker.currentNode);
          if([...range.getClientRects()].some(r=>r.left< -1||r.right>innerWidth+1))
            issues.push(walker.currentNode.parentElement.tagName);
        }
        if(document.documentElement.scrollWidth>innerWidth+1)issues.push('horizontal scroll');
        return issues;
      });
      expect(clipped,'reading pane '+width+' inline only '+noMedia).toEqual([]);
    }
  }
  expect(assets).toEqual([]);
});
