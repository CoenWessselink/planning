import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { ROOT, ENVIRONMENTS, WRANGLER_VERSION, PUBLIC_ROUTES, PRIVATE_SHARED_MODULES, copyPrivateSharedModules, assertSnapshot, loadVerification,
  packageSnapshot, parseArguments, resolveCommit, validateConfig, validatePublicRoutes } from '../../../scripts/build-release.mjs';
import { validateRelease } from '../../../scripts/deploy-release.mjs';

const commit = '0123456789abcdef0123456789abcdef01234567';
const digest = value => createHash('sha256').update(value).digest('hex');
async function temporary(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cws-release-guard-test-'));
  t.after(() => rm(root, { recursive: true, force: true })); return root;
}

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
});

test('both actual Wrangler configurations pin distinct projects, Access and both D1 environments', async () => {
  const app = await readFile(path.join(ROOT, 'wrangler.toml'), 'utf8');
  const website = await readFile(path.join(ROOT, 'wrangler.website.toml'), 'utf8');
  validateConfig(app, 'app'); validateConfig(website, 'website');
  assert.throws(() => validateConfig(app, 'website'));
  for (const changed of [
    app.replaceAll(ENVIRONMENTS.preview.databaseId, ENVIRONMENTS.production.databaseId),
    app.replace('CWS_ACCESS_AUTO_DISCOVERY = "false"', 'CWS_ACCESS_AUTO_DISCOVERY = "true"'),
    app.replace('name = "planning"', 'name = "other-project"'),
    app.replace('pages_build_output_dir = "dist"', 'pages_build_output_dir = "."'),
    app.replace('[vars]', '[vars]\nCWS_BILLING_LIVE_ENABLED = "true"'),
  ]) assert.throws(() => validateConfig(changed, 'app'));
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

test('public routing requires the five APIs and exact video path without opening any asset wildcard', async t => {
  const root = await temporary(t); await mkdir(path.join(root, 'dist'));
  const filename = path.join(root, 'dist/_routes.json');
  assert.deepEqual(PUBLIC_ROUTES.filter(route => !route.startsWith('/api/')), ['/assets/website/product-demo.mp4']);
  assert.equal(PUBLIC_ROUTES.filter(route => route.startsWith('/api/')).length, 5);
  assert.ok(PUBLIC_ROUTES.includes('/api/auth-methods'));
  await writeFile(filename, JSON.stringify({ version: 1, include: PUBLIC_ROUTES, exclude: [] }));
  await validatePublicRoutes(root);
  for (const routes of [
    { version: 1, include: ['/*'], exclude: [] },
    { version: 1, include: [...PUBLIC_ROUTES, '/api/platform'], exclude: [] },
    { version: 1, include: PUBLIC_ROUTES.filter(route => route !== '/assets/website/product-demo.mp4'), exclude: [] },
    { version: 1, include: PUBLIC_ROUTES.map(route => route === '/assets/website/product-demo.mp4' ? '/assets/website/*' : route), exclude: [] },
    { version: 1, include: PUBLIC_ROUTES, exclude: ['/api/billing/webhook'] },
    { version: 2, include: PUBLIC_ROUTES, exclude: [] },
  ]) {
    await writeFile(filename, JSON.stringify(routes)); await assert.rejects(validatePublicRoutes(root));
  }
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

test('isolated Functions resolve only the two packaged shared models and their private bytes are integrity checked', async t => {
  const directory = await temporary(t), root = path.join(directory, 'package');
  // Node's test loader needs ESM context; this stays outside the release package.
  await writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  await mkdir(path.join(root, 'dist'), { recursive: true });
  await writeFile(path.join(root, 'dist/index.html'), '<h1>Isolated package fixture</h1>');
  await cp(path.join(ROOT, 'functions'), path.join(root, 'functions'), { recursive: true });
  await copyFile(path.join(ROOT, 'wrangler.toml'), path.join(root, 'wrangler.toml'));
  await copyPrivateSharedModules(ROOT, root);
  const originalStatus = globalThis.CWS_ProjectStatusModel, originalLifecycle = globalThis.CWS_ProjectLifecycleModel;
  t.after(() => {
    if (originalStatus === undefined) delete globalThis.CWS_ProjectStatusModel; else globalThis.CWS_ProjectStatusModel = originalStatus;
    if (originalLifecycle === undefined) delete globalThis.CWS_ProjectLifecycleModel; else globalThis.CWS_ProjectLifecycleModel = originalLifecycle;
  });
  // This reproduces the formerly missing ../../js/... imports from the isolated package.
  const route = await import(pathToFileURL(path.join(root, 'functions/api/state.js')).href);
  assert.equal(typeof route.onRequestPut, 'function');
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
  await assert.rejects(packageSnapshot(root), /exact de twee/);
  await rm(extra);
  await rm(model);
  await assert.rejects(packageSnapshot(root), /exact de twee/);
});
