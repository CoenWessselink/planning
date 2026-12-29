import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { onRequest } from '../../../functions/assets/website/product-demo.mp4.js';
import { onRequest as middleware } from '../../../functions/_middleware.js';

const video = await readFile(new URL('../../../assets/website/product-demo.mp4', import.meta.url));
const videoPath = '/assets/website/product-demo.mp4';
const etag = '"actual-fixture-video"';
const modified = 'Tue, 01 Dec 2026 10:00:00 GMT';
function fixture({ method = 'GET', headers = {}, pathname = videoPath, asset = video,
  status = 200, responseHeaders = {} } = {}) {
  const request = new Request('https://cws-planning.pages.dev' + pathname, { method, headers });
  const calls = [];
  const context = {
    request,
    async next(input) {
      assert.ok(input instanceof Request);
      calls.push(input);
      return new Response(method === 'HEAD' || status === 304 ? null : asset, { status, headers: {
        'Content-Type': 'video/mp4', 'Content-Length': String(asset.byteLength),
        ETag: etag, 'Last-Modified': modified, Date: 'Tue, 01 Dec 2026 10:02:00 GMT',
        'Cache-Control': 'public, max-age=604800, immutable', ...responseHeaders
      } });
    }
  };
  return { context, calls };
}
const bytes = async response => Buffer.from(await response.arrayBuffer());

test('real video prefix is served as 206 with exact bytes through the actual security middleware', async () => {
  assert.ok(video.byteLength > 1_000_000, 'Use the actual product video, not a text stand-in.');
  const { context, calls } = fixture({ headers: { Range: 'bytes=0-1023', 'Accept-Encoding': 'gzip, br' } });
  const response = await middleware({ ...context, next: () => onRequest(context) });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('Content-Range'), `bytes 0-1023/${video.byteLength}`);
  assert.equal(response.headers.get('Content-Length'), '1024');
  assert.equal(response.headers.get('Accept-Ranges'), 'bytes');
  assert.equal(response.headers.get('Content-Type'), 'video/mp4');
  assert.equal(response.headers.get('ETag'), etag);
  assert.equal(response.headers.get('Cache-Control'), 'public, max-age=604800, immutable');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.deepEqual(await bytes(response), video.subarray(0, 1024));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, context.request.url);
  assert.equal(calls[0].headers.get('Range'), null);
  assert.equal(calls[0].headers.get('Accept-Encoding'), 'identity');
  assert.equal(context.request.headers.get('Range'), 'bytes=0-1023');
});

test('seeking supports suffix, open-ended, last-byte and oversized end/suffix ranges without overflow', async () => {
  const total = video.byteLength;
  for (const [range, start, end] of [
    ['bytes=-1024', total - 1024, total - 1],
    [`bytes=${total - 512}-`, total - 512, total - 1],
    [`bytes=${total - 1}-${total - 1}`, total - 1, total - 1],
    ['bytes=128-999999999999999999999999999999', 128, total - 1],
    ['bytes=-999999999999999999999999999999', 0, total - 1],
  ]) {
    const response = await onRequest(fixture({ headers: { Range: range } }).context);
    assert.equal(response.status, 206, range);
    assert.equal(response.headers.get('Content-Range'), `bytes ${start}-${end}/${total}`, range);
    assert.equal(response.headers.get('Content-Length'), String(end - start + 1), range);
    assert.deepEqual(await bytes(response), video.subarray(start, end + 1), range);
  }
});

test('unsatisfiable ranges return 416 with actual total size and no video bytes', async () => {
  for (const range of [`bytes=${video.byteLength}-`, 'bytes=999999999999999999999999999999-', 'bytes=-0']) {
    const response = await onRequest(fixture({ headers: { Range: range } }).context);
    assert.equal(response.status, 416, range);
    assert.equal(response.headers.get('Content-Range'), `bytes */${video.byteLength}`, range);
    assert.equal(response.headers.get('Content-Length'), '0');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal((await bytes(response)).byteLength, 0);
  }
});

test('malformed, unsupported and multipart ranges fall back to the full 200 representation', async () => {
  for (const range of ['items=0-9', 'bytes=10-2', 'bytes=-', 'bytes=abc-def',
    'bytes=0-1,4-5', 'bytes=1.5-2', 'bytes=' + '9'.repeat(300) + '-']) {
    const response = await onRequest(fixture({ headers: { Range: range } }).context);
    assert.equal(response.status, 200, range);
    assert.equal(response.headers.get('Content-Range'), null);
    assert.equal(response.headers.get('Content-Length'), String(video.byteLength));
    assert.deepEqual(await bytes(response), video);
  }
});

test('ordinary GET and HEAD preserve full file metadata and HEAD ignores Range without a body', async () => {
  const normal = await onRequest(fixture({ pathname: videoPath + '?v=release' }).context);
  assert.equal(normal.status, 200);
  assert.equal(normal.headers.get('Accept-Ranges'), 'bytes');
  assert.deepEqual(await bytes(normal), video);
  for (const range of [undefined, 'bytes=0-1023', `bytes=${video.byteLength}-`]) {
    const { context, calls } = fixture({ method: 'HEAD', headers: range ? { Range: range } : {} });
    const head = await onRequest(context);
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('Content-Length'), String(video.byteLength));
    assert.equal(head.headers.get('Accept-Ranges'), 'bytes');
    assert.equal(head.headers.get('Content-Range'), null);
    assert.equal(head.body, null);
    assert.equal(calls[0].method, 'HEAD');
    assert.equal(calls[0].headers.get('Range'), null);
  }
});

test('If-Range needs a matching strong ETag or matching strong date; mismatch sends the complete file', async () => {
  for (const [validator, expected] of [[etag, 206], [modified, 206], ['"previous-video"', 200],
    ['W/' + etag, 200], ['Tue, 01 Dec 2026 09:59:00 GMT', 200], ['invalid', 200]]) {
    const { context, calls } = fixture({ headers: { Range: 'bytes=0-1', 'If-Range': validator } });
    const response = await onRequest(context);
    assert.equal(response.status, expected, validator);
    assert.deepEqual(await bytes(response), expected === 206 ? video.subarray(0, 2) : video);
    assert.equal(calls[0].headers.get('If-Range'), null);
  }
  const weakDate = await onRequest(fixture({ headers: { Range: 'bytes=0-1', 'If-Range': modified },
    responseHeaders: { Date: modified } }).context);
  assert.equal(weakDate.status, 200);
  assert.deepEqual(await bytes(weakDate), video);
  const weakSourceTag = await onRequest(fixture({ headers: { Range: 'bytes=0-1', 'If-Range': etag },
    responseHeaders: { ETag: 'W/' + etag } }).context);
  assert.equal(weakSourceTag.status, 200);
  assert.deepEqual(await bytes(weakSourceTag), video);
});

test('static preconditions and missing assets take precedence over Range', async () => {
  const { context, calls } = fixture({ status: 304, headers: { Range: 'bytes=0-1', 'If-None-Match': etag } });
  const cached = await onRequest(context);
  assert.equal(cached.status, 304);
  assert.equal(cached.body, null);
  assert.equal(cached.headers.get('Content-Range'), null);
  assert.equal(calls[0].headers.get('If-None-Match'), etag);
  for (const status of [200, 404, 503]) {
    const response = await onRequest(fixture({ status, asset: Buffer.from('not a video'),
      headers: { Range: 'bytes=0-1' }, responseHeaders: { 'Content-Type': 'text/html' } }).context);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Content-Range'), null);
    assert.equal(await response.text(), 'not a video');
  }
});

test('range length is based on actual bytes and a full-message digest is not applied to a slice', async () => {
  const response = await onRequest(fixture({ headers: { Range: 'bytes=-16' },
    responseHeaders: { 'Content-Length': '1', 'Content-Digest': 'sha-256=:full-file-only:', 'Content-MD5': 'full-file-only' } }).context);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('Content-Range'), `bytes ${video.byteLength - 16}-${video.byteLength - 1}/${video.byteLength}`);
  assert.equal(response.headers.get('Content-Length'), '16');
  assert.equal(response.headers.get('Content-Digest'), null);
  assert.equal(response.headers.get('Content-MD5'), null);
  assert.deepEqual(await bytes(response), video.subarray(-16));
});

test('the handler cannot read a different path and rejects methods other than GET/HEAD before asset lookup', async () => {
  for (const pathname of ['/assets/website/other.mp4', videoPath + '/', '/api/state']) {
    const { context, calls } = fixture({ pathname, headers: { Range: 'bytes=0-1' } });
    assert.equal((await onRequest(context)).status, 404);
    assert.equal(calls.length, 0);
  }
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    const { context, calls } = fixture({ method });
    const response = await onRequest(context);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('Allow'), 'GET, HEAD');
    assert.equal(calls.length, 0);
  }
});

test('the public sharing film supports a byte-range start and seeking without a session', async () => {
  const {onRequest: sharing} = await import('../../../functions/assets/website/planning-delen.mp4.js');
  const pathname = '/assets/website/planning-delen.mp4';
  const asset = await readFile(new URL('../../../assets/website/planning-delen.mp4', import.meta.url));
  for (const start of [0, Math.floor(asset.length/2), asset.length-128]) {
    const {context} = fixture({pathname,asset,headers:{Range:'bytes='+start+'-'+(start+127)}});
    const result = await middleware({...context, next:()=>sharing(context)});
    assert.equal(result.status,206);
    assert.equal(result.headers.get('Content-Range'),'bytes '+start+'-'+(start+127)+'/'+asset.length);
    assert.deepEqual(await bytes(result),asset.subarray(start,start+128));
  }
});
