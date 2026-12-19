import assert from 'node:assert/strict';
import {test} from 'node:test';
import {marketingEvent,publicLocation,readChoice} from '../../../assets/website/analytics.js';
import {onRequest} from '../../../functions/_middleware.js';
test('measurement choices expire and reject malformed, future and unsupported values',()=>{
 const now=1000000000000;assert.equal(readChoice(JSON.stringify({value:'granted',at:now-1000}),now,180),'granted');assert.equal(readChoice(JSON.stringify({value:'denied',at:now}),now,180),'denied');
 for(const value of ['bad',null,'{}',JSON.stringify({value:'granted',at:now+1}),JSON.stringify({value:'granted',at:now-180*86400000}),JSON.stringify({value:'allow',at:now})])assert.equal(readChoice(value,now,180),null);
});
test('page addresses omit query data and fragments and reject other origins',()=>{
 assert.equal(publicLocation('https://www.cws-planning.com/de/?email=private@example.test#token','https://www.cws-planning.com'),'https://www.cws-planning.com/de/');assert.equal(publicLocation('https://app.cws-planning.com/','https://www.cws-planning.com'),null);
});
test('event adapter accepts a fixed vocabulary and discards free text and unknown fields',()=>{
 const config={branchIds:['staalbouwer']},detail={version:1,event:'guide_recommendation',language:'de',source:'homepage',branch:'staalbouwer',goal:'capacity',email:'private@example.test',view:'secret text'};
 assert.deepEqual(marketingEvent(detail,config,'de'),{name:'guide_recommendation',parameters:{language:'de',cws_source:'homepage',cws_goal:'capacity',cws_branch:'staalbouwer'}});
 for(const change of [{event:'sign_up'},{version:2},{language:'en'},{source:'account'}])assert.equal(marketingEvent({...detail,...change},config,'de'),null);
});
test('GA4 origins are allowed for canonical marketing HTML while private and app policies stay isolated',async()=>{
 for(const [origin,route,expected]of [['https://www.cws-planning.com','/de/',true],['https://www.cws-planning.com','/de/functies/capaciteitsplanning/',true],['https://www.cws-planning.com','/privacy/',true],['https://www.cws-planning.com','/de/inloggen/',false],['https://www.cws-planning.com','/betalen/',false],['https://www.cws-planning.com','/demo/aanvragen/',false],['https://app.cws-planning.com','/',false],['https://r03.cws-planning.pages.dev','/',false]]){
  const response=await onRequest({request:new Request(origin+route),env:{CWS_PUBLIC_URL:'https://www.cws-planning.com'},next:async()=>new Response('<!doctype html>',{headers:{'Content-Type':'text/html'}})});const csp=response.headers.get('Content-Security-Policy');assert.equal(csp.includes('https://www.googletagmanager.com'),expected,origin+route);assert.ok(!csp.includes('doubleclick'));assert.ok(csp.includes("object-src 'none'"));
 }
});
