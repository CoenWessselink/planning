import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { copyFile, cp, mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { ROOT, ENVIRONMENTS, WRANGLER_VERSION, PUBLIC_ROUTES, PRIVATE_SHARED_MODULES, copyPrivateSharedModules, assertSnapshot, loadVerification,
  packageSnapshot, parseArguments, parseReleaseToml, resolveCommit, retainBrowserFailures, sourceSnapshot, validateConfig, validatePublicRoutes, validateDemoRoutes } from '../../../scripts/build-release.mjs';
import {buildDemo} from '../../../scripts/build-demo.mjs';
import { validateRelease } from '../../../scripts/deploy-release.mjs';

const commit = '0123456789abcdef0123456789abcdef01234567';
const digest = value => createHash('sha256').update(value).digest('hex');
async function temporary(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cws-release-guard-test-'));
  t.after(() => rm(root, { recursive: true, force: true })); return root;
}

test('only private browser failures survive disposable server cleanup, never databases, links or packages', async t => {
  const release = await temporary(t), work = path.join(release,'.work');
  const suite = path.join(work,'playwright-artifacts','e2e-55430'), folder = path.join(suite,'case');
  await mkdir(folder, { recursive:true });
  const allowed = ['error-context.md','test-failed-1.png','trace.zip'];
  for (const name of [...allowed,'.env','server.sqlite','test.js']) await writeFile(path.join(folder,name), name);
  for (const name of ['.wrangler','.local-d1','node_modules']) {
    await mkdir(path.join(suite,name));
    await writeFile(path.join(suite,name,'trace.zip'), 'unrelated');
  }
  await symlink(path.join(suite,'.local-d1'),path.join(suite,'linked'), 'junction');
  const fingerprint = digest('source');
  const first = await retainBrowserFailures(work,release,commit,fingerprint,'test failure');
  const second = await retainBrowserFailures(work,release,commit,fingerprint,'another attempt');
  assert.notEqual(first,second);
  await rm(work,{recursive:true});
  const metadata = JSON.parse(await readFile(path.join(first,'failure.json'),'utf8'));
  assert.equal(metadata.commit,commit);
  assert.equal(metadata.fingerprint,fingerprint);
  assert.equal(metadata.reason,'test failure');
  assert.deepEqual(metadata.files,allowed.map(name=>'e2e-55430/case/'+name));
  for (const name of allowed) assert.equal(await readFile(path.join(first,'e2e-55430','case',name),'utf8'),name);
  assert.ok((await readdir(release)).every(name=>name.startsWith('failed-browser-')));
  await assert.rejects(packageSnapshot(first,'app'), /Onverwacht releasebestand/);
});

test('release CLI requires one explicit environment and refuses bypass/config/unknown options', () => {
  assert.throws(() => parseArguments([]), /environment/);
  for (const args of [['--environment=staging'], ['--environment=preview', '--force'],
    ['--environment=preview', '--skip-tests'], ['--environment=production', '--config=other.toml'],
    ['--environment=preview', '--environment=production'], ['--environment=preview', '--commit=main']]) {
    assert.throws(() => parseArguments(args, { build: true }));
  }
  assert.deepEqual(parseArguments(['--environment=preview', '--commit=' + commit]), { environment: 'preview', commit });
  assert.throws(() => parseArguments(['--environment=preview', '--verification=x.json']));
  assert.equal(WRANGLER_VERSION, '4.120.0');
  assert.equal(ENVIRONMENTS.preview.branch, 'r05-staging');
  assert.notEqual(ENVIRONMENTS.preview.databaseId, ENVIRONMENTS.production.databaseId);
  assert.notEqual(ENVIRONMENTS.preview.accessAudience, ENVIRONMENTS.production.accessAudience);
});

test('both actual Wrangler configurations pin distinct projects, Access and both D1 environments', async () => {
  const app = await readFile(path.join(ROOT, 'wrangler.toml'), 'utf8');
  const website = await readFile(path.join(ROOT, 'wrangler.website.toml'), 'utf8');
  validateConfig(app, 'app'); validateConfig(website, 'website');
  assert.throws(() => validateConfig(app, 'website'));
  for (const changed of [
    app.replaceAll(ENVIRONMENTS.preview.databaseId, ENVIRONMENTS.production.databaseId),
    app.replace('https://upgrade-910-integration-r01.cws-materiaal.pages.dev','https://www.cws-material.nl'),
    app.replace('https://www.cws-material.nl','https://upgrade-910-integration-r01.cws-materiaal.pages.dev'),
    app.replaceAll(ENVIRONMENTS.preview.accessAudience, ENVIRONMENTS.production.accessAudience),
    app.replaceAll(ENVIRONMENTS.production.accessAudience, ENVIRONMENTS.preview.accessAudience),
    app.replace('CWS_ACCESS_AUTO_DISCOVERY = "false"', 'CWS_ACCESS_AUTO_DISCOVERY = "true"'),
    app.replace('name = "planning"', 'name = "other-project"'),
    app.replace('pages_build_output_dir = "dist"', 'pages_build_output_dir = "."'),
    app.replace('[vars]', '[vars]\nCWS_BILLING_LIVE_ENABLED = "true"'),
  ]) assert.throws(() => validateConfig(changed, 'app'));
});

test('release vars cannot introduce or replace the separately managed live billing permission', async () => {
  for (const [target, filename] of [['app', 'wrangler.toml'], ['website', 'wrangler.website.toml']]) {
    const text = await readFile(path.join(ROOT, filename), 'utf8');
    validateConfig(text, target);
    const parsed = parseReleaseToml(text);
    for (const section of ['vars', 'env.production.vars', 'env.preview.vars']) {
      assert.equal(Object.hasOwn(parsed.sections[section], 'CWS_BILLING_LIVE_ENABLED'), false);
      for (const value of ['true', 'false']) {
        assert.throws(() => validateConfig(text.replace(`[${section}]`, `[${section}]\nCWS_BILLING_LIVE_ENABLED = "${value}"`), target), target + ' ' + section);
      }
    }
  }
  const demo = await readFile(path.join(ROOT, 'wrangler.demo.toml'), 'utf8');
  for (const section of ['vars', 'env.production.vars', 'env.preview.vars']) {
    assert.equal(Object.hasOwn(parseReleaseToml(demo).sections[section], 'CWS_BILLING_LIVE_ENABLED'), false);
    assert.throws(() => validateConfig(demo.replace(`[${section}]`, `[${section}]\nCWS_BILLING_LIVE_ENABLED = "true"`), 'demo'));
  }
});

test('source archives require an explicit full commit and missing verification never permits release', async t => {
  const root = await temporary(t);
  assert.throws(() => resolveCommit(root), /commit/);
  assert.throws(() => resolveCommit(root, 'HEAD'), /commit/);
  assert.equal(resolveCommit(root, commit).sha, commit);
  await assert.rejects(loadVerification(path.join(root, 'absent.json'), commit, { fingerprint: 'a'.repeat(64) }), /ENOENT/);
  await assert.rejects(validateRelease({ environment: 'preview', commit }, root), /ENOENT/);
});

test('verification evidence is tied to exact source, commit and immutable log bytes', async t => {
  const root = await temporary(t), filename = path.join(root, 'fixture.json');
  const log = 'Unit-test fixture only; not a release verification result.\n';
  const source = { fingerprint: 'a'.repeat(64) };
  const fixture = { schemaVersion: 1, command: 'npm run verify', status: 'passed', exitCode: 0,
    commit, sourceFingerprint: source.fingerprint, startedAt: '2026-12-01T10:00:00Z', finishedAt: '2026-12-01T10:01:00Z',
    logFile: 'fixture.log', logSha256: digest(log) };
  await writeFile(path.join(root, 'fixture.log'), log); await writeFile(filename, JSON.stringify(fixture));
  assert.equal((await loadVerification(filename, commit, source)).report.commit, commit);
  await assert.rejects(loadVerification(filename, 'f'.repeat(40), source), /commit/);
  await assert.rejects(loadVerification(filename, commit, { fingerprint: 'b'.repeat(64) }), /bron/);
  await writeFile(path.join(root, 'fixture.log'), log + 'changed');
  await assert.rejects(loadVerification(filename, commit, source), /gewijzigd/);
  await writeFile(path.join(root, 'fixture.log'), log);
  await writeFile(filename, JSON.stringify({ ...fixture, exitCode: 1 }));
  await assert.rejects(loadVerification(filename, commit, source), /niet geslaagd/);
});

test('release source inventory includes the recovery Worker and its exact deployment configurations', async () => {
  const snapshot = await sourceSnapshot();
  for (const filename of ['worker.mjs', 'wrangler.toml', 'wrangler.route.toml', 'README.md']) {
    const relative = 'recovery/access-origin-20261204/' + filename;
    assert.equal(snapshot.files[relative], digest(await readFile(path.join(ROOT, relative))), relative + ' must reach the isolated verification copy');
  }
});

test('release verification collects standalone website cases on their own server and retains the app trial cases', async () => {
  const cli=createRequire(import.meta.url).resolve('@playwright/test/cli');
  const inventory=config=>{
    const result=spawnSync(process.execPath,[cli,'test',...(config?['--config='+config]:[]),'--list','--reporter=json'],{cwd:ROOT,encoding:'utf8',maxBuffer:32*1024*1024});
    assert.equal(result.status,0,result.stderr||result.stdout);
    const report=JSON.parse(result.stdout);assert.deepEqual(report.errors,[]);
    const files=new Set();
    const walk=suites=>{for(const suite of suites||[]){if(suite.specs?.length)files.add(path.basename(suite.file));walk(suite.suites);}};
    walk(report.suites);return files;
  };
  const websiteCases=['website-customer-proof.spec.mjs','website-example-project.spec.mjs'];
  const app=inventory();
  assert.ok(app.has('guided-trial.spec.mjs'),'The actual trial/company browser journey remains in the app suite');
  for(const name of websiteCases)assert.ok(!app.has(name),name+' needs the public website server');
  assert.deepEqual([...inventory('playwright.website-examples.config.mjs')].sort(),websiteCases);
  const pkg=JSON.parse(await readFile(path.join(ROOT,'package.json'),'utf8'));
  assert.ok(pkg.scripts.verify.split(' && ').includes('npm run test:e2e'));
  assert.ok(pkg.scripts.verify.split(' && ').includes('npm run test:e2e:website'));
  assert.equal(pkg.scripts['test:e2e:website'],'playwright test --config=playwright.website-examples.config.mjs');
  const snapshot=await sourceSnapshot(),config='playwright.website-examples.config.mjs';
  assert.equal(snapshot.files[config],digest(await readFile(path.join(ROOT,config))),'The dedicated server configuration must reach the isolated release copy');
});

test('release source retains current acceptance documents, inbound gzip and every R04 migration privately', async () => {
  const snapshot=await sourceSnapshot();
  const names=[
    'docs/CWS_OWNER_HANDBOOK_R01.md','docs/GENERAL_1_20_ACCEPTANCE_R04.md','docs/GENERAL_21_37_ACCEPTANCE_R04.md',
    'docs/SMART_IMPORT_38_ACCEPTANCE_R04.md','docs/PLANBOARD_R10_TRACEABILITY.md','docs/PLANBOARD_BOOKING_CONTRACT_R10.md',
    'docs/PLATFORM_MAIL_TRIAL_R04.md','docs/media/planning-release-captures.json','docs/operations/activity-notifications-r04.md',
    'docs/operations/planning-progress-summary.md','docs/operations/planboard-performance.md','functions/api/_state_request.js',
    'migrations/0040_support_session_scope.sql','migrations/0041_platform_operations.sql','migrations/0042_activity_notifications.sql',
    'migrations/0043_workboard_publications.sql','migrations/0044_planning_command_idempotency.sql','migrations/0045_board_participants.sql',
    'migrations/0046_provider_observations.sql','migrations/0047_mail_board_invitation_index.sql','migrations/9110_demo_activations.sql',
  ];
  for(const name of names)assert.equal(snapshot.files[name],digest(await readFile(path.join(ROOT,name))),name);
  assert.doesNotMatch(await readFile(path.join(ROOT,'scripts/build-static.mjs'),'utf8'),/allowlist\s*=\s*\[[^\]]*['"]docs['"]/);
});

test('public routing requires seven exact APIs, the exact video path and bounded marketing document groups', async t => {
  const root = await temporary(t); await mkdir(path.join(root, 'dist'));
  const filename = path.join(root, 'dist/_routes.json');
  assert.deepEqual(PUBLIC_ROUTES.filter(route => route.startsWith('/assets/')), ['/assets/website/product-demo.mp4','/assets/website/planning-delen.mp4']);
  assert.ok(PUBLIC_ROUTES.includes('/de/*') && PUBLIC_ROUTES.includes('/en/*'));
  assert.ok(PUBLIC_ROUTES.includes('/functies/*') && PUBLIC_ROUTES.includes('/voor-wie/*'));
  assert.ok(!PUBLIC_ROUTES.includes('/*') && !PUBLIC_ROUTES.includes('/api/*'));
  assert.ok(PUBLIC_ROUTES.length <= 100, 'Cloudflare Pages routes stay within the documented 100-rule limit');
  assert.equal(PUBLIC_ROUTES.filter(route => route.startsWith('/api/')).length, 7);
  assert.ok(PUBLIC_ROUTES.includes('/api/demo/request'));
  assert.ok(PUBLIC_ROUTES.includes('/api/auth-methods'));
  assert.ok(PUBLIC_ROUTES.includes('/api/billing/draft') && !PUBLIC_ROUTES.includes('/api/billing/draft-details'));
  await writeFile(filename, JSON.stringify({ version: 1, include: PUBLIC_ROUTES, exclude: [] }));
  await validatePublicRoutes(root);
  for (const routes of [
    { version: 1, include: ['/*'], exclude: [] },
    { version: 1, include: [...PUBLIC_ROUTES, '/api/platform'], exclude: [] },
    { version: 1, include: [...PUBLIC_ROUTES, '/api/*'], exclude: [] },
    { version: 1, include: [...PUBLIC_ROUTES, '/beheer/*'], exclude: [] },
    { version: 1, include: PUBLIC_ROUTES.filter(route => route !== '/assets/website/product-demo.mp4'), exclude: [] },
    { version: 1, include: PUBLIC_ROUTES.map(route => route === '/assets/website/product-demo.mp4' ? '/assets/website/*' : route), exclude: [] },
    { version: 1, include: PUBLIC_ROUTES, exclude: ['/api/billing/webhook'] },
    { version: 2, include: PUBLIC_ROUTES, exclude: [] },
  ]) {
    await writeFile(filename, JSON.stringify(routes)); await assert.rejects(validatePublicRoutes(root));
  }
});

test('demo configuration pins only its isolated access database and cannot acquire production or payment bindings', async () => {
  const demo = await readFile(path.join(ROOT, 'wrangler.demo.toml'), 'utf8');
  validateConfig(demo, 'demo');
  assert.notEqual(ENVIRONMENTS.production.demoDatabaseId, ENVIRONMENTS.production.databaseId);
  assert.notEqual(ENVIRONMENTS.production.demoDatabaseId, ENVIRONMENTS.preview.demoDatabaseId);
  for (const changed of [
    demo.replaceAll(ENVIRONMENTS.production.demoDatabaseId, ENVIRONMENTS.production.databaseId),
    demo.replace('binding = "DEMO_DB"', 'binding = "DB"'),
    demo.replace('[vars]', '[vars]\nCWS_BILLING_LIVE_ENABLED = "true"'),
    demo.replaceAll(ENVIRONMENTS.preview.publicOrigin, ENVIRONMENTS.production.publicOrigin),
  ]) assert.throws(() => validateConfig(changed, 'demo'));
});

test('demo gateway cannot be bypassed by static routing exclusions or production Functions in its package', async t => {
  const root = await temporary(t); await mkdir(path.join(root, 'dist'));
  await cp(path.join(ROOT, 'demo/functions'), path.join(root, 'functions'), {recursive: true});
  await copyFile(path.join(ROOT, 'wrangler.demo.toml'), path.join(root, 'wrangler.toml'));
  const file = path.join(root, 'dist/_routes.json');
  await writeFile(file, JSON.stringify({version: 1, include: ['/*'], exclude: []}));
  await validateDemoRoutes(root); await packageSnapshot(root, 'demo');
  for (const routes of [{version: 1, include: ['/api/*'], exclude: []}, {version: 1, include: ['/*'], exclude: ['/assets/*']}]) {
    await writeFile(file, JSON.stringify(routes)); await assert.rejects(validateDemoRoutes(root));
  }
  await copyFile(path.join(ROOT, 'functions/api/state.js'), path.join(root, 'functions/api/state.js'));
  await assert.rejects(packageSnapshot(root, 'demo'), /uitsluitend/);
});

test('demo build protects every app page, excludes public legal documents and leaves the production entry unchanged', async t => {
  const directory = await temporary(t), output = path.join(directory, 'dist');
  const original = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const result = await buildDemo({root: ROOT, output, publicOrigin: 'https://public.example.test'});
  assert.ok(result.htmlCount >= 21);
  assert.equal(await readFile(path.join(ROOT, 'index.html'), 'utf8'), original);
  assert.ok(!original.includes('/js/demo/runtime.js'));
  for (const file of ['app/index.html', 'index.html', 'layers/laag3_projecten.html']) {
    const html = await readFile(path.join(output, file), 'utf8');
    const scripts = [...html.matchAll(/<script\b[^>]*>/gi)].map(match => match[0]);
    assert.deepEqual(scripts.slice(0, 5), ['<script src="/js/core/locale.js?v=20261203-branches-languages">', '<script src="/js/demo/locale.js?v=20261213-workflows-r01">', '<script src="/js/demo/config.js?v=20261203-branches-languages">', '<script src="/js/demo/fixtures.js?v=20261203-branches-languages">', '<script src="/js/demo/runtime.js?v=20261213-workflows-r01">']);
  }
  const config = await readFile(path.join(output, 'js/demo/config.js'), 'utf8');
  assert.ok(config.includes('https://public.example.test/aanmelden/'));
  assert.ok(!config.includes('SIGNING_SECRET'));
  await assert.rejects(readFile(path.join(output, 'functions/api/state.js')));
  await assert.rejects(readFile(path.join(output, 'beheer/index.html')));
  assert.ok((await readdir(path.join(ROOT, 'assets/legal'))).some(file => file.endsWith('.html')),'the source contains public contract pages');
  await assert.rejects(readdir(path.join(output, 'assets/legal')), {code: 'ENOENT'}, 'the separate demo must not serve or inject its runtime into public contract documents');
  assert.equal(await readFile(path.join(output, 'assets/cws-mark.svg'), 'utf8'), await readFile(path.join(ROOT, 'assets/website/cws-logo.svg'), 'utf8'));
  const headers = await readFile(path.join(output, '_headers'), 'utf8');
  assert.ok(headers.includes('private, no-store')); assert.ok(!headers.includes('immutable'));
  await validateDemoRoutes(directory);
});

test('package hashes detect edited/new files and no secret file may enter the package root', async t => {
  const root = await temporary(t); await mkdir(path.join(root, 'dist')); await mkdir(path.join(root, 'functions'));
  await writeFile(path.join(root, 'dist/index.html'), '<h1>Fixture</h1>');
  await writeFile(path.join(root, 'functions/test.js'), 'export const marker = true;');
  await writeFile(path.join(root, 'wrangler.toml'), 'name = "fixture"');
  await copyPrivateSharedModules(ROOT, root);
  const first = await packageSnapshot(root);
  assertSnapshot(await packageSnapshot(root), first, 'fixture');
  await writeFile(path.join(root, 'dist/index.html'), '<h1>Changed</h1>');
  assert.throws(() => assertSnapshot({ ...first, fingerprint: '0'.repeat(64) }, first, 'fixture'), /gewijzigd/);
  assert.notEqual((await packageSnapshot(root)).fingerprint, first.fingerprint);
  await writeFile(path.join(root, '.dev.vars'), 'SECRET=fixture');
  await assert.rejects(packageSnapshot(root), /Onverwacht releasebestand/);
});

test('isolated Functions resolve only approved shared models and their private bytes are integrity checked', async t => {
  const directory = await temporary(t), root = path.join(directory, 'package');
  // Node's test loader needs ESM context; this stays outside the release package.
  await writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  await mkdir(path.join(root, 'dist'), { recursive: true });
  await writeFile(path.join(root, 'dist/index.html'), '<h1>Isolated package fixture</h1>');
  await cp(path.join(ROOT, 'functions'), path.join(root, 'functions'), { recursive: true });
  await copyFile(path.join(ROOT, 'wrangler.toml'), path.join(root, 'wrangler.toml'));
  await copyPrivateSharedModules(ROOT, root);
  const originalStatus = globalThis.CWS_ProjectStatusModel, originalLifecycle = globalThis.CWS_ProjectLifecycleModel;
  const originalBoardFields = globalThis.CWSBoardFields;
  t.after(() => {
    if (originalBoardFields === undefined) delete globalThis.CWSBoardFields; else globalThis.CWSBoardFields = originalBoardFields;
    if (originalStatus === undefined) delete globalThis.CWS_ProjectStatusModel; else globalThis.CWS_ProjectStatusModel = originalStatus;
    if (originalLifecycle === undefined) delete globalThis.CWS_ProjectLifecycleModel; else globalThis.CWS_ProjectLifecycleModel = originalLifecycle;
  });
  // This reproduces the formerly missing ../../js/... imports from the isolated package.
  const route = await import(pathToFileURL(path.join(root, 'functions/api/state.js')).href);
  assert.equal(typeof route.onRequestPut, 'function');
  const revisions = await import(pathToFileURL(path.join(root, 'functions/api/planboard-revisions.js')).href);
  assert.equal(typeof revisions.onRequestPost, 'function');
  assert.equal(globalThis.CWSBoardFields.calendarDay('14.12.2026'), '2026-12-14');
  assert.equal(typeof globalThis.CWS_ProjectStatusModel.normalize, 'function');
  assert.equal(typeof globalThis.CWS_ProjectLifecycleModel.isRecoverableRemoval, 'function');
  const snapshot = await packageSnapshot(root);
  assert.deepEqual(Object.keys(snapshot.files).filter(name => name.startsWith('js/')).sort(), [...PRIVATE_SHARED_MODULES].sort());
  assert.equal(Object.keys(snapshot.files).some(name => name.startsWith('dist/js/')), false);
  const model = path.join(root, PRIVATE_SHARED_MODULES[0]);
  await writeFile(model, (await readFile(model, 'utf8')) + '\n// changed fixture\n');
  assert.throws(() => assertSnapshot({ ...snapshot, fingerprint: '0'.repeat(64) }, snapshot, 'fixture'), /gewijzigd/);
  const changed = await packageSnapshot(root);
  assert.notEqual(changed.files[PRIVATE_SHARED_MODULES[0]], snapshot.files[PRIVATE_SHARED_MODULES[0]]);
  assert.throws(() => assertSnapshot(changed, snapshot, 'private shared module'), /gewijzigd/);
  const extra = path.join(root, 'js/core/store.js');
  await writeFile(extra, '// A whole browser app must not enter this private allowlist.');
  await assert.rejects(packageSnapshot(root), /exact de goedgekeurde/);
  await rm(extra);
  await rm(model);
  await assert.rejects(packageSnapshot(root), /exact de goedgekeurde/);
});
