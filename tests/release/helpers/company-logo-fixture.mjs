import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

// The company API merges settings: it cannot restore an absent logoFileId.
// Absence enables legacy branding, whereas an explicit empty string removes it.
// Restore only this field in the isolated local E2E database, never through a
// production endpoint or by resetting another company's settings.
export async function withLocalCompanyLogo(baseURL,companyId,run){
  const url=new URL(baseURL);
  const workerPort=process.env.QA_PORT;
  const isolated=workerPort && /^\d{4,5}$/.test(workerPort) && url.port===workerPort;
  const localPort=process.env.PLAYWRIGHT_LOCAL_PORT || '8788';
  const local=/^\d{4,5}$/.test(localPort) && url.port===localPort && Number(localPort)>=1024;
  assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&(local||isolated),'Logo fixture requires the local E2E server');
  assert.ok(typeof companyId==='string'&&companyId,'Logo fixture requires an explicit company ID');
  // Match the Playwright server's per-port database without touching another test run.
  const profile=isolated ? 'qa-'+workerPort : localPort==='8788' ? 'e2e' : 'e2e-'+localPort;
  const filename=fileURLToPath(new URL('../../../.local-d1/'+profile+'.sqlite',import.meta.url));
  assert.ok(existsSync(filename),'Local E2E database must already exist');
  const db=new DatabaseSync(filename,{timeout:5000});
  const read=()=>{
    const row=db.prepare('SELECT settings_json FROM cws_companies WHERE id=?').get(companyId);
    assert.ok(row,`Local E2E company ${companyId} must already exist`);
    return{json:row.settings_json,settings:JSON.parse(row.settings_json)};
  };
  try{
    const before=read().settings;
    try{return await run();}
    finally{
      const current=read();
      if(Object.hasOwn(before,'logoFileId'))current.settings.logoFileId=before.logoFileId;
      else delete current.settings.logoFileId;
      const restored=db.prepare('UPDATE cws_companies SET settings_json=? WHERE id=? AND settings_json=?').run(JSON.stringify(current.settings),companyId,current.json);
      assert.equal(Number(restored.changes),1,'Company settings changed during logo fixture cleanup');
    }
  }finally{db.close();}
}
