import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { requireProductionChecks } from '../../../scripts/deploy-release.mjs';

const commit = 'a'.repeat(40);
function fixture(change = () => {}) {
  const run = {id: 42, event: 'push', head_branch: 'main', head_sha: commit,
    path: '.github/workflows/cws-release-gate.yml', repository: { full_name: 'CoenWessselink/planning' },
    status: 'completed', conclusion: 'success'};
  const names = ['source','integration','website','extended', ...Array.from({length:8},(_,i)=>'app-'+(i+1))];
  const jobs = [...names, 'gate'].map(part=>({
    head_sha:commit, run_id:42, status:'completed', conclusion:'success',
    name:part==='gate'?'CWS vrijgave':'Controle / '+part,
    steps:[{name:part==='gate'?'Blokkeer bij fouten, annulering of ontbrekende resultaten':'Test de samengevoegde versie',conclusion:'success'}]
  }));
  const main = {object:{sha:commit}};
  change({run,jobs,main});
  return async (url,opt) => {
    assert.equal(opt.redirect,'error');
    assert.equal(opt.headers.Authorization,undefined);
    assert.ok(url.startsWith('https://api.github.com/repos/CoenWessselink/planning/'));
    if (url.endsWith('/git/ref/heads/main')) return Response.json(main);
    if (url.includes('/actions/workflows/cws-release-gate.yml/runs?branch=main&event=push&head_sha='+commit)) return Response.json({workflow_runs:[run]});
    if (url.endsWith('/actions/runs/42/jobs?filter=latest&per_page=100')) return Response.json({jobs});
    throw Error('Onverwacht verzoek');
  };
}
test('alle vereiste controles en de vrijgave horen bij dezelfde hoofdversie',async()=>{
  const result = await requireProductionChecks(commit,fixture());
  assert.equal(result.jobs,13);
  assert.equal(result.runId,42);
});
for (const [label,change] of Object.entries({
  'nieuwe hoofdversie':({main})=>main.object.sha='b'.repeat(40),
  'verkeerde workflow':({run})=>run.path='andere.yml',
  'test op andere tak':({run})=>run.head_branch='test',
  'oude commit':({run})=>run.head_sha='b'.repeat(40),
  'loopt nog':({run})=>run.status='in_progress',
  'afgekeurde versie':({run})=>run.conclusion='failure',
  'ontbrekende vrijgave':({jobs})=>jobs.pop(),
  'ontbrekende browsergroep':({jobs})=>jobs.splice(5,1),
  'overgeslagen controle':({jobs})=>jobs[0].conclusion='skipped',
  'geannuleerde controle':({jobs})=>jobs[0].conclusion='cancelled',
  'overgeslagen teststap':({jobs})=>jobs[1].steps[0].conclusion='skipped',
  'oude job':({jobs})=>jobs[3].run_id=2,
  'dubbele job':({jobs})=>jobs.push(jobs[0])
})) test('publicatie geblokkeerd bij '+label,async()=>{
  await assert.rejects(requireProductionChecks(commit,fixture(change)));
});
test('geen toegang of geen testbewijs blokkeert publicatie',async()=>{
  await assert.rejects(requireProductionChecks(commit,async()=>new Response('',{status:403})),/403/);
  await assert.rejects(requireProductionChecks(commit,async()=>{throw Error('offline')}),/offline/);
  await assert.rejects(requireProductionChecks(commit.slice(0,7),fixture()),/Volledige/);
});
test('zowel Pages als de mailworker toetsen de actuele vrijgave vóór publicatie',async()=>{
  for (const file of ['deploy-release.mjs','deploy-mail-relay.mjs']) {
    const code = await readFile(new URL('../../../scripts/'+file,import.meta.url),'utf8');
    assert.match(code, /await requireProductionChecks\(manifest.commit\)[\s\S]+?await runWrangler\(\['(?:pages', ')?deploy'/);
  }
});
