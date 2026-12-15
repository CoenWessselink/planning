import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { configuredLoginMethods, loginDestination, onRequestGet, onRequest } from '../../../functions/api/auth-methods.js';
import { parseReleaseToml, validateConfig } from '../../../scripts/build-release.mjs';

const origin = 'https://planning-cop.pages.dev';
const env = { CWS_APP_URL:origin };
const request = next => new Request('https://cws-planning.pages.dev/api/auth-methods'+(next===undefined?'':'?next='+encodeURIComponent(next)));

test('methoden tonen alleen expliciet ingeschakelde bekende providers zonder geheimen', () => {
  const result = configuredLoginMethods(JSON.stringify([
    {type:'onetimepin',enabled:true},
    {type:'google',enabled:true,client_secret:'never-expose'},
    {type:'azureAD',enabled:true,label:'Microsoft 365'},
    {type:'oidc',enabled:false,label:'Niet ingesteld'},
    {type:'invented',enabled:true},
    {type:'saml',enabled:true,label:'<script>'},
    {type:'google',enabled:true}
  ]));
  assert.deepEqual(result,[{type:'onetimepin',label:'E-mailcode',icon:'mail'},{type:'google',label:'Google',icon:'google'},{type:'azureAD',label:'Microsoft 365',icon:'microsoft'}]);
  assert.ok(!JSON.stringify(result).includes('never-expose'));
  for (const value of [undefined,'broken','{}','null']) assert.deepEqual(configuredLoginMethods(value),[]);
});

test('auth endpoint werkt zonder database of JWT en claimt geen ongeconfigureerde methoden', async () => {
  const response = await onRequestGet({request:request(),env});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const body = await response.json();
  assert.deepEqual(body.methods,[]);
  assert.equal(body.methodsConfigured,false);
  assert.equal(body.loginUrl,origin+'/beheer/');
  assert.equal(body.available,true);
  assert.equal(body.selection,'cloudflare-access');
});

test('expliciet ingeschakelde OTP en Passkey krijgen hun eigen label en icoon', async () => {
  const methods = [{type:'onetimepin',enabled:true},{type:'passkeys',enabled:true}];
  const body = await (await onRequestGet({request:request('/app/'),env:{...env,CWS_ACCESS_LOGIN_METHODS:JSON.stringify(methods)}})).json();
  assert.deepEqual(body.methods,[{type:'onetimepin',label:'E-mailcode',icon:'mail'},{type:'passkeys',label:'Passkey',icon:'key'}]);
  assert.equal(body.methodsConfigured,true);
  assert.equal(body.loginUrl,origin+'/app/');
  assert.deepEqual(configuredLoginMethods([{type:'passkeys',enabled:false}]),[]);
});

test('alleen een expliciet ingeschakelde CWS-wachtwoordprovider wordt als zodanig gepresenteerd', async () => {
  const target = '/beheer/?start=1&company=co_known&draft=opaque&plan=standard-month';
  const methods = [
    {type:'oidc',enabled:true},
    {type:'cws-password',enabled:true},
    {type:'oidc',purpose:'cws-password',enabled:false},
    {type:'oidc',purpose:'cws-password',enabled:true,client_secret:'private',url:'https://unused.example/'},
    {type:'oidc',purpose:'cws-password',enabled:true}
  ];
  const body = await (await onRequestGet({request:request(target),env:{...env,CWS_ACCESS_LOGIN_METHODS:JSON.stringify(methods)}})).json();
  assert.deepEqual(body.methods,[{type:'oidc',label:'Bedrijfsaccount',icon:'building'},{type:'cws-password',label:'CWS-wachtwoord',icon:'lock'}]);
  assert.equal(body.selection,'cloudflare-access');
  assert.equal(body.loginUrl,origin+target);
});

test('Google en Google Workspace verschijnen uitsluitend bij afzonderlijke expliciete configuratie', async () => {
  const methods=[{type:'google',enabled:true},{type:'google-apps',enabled:true},{type:'onetimepin',enabled:true}];
  const body=await (await onRequestGet({request:request('/uitnodiging/?token=uitnodiging'),env:{...env,CWS_ACCESS_LOGIN_METHODS:JSON.stringify(methods)}})).json();
  assert.deepEqual(body.methods,[{type:'google',label:'Google',icon:'google'},{type:'google-apps',label:'Google Workspace',icon:'google'},{type:'onetimepin',label:'E-mailcode',icon:'mail'}]);
  assert.equal(body.loginUrl,origin+'/uitnodiging/?token=uitnodiging');
  assert.deepEqual(configuredLoginMethods([{type:'google-apps',enabled:false}]),[]);
});

test('productie gebruikt de CWS-code naast de drie Access-methoden en houdt de voorvertoning gescheiden', async () => {
  const expected = [
    {type:'passkeys',label:'Passkey',icon:'key'},
    {type:'google',label:'Google',icon:'google'},
    {type:'cws-password',label:'CWS-wachtwoord',icon:'lock'},
  ];
  for (const [file,target] of [['wrangler.toml','app'],['wrangler.website.toml','website']]) {
    const source = await readFile(new URL('../../../'+file,import.meta.url),'utf8');
    validateConfig(source,target);
    const {sections} = parseReleaseToml(source);
    for (const section of ['vars','env.production.vars']) {
      const body = await (await onRequestGet({request:request('/app/?app=gantt'),env:{...env,CWS_ACCESS_LOGIN_METHODS:sections[section].CWS_ACCESS_LOGIN_METHODS}})).json();
      assert.deepEqual(body.methods,expected,file+' '+section);
      const direct = await (await onRequestGet({request:request('/app/'),env:{...sections[section],CWS_SIGN_IN_CODE_ENABLED:'true'}})).json();
      assert.equal(direct.signInCodeUrl,'https://account.cws-planning.com/account/code?lang=en&product=planning');
      assert.deepEqual(direct.methods,[...expected,{type:'onetimepin',label:'E-mailcode',icon:'mail'}]);
      assert.equal(body.loginUrl,origin+'/app/?app=gantt');
      assert.equal(body.methodsConfigured,true);
    }
    const preview = await (await onRequestGet({request:request('/app/'),env:{...env,CWS_ACCESS_LOGIN_METHODS:sections['env.preview.vars'].CWS_ACCESS_LOGIN_METHODS}})).json();
    assert.deepEqual(preview.methods,[],file+' preview');
    assert.equal(preview.methodsConfigured,false);
  }
});

test('interne app beheer uitnodiging en betaalroutes blijven veilige inlogbestemmingen', () => {
  assert.equal(loginDestination(request('/app/?company=known'),env),origin+'/app/?company=known');
  assert.equal(loginDestination(request('/uitnodiging/?token=opaque'),env),origin+'/uitnodiging/?token=opaque');
  assert.equal(loginDestination(request('/betalen/?plan=standard-year&company=co_known'),env),origin+'/betalen/?plan=standard-year&company=co_known');
  assert.equal(loginDestination(request('/betalen/status/?orderId=order_known&company=co_known&lang=de'),env),origin+'/betalen/status/?orderId=order_known&company=co_known&lang=de');
  assert.equal(loginDestination(request('/beheer/?return=%2Fbetalen%2F'),env),origin+'/beheer/?return=%2Fbetalen%2F');
  for (const next of ['https://evil.example','//evil.example','/\\evil.example','/app/../../other','/app/%2f%2fevil.example','/app/%5cevil','/cdn-cgi/access/logout','/api/state','/beheer\n/']) {
    assert.equal(loginDestination(request(next),env),origin+'/beheer/',next);
  }
});

test('taalkeuze overleeft de beveiligde inlogoverdracht zonder andere bedrijfs- of bestelcontext', () => {
  const url = new URL(request('/betalen/?plan=standard-month&company=co_known').url);
  url.searchParams.set('lang','de');
  assert.equal(loginDestination(new Request(url),env),origin+'/betalen/?plan=standard-month&company=co_known&lang=de');
  assert.equal(loginDestination(new Request(request('/betalen/status/?orderId=known').url,{headers:{Cookie:'cws_language=en'}}),env),origin+'/betalen/status/?orderId=known&lang=en');
});

test('ontbrekende of onveilige app-origin wordt niet vervangen door bezoekersinput', async () => {
  for (const app of ['', 'http://planning-cop.pages.dev','https://user:pass@planning-cop.pages.dev','https://planning-cop.pages.dev/path','https://planning-cop.pages.dev?next=evil']) {
    assert.equal(loginDestination(request(),{CWS_APP_URL:app}),null,app);
  }
  const body = await (await onRequestGet({request:request(),env:{}})).json();
  assert.equal(body.available,false);
  assert.equal(body.loginUrl,null);
  assert.equal(onRequest().status,405);
});

test('lokale ontwikkelbestemming vereist expliciete bypass en loopback-adres', () => {
  const local = new Request('http://127.0.0.1:8788/api/auth-methods?next=%2Fapp%2F');
  assert.equal(loginDestination(local,{CWS_LOCAL_AUTH_BYPASS:'true'}),'http://127.0.0.1:8788/app/');
  assert.equal(loginDestination(local,{}),null);
});
