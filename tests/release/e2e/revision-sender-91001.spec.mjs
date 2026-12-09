import path from 'node:path';
import {test, expect} from '@playwright/test';

test('sender can inspect status, retry a rejected email and revoke its personal link', async ({page})=>{
  const posts=[];
  const base={createdBy:'sender@example.test',createdAt:'2026-01-01T10:00:00Z',
    expiresAt:'2099-01-01T10:00:00Z',canRevoke:true,mailAttempts:1,mailStatus:'failed'};
  const deliveries=[
    {...base,id:'a',url:'https://app.example.test/revisie/?id=a',recipient:'first@example.test',canRetryEmail:true,nextMailAttemptAt:'2098-01-02T10:00:00Z'},
    {...base,id:'b',recipient:'second@example.test',createdBy:'other-sender@example.test',canRetryEmail:false},
    {...base,id:'c',recipient:'third@example.test',mailStatus:'sending',canRetryEmail:false},
  ];
  await page.route('**/sender-fixture/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.route('**/api/project-members?**',route=>route.fulfill({json:{ok:true,candidates:[],members:[]}}));
  await page.route('**/api/revision-deliveries*',async route=>{
    if(route.request().method()==='GET')return route.fulfill({json:{ok:true,deliveries}});
    const body=route.request().postDataJSON();posts.push(body);
    const delivery=deliveries.find(d=>d.id===body.id);
    if(body.action==='retryEmail')Object.assign(delivery,{mailStatus:'sent',mailAttempts:2,canRetryEmail:false,nextMailAttemptAt:null});
    if(body.action==='revoke')Object.assign(delivery,{canRevoke:false,revokedAt:'2026-12-09T10:00:00Z'});
    return route.fulfill({json:{ok:true,delivery}});
  });
  await page.goto('/sender-fixture/?lang=en');
  for(const name of ['locale.js','locale-catalog.js','revision-sharing.js']){
    await page.addScriptTag({path:path.resolve('js/core',name)});
  }
  await page.evaluate(()=>{
    window.CWSCompany={fetch:window.fetch.bind(window)};
    window.CWSRevisionSharing.open(document,'project',{id:'revision',revNo:'R01'});
  });
  const first=page.getByRole('listitem').filter({hasText:'first@example.test'});
  await expect(first).toContainText('Next send attempt');
  await first.getByRole('button',{name:'Copy link'}).click();
  const fallback=first.getByRole('textbox',{name:'Personal revision link'});
  const copied=page.getByRole('status').filter({hasText:'Link copied'});
  await expect(fallback.or(copied)).toBeVisible();
  if(await fallback.isVisible()){
    await expect(fallback).toHaveValue('https://app.example.test/revisie/?id=a');
  }
  await expect(page.getByRole('button',{name:'Retry email'})).toHaveCount(1);
  await expect(page.getByText('Send status not yet confirmed',{exact:true})).toBeVisible();
  await first.getByRole('button',{name:'Retry email'}).click();
  await expect(first).toContainText('Accepted by the mail provider');
  await expect(page.getByRole('button',{name:'Retry email'})).toHaveCount(0);
  await expect(first).not.toContainText('Receipt acknowledged');
  await expect(first).not.toContainText('Next send attempt');
  page.once('dialog',dialog=>dialog.dismiss());
  await first.getByRole('button',{name:'Revoke link'}).click();
  expect(posts).toEqual([{action:'retryEmail',id:'a',mailAttempts:1}]);
  page.once('dialog',dialog=>dialog.accept());
  await first.getByRole('button',{name:'Revoke link'}).click();
  await expect(first).toContainText('Link revoked on');
  await expect(first.getByRole('button')).toHaveCount(0);
  expect(posts).toEqual([{action:'retryEmail',id:'a',mailAttempts:1},{action:'revoke',id:'a'}]);
});
