import assert from 'node:assert/strict';
import test from 'node:test';
import {plan,run} from '../../../scripts/legacy-pages-redirects.mjs';

const env = {CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'local-test'};
const listId='b'.repeat(32), rulesId='c'.repeat(32), ruleId='d'.repeat(32), op='e'.repeat(32);
const original = {id:rulesId,kind:'root',phase:'http_request_redirect',version:'4',rules:[{ref:'other'}]};

function mock({root=original,collision=false,corrupt=false,changed=false,failed=false}={}) {
  const posts=[];
  let items, reads=0;
  const base='https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID;
  async function request(url, options) {
    assert.ok(url.startsWith(base+'/'));
    assert.equal(options.headers.Authorization,'Bearer local-test');
    assert.equal(options.redirect,'error');
    const path=url.slice(base.length);
    const body=options.body && JSON.parse(options.body);
    if (body) {assert.equal(options.method,'POST');posts.push(path);}
    else assert.equal(options.method,'GET');
    const ok=result=>Response.json({success:true,result});
    switch (path) {
      case '/rulesets/phases/http_request_redirect/entrypoint':
        if (!root) return Response.json({success:false},{status:404});
        return ok(changed && reads++ ? {...root,version:'5'} : root);
      case '/rules/lists':
        return ok(body ? {...body,id:listId} : collision ? [plan().list] : []);
      case '/rules/lists/'+listId+'/items':
        items=body;
        return ok({operation_id:op});
      case '/rules/lists/bulk_operations/'+op: return ok({status:failed?'failed':'completed'});
      case '/rules/lists/'+listId+'/items?per_page=100':
        if (corrupt) items[0].redirect.subpath_matching=true;
        return ok(items);
      case '/rulesets/'+rulesId+'/rules':
        assert.deepEqual(body,plan().rule);
        return ok({...root,rules:[...root.rules,{...body,id:ruleId}]});
      case '/rulesets':
        assert.equal(root,null);
        assert.deepEqual(body.rules,[plan().rule]);
        return ok({...body,rules:[{...body.rules[0],id:ruleId}]});
      default: assert.fail(path);
    }
  }
  return {posts,env,request,log:()=>{}};
}

test('default offline preview limits legacy login to exact anonymous browser GETs',async()=>{
  const dry=await run([],{env:{},request:()=>assert.fail('network')});
  assert.ok(dry.dryRun);
  const paths=new Set(dry.items.map(i=>i.redirect.source_url));
  assert.equal(paths.size,75);
  for (const {redirect:r} of dry.items) {
    const u=new URL(r.source_url);
    assert.equal(u.protocol,'https:');
    assert.equal(r.target_url,'https://www.cws-planning.com/inloggen/oud'+u.pathname);
    assert.equal(r.status_code,302);
    assert.ok(r.preserve_query_string && !r.include_subdomains && !r.subpath_matching);
    if (u.hostname==='planning-cop.pages.dev') assert.match(u.pathname,
      /^\/(?:(?:app|inloggen|beheer|uitnodiging|planning-delen|revisie|materiaalplanning|betalen(?:\/status)?|ketenplanning|login|gantt)(?:\/index\.html)?|index\.html)?\/?$/);
    else {
      assert.match(u.hostname,/^app\.cws-planning\.(com|nl)$/);
      assert.match(u.pathname,/^\/(ketenplanning|login|gantt)(?:\/index\.html)?\/?$/);
    }
  }
  for (const term of ['http.request.method eq "GET"','not (http.cookie contains "CF_Authorization=")',
    'eq "document"','contains "text/html"']) assert.ok(dry.rule.expression.includes(term));
  await assert.rejects(run(['--apply','--dry-run'],mock()),/Gebruik/);
});

test('only POST a new list, its items and one rule, keeping other rules intact',async()=>{
  for (const root of [original,null]) {
    const m=mock({root});
    const receipt=await run(['--apply'],m);
    assert.equal(receipt.ruleId,ruleId);
    assert.deepEqual(m.posts,['/rules/lists','/rules/lists/'+listId+'/items',
      root?'/rulesets/'+rulesId+'/rules':'/rulesets']);
    assert.ok(!JSON.stringify(receipt).includes(env.CLOUDFLARE_API_TOKEN));
  }
});

test('existing names, unexpected scope, changed rules or failed list operation stop activation',async()=>{
  for (const options of [{collision:true},{root:{...original,rules:[plan().rule]}},
    {corrupt:true},{changed:true},{failed:true}]) {
    const m=mock(options);
    await assert.rejects(run(['--apply'],m),/Lijst|regel|Regelset/i);
    assert.equal(m.posts.length,options.collision || options.root ? 0 : 2);
  }
});

import {legacyBookmark} from '../../../functions/_middleware.js';
import {runInNewContext} from 'node:vm';
const website='https://www.cws-planning.com';
const config={CWS_PUBLIC_URL:website};
test('all fixed redirect targets combine query and hash privately without extra navigation',async()=>{
  for(const {redirect} of plan().items){
    const address=redirect.target_url+'?app=gantt&projectId=private%2Ftask&qrCompany=X%2BY&tag=a&tag=b#tab9';
    const response=legacyBookmark(new Request(address),config);
    assert.equal(response?.status,200,address);
    assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
    assert.match(response.headers.get('Cache-Control'),/no-store/);
    const html=await response.text();
    assert.ok(!html.includes('private%2Ftask'));
    const [,nonce,code]=html.match(/<script nonce="([^"]+)">([\s\S]+?)<\/script>/);
    assert.ok(response.headers.get('Content-Security-Policy').includes("nonce-"+nonce));
    const location=new URL(address),link={href:website+'/inloggen/'};
    location.replace=value=>{location.href=value;};
    runInNewContext(code,{URL,URLSearchParams,document:{getElementById:()=>link},location});
    assert.equal(location.origin+location.pathname+location.search,website+'/inloggen/');
    assert.equal(link.href,location.href);
    const dest=new URLSearchParams(location.hash.slice('#cws-open?'.length)).get('next');
    assert.match(dest,/^\/(app|beheer|uitnodiging|revisie|planning-delen|materiaalplanning|ketenplanning|betalen(?:\/status)?)\//);
    assert.equal(new URL(dest,website).searchParams.get('projectId'),'private/task');
    assert.equal(new URL(dest,website).searchParams.get('qrCompany'),'X+Y');
    assert.deepEqual(new URL(dest,website).searchParams.getAll('tag'),['a','b']);
    assert.ok(dest.endsWith('#tab9'));
  }
});
test('legacy navigation leaves marketing, callbacks, APIs, lookalikes and writes alone',()=>{
  for(const path of ['/','/?utm_source=test','/betalen/status/?order=fixture','/inloggen/?resume=ignore','/api/state','/assets/x','/inloggen/oud/api/state','/app/child','/cdn-cgi/access/authorized','/inloggen/oud/%2Fapp','/inloggen/oud/app//'])
    assert.equal(legacyBookmark(new Request(website+path),config),null,path);
  for(const origin of ['https://planning-cop.pages.dev','https://other.invalid','https://www.cws-planning.com.invalid'])
    assert.equal(legacyBookmark(new Request(origin+'/app/'),config),null);
  for(const method of ['POST','PATCH','DELETE','OPTIONS'])assert.equal(legacyBookmark(new Request(website+'/inloggen/oud/app/',{method}),config),null);
  for(const path of ['/?app=gantt','/index.html?projectId=a','/en/app/','/de/ketenplanning','/inloggen/oud/uitnodiging/?token=fake'])
    assert.equal(legacyBookmark(new Request(website+path),config).status,200);
});
