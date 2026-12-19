import {companySetupUrl,customerMailUrl} from '../../../functions/api/_mail_layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../../workers/mail-relay/index.mjs';
import {sendBoardInvitationEmail,sendInvitationEmail,sendPlanningShareEmail,sendRevisionEmail,sendWelcomeEmail,sendBillingInvoiceEmail} from '../../../functions/api/_mail.js';
import {productTextMail,productEventMail} from '../../../functions/api/_product_mail.js';

const recipient='reader@example.test';
const company={id:'company1',name:'Site & Co'};
const expiresAt='2026-12-19T13:45:00Z';
const legacy='https://planning-cop.pages.dev';
const official='https://app.cws-planning.com';

// Exercise the real relay boundary, but only with an in-memory EMAIL binding.
function fixture(){
  const messages=[];
  const bindings={EMAIL:{async send(message){
    messages.push(message);
    return {messageId:'local-fixture-'+messages.length};
  }}};
  const env={CWS_MAIL_PROVIDER:'cloudflare-worker',CWS_MAILER:{fetch:req=>worker.fetch(req,bindings)}};
  return {env,messages};
}

test('project invitation carries scope, permissions, both expiry dates and one server-supplied action',async()=>{
  const {env,messages}=fixture();
  const personalMessage='Welcome <script>!\nOpen invitation: '+official+'/uitnodiging/?token=not-the-real-link';
  await sendInvitationEmail(env,{
    id:'invite',email:recipient,inviter:'Jo <Example>',projectName:'Project A',personalMessage,
    projectRole:'member',scopeKind:'own',expiresAt,accessExpiresAt:'2026-12-24T11:30:00Z',
  },company,legacy+'/uitnodiging/?token=fixture&lang=de');
  assert.equal(messages.length,1);
  const {html,text}=messages[0];
  assert.ok(text.startsWith(personalMessage));
  assert.ok(html.includes('Jo &lt;Example&gt;'));
  assert.ok(html.includes('Welcome &lt;script&gt;!'));
  for(const item of ['Project A','Update own tasks','Your assigned tasks','Link expires: 2026-12-19 13:45 UTC','Project access expires: 2026-12-24 11:30 UTC']){
    assert.ok(text.includes(item));
    assert.ok(html.includes(item));
  }
  assert.ok(html.includes('href="'+customerMailUrl(legacy+'/uitnodiging/?token=fixture&lang=de')+'"'));
  assert.equal(html.match(/<a href="https:/g).length,1);
  assert.doesNotMatch(html,/<script>|pages\.dev/);
});

test('native relay formats every Planning action without receiving HTML or altering the payment PDF',async()=>{
  const {env,messages}=fixture();
  await sendInvitationEmail(env,{id:'owner',email:recipient,companyRole:'admin',expiresAt},company,legacy+'/uitnodiging/?token=owner');
  await sendWelcomeEmail(env,{recipient,company,url:legacy+'/beheer/?lang=de'});
  await sendPlanningShareEmail(env,{id:'share',email:recipient,expiresAt,work:{project:{name:'A'},title:'Panel'}},company,legacy+'/planning-delen/?token=share');
  await sendRevisionEmail(env,{id:'revision',recipient,expires_at:expiresAt},legacy+'/revisie/?id=revision');
  const content='%PDF-1.7\nfixture\n%%EOF';
  await sendBillingInvoiceEmail(env,{
    recipient,invoiceId:1,deliveryKey:'invoice-test-001',subject:'Invoice',
    text:'Invoice fixture\n\nOpen payment and invoice: '+customerMailUrl(official+'/betalen/status/?orderId=order'),
    invoice:{filename:'CWS-2026-000001.pdf',content:btoa(content)}
  });
  assert.equal(messages.length,5);
  assert.match(messages[0].html,/Company administrator/);
  assert.equal(Buffer.from(messages[4].attachments[0].content).toString(),content);
  const labels=['Open invitation','Open your company workspace','View work package','View saved revision','Open payment and invoice'];
  for(const [i,{html,text}] of messages.entries()){
    assert.ok(html.includes('>'+labels[i]+'</a>'));
    assert.match(html,/href="https:\/\/www\.cws-planning\.com\/inloggen\/#cws-open\?/);
    assert.ok(html.includes('mailto:info@cws-planning.nl'));
    assert.doesNotMatch(text+html,/pages\.dev/);
  }
});

test('an untrusted host, mismatched action, invalid product or missing code expiry cannot create an action',()=>{
  for(const url of [
    'https://app.cws-planning.com.example.test/uitnodiging/',
    'https://user@app.cws-planning.com/uitnodiging/',
    'https://app.cws-planning.com:8443/uitnodiging/',
    official+'/beheer/',
  ]){
    const html=productTextMail('planning','Invite','Welcome\n\nOpen invitation: '+url);
    assert.doesNotMatch(html,/<a href="https:/);
  }
  assert.throws(()=>productEventMail('constructor','welcome'));
  assert.throws(()=>productEventMail('planning','toString'));
  assert.throws(()=>productEventMail('material','password_reset',{code:'01234567'}));
});

// This verifies the release source, not a live response. Check the public
// HTTPS image and content type separately before a real mailbox trial.
test('the official Planning mail logo maps to an actual source PNG',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {default:contract}=await import('../../../functions/api/product-mail.json',{with:{type:'json'}});
  const url=new URL(contract.brands.planning.logo);
  assert.equal(url.origin,'https://www.cws-planning.com');
  assert.equal(url.pathname,'/assets/website/cws-logo-mail.png');
  const bytes=await readFile(new URL('../../..'+url.pathname,import.meta.url));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),128);
  assert.equal(bytes.readUInt32BE(20),128);
});

test('paid setup mail opens the chooser without putting company data in public queries',async()=>{
  for (const lang of ['nl','en','de']){
    const {env,messages}=fixture();
    const url=companySetupUrl('https://www.cws-planning.com','company1',lang);
    await sendWelcomeEmail(env,{recipient,company,url,paid:true,selectedLanguage:lang});
    assert.equal(messages.length,1);
    assert.equal(messages[0].subject,'CWS Planning — Payment received');
    assert.match(messages[0].text,/We received your payment/);
    const chooser=new URL(url);
    assert.equal(chooser.origin+chooser.pathname+chooser.search,'https://www.cws-planning.com/inloggen/');
    assert.equal(new URLSearchParams(chooser.hash.slice('#cws-open?'.length)).get('next'),
      '/beheer/?tab=instellingen&expectedCompany=company1&lang='+lang);
    assert.ok(messages[0].html.includes('href="'+url+'"'));
  }
});

test('board invitations have one usable English action with images blocked, never the revision-reader action',async()=>{
  for(const [language,previousLabel] of [['nl','Uitnodiging openen'],['en','Open invitation'],['de','Einladung öffnen']]){
    const {env,messages}=fixture();
    const token='ac'.repeat(32),label='Open invitation';
    const url=legacy+'/revisie/?kind=board-invitation&token='+token+'&lang='+language;
    const delivery=await sendBoardInvitationEmail(env,{id:'invite',email:recipient,language,role:'viewer',
      personalMessage:'Untrusted <b>name</b>\n\nOpen invitation: '+official+'/uitnodiging/?token=decoy',
      boardName:'Board <test>',expiresAt,accessExpiresAt:'2026-12-24T11:30:00Z'},company,url);
    assert.equal(delivery.status,'sent');
    assert.equal(messages.length,1);
    const {text,html}=messages[0];
    const visible=html.replace(/<img\b[^>]*>/gi,'');
    assert.equal((visible.match(/<a href="https:/g)||[]).length,1);
    assert.ok(visible.includes('href="'+customerMailUrl(url)+'"'));
    assert.ok(visible.includes('>'+label+'</a>'));
    assert.ok(visible.includes('Board &lt;test&gt;'));
    assert.ok(text.endsWith(label+': '+customerMailUrl(url)));
    assert.match(text,/Role: View only/);
    const queued=productTextMail('planning','Board','Intro\n\n'+previousLabel+': '+customerMailUrl(url));
    assert.ok(queued.includes('>'+previousLabel+'</a>'));
    for(const bad of [url.replace('board-invitation','planboard'),url.replace(token,'short'),url+'&token='+token]){
      const mail=productTextMail('planning','Board','Intro\n\n'+label+': '+customerMailUrl(bad));
      assert.doesNotMatch(mail,/<a href="https:/);
    }
  }
});
