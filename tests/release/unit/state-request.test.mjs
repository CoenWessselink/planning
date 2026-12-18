import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {MAX_STATE_BYTES} from '../../../functions/api/_shared.js';
import {readJsonBody} from '../../../functions/api/_validation.js';
import {readStateRequestText,MAX_COMPRESSED_STATE_BYTES} from '../../../functions/api/_state_request.js';
const make=(body,headers={},path='/api/state',method='PUT')=>new Request('http://127.0.0.1'+path,{method,body,headers});
const rejects=(request,code,rawMode=true)=>assert.rejects(readStateRequestText(request,{rawMode}),error=>error.code===code);
test('state transport decodes exactly one gzip layer and retains the identity parser',async()=>{
 const text=JSON.stringify({schemaVersion:12,company:{name:'Montage €'},padding:'x'.repeat(800000)});
 assert.equal(await readStateRequestText(make(gzipSync(text),{'Content-Encoding':'gzip'}),{rawMode:true}),text);
 assert.equal(await readStateRequestText(make(text),{rawMode:true}),text);
 assert.equal(await readStateRequestText(make('{"state":{}}',{'Content-Encoding':'identity'})),'{"state":{}}');
 for(const encoding of ['gzip,gzip','gzip, br','br','deflate'])await rejects(make(gzipSync(text),{'Content-Encoding':encoding}),'STATE_ENCODING_UNSUPPORTED');
 await rejects(make(gzipSync(text),{'Content-Encoding':'gzip'}),'STATE_ENCODING_UNSUPPORTED',false);
 await rejects(make(gzipSync(text),{'Content-Encoding':'gzip'},'/api/platform'),'STATE_ENCODING_UNSUPPORTED');
 await rejects(make(gzipSync(text),{'Content-Encoding':'gzip'},'/api/state','POST'),'STATE_ENCODING_UNSUPPORTED');
 await assert.rejects(readJsonBody(make(gzipSync('{"id":1}'),{'Content-Encoding':'gzip'})),error=>error.code==='JSON_INVALID');
});
test('corrupt, truncated, nested and invalid UTF-8 compressed states fail closed',async()=>{
 const valid=gzipSync('{"schemaVersion":12}');
 for(const body of [Buffer.from('not gzip'),valid.subarray(0,valid.length-4),gzipSync(gzipSync('{"schemaVersion":12}')),gzipSync(Buffer.from([0xff,0xfe]))])await rejects(make(body,{'Content-Encoding':'gzip'}),'STATE_GZIP_INVALID');
});
test('compressed and decompressed byte limits apply before JSON assembly, even without a truthful Content-Length',async()=>{
 await rejects(make(gzipSync('{}'),{'Content-Encoding':'gzip','Content-Length':String(MAX_COMPRESSED_STATE_BYTES+1)}),'PAYLOAD_TOO_LARGE');
 const oversized=new Uint8Array(MAX_COMPRESSED_STATE_BYTES+1);oversized.set(gzipSync('{}'));await rejects(make(oversized,{'Content-Encoding':'gzip','Content-Length':'1'}),'PAYLOAD_TOO_LARGE');
 const bomb=gzipSync(' '.repeat(MAX_STATE_BYTES+1));assert.ok(bomb.byteLength<10000);await rejects(make(bomb,{'Content-Encoding':'gzip'}),'PAYLOAD_TOO_LARGE');
 const exact=' '.repeat(MAX_STATE_BYTES);assert.equal((await readStateRequestText(make(gzipSync(exact),{'Content-Encoding':'gzip'}),{rawMode:true})).length,MAX_STATE_BYTES);
});
