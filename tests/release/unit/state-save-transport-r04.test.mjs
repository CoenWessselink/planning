import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

const source = await readFile(new URL('../../../js/core/store.js', import.meta.url), 'utf8');
const start = source.indexOf('  const prepareStateSaveBody =');
const end = source.indexOf('  const fetchWithTimeout =', start);
assert.ok(start > 0 && end > start);
function prepare(overrides = {}) {
  const context = vm.createContext({Blob, Response, CompressionStream, ...overrides});
  return vm.runInContext(`${source.slice(start, end)}; prepareStateSaveBody`, context);
}

test('ordinary state stays the exact identity body without using a compressor', async () => {
  let calls = 0;
  const encode = prepare({CompressionStream:class {constructor(){calls++;throw new Error('unused');}}});
  const body = '{"notes":"kleine planning"}';
  const result = await encode(body, 699999);
  assert.equal(result.body, body);
  assert.equal(result.compressed, false);
  assert.equal(calls, 0);
});

test('large Unicode state gzips losslessly at the transport threshold', async () => {
  const body = JSON.stringify({notes:'Méér staal – 中文 🏗️ '.repeat(40000), version:17});
  const bytes = Buffer.byteLength(body);
  assert.ok(bytes >= 700000);
  const result = await prepare()(body, bytes);
  assert.equal(result.compressed, true);
  assert.ok(result.body.byteLength < bytes / 10);
  assert.equal(gunzipSync(Buffer.from(result.body)).toString('utf8'), body);
});

test('unsupported and failed compression retain the exact raw payload', async () => {
  const body = 'x'.repeat(700000);
  for (const overrides of [
    {CompressionStream:undefined}, {Blob:undefined}, {Response:undefined},
    {CompressionStream:class {constructor(){throw new Error('unsupported');}}},
    {Blob:class {stream(){throw new Error('broken stream');}}},
  ]) {
    const result = await prepare(overrides)(body, body.length);
    assert.equal(result.body, body);
    assert.equal(result.compressed, false);
  }
});

test('a larger compressed result is discarded and save keeps the same CAS and deadline', async () => {
  const body = 'x'.repeat(700000);
  const fakeBlob = class {stream(){return {pipeThrough(){return 'stream';}};}};
  const fakeResponse = class {async arrayBuffer(){return new ArrayBuffer(700001);}};
  const result = await prepare({Blob:fakeBlob, Response:fakeResponse, CompressionStream:class {}})(body, body.length);
  assert.equal(result.body, body);
  assert.equal(result.compressed, false);
  const save = source.slice(source.indexOf('    async save(snapshot, options={})'), source.indexOf('    async reset(){'));
  assert.match(save, /const transport = await prepareStateSaveBody\(stateJson, projectedBytes\)/);
  assert.match(save, /if\(transport\.compressed\) headers\["Content-Encoding"\] = "gzip"/);
  assert.match(save, /body:transport\.body/);
  assert.match(save, /"X-CWS-Base-Version":String\(saveBaseVersion\)/);
  assert.match(save, /SAVE_FETCH_TIMEOUT_MS, "D1 state-save"/);
  assert.match(source, /const SAVE_FETCH_TIMEOUT_MS = 15000;/);
});

function pausedSave() {
  let resume;
  const pending = new Promise(resolve => {resume = resolve;});
  const requests = [];
  const context = vm.createContext({
    storageStatus:{mode:'api', stateSource:'remote-d1', companyId:'one'},
    currentUser:{email:'planner@example.invalid'}, remoteVersion:17,
    CWSL:{t:value=>value}, TextEncoder, V82_REMOTE_WARN_BYTES:4500000,
    isScopedProjectUser:()=>false, hasScopedProjectWrite:()=>false,
    isScopedDepartmentUser:()=>false, isLocalTestMode:()=>false,
    createRemoteSaveSnapshot:value=>value, protectAgainstCatastrophicOverwrite:()=>{},
    prepareStateSaveBody:()=>pending, API_STATE:'/api/state', SAVE_FETCH_TIMEOUT_MS:15000,
    fetchWithTimeout:async (url, options, timeout)=>{
      requests.push({url, options, timeout});
      return new Response(JSON.stringify({ok:true, version:18, bytes:9}));
    },
    deepClone:value=>structuredClone(value), remoteBaseSnapshot:null,
    remoteSnapshotBytes:()=>9,
  });
  const method = source.slice(source.indexOf('    async save(snapshot, options={})'), source.indexOf('    async reset(){'));
  const save = vm.runInContext(`({${method}}).save`, context);
  return {context, requests, save, resume};
}

test('company, identity, access and local-mode switches during encoding send no request', async () => {
  const mutations = [
    context=>{context.storageStatus.companyId='two';},
    context=>{context.currentUser.email='other@example.invalid';},
    context=>{context.storageStatus.projectAccessChanged=true;},
    context=>{context.isLocalTestMode=()=>true;},
  ];
  for (const change of mutations) {
    const {context, requests, save, resume} = pausedSave();
    const result = save({projects:[]});
    change(context);
    resume({body:new ArrayBuffer(9), compressed:true});
    await assert.rejects(result, error=>error.cwsGuard==='state-save-context-changed');
    assert.equal(requests.length, 0);
  }
});

test('encoding keeps one captured CAS version in URL, headers and destructive confirmation', async () => {
  const {context, requests, save, resume} = pausedSave();
  const result = save({projects:[]}, {reason:'import:reviewed'});
  context.remoteVersion=99;
  const body = new ArrayBuffer(9);
  resume({body, compressed:true});
  await result;
  assert.equal(requests.length, 1);
  const request = requests[0];
  assert.equal(request.url, '/api/state?baseVersion=17&payload=raw-state');
  assert.equal(request.options.headers['X-CWS-Base-Version'], '17');
  assert.equal(request.options.headers['X-CWS-Destructive-Confirm'], '17');
  assert.equal(request.options.headers['Content-Encoding'], 'gzip');
  assert.equal(request.options.body, body);
  assert.equal(request.timeout, 15000);
});
