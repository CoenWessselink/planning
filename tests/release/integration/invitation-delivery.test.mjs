import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
import {provisionCompany} from '../../../functions/api/_tenancy.js';
import * as invitations from '../../../functions/api/invitations.js';
import * as platform from '../../../functions/api/platform.js';
import {parseReleaseToml} from '../../../scripts/build-release.mjs';

const ADMIN='platform@example.test',OWNER='owner@example.test',RECIPIENT='invited@example.test';
const cloudflare={CWS_MAIL_PROVIDER:'cloudflare',CWS_MAIL_FROM:'CWS <info@example.test>',CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',CWS_CLOUDFLARE_EMAIL_API_TOKEN:'fixture-cloudflare-token'};
const resend={CWS_MAIL_FROM:'CWS <info@example.test>',RESEND_API_KEY:'fixture-resend-token'};
const cases=[{label:'no provider',env:{},status:'not_configured'},
  ...['resend','cloudflare'].flatMap(provider=>['sent','failed'].map(status=>({label:provider+' '+status,env:provider==='resend'?resend:cloudflare,status})))];
function ctx(db,path,{email=ADMIN,companyId='',method='GET',body,env={}}={}){
  return makeContext(db,makeRequest('http://127.0.0.1'+path,{email,method,body,headers:companyId?{Cookie:'cws_company='+companyId,'X-CWS-Company':companyId}:{}}),{CWS_PLATFORM_ADMIN_EMAILS:ADMIN,CWS_APP_URL:'https://app.example.test',...env});
}
async function call(fn,db,path,options){const response=await fn(ctx(db,path,options));return {httpStatus:response.status,...await jsonBody(response)};}
async function fixture(t){const db=createMigratedDb();t.after(()=>db.close());await provisionCompany(db,{id:'mail-company',name:'Werkplaats <A>',ownerEmail:OWNER,status:'active'});return db;}
function provider(t,scenario){
  const previous=globalThis.fetch,calls=[];t.after(()=>{globalThis.fetch=previous;});
  globalThis.fetch=async(endpoint,options)=>{
    const body=JSON.parse(options.body);calls.push({endpoint,body});assert.deepEqual(body.to,[RECIPIENT]);assert.equal(options.redirect,'manual');
    if(scenario.status==='failed')return Response.json({error:'fixture rejection'},{status:422});
    if(scenario.status==='not_configured')throw new Error('Unconfigured provider must not be called.');
    return scenario.env.CWS_MAIL_PROVIDER==='cloudflare'
      ? Response.json({success:true,result:{message_id:'fixture-message-'+calls.length,delivered:[],queued:[RECIPIENT],permanent_bounces:[],suppressed_recipients:[]}})
      : Response.json({id:'fixture-message-'+calls.length});
  };
  return calls;
}
function assertDelivery(result,expected){assert.equal(result.emailSent,expected==='sent');assert.equal(result.deliveryStatus,expected);}

for(const scenario of cases){
  test('employee invitation and resend preserve company, hash and provider status: '+scenario.label,async t=>{
    const db=await fixture(t),calls=provider(t,scenario),options={email:OWNER,companyId:'mail-company',method:'POST',env:scenario.env};
    const created=await call(invitations.onRequestPost,db,'/api/invitations',{...options,body:{email:RECIPIENT,displayName:'Medewerker',role:'viewer',personalMessage:'Welkom <veilig>.'}});
    assert.equal(created.httpStatus,201);assertDelivery(created,scenario.status);assert.equal(created.invitation.deliveryStatus,scenario.status);
    const token=new URL(created.inviteUrl).searchParams.get('token');
    const stored=await db.prepare('SELECT * FROM cws_invitations WHERE id=?').bind(created.invitation.id).first();
    assert.equal(stored.company_id,'mail-company');assert.notEqual(stored.token_hash,token);assert.equal(stored.delivery_status,scenario.status);
    assert.equal(stored.provider_message_id,scenario.status==='sent'?'fixture-message-1':null);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE email=?').bind(RECIPIENT).first()).n,0);
    const listing=await call(invitations.onRequestGet,db,'/api/invitations',{email:OWNER,companyId:'mail-company',env:scenario.env});
    assert.equal(listing.emailConfigured,scenario.status!=='not_configured');assert.ok(!JSON.stringify(listing).includes('fixture-cloudflare-token'));
    const resent=await call(invitations.onRequestPost,db,'/api/invitations',{...options,body:{action:'resend',id:created.invitation.id}});
    assert.equal(resent.httpStatus,201);assertDelivery(resent,scenario.status);assert.notEqual(resent.inviteUrl,created.inviteUrl);
    assert.equal((await db.prepare('SELECT status FROM cws_invitations WHERE id=?').bind(stored.id).first()).status,'revoked');
    assert.equal((await call(invitations.onRequestPost,db,'/api/invitations',{email:RECIPIENT,method:'POST',body:{action:'accept',token}})).httpStatus,410);
    assert.equal(calls.length,scenario.status==='not_configured'?0:2);
    if(calls.length){assert.ok(calls[0].body.text.includes(created.inviteUrl));assert.match(calls[0].body.html,/Welkom &lt;veilig&gt;/);}
  });

  test('first owner creation, retry and reissue use shared delivery without granting membership: '+scenario.label,async t=>{
    const db=await fixture(t),calls=provider(t,scenario),requestId=crypto.randomUUID();
    const body={name:'Nieuwe klant',ownerEmail:RECIPIENT,contactEmail:RECIPIENT,ownerName:'Eerste beheerder',inviteOwner:true,status:'pending',requestId,personalMessage:'Welkom bij de nieuwe omgeving.'};
    const created=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body,env:scenario.env});
    assert.equal(created.httpStatus,201);assert.equal(created.company.status,'pending');assertDelivery(created,scenario.status);
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=?').bind(created.company.id).first()).n,0);
    const stored=await db.prepare('SELECT * FROM cws_invitations WHERE company_id=?').bind(created.company.id).first();
    const originalToken=new URL(created.inviteUrl).searchParams.get('token');assert.notEqual(stored.token_hash,originalToken);
    assert.equal(stored.delivery_status,scenario.status);assert.equal(stored.provider_message_id,scenario.status==='sent'?'fixture-message-1':null);
    const retry=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body,env:scenario.env});
    assert.equal(retry.httpStatus,200);assert.equal(retry.resumed,true);assert.equal(retry.company.id,created.company.id);assert.equal(retry.inviteUrl,null);assertDelivery(retry,scenario.status);
    assert.equal(calls.length,scenario.status==='not_configured'?0:1);
    const replacement=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body:{action:'reissue-owner',companyId:created.company.id},env:scenario.env});
    assert.equal(replacement.httpStatus,201);assertDelivery(replacement,scenario.status);assert.notEqual(replacement.inviteUrl,created.inviteUrl);
    assert.equal(calls.length,scenario.status==='not_configured'?0:2);
    assert.equal((await db.prepare('SELECT status FROM cws_invitations WHERE id=?').bind(stored.id).first()).status,'revoked');
    const current=await db.prepare("SELECT * FROM cws_invitations WHERE company_id=? AND status='pending'").bind(created.company.id).first();
    assert.equal(current.delivery_status,scenario.status);assert.equal(current.provider_message_id,scenario.status==='sent'?'fixture-message-2':null);
    assert.equal((await call(invitations.onRequestPost,db,'/api/invitations',{email:RECIPIENT,method:'POST',body:{action:'accept',token:originalToken}})).httpStatus,410);
    const token=new URL(replacement.inviteUrl).searchParams.get('token');
    assert.equal((await call(invitations.onRequestPost,db,'/api/invitations',{email:OWNER,method:'POST',body:{action:'accept',token}})).httpStatus,404);
    const accepted=await call(invitations.onRequestPost,db,'/api/invitations',{email:RECIPIENT,method:'POST',body:{action:'accept',token}});
    assert.equal(accepted.httpStatus,200);assert.equal(accepted.company.status,'pending');
    assert.equal((await call(invitations.onRequestPost,db,'/api/invitations',{email:RECIPIENT,method:'POST',body:{action:'accept',token}})).httpStatus,410);
    assert.equal((await call(platform.onRequestPost,db,'/api/platform',{method:'POST',body:{action:'reissue-owner',companyId:created.company.id},env:scenario.env})).httpStatus,409);
    assert.equal(calls.length,scenario.status==='not_configured'?0:2);
  });
}

test('mail is never sent before platform or company authorization succeeds',async t=>{
  const db=await fixture(t),calls=provider(t,{env:cloudflare,status:'sent'});
  await provisionCompany(db,{id:'other-company',name:'Ander bedrijf',ownerEmail:'other@example.test',status:'active'});
  const deniedOwner=await call(platform.onRequestPost,db,'/api/platform',{email:OWNER,method:'POST',env:cloudflare,body:{name:'Forbidden',inviteOwner:true,ownerEmail:RECIPIENT}});
  assert.equal(deniedOwner.httpStatus,403);
  const deniedEmployee=await call(invitations.onRequestPost,db,'/api/invitations',{email:OWNER,companyId:'other-company',method:'POST',env:cloudflare,body:{email:RECIPIENT,role:'viewer'}});
  assert.equal(deniedEmployee.httpStatus,403);assert.equal(calls.length,0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM cws_invitations').first()).n,0);
});

test('production invitations enter the chooser and retain the original protected invitation',async t=>{
  const db=await fixture(t),calls=provider(t,{env:{},status:'not_configured'});
  const source=await readFile(new URL('../../../wrangler.toml',import.meta.url),'utf8');
  const configured=parseReleaseToml(source).sections['env.production.vars'];
  const expected='https://planning-cop.pages.dev';
  assert.equal(configured.CWS_APP_URL,expected);
  assert.equal(Object.hasOwn(configured,'CWS_APP_ORIGIN'),false,'an unmanaged runtime override must be checked before deployment');
  const env={...configured,CWS_PLATFORM_ADMIN_EMAILS:ADMIN,CWS_BOOTSTRAP_ADMIN_EMAIL:ADMIN};
  const employee=await call(invitations.onRequestPost,db,'/api/invitations',{email:OWNER,companyId:'mail-company',method:'POST',env,
    body:{email:RECIPIENT,displayName:'Medewerker',role:'viewer'}});
  const owner=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',env,
    body:{name:'Herstelroute fixture',ownerEmail:RECIPIENT,inviteOwner:true,status:'pending',requestId:crypto.randomUUID()}});
  assert.equal(owner.httpStatus,201);
  const reissued=await call(platform.onRequestPost,db,'/api/platform',{method:'POST',env:{...env,CWS_APP_ORIGIN:expected},
    body:{action:'reissue-owner',companyId:owner.company.id}});
  for(const result of [employee,owner,reissued]){
    assert.equal(result.httpStatus,201);
    const url=new URL(result.inviteUrl);
    assert.equal(url.origin,'https://www.cws-planning.com');assert.equal(url.pathname,'/inloggen/');
    const target=new URL(new URLSearchParams(url.hash.slice('#cws-open?'.length)).get('next'),expected);
    assert.equal(target.pathname,'/uitnodiging/');assert.ok(target.searchParams.get('token'));assert.equal(result.emailSent,false);
  }
  assert.equal(calls.length,0);
});
