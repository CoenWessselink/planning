import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256Hex} from '../../../functions/api/_state_storage.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestGet as getState,onRequestPut as putState} from '../../../functions/api/state.js';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {planboardProfileFixture} from '../performance/planboard-fixture.mjs';
const origin='http://127.0.0.1';
const readHeader={'X-CWS-Board-Read':'1'};
test('H14 authorised range is lossless, stale history falls back, viewers keep their normal read',async t=>{
 const db=createMigratedDb();t.after(()=>db.close());
 await identity(makeContext(db,makeRequest(origin+'/api/identity')));
 const read=(headers={})=>getState(makeContext(db,makeRequest(origin+'/api/state?payload=raw-state',{headers,email:headers['X-CWS-Local-User-Email']})));
 const state=planboardProfileFixture(100,2000);
 for(let i=1;i<2000;i+=2)state.planningAssignments[i].date='2027-01-18';
 const saved=await putState(makeContext(db,makeRequest(origin+'/api/state',{method:'PUT',headers:{Origin:origin},body:{state,baseVersion:1}})));
 assert.equal(saved.status,200,(await saved.clone().text()).slice(0,200));
 const legacy=await read(),full=await legacy.json(),outside=full.planningAssignments.filter(r=>r.date==='2027-01-18');
 assert.equal(outside.length,1000);
 const digest=await sha256Hex(JSON.stringify(outside));
 const headers={...readHeader,'X-CWS-Board-Range':'2026-12-07/2026-12-13','X-CWS-Board-Remainder':digest};
 const range=await read(headers);
 assert.equal(legacy.headers.get('X-CWS-Board-Encoding'),null);
 assert.equal(range.headers.get('X-CWS-Board-Encoding'),'range-v1');
 for(const k of ['X-CWS-Version','X-CWS-Checksum','X-CWS-Access-Scope'])assert.equal(range.headers.get(k),legacy.headers.get(k));
 const {rest,included,count}=await range.json();
 assert.equal(count,2000);assert.equal(included.length,1000);
 const rows=new Map(included);let index=0;
 assert.deepEqual({...rest,planningAssignments:Array.from({length:count},(_,i)=>rows.has(i)?rows.get(i):outside[index++])},full);
 for(const h of [readHeader,{...headers,'X-CWS-Board-Remainder':'a'.repeat(64)},{...headers,'X-CWS-Board-Range':'2026-02-31/2026-12-13'}]){
   const fresh=await read(h);assert.equal(fresh.headers.get('X-CWS-Board-Encoding'),'columns-v1');
   const packet=await fresh.json();
   assert.deepEqual({...packet.rest,planningAssignments:Array.from({length:packet.count},(_,i)=>Object.fromEntries(packet.keys.map((k,c)=>[k,packet.columns[c][i]])))},full);
 }
 await db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active,access_scope) VALUES('internal','board-viewer@example.test','Viewer','viewer',1,'company')").run();
 const viewer=await read({...headers,'X-CWS-Local-User-Email':'board-viewer@example.test'});
 assert.equal(viewer.headers.get('X-CWS-Board-Encoding'),null);assert.deepEqual(await viewer.json(),full);
});
