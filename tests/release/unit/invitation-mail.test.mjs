import assert from 'node:assert/strict';
import test from 'node:test';
import {invitationMailConfigured,sendInvitationEmail} from '../../../functions/api/_mail.js';

const recipient='owner@example.test';
const invite={id:'invitation-fixture-001',email:recipient,expiresAt:'2026-12-16T12:15:00Z',personalMessage:'Welkom <script>\nEerst controleren & accepteren.'};
const company={name:'Werkplaats <Noord> & Zuid'};
const url='https://app.example.test/uitnodiging/?token=fixture-only-token';
const resend={RESEND_API_KEY:'resend-fixture-secret',CWS_MAIL_FROM:'CWS Planning <info@example.test>'};
const cloudflare={CWS_MAIL_PROVIDER:'cloudflare',CWS_MAIL_FROM:resend.CWS_MAIL_FROM,CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',CWS_CLOUDFLARE_EMAIL_API_TOKEN:'cloudflare-fixture-secret'};
const cloudflareResult=(changes={})=>({success:true,errors:[],messages:[],result:{message_id:'<fixture-message@cloudflare.test>',delivered:[],queued:[recipient],permanent_bounces:[],suppressed_recipients:[],...changes}});
function mockFetch(t,handler){const previous=globalThis.fetch;globalThis.fetch=handler;t.after(()=>{globalThis.fetch=previous;});}

test('mail configuration preserves Resend default and never silently falls back from an invalid explicit provider',async t=>{
  let calls=0;mockFetch(t,async()=>{calls++;throw new Error('No request allowed.');});
  assert.equal(invitationMailConfigured(resend),true);
  assert.equal(invitationMailConfigured(cloudflare),true);
  for(const env of [{},{...resend,CWS_MAIL_FROM:''},{...resend,CWS_MAIL_PROVIDER:'unknown'},
    {...resend,CWS_MAIL_PROVIDER:'cloudflare'},
    {...cloudflare,RESEND_API_KEY:resend.RESEND_API_KEY,CWS_CLOUDFLARE_EMAIL_API_TOKEN:''},
    {...cloudflare,CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID:'../another-account?token=x'},
    {...cloudflare,CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID:'https://elsewhere.test'},
    {...cloudflare,CWS_MAIL_FROM:'info@example.test\r\nBcc: other@example.test'},
    {...cloudflare,CWS_CLOUDFLARE_EMAIL_API_TOKEN:'header\ninjection'}]){
    assert.equal(invitationMailConfigured(env),false);
    assert.deepEqual(await sendInvitationEmail(env,invite,company,url),{status:'not_configured',id:null});
  }
  assert.equal(calls,0);
});

test('Resend invitation keeps the existing idempotency key and escapes untrusted HTML',async t=>{
  let calls=0;
  mockFetch(t,async(endpoint,options)=>{
    calls++;
    assert.equal(endpoint,'https://api.resend.com/emails');
    assert.equal(options.headers.Authorization,'Bearer '+resend.RESEND_API_KEY);
    assert.equal(options.headers['Idempotency-Key'],'cws-invitation-'+invite.id);
    assert.equal(options.redirect,'manual');assert.ok(options.signal instanceof AbortSignal);
    const body=JSON.parse(options.body);assert.deepEqual(body.to,[recipient]);assert.equal(body.from,resend.CWS_MAIL_FROM);
    assert.match(body.html,/Welkom &lt;script&gt;<br>/);assert.match(body.html,/Werkplaats &lt;Noord&gt; &amp; Zuid/);
    assert.ok(body.text.includes(url));assert.match(body.html,/Link expires: 2026-12-16 12:15 UTC/);assert.ok(!body.html.includes('<script>'));
    return Response.json({id:'resend-message-fixture'});
  });
  assert.deepEqual(await sendInvitationEmail(resend,invite,company,url),{status:'sent',id:'resend-message-fixture'});
  assert.equal(calls,1);
});

test('Cloudflare uses the fixed account-scoped REST endpoint and documented named sender shape',async t=>{
  let calls=0;
  mockFetch(t,async(endpoint,options)=>{
    calls++;assert.equal(endpoint,'https://api.cloudflare.com/client/v4/accounts/'+cloudflare.CWS_CLOUDFLARE_EMAIL_ACCOUNT_ID+'/email/sending/send');
    assert.equal(options.method,'POST');assert.equal(options.redirect,'manual');
    assert.equal(options.headers.Authorization,'Bearer '+cloudflare.CWS_CLOUDFLARE_EMAIL_API_TOKEN);
    assert.equal(options.headers['Idempotency-Key'],undefined);
    const body=JSON.parse(options.body);
    assert.deepEqual(body.from,{address:'info@example.test',name:'CWS Planning'});
    assert.deepEqual(body.to,[recipient]);assert.ok(body.text.includes(url));assert.ok(body.html.includes('Open invitation'));
    return Response.json(cloudflareResult());
  });
  assert.deepEqual(await sendInvitationEmail(cloudflare,invite,company,url),{status:'sent',id:'<fixture-message@cloudflare.test>'});
  assert.equal(calls,1);
});

test('Cloudflare accepts only this recipient delivered or queued and refuses bounced, suppressed or ambiguous outcomes',async t=>{
  let responseBody;mockFetch(t,async()=>Response.json(responseBody));
  for(const outcome of [{delivered:[recipient],queued:[]},{delivered:[],queued:[recipient.toUpperCase()]}]){
    responseBody=cloudflareResult(outcome);assert.equal((await sendInvitationEmail(cloudflare,invite,company,url)).status,'sent');
  }
  for(const body of [
    {...cloudflareResult(),success:false},
    cloudflareResult({message_id:''}),
    cloudflareResult({message_id:123}),
    cloudflareResult({delivered:[],queued:[]}),
    cloudflareResult({delivered:['someone-else@example.test'],queued:[]}),
    cloudflareResult({permanent_bounces:[recipient]}),
    cloudflareResult({suppressed_recipients:[recipient]}),
    {success:true,result:{message_id:'unconfirmed'}},
    {id:'resend-style-is-not-cloudflare-success'},
  ]){
    responseBody=body;assert.deepEqual(await sendInvitationEmail(cloudflare,invite,company,url),{status:'failed',id:null});
  }
});

test('both mail providers fail closed on errors and redirects without retrying or disclosing provider responses',async t=>{
  const previous=globalThis.fetch;t.after(()=>{globalThis.fetch=previous;});
  for(const env of [resend,cloudflare]){
    for(const status of [301,302,303,307,308,403,409,422,429,500]){
      let calls=0;
      globalThis.fetch=async(endpoint,options)=>{
        calls++;assert.equal(options.redirect,'manual');
        return new Response('private provider details',{status,headers:{Location:'https://untrusted.example.test/collect'}});
      };
      assert.deepEqual(await sendInvitationEmail(env,invite,company,url),{status:'failed',id:null});assert.equal(calls,1);
    }
    for(const handler of [async()=>new Response('not json'),async()=>{throw new Error('fixture timeout');}]){
      let calls=0;globalThis.fetch=async()=>{calls++;return handler();};
      assert.deepEqual(await sendInvitationEmail(env,invite,company,url),{status:'failed',id:null});assert.equal(calls,1);
    }
  }
});

test('invalid recipient or invitation identifier never reaches a mail provider',async t=>{
  let calls=0;mockFetch(t,async()=>{calls++;throw new Error('No request allowed.');});
  for(const value of [{...invite,email:'a@example.test,b@example.test'},{...invite,email:'a@example.test\nBcc:b@example.test'},{...invite,id:'bad\r\nheader'}]){
    assert.equal((await sendInvitationEmail(cloudflare,value,company,url)).status,'failed');
  }
  assert.equal(calls,0);
});
test('invitation mail stays English while the trusted link keeps its language while names and personal messages stay unchanged',async t=>{
  const messages=[];mockFetch(t,async(_url,options)=>{messages.push(JSON.parse(options.body));return Response.json({id:'local-language-fixture'});});
  for(const lang of ['nl','de','en']){
    const heading='Invitation to',button='Open invitation';
    const link=url+'&lang='+lang;
    assert.equal((await sendInvitationEmail(resend,invite,company,link)).status,'sent');
    const message=messages.at(-1);
    assert.ok(message.subject.startsWith(heading));assert.ok(message.html.includes(button));
    assert.ok(message.html.includes('lang="en"'));assert.ok(message.text.includes(link));
    assert.ok(message.text.startsWith(invite.personalMessage));assert.ok(message.subject.includes(company.name));
    assert.ok(!message.html.includes('<script>'));assert.ok(message.html.includes('Werkplaats &lt;Noord&gt; &amp; Zuid'));
  }
  await sendInvitationEmail(resend,invite,company,url+'&lang=unsupported');
  assert.ok(messages.at(-1).subject.startsWith('Invitation to'));
});
