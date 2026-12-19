import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {DEFAULT_STATE_JSON,MAX_STATE_BYTES} from '../../../functions/api/_shared.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest,jsonBody} from '../helpers/context.mjs';
const origin='http://127.0.0.1';
async function fixture(t){const db=createMigratedDb();t.after(()=>db.close());await identity(makeContext(db,makeRequest(origin+'/api/identity')));return db;}
async function send(db,body,{baseVersion=1,email='admin@example.test',encoding='gzip',raw=true,headerMode=true,badOrigin=false}={}){
 const headers={'Origin':badOrigin?'https://other.example.test':origin,'X-CWS-Local-User-Email':email,'Content-Type':'application/json','X-CWS-Base-Version':String(baseVersion),...(encoding?{'Content-Encoding':encoding}:{}),...(raw&&headerMode?{'X-CWS-State-Payload':'raw-state'}:{})};
 return putState(makeContext(db,new Request(origin+'/api/state'+(raw&&!headerMode?'?payload=raw-state':''),{method:'PUT',headers,body})));
}
const read=db=>getState(makeContext(db,makeRequest(origin+'/api/state?payload=raw-state'))).then(jsonBody);
test('raw-state gzip saves and reloads through both legacy raw adapters with the same CAS and identity fallback',async t=>{
 const db=await fixture(t),state=JSON.parse(DEFAULT_STATE_JSON);state.company={name:'Gzip raw state',testPadding:'x'.repeat(800000)};
 let response=await send(db,gzipSync(JSON.stringify(state)));assert.equal(response.status,200,await response.clone().text());assert.equal((await jsonBody(response)).version,2);assert.equal((await read(db)).company.testPadding.length,800000);
 state.company.name='Query adapter';response=await send(db,gzipSync(JSON.stringify(state)),{baseVersion:2,headerMode:false});assert.equal(response.status,200,await response.clone().text());assert.equal((await read(db)).company.name,'Query adapter');
 const before=await read(db);state.company.name='Stale';response=await send(db,gzipSync(JSON.stringify(state)),{baseVersion:1});assert.equal(response.status,409);assert.equal((await jsonBody(response)).code,'STATE_VERSION_CONFLICT');assert.deepEqual(await read(db),before);
 state.company.name='Identity raw';response=await send(db,JSON.stringify(state),{baseVersion:3,encoding:null});assert.equal(response.status,200,await response.clone().text());assert.equal((await read(db)).company.name,'Identity raw');
});
test('gzip does not widen parsers, origin, viewer, module or payload authorization',async t=>{
 const db=await fixture(t),before=await read(db),encoded=gzipSync(JSON.stringify(before));
 for(const [body,options,expected,code]of [[encoded,{raw:false},415,'STATE_ENCODING_UNSUPPORTED'],[encoded,{encoding:'gzip,gzip'},415,'STATE_ENCODING_UNSUPPORTED'],[Buffer.from('broken'),{},400,'STATE_GZIP_INVALID'],[gzipSync(' '.repeat(MAX_STATE_BYTES+1)),{},413,'PAYLOAD_TOO_LARGE'],[encoded,{badOrigin:true},403,'ORIGIN_FORBIDDEN']]){const response=await send(db,body,options);assert.equal(response.status,expected,await response.clone().text());if(code==='ORIGIN_FORBIDDEN')assert.equal(response.status,403);else assert.equal((await jsonBody(response)).code,code);assert.deepEqual(await read(db),before);}
 await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES('internal','gzip-viewer@example.test','Viewer','viewer',1,'company')").run();
 const denied=await send(db,Buffer.from('broken'),{email:'gzip-viewer@example.test'});assert.equal(denied.status,403,await denied.clone().text());assert.equal((await jsonBody(denied)).code,'STATE_WRITE_FORBIDDEN');assert.deepEqual(await read(db),before);
 await db.prepare("UPDATE cws_companies SET module_ids_json='[\"gantt\"]' WHERE id='internal'").run();const forbidden=structuredClone(before);forbidden.settings.calendar={workweek:{1:false}};const limited=await send(db,gzipSync(JSON.stringify(forbidden)));assert.equal(limited.status,403,await limited.clone().text());assert.equal((await jsonBody(limited)).code,'MODULE_WRITE_FORBIDDEN');
});
test('A24 large reads negotiate a smaller private stream with the exact legacy body, version and checksum',async t=>{
 const db=await fixture(t),state=JSON.parse(DEFAULT_STATE_JSON);
 state.company={name:'Hal Å · Italië',testPadding:'werk met uren '.repeat(45000)};
 assert.equal((await send(db,gzipSync(JSON.stringify(state)))).status,200);
 const query=headers=>getState(makeContext(db,makeRequest(origin+'/api/state?payload=raw-state',{headers})));
 const legacy=await query({}),packed=await query({'X-CWS-State-Stream':'gzip'});
 assert.equal(packed.status,200);assert.equal(packed.headers.get('X-CWS-State-Stream'),'gzip');
 assert.equal(legacy.headers.get('X-CWS-State-Stream'),null);
 for(const key of ['X-CWS-Version','X-CWS-Checksum','X-CWS-Access-Scope'])assert.equal(packed.headers.get(key),legacy.headers.get(key));
 assert.match(packed.headers.get('Cache-Control'),/no-store/);
 const plain=await legacy.text(),data=await packed.arrayBuffer();
 assert.ok(data.byteLength<plain.length);
 assert.equal(await new Response(new Response(data).body.pipeThrough(new DecompressionStream('gzip'))).text(),plain);
});
