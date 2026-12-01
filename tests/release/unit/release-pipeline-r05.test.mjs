import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ROOT, ENVIRONMENTS, WRANGLER_VERSION, PUBLIC_ROUTES, assertSnapshot, loadVerification,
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

test('public routing cannot broaden beyond the four required endpoints', async t => {
  const root = await temporary(t); await mkdir(path.join(root, 'dist'));
  const filename = path.join(root, 'dist/_routes.json');
  await writeFile(filename, JSON.stringify({ version: 1, include: PUBLIC_ROUTES, exclude: [] }));
  await validatePublicRoutes(root);
  for (const routes of [
    { version: 1, include: ['/*'], exclude: [] },
    { version: 1, include: [...PUBLIC_ROUTES, '/api/platform'], exclude: [] },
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
  const first = await packageSnapshot(root);
  assertSnapshot(await packageSnapshot(root), first, 'fixture');
  await writeFile(path.join(root, 'dist/index.html'), '<h1>Changed</h1>');
  assert.throws(() => assertSnapshot({ ...first, fingerprint: '0'.repeat(64) }, first, 'fixture'), /gewijzigd/);
  assert.notEqual((await packageSnapshot(root)).fingerprint, first.fingerprint);
  await writeFile(path.join(root, '.dev.vars'), 'SECRET=fixture');
  await assert.rejects(packageSnapshot(root), /Onverwacht releasebestand/);
});
