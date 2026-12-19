import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../../../js/core/company_context.js', import.meta.url), 'utf8');
const origin = 'https://planning.example.test';
const company = (changes = {}) => ({
  id: 'company-a', name: 'Metaalbedrijf A', status: 'active',
  moduleIds: ['*'], settings: {}, ...changes,
});
const response = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', ...headers },
});

/** A small DOM surface for observable blocking/navigation behavior, not a second implementation. */
function browser({ selected = company(), email = 'alice@example.test', bootstrapStatus = 200,
  bootstrapError = 'Toegang ontbreekt.', bootstrapCode = '', supportSession = null,
  cws = {}, storageThrows = false } = {}) {
  const calls = [], writes = [], configured = [], replacements = [], listeners = new Map();
  const state = { focused: null, reloads: 0, backups: 0 };
  class Element {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.dataset = {}; this.style = {}; this.attributes = {}; this.children = []; this.events = new Map(); this.hidden = false; this.inert = false; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, callback) { this.events.set(name, callback); }
    append(...children) { this.children.push(...children); }
    prepend(...children) { this.children.unshift(...children); }
    focus() { state.focused = this; }
    click() { return this.events.get('click')?.({ target: this, currentTarget: this }); }
    querySelector(selector) {
      if (this.className === 'company-blocked') {
        if (!this.controls) {
          this.controls = { download: new Element('button'), reload: new Element('button'), actions: new Element('div'), message: new Element('p') };
          this.controls.actions.append(this.controls.download, this.controls.reload);
        }
        if (selector === '[data-action="reload"]') return this.controls.reload;
        if (selector === '[data-action="download"]') return this.controls.download;
        if (selector === '.company-blocked-actions') return this.controls.actions;
        if (selector === 'p') return this.controls.message;
        if (selector === 'button') return this.controls.actions.children.find(child => child.tagName === 'BUTTON') || null;
      }
      if (selector === 'button') return this.children.find(child => child.tagName === 'BUTTON') || null;
      return null;
    }
  }
  const body = new Element('body'), frame = new Element('iframe');
  body.append(frame);
  const byId = (root, id) => root.id === id ? root : root.children?.map(child => byId(child, id)).find(Boolean);
  const document = {
    body, createElement: tag => new Element(tag),
    getElementById: id => id === 'appFrame' ? frame : byId(body, id) || null,
    querySelector: () => null, querySelectorAll: () => [],
  };
  const location = { href: origin + '/app/', origin,
    reload: () => state.reloads++, replace: value => replacements.push(value) };
  const localStorage = { setItem(key, value) {
    if (storageThrows) throw new Error('Storage disabled');
    writes.push({ key, value });
  } };
  let handler = async () => response({ ok: true }, 200, {
    'X-CWS-Company': selected?.id || '', 'X-CWS-User-Email': email,
  });
  const window = {
    CWS: {
      configureCompanyContext: value => configured.push(value),
      downloadConflictBackup: () => state.backups++,
      ...cws,
    },
    addEventListener: (name, callback) => listeners.set(name, callback),
    fetch: async (input, options = {}) => {
      const requestUrl = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href);
      calls.push({ input, options, url: requestUrl, headers: new Headers(options.headers) });
      if (requestUrl.pathname === '/api/companies') return response(bootstrapStatus === 200 ? {
        ok: true, companies: selected ? [selected] : [], selectedCompanyId: selected?.id,
        user: { email }, isPlatformAdmin: false, supportSession,
      } : { ok: false, error: bootstrapError, code: bootstrapCode }, bootstrapStatus);
      return handler(input, options);
    },
  };
  class FileReader {
    async readAsDataURL(blob) {
      this.result = `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
      this.onload?.();
    }
  }
  vm.runInNewContext(source, { window, document, location, localStorage, URL, Headers, Request, Response,
    FileReader, console, confirm: () => true }, { filename: 'js/core/company_context.js' });
  return {
    api: window.CWSCompany, window, document, location, body, frame, state, calls, writes, configured, replacements,
    overlays: () => body.children.filter(child => child.className === 'company-blocked'),
    setHandler: value => { handler = value; },
    storage: value => listeners.get('storage')?.(value),
  };
}

test('initialization pins the chosen company/account once and broadcasts a startup notice', async () => {
  const b = browser();
  const [first, second] = await Promise.all([b.api.initialize(), b.api.initialize()]);
  assert.equal(first, second);
  assert.equal(b.calls.length, 1);
  assert.equal(b.calls[0].url.pathname, '/api/companies');
  assert.equal(b.calls[0].options.credentials, 'same-origin');
  assert.equal(b.calls[0].options.cache, 'no-store');
  assert.equal(first.companyId, 'company-a');
  assert.equal(first.email, 'alice@example.test');
  assert.equal(Object.isFrozen(first), true);
  assert.deepEqual(b.configured, [first]);
  assert.equal(b.writes.length, 1);
  assert.equal(b.writes[0].key, b.api.noticeKey);
  const notice = JSON.parse(b.writes[0].value);
  assert.equal(notice.companyId, first.companyId);
  assert.equal(notice.email, first.email);
  assert.equal(notice.supportSessionId, '');
  assert.ok(Number.isFinite(notice.at));
});

test('a Request-shaped object from another realm keeps its headers and receives both tab pins', async () => {
  const b = browser(); await b.api.initialize();
  // Browser Requests from an iframe fail the parent's instanceof Request check.
  // This VM fixture reproduces that realm boundary without requiring a DOM browser.
  const foreign = vm.runInNewContext(`new (class Request {
    constructor() {
      this.url = 'https://planning.example.test/api/state';
      this.method = 'PUT';
      this.headers = new Headers({'Content-Type':'application/json','If-Match':'version-7','X-Request-Trace':'from-iframe'});
    }
  })()`, { Headers });
  assert.equal(foreign instanceof Request, false);
  await b.window.fetch(foreign, {
    method: 'PUT', body: '{"version":7}',
    headers: { Accept: 'application/problem+json', 'X-CWS-Company': 'wrong-company', 'X-CWS-Identity': 'wrong@example.test' },
  });
  const call = b.calls.at(-1);
  assert.equal(call.input, foreign);
  assert.equal(call.options.method, 'PUT');
  assert.equal(call.options.body, '{"version":7}');
  assert.equal(call.headers.get('Content-Type'), 'application/json');
  assert.equal(call.headers.get('If-Match'), 'version-7');
  assert.equal(call.headers.get('X-Request-Trace'), 'from-iframe');
  assert.equal(call.headers.get('Accept'), 'application/problem+json');
  assert.equal(call.headers.get('X-CWS-Company'), 'company-a');
  assert.equal(call.headers.get('X-CWS-Identity'), 'alice@example.test');
});

test('pins stay on the same-origin API and company selection carries only the account pin', async () => {
  const b = browser(); await b.api.initialize();
  await b.window.fetch('/api/companies');
  assert.equal(b.calls.at(-1).headers.get('X-CWS-Company'), null);
  assert.equal(b.calls.at(-1).headers.get('X-CWS-Identity'), 'alice@example.test');
  for (const url of ['https://unrelated.example.test/api/state', origin + '/assets/logo.png']) {
    await b.window.fetch(url, { headers: { 'X-Trace': 'keep-me' } });
    assert.equal(b.calls.at(-1).headers.get('X-CWS-Company'), null);
    assert.equal(b.calls.at(-1).headers.get('X-CWS-Identity'), null);
    assert.equal(b.calls.at(-1).headers.get('X-Trace'), 'keep-me');
  }
});

test('another account or company in a successful response is withheld and blocks further app requests', async t => {
  for (const [label, headers] of [
    ['company', { 'X-CWS-Company': 'company-b', 'X-CWS-User-Email': 'alice@example.test' }],
    ['account', { 'X-CWS-Company': 'company-a', 'X-CWS-User-Email': 'bob@example.test' }],
  ]) await t.test(label, async () => {
    const b = browser(); await b.api.initialize();
    b.setHandler(async () => response({ confidential: 'other-context-data' }, 200, headers));
    const result = await b.window.fetch('/api/state');
    assert.equal(result.status, 409);
    const body = await result.json();
    assert.equal(body.code, 'COMPANY_CONTEXT_CHANGED');
    assert.equal(body.confidential, undefined);
    assert.equal(b.body.dataset.companyBlocked, 'true');
    assert.equal(b.frame.hidden, true);
    assert.equal(b.frame.style.display, 'none');
    assert.equal(b.frame.inert, true);
    assert.equal(b.overlays().length, 1);
    const overlay = b.overlays()[0];
    assert.equal(overlay.attributes.role, 'alertdialog');
    assert.equal(overlay.attributes['aria-modal'], 'true');
    assert.equal(b.state.focused, overlay.querySelector('button'));
    await overlay.querySelector('[data-action="download"]').click();
    await overlay.querySelector('[data-action="reload"]').click();
    assert.equal(b.state.backups, 1);
    assert.equal(b.state.reloads, 1);
    const requests = b.calls.length;
    assert.equal((await b.window.fetch('/api/state', { method: 'PUT', body: '{}' })).status, 409);
    assert.equal(b.calls.length, requests);
    assert.equal(b.overlays().length, 1);
    // The safe company-selection route remains usable to leave this context.
    assert.equal((await b.window.fetch('/api/companies')).status, 200);
  });
});

test('a matching response is usable without consuming its body; identity comparison ignores email case', async () => {
  const b = browser(); await b.api.initialize();
  const original = response({ ok: true, version: 42 }, 200, {
    'X-CWS-Company': 'company-a', 'X-CWS-User-Email': 'ALICE@EXAMPLE.TEST',
  });
  b.setHandler(async () => original);
  const result = await b.window.fetch('/api/state');
  assert.equal(result, original);
  assert.deepEqual(await result.json(), { ok: true, version: 42 });
  assert.notEqual(b.body.dataset.companyBlocked, 'true');
});

test('server account/access revocation blocks the app while an ordinary role denial does not', async t => {
  for (const [status, code, blocked] of [
    [409, 'IDENTITY_CONTEXT_CHANGED', true],
    [428, 'COMPANY_CONTEXT_REQUIRED', true],
    [403, 'SUBSCRIPTION_EXPIRED', true],
    [401, 'ACCESS_JWT_EXPIRED', true],
    [403, 'ADMIN_REQUIRED', false],
  ]) await t.test(code, async () => {
    const b = browser(); await b.api.initialize();
    b.setHandler(async () => response({ ok: false, code, error: '<script>untrusted-message</script>' }, status));
    const result = await b.window.fetch('/api/state');
    assert.equal(result.status, status);
    assert.equal((await result.json()).code, code);
    assert.equal(b.body.dataset.companyBlocked === 'true', blocked);
    if (blocked) {
      assert.match(b.overlays()[0].innerHTML, /&lt;script&gt;untrusted-message&lt;\/script&gt;/);
      assert.doesNotMatch(b.overlays()[0].innerHTML, /<script>/);
    }
  });
});

test('a background project revocation keeps its 403 on later reads and writes without contacting the server', async () => {
  const b = browser(); await b.api.initialize();
  const code = 'PROJECT_ACCESS_REVOKED';
  b.setHandler(async () => response({ ok: false, code, error: 'Project revoked' }, 403));
  const refresh = await b.window.fetch('/api/state');
  assert.equal(refresh.status, 403);
  assert.equal((await refresh.json()).code, code);
  assert.equal(b.body.dataset.companyBlocked, 'true');
  assert.equal(b.frame.hidden, true);
  const requests = b.calls.length;
  for (const options of [{ method: 'GET' }, { method: 'PUT', body: '{}' }]) {
    const result = await b.window.fetch('/api/state?payload=raw-state', options);
    assert.equal(result.status, 403);
    const body = await result.json();
    assert.equal(body.code, code);
    assert.equal(body.ok, false);
    assert.equal(body.state, undefined);
  }
  assert.equal(b.calls.length, requests);
  assert.equal(b.overlays().length, 1);
  assert.equal((await b.window.fetch('/api/companies')).status, 200);
});

test('cross-tab notices block a changed account or company and ignore unrelated/malformed notices', async t => {
  for (const changed of [{ companyId: 'company-b', email: 'alice@example.test' },
    { companyId: 'company-a', email: 'bob@example.test' }]) await t.test(JSON.stringify(changed), async () => {
    const b = browser(); await b.api.initialize();
    for (const event of [
      { key: 'unrelated', newValue: JSON.stringify(changed) },
      { key: b.api.noticeKey, newValue: 'invalid-json' },
      { key: b.api.noticeKey, newValue: null },
      { key: b.api.noticeKey, newValue: JSON.stringify({ companyId: 'company-a', email: 'alice@example.test' }) },
    ]) b.storage(event);
    assert.notEqual(b.body.dataset.companyBlocked, 'true');
    b.storage({ key: b.api.noticeKey, newValue: JSON.stringify(changed) });
    assert.equal(b.body.dataset.companyBlocked, 'true');
    const requests = b.calls.length;
    assert.equal((await b.window.fetch('/api/state')).status, 409);
    assert.equal(b.calls.length, requests);
  });
});

test('storage-denied startup still pins context; missing or inactive company never starts the app', async t => {
  const b = browser({ storageThrows: true });
  assert.equal((await b.api.initialize()).companyId, 'company-a');
  await b.window.fetch('/api/state');
  assert.equal(b.calls.at(-1).headers.get('X-CWS-Company'), 'company-a');
  for (const selected of [null, company({ status: 'pending' }), company({ status: 'paused' })]) {
    await t.test(selected?.status || 'no selection', async () => {
      const blocked = browser({ selected });
      await assert.rejects(blocked.api.initialize());
      assert.equal(blocked.api.get(), null);
      assert.equal(blocked.configured.length, 0);
      assert.equal(blocked.writes.length, 0);
      assert.deepEqual(blocked.replacements, ['/beheer/?tab=bedrijven']);
    });
  }
  const denied = browser({ bootstrapStatus: 401 });
  await assert.rejects(denied.api.initialize(), /Toegang ontbreekt/);
  assert.equal(denied.api.get(), null);
  assert.equal(denied.configured.length, 0);
});

test('unknown and external companies use neutral branding while internal legacy branding is preserved', async () => {
  const unknown = browser({ cws: { getCompanyLogo: () => '/assets/tasche-logo.png' } });
  assert.equal(unknown.api.logoUrl(), '/assets/cws-mark.svg');
  assert.equal(unknown.api.companyName(), 'CWS Planning');
  const external = browser({ cws: {
    getCompanyName: () => 'Tasche Staalbouw', getCompanyLogo: () => 'javascript:alert(1)',
  } });
  await external.api.initialize();
  assert.equal(external.api.companyName(), 'Metaalbedrijf A');
  assert.equal(external.api.logoUrl(), '/assets/cws-mark.svg');
  const uploaded = browser({ selected: company({ settings: { logoFileId: 'logo/?#&value' } }) });
  await uploaded.api.initialize();
  assert.equal(uploaded.api.logoUrl(), '/api/files?id=logo%2F%3F%23%26value&preview=1');
  const internal = browser({ selected: company({ id: 'internal', name: 'Interne omgeving' }), cws: {
    getCompanyName: () => 'Bestaande interne bedrijfsnaam',
  } });
  await internal.api.initialize();
  assert.equal(internal.api.companyName(), 'Bestaande interne bedrijfsnaam');
  assert.equal(internal.api.logoUrl(), '/assets/tasche-logo.png');
  const legacyLogo = browser({ selected: company({ id: 'internal' }), cws: { getCompanyLogo: () => 'data:image/png;base64,QUJD' } });
  await legacyLogo.api.initialize();
  assert.equal(legacyLogo.api.logoUrl(), 'data:image/png;base64,QUJD');
});

const support = (id = 'support-a') => ({
  id, companyId: 'company-a', companyName: 'Metaalbedrijf A',
  reason: 'Planning controleren', expiresAt: '2099-12-01T12:30:00Z', readOnly: true,
});
const endButton = b => b.overlays()[0]?.querySelector('.company-blocked-actions').children
  .find(node => node.textContent === 'Supportsessie beëindigen');

test('R06 expired or invalid support cookies can be ended before company initialization succeeds', async t => {
  for (const code of ['SUPPORT_SESSION_EXPIRED', 'SUPPORT_SESSION_INVALID']) await t.test(code, async () => {
    const b = browser({ bootstrapStatus: 403, bootstrapCode: code, bootstrapError: 'De supportsessie is niet meer geldig.' });
    await assert.rejects(b.api.initialize(), /De supportsessie is niet meer geldig/);
    assert.equal(b.api.get(), null);
    assert.equal(b.configured.length, 0);
    assert.equal(b.writes.length, 0);
    assert.equal(b.body.dataset.companyBlocked, 'true');
    assert.equal(b.frame.hidden, true);
    assert.equal(b.frame.inert, true);
    assert.equal(b.overlays().length, 1);
    const end = endButton(b);
    assert.ok(end, 'the expired cookie must have an escape action without a loaded company context');
    assert.equal(b.state.focused, end);
    const before = b.calls.length;
    assert.equal((await b.api.fetch('/api/support-sessions', { method: 'POST', body: '{}' })).status, 409);
    assert.equal(b.calls.length, before, 'ordinary scoped requests remain blocked');
    await end.click();
    assert.equal(b.calls.length, before + 1, 'only the explicit end action reaches the original fetch');
    const call = b.calls.at(-1);
    assert.equal(call.url.pathname, '/api/support-sessions');
    assert.equal(call.options.method, 'POST');
    assert.equal(call.options.credentials, 'same-origin');
    assert.equal(call.headers.get('Content-Type'), 'application/json');
    assert.deepEqual(JSON.parse(call.options.body), { action: 'end' });
    assert.equal(call.headers.get('X-CWS-Company'), null);
    assert.equal(call.headers.get('X-CWS-Identity'), null);
    assert.equal(b.location.href, '/beheer/?tab=platform');
    assert.equal(b.body.dataset.companyBlocked, 'true', 'the old app remains blocked while navigation takes over');
  });
});

test('R06 a mounted support session broadcasts its identity and renders one read-only banner with a working end action', async () => {
  const session = support(), b = browser({ supportSession: session, selected: company({ status: 'paused', settings: { displayName: 'Werkplaats Noord' } }) });
  const pinned = await b.api.initialize();
  assert.equal(pinned.supportSession.id, session.id);
  assert.equal(JSON.parse(b.writes[0].value).supportSessionId, session.id);
  assert.equal(b.replacements.length, 0, 'a server-authorized support session can inspect a paused company');
  b.api.mount(); b.api.mount();
  const banners = b.body.children.filter(node => node.id === 'cwsSupportBanner');
  assert.equal(banners.length, 1);
  const banner = banners[0];
  assert.equal(banner.attributes.role, 'status');
  assert.match(banner.children[0].textContent, /Alleen lezen.*Werkplaats Noord.*Planning controleren/);
  const before = b.calls.length;
  await banner.querySelector('button').click();
  assert.equal(b.calls.length, before + 1);
  const call = b.calls.at(-1);
  assert.equal(call.url.pathname, '/api/support-sessions');
  assert.equal(call.options.credentials, 'same-origin');
  assert.deepEqual(JSON.parse(call.options.body), { action: 'end' });
  assert.equal(call.headers.get('X-CWS-Company'), null, 'the escape action must use native fetch, not the pinned wrapper');
  assert.equal(b.location.href, '/beheer/?tab=platform');
});

test('R06 support expiry after initialization hides the app but leaves native session termination usable', async t => {
  for (const code of ['SUPPORT_SESSION_EXPIRED', 'SUPPORT_SESSION_INVALID']) await t.test(code, async () => {
    const b = browser({ supportSession: support() }); await b.api.initialize();
    b.setHandler(async () => response({ ok: false, code, error: 'Supporttoegang beëindigd.' }, 403));
    const denied = await b.window.fetch('/api/state');
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).code, code, 'the caller still receives the original readable error response');
    assert.equal(b.body.dataset.companyBlocked, 'true');
    assert.equal(b.frame.hidden, true);
    const end = endButton(b); assert.ok(end);
    const before = b.calls.length;
    assert.equal((await b.window.fetch('/api/state', { method: 'PUT', body: '{}' })).status, 409);
    assert.equal(b.calls.length, before);
    b.setHandler(async () => response({ ok: true }));
    await end.click();
    assert.equal(b.calls.length, before + 1);
    assert.equal(b.calls.at(-1).url.pathname, '/api/support-sessions');
    assert.equal(b.location.href, '/beheer/?tab=platform');
  });
});

test('R06 cross-tab changes of support session block even when account and company stay identical', async t => {
  for (const [beforeId, afterId] of [['', 'support-a'], ['support-a', 'support-b'], ['support-a', '']]) {
    await t.test((beforeId || 'ordinary') + ' -> ' + (afterId || 'ordinary'), async () => {
      const b = browser({ supportSession: beforeId ? support(beforeId) : null }); await b.api.initialize();
      const same = { companyId: 'company-a', email: 'alice@example.test', supportSessionId: beforeId };
      b.storage({ key: b.api.noticeKey, newValue: JSON.stringify(same) });
      assert.notEqual(b.body.dataset.companyBlocked, 'true');
      b.storage({ key: b.api.noticeKey, newValue: JSON.stringify({ ...same, supportSessionId: afterId }) });
      assert.equal(b.body.dataset.companyBlocked, 'true');
      assert.equal(b.frame.inert, true);
      assert.equal(b.overlays().length, 1);
      const calls = b.calls.length;
      assert.equal((await b.window.fetch('/api/state')).status, 409);
      assert.equal(b.calls.length, calls);
      if (beforeId) assert.ok(endButton(b));
    });
  }
});

test('R06 failed session termination keeps the app blocked, shows the error safely and permits retry', async () => {
  const b = browser({ supportSession: support() }); await b.api.initialize();
  b.api.block('De sessie is verlopen.', 'SUPPORT_SESSION_EXPIRED');
  const end = endButton(b), overlay = b.overlays()[0], before = b.calls.length;
  b.setHandler(async () => response({ ok: false, error: '<script>provider unavailable</script>' }, 503));
  await end.click();
  assert.equal(b.calls.length, before + 1);
  assert.equal(b.body.dataset.companyBlocked, 'true');
  assert.equal(b.location.href, origin + '/app/');
  assert.equal(end.disabled, false);
  assert.equal(overlay.querySelector('p').textContent, '<script>provider unavailable</script>', 'errors are assigned as text, never inserted as HTML');
  assert.doesNotMatch(overlay.innerHTML, /<script>provider unavailable<\/script>/);
  assert.equal((await b.window.fetch('/api/state')).status, 409);
  assert.equal(b.calls.length, before + 1);
  b.setHandler(async () => response({ ok: true }));
  await end.click();
  assert.equal(b.calls.length, before + 2);
  assert.equal(b.location.href, '/beheer/?tab=platform');
});

test('R06 a support read-only mutation refusal preserves the readable session', async () => {
  const b = browser({ supportSession: support() }); await b.api.initialize();
  b.setHandler(async () => response({ ok: false, code: 'SUPPORT_READ_ONLY', error: 'Deze sessie heeft alleen leesrechten.' }, 403));
  const denied = await b.window.fetch('/api/state', { method: 'PUT', body: '{}' });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, 'SUPPORT_READ_ONLY');
  assert.notEqual(b.body.dataset.companyBlocked, 'true', 'an ordinary read-only denial must not force a reload loop');
  b.setHandler(async () => response({ ok: true, version: 5 }));
  const reading = await b.window.fetch('/api/state');
  assert.equal(reading.status, 200);
  assert.equal((await reading.json()).version, 5);
});

test('R10 a cloud logo upload replaces the selected logo with pinned company requests and clear suppresses an old inline fallback', async () => {
  const legacy='data:image/png;base64,QUJD',b=browser({selected:company({settings:{logoFileId:'old-logo'}}),cws:{getCompanyLogo:()=>legacy}});
  await b.api.initialize();
  b.setHandler(async(input,options)=>{
    const url=new URL(input,origin);
    if(url.pathname==='/api/files')return response({ok:true,file:{id:'new-logo'}},200,{'X-CWS-Company':'company-a'});
    const settings=JSON.parse(options.body).settings;
    return response({ok:true,company:company({settings})},200,{'X-CWS-Company':'company-a'});
  });
  const file=new File([new Uint8Array([137,80,78,71])],'eigen-logo.png',{type:'image/png'});
  await b.api.saveLogo(file);
  assert.equal(b.api.logoUrl(),'/api/files?id=new-logo&preview=1');
  const writes=b.calls.filter(call=>call.options.method);
  assert.deepEqual(writes.map(call=>[call.url.pathname,call.options.method,call.headers.get('X-CWS-Company')]),[['/api/files','POST','company-a'],['/api/company','PATCH','company-a']]);
  assert.equal(writes[0].options.body,file);
  assert.deepEqual(JSON.parse(writes[1].options.body),{settings:{logoFileId:'new-logo'}});
  await b.api.removeLogo();
  assert.equal(b.api.logoUrl(),'/assets/cws-mark.svg');
  assert.equal(await b.api.resolveLogoDataUrl(),'','a cleared server selection must not resurrect stale legacy bytes');
});

test('R10 a valid 2 MB protected logo embeds completely; failed or foreign fetches never become a printable blank logo', async () => {
  const b=browser({selected:company({settings:{logoFileId:'large'}})});await b.api.initialize();
  const bytes=new Uint8Array(2*1024*1024);bytes.set([137,80,78,71]);
  b.setHandler(async()=>new Response(bytes,{headers:{'Content-Type':'image/png','X-CWS-Company':'company-a'}}));
  const embedded=await b.api.resolveLogoDataUrl();
  assert.equal(embedded,'data:image/png;base64,'+Buffer.from(bytes).toString('base64'));
  assert.equal(b.calls.at(-1).headers.get('X-CWS-Company'),'company-a');
  assert.equal(b.calls.at(-1).options.credentials,'same-origin');
  await assert.rejects(b.api.resolveLogoDataUrl('company-b'),/bedrijfskeuze is gewijzigd/);
  const denied=browser({selected:company({settings:{logoFileId:'unavailable'}})});await denied.api.initialize();
  denied.setHandler(async()=>response({error:'Onbereikbaar'},503,{'X-CWS-Company':'company-a'}));
  await assert.rejects(denied.api.resolveLogoDataUrl(),/bedrijfslogo kon niet worden geladen/);
  denied.setHandler(async()=>new Response(bytes,{headers:{'Content-Type':'image/png','X-CWS-Company':'company-b'}}));
  await assert.rejects(denied.api.resolveLogoDataUrl());assert.equal(denied.overlays().length,1);
});

test('R10 failed logo selection preserves the prior canonical logo and invalid uploads do not write', async () => {
  const b=browser({selected:company({settings:{logoFileId:'old-logo'}})});await b.api.initialize();
  await assert.rejects(b.api.saveLogo(new File(['<svg/>'],'unsafe.svg',{type:'image/svg+xml'})),/PNG, JPG of WebP/);
  assert.equal(b.calls.length,1);
  b.setHandler(async input=>new URL(input,origin).pathname==='/api/files'?response({file:{id:'new-logo'}}):response({error:'Bedrijfsgegevens intussen gewijzigd.',code:'COMPANY_SETTINGS_CHANGED'},409));
  await assert.rejects(b.api.saveLogo(new File(['PNG'],'logo.png',{type:'image/png'})),/intussen gewijzigd/);
  assert.equal(b.api.logoUrl(),'/api/files?id=old-logo&preview=1');
});

test('R10 explicitly clearing an internal logo removes it from reports while untouched legacy branding stays available', async () => {
  const b=browser({selected:company({id:'internal',settings:{logoFileId:''}}),cws:{getCompanyLogo:()=> 'data:image/png;base64,QUJD'}});await b.api.initialize();
  assert.equal(b.api.logoUrl(),'/assets/cws-mark.svg');assert.equal(await b.api.resolveLogoDataUrl(),'');assert.equal(b.calls.length,1);
});
