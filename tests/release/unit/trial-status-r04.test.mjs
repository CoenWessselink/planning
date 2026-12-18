import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const context=vm.createContext({window:{}});vm.runInContext(await readFile(new URL('../../../js/core/trial_status.js',import.meta.url),'utf8'),context);const M=context.window.CWSTrialStatus,company={trial:{enabled:true,startsAt:'2026-12-01T10:00:00Z',endsAt:'2026-12-15T10:00:00Z'}};
test('trial days round up until the exact end, expiry is explicit and paid access supersedes the trial',()=>{assert.equal(M.model(company,Date.parse('2026-12-14T10:00:01Z')).days,1);assert.equal(M.model(company,Date.parse(company.trial.endsAt)).state,'expired');assert.equal(M.model(company,Date.parse('2026-11-30T10:00:00Z')).state,'scheduled');assert.equal(M.model({...company,accessUntil:'2026-12-20T00:00:00Z'}),null);assert.equal(M.model({...company,trial:{...company.trial,endsAt:'invalid'}}),null);assert.equal(M.model({trial:{enabled:false}}),null);});
