import test from 'node:test';
import assert from 'node:assert/strict';
import {customerMailUrl} from '../../../functions/api/_mail_layout.js';
import {loginDestination} from '../../../functions/api/auth-methods.js';
import {productTextMail} from '../../../functions/api/_product_mail.js';

const production=['https://planning-cop.pages.dev','https://app.cws-planning.com','https://app.cws-planning.nl'];
const paths=[
  '/revisie/?id=delivery&lang=de',
  '/revisie/?kind=planboard&id=board',
  '/uitnodiging/?token='+ 'ab'.repeat(32)+'&lang=en',
  '/planning-delen/?token=opaque%2Fvalue',
  '/materiaalplanning/?project=P1',
  '/app/?app=gantt#project',
  '/beheer/?tab=abonnement&expectedCompany=company',
  '/betalen/status/?orderId=order&company=company&lang=nl'
];
test('all mailed and copied customer links enter the CWS chooser and preserve the exact protected destination',()=>{
  for(const origin of production)for(const path of paths){
    const link=new URL(customerMailUrl(origin+path));
    assert.equal(link.origin,'https://www.cws-planning.com');
    assert.equal(link.pathname,'/inloggen/');
    assert.equal(link.search,'');
    assert.equal(new URLSearchParams(link.hash.slice('#cws-open?'.length)).get('next'),path);
    assert.equal(customerMailUrl(link.href),link.href,'wrapping must be idempotent');
    const request=new Request('https://www.cws-planning.com/api/auth-methods?next='+encodeURIComponent(path));
    assert.equal(loginDestination(request,{CWS_APP_URL:production[0]}),production[0]+path);
  }
});
test('previews keep their environment, root origins remain usable, unrelated destinations cannot become login targets',()=>{
  for(const origin of ['http://127.0.0.1:8788','https://preview.planning-cop.pages.dev'])for(const path of paths)assert.equal(customerMailUrl(origin+path),origin+path);
  assert.equal(customerMailUrl(production[0]),production[1]+'/');
  for(const path of ['/api/state','//outside.test/revisie/','/revisie/%2f','/revisie/../api/state']){
    const req=new Request('https://www.cws-planning.com/api/auth-methods?next='+encodeURIComponent(path));
    assert.equal(loginDestination(req,{CWS_APP_URL:production[0]}),production[0]+'/beheer/');
  }
});
test('the mail relay retains the action button with a validated chooser link',()=>{
  const link=customerMailUrl(production[0]+'/revisie/?kind=planboard&id=delivery');
  const html=productTextMail('planning','Revision','A revision was shared.\n\nView saved revision: '+link);
  assert.match(html,/>View saved revision<\/a>/);
  assert.ok(html.includes('href="'+link+'"'));
  for(const path of ['//outside.test/revisie/','/beheer/','/api/state']){
    const bad='https://www.cws-planning.com/inloggen/#cws-open?'+new URLSearchParams({next:path});
    assert.doesNotMatch(productTextMail('planning','Revision','Intro\n\nView saved revision: '+bad),/<a href="https:/);
  }
});
