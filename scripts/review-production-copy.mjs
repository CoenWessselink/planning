#!/usr/bin/env node
/* Local, read-only browser review of a NEW copy. Never connects to a production API. */
import { constants, createReadStream } from 'node:fs';
import { copyFile, mkdir, realpath, readdir, readFile, lstat, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { fork } from 'node:child_process';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const SELF = fileURLToPath(import.meta.url);
const IDENTITY = 'coen.wesselink@taschestaalbouw.nl'; // Only the loopback bypass header; never provision this account.
const TABLES = ['app_state', 'app_state_chunks', 'app_state_commits', 'app_revisions', 'app_users', 'app_user_departments', 'cws_memberships', 'cws_companies', 'audit_log'];
const STATE_WRITES = new Set(['/api/state', '/api/gantt-save', '/api/revision-save', '/api/revision-delete', '/api/state-reset', '/api/d1-cleanup', '/api/recovery']);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const fail = code => { throw Object.assign(new Error(code), { reviewCode: code }); };
const quote = value => '"' + String(value).replaceAll('"', '""') + '"';
const digest = value => createHash('sha256').update(value).digest('hex');
async function fileHash(filename) { const hash = createHash('sha256'); for await (const chunk of createReadStream(filename)) hash.update(chunk); return hash.digest('hex'); }
async function bounded(promise, ms, code) { let timer; try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error(code), { reviewCode: code })), ms); })]); } finally { clearTimeout(timer); } }

// IPC makes shutdown graceful on Windows too: the existing server receives its
// normal SIGTERM handler as a JS event, then closes HTTP and SQLite itself.
if (process.argv[2] === '--local-server-child' && process.send) {
  const [source, profile, port] = process.argv.slice(3);
  if (!/^review-production-[\w-]+$/.test(profile || '') || !/^\d+$/.test(port || '')) fail('CHILD_ARGUMENTS_INVALID');
  const serverFile = path.join(source, 'scripts', 'local-pages-server.mjs');
  process.argv = [process.execPath, serverFile, '--host=127.0.0.1', `--port=${port}`, `--profile=${profile}`];
  const stop = () => process.listenerCount('SIGTERM') ? process.emit('SIGTERM') : process.exit(1);
  process.on('message', message => { if (message === 'review-stop') stop(); });
  process.on('disconnect', stop);
  await import(pathToFileURL(serverFile).href);
} else {
  await main();
}

function argumentsForReview() {
  const allowed = new Set(['source', 'backup', 'chrome', 'out', 'port', 'timeout-ms', 'screenshots', 'help']), args = {};
  for (let i = 2; i < process.argv.length; i++) {
    const match = /^--([a-z-]+)(?:=(.*))?$/.exec(process.argv[i]);
    if (!match || !allowed.has(match[1]) || Object.hasOwn(args, match[1])) fail('ARGUMENTS_INVALID');
    const flag = ['help', 'screenshots'].includes(match[1]);
    if (flag && match[2] !== undefined) fail('FLAG_VALUE_NOT_ALLOWED');
    args[match[1]] = flag ? true : match[2] ?? process.argv[++i];
    if (!flag && (typeof args[match[1]] !== 'string' || args[match[1]].startsWith('--'))) fail('ARGUMENT_VALUE_REQUIRED');
  }
  return args;
}

async function filesUnder(root, names) {
  const result = [];
  async function visit(name) {
    const info = await lstat(path.join(root, name));
    if (info.isSymbolicLink()) fail('SOURCE_SYMLINK_REFUSED');
    if (info.isDirectory()) for (const entry of (await readdir(path.join(root, name))).sort()) await visit(path.join(name, entry));
    else if (info.isFile()) result.push(name);
  }
  for (const name of names) await visit(name);
  return result;
}

function snapshot(filename, projection = null, omitActivity = false) {
  const db = new DatabaseSync(filename, { readOnly: true, timeout: 5000 }), result = {};
  try {
    db.exec('BEGIN');
    for (const table of TABLES) {
      const schema = db.prepare(`PRAGMA table_info(${quote(table)})`).all();
      if (!schema.length) { if (projection?.[table]) fail('PROTECTED_TABLE_MISSING'); continue; }
      const columns = projection?.[table]?.columns || schema.map(row => row.name).filter(name => !(omitActivity && table === 'cws_memberships' && name === 'last_seen_at'));
      const order = schema.filter(row => row.pk).sort((a, b) => a.pk - b.pk).map(row => quote(row.name)).join(',') || 'rowid';
      const hash = createHash('sha256').update(JSON.stringify(columns)), statement = db.prepare(`SELECT ${columns.map(quote).join(',')} FROM ${quote(table)} ORDER BY ${order}`);
      if (typeof statement.iterate !== 'function') fail('NODE_SQLITE_ITERATE_REQUIRED');
      let rows = 0;
      for (const row of statement.iterate()) { hash.update('\n' + JSON.stringify(columns.map(column => row[column]), (_, value) => typeof value === 'bigint' ? String(value) : value)); rows++; }
      result[table] = { columns, rows, sha256: hash.digest('hex') };
    }
    db.exec('COMMIT');
    return result;
  } finally { db.close(); }
}
function changed(before, after) { return Object.keys(before).filter(table => before[table].sha256 !== after[table]?.sha256 || before[table].rows !== after[table]?.rows); }

async function prepareCopy(source, filename) {
  const migrations = (await readdir(path.join(source, 'migrations'))).filter(name => /^\d+.*\.sql$/.test(name)).sort();
  const db = new DatabaseSync(filename);
  try {
    if (db.prepare('PRAGMA integrity_check').all().some(row => Object.values(row)[0] !== 'ok')) fail('COPY_INTEGRITY_FAILED');
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name));
    if (!tables.has('d1_migrations') && !tables.has('_cws_migrations')) fail('MIGRATION_HISTORY_MISSING');
    const cloud = tables.has('d1_migrations') ? db.prepare('SELECT name,applied_at FROM d1_migrations').all() : [];
    const local = tables.has('_cws_migrations') ? db.prepare('SELECT name,applied_at FROM _cws_migrations').all() : [];
    const applied = new Set([...cloud, ...local].map(row => row.name));
    if (!applied.size || [...applied].some(name => !migrations.includes(name))) fail('MIGRATION_HISTORY_UNKNOWN');
    let pending = false;
    for (const name of migrations) { if (!applied.has(name)) pending = true; else if (pending) fail('MIGRATION_HISTORY_GAP'); }
    const user = db.prepare('SELECT role,active FROM app_users WHERE lower(email)=lower(?)').get(IDENTITY);
    if (!user || Number(user.active) !== 1 || user.role !== 'admin') fail('EXISTING_LOCAL_REVIEW_ADMIN_REQUIRED');
    if (!db.prepare("SELECT version FROM app_state WHERE tenant_id='internal' AND state_key='main'").get()) fail('INTERNAL_STATE_REQUIRED');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('CREATE TABLE IF NOT EXISTS _cws_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
      const insert = db.prepare('INSERT OR IGNORE INTO _cws_migrations(name,applied_at) VALUES(?,?)');
      for (const row of cloud) insert.run(row.name, row.applied_at || new Date().toISOString());
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    return { retained: [...applied].sort(), pending: migrations.filter(name => !applied.has(name)) };
  } finally { db.close(); }
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function main() {
  let browser, child, childExited, childExit, output, copiedDb, backup, backupHash, interrupted = false, cleanupPromise;
  const report = { schemaVersion: 1, startedAt: new Date().toISOString(), status: 'not_completed', stage: 'arguments', modules: [], console: { errors: 0, warnings: 0 }, network: { mutationAttempts: 0, stateMutationAttempts: 0, externalBlocked: 0, failedRequests: 0 }, server: { outputLines: 0, forcedStop: false }, fingerprints: {} };
  const cleanup = () => cleanupPromise ||= (async () => {
    if (browser) { try { await bounded(browser.close(), 10000, 'BROWSER_CLOSE_TIMEOUT'); } catch { report.browserCloseFailed = true; } }
    if (child && !childExit) {
      try { child.send('review-stop'); } catch { child.kill('SIGTERM'); }
      await Promise.race([childExited, delay(5000)]);
      if (!childExit) { report.server.forcedStop = true; child.kill('SIGKILL'); await Promise.race([childExited, delay(5000)]); }
    }
  })();
  const interrupt = () => {
    interrupted = true;
    if (browser) void browser.close().catch(() => {});
    if (child?.connected) try { child.send('review-stop'); } catch {}
  };
  process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt);
  try {
    const args = argumentsForReview();
    if (args.help) {
      console.log('Gebruik: node scripts/review-production-copy.mjs --source "BRONMAP" --backup "BACKUP.sqlite" --chrome "chrome.exe" [--out "NIEUWE-UITVOERMAP"] [--port 8799] [--timeout-ms 90000] [--screenshots]\nVereist Node met node:sqlite/StatementSync.iterate, geïnstalleerde Playwright-dependencies en een bestaande actuele dist in de bronmap. Bouwt/reset/verwijdert niets. Alleen nieuwe kopie; alle browsermutaties en externe aanvragen worden geblokkeerd. Screenshots blijven uitsluitend lokaal.');
      return;
    }
    if (!args.source || !args.backup || !args.chrome) fail('SOURCE_BACKUP_CHROME_REQUIRED');
    const source = await realpath(path.resolve(args.source)), chrome = await realpath(path.resolve(args.chrome));
    backup = await realpath(path.resolve(args.backup));
    if (!(await lstat(backup)).isFile() || !(await lstat(chrome)).isFile()) fail('BACKUP_OR_CHROME_NOT_A_FILE');
    for (const suffix of ['-wal', '-journal']) if (await lstat(backup + suffix).then(info => info.size > 0, () => false)) fail('LIVE_BACKUP_SIDECAR_REFUSED');
    const timeout = Number(args['timeout-ms'] || 90000), port = args.port ? Number(args.port) : await freePort();
    if (!Number.isInteger(timeout) || timeout < 5000 || timeout > 180000 || !Number.isInteger(port) || port < 1 || port > 65535) fail('TIMEOUT_OR_PORT_INVALID');
    const { chromium } = createRequire(path.join(source, 'package.json'))('playwright');
    report.stage = 'source_verification';
    if (!(await lstat(path.join(source, 'dist')).catch(() => null))?.isDirectory()) fail('EXISTING_DIST_REQUIRED');
    const staticFiles = await filesUnder(source, ['assets', 'css', 'js', 'layers']);
    const code = createHash('sha256');
    for (const name of [...staticFiles, 'index.html', '_headers', 'portal/index.html', ...await filesUnder(source, ['functions', 'migrations']), 'scripts/local-pages-server.mjs']) {
      const relative = name.split(path.sep).join('/');
      const hash = await fileHash(path.join(source, name)); code.update(relative + '\0' + hash + '\n');
      // build-static.mjs intentionally excludes the standalone demo assets from the app.
      // Keep them in the source fingerprint and also verify that they stay out of dist.
      const demoOnly = relative === 'css/demo.css' || relative.startsWith('js/demo/');
      if (demoOnly) {
        if (await lstat(path.join(source, 'dist', name)).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; })) fail('DEMO_ASSET_IN_APP_DIST');
      } else if (staticFiles.includes(name) || name === 'index.html') {
        const built = name === 'index.html' ? path.join('app', 'index.html') : name;
        if (await fileHash(path.join(source, 'dist', built)).catch(() => '') !== hash) fail('DIST_DOES_NOT_MATCH_SOURCE');
      }
    }
    report.sourceSha256 = code.digest('hex');
    const { COMPANY_MODULES } = await import(pathToFileURL(path.join(source, 'functions/api/_module_scope.js')).href);
    if (COMPANY_MODULES.length !== 19 || COMPANY_MODULES.some(id => !/^[a-z][a-z-]*$/.test(id))) fail('EXPECTED_19_MODULES');
    const profile = 'review-production-' + Date.now() + '-' + randomUUID().slice(0, 8), dataDir = path.join(source, '.local-d1');
    await mkdir(dataDir, { recursive: true });
    if ((await lstat(dataDir)).isSymbolicLink()) fail('DATABASE_DIRECTORY_SYMLINK_REFUSED');
    copiedDb = path.join(await realpath(dataDir), profile + '.sqlite');
    if (copiedDb.toLowerCase() === backup.toLowerCase()) fail('ORIGINAL_BACKUP_TARGET_REFUSED');
    output = args.out ? path.resolve(args.out) : path.join(source, 'tmp', 'production-copy-review', profile);
    await mkdir(path.dirname(output), { recursive: true }); await mkdir(output); // An existing output directory is refused.
    report.profile = profile; report.databaseCopy = path.join('.local-d1', profile + '.sqlite');
    report.stage = 'copy'; backupHash = await fileHash(backup);
    await copyFile(backup, copiedDb, constants.COPYFILE_EXCL);
    if (await fileHash(copiedDb) !== backupHash) fail('BACKUP_COPY_HASH_MISMATCH');
    report.backupSha256 = backupHash;
    report.fingerprints.beforeMigration = snapshot(copiedDb);
    report.migrations = await prepareCopy(source, copiedDb);
    if (interrupted) fail('REVIEW_INTERRUPTED');
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (/^(CWS_|MOLLIE_|RESEND_|ACCESS_|CLOUDFLARE_|CF_)/.test(key) || ['POLICY_AUD', 'NODE_OPTIONS'].includes(key)) delete env[key];
    report.stage = 'local_server';
    child = fork(SELF, ['--local-server-child', source, profile, String(port)], { cwd: source, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    childExited = new Promise(resolve => child.once('exit', (code, signal) => { childExit = { code, signal }; resolve(); }));
    let ready = false, pendingOutput = '', spawnError = false;
    child.on('error', () => { spawnError = true; });
    child.stdout.on('data', chunk => { pendingOutput += chunk.toString(); const lines = pendingOutput.split('\n'); pendingOutput = lines.pop().slice(-2000); report.server.outputLines += lines.length; if (lines.some(line => line.startsWith(`CWS_LOCAL_READY http://127.0.0.1:${port} `))) ready = true; });
    child.stderr.on('data', chunk => { report.server.outputLines += chunk.toString().split('\n').length; }); // Never persist raw server/console text.
    await bounded((async () => { while (!ready) { if (spawnError || childExit || interrupted) fail('LOCAL_SERVER_START_FAILED'); await delay(100); } })(), 90000, 'LOCAL_SERVER_START_TIMEOUT');
    report.fingerprints.afterMigrationComparable = snapshot(copiedDb, report.fingerprints.beforeMigration);
    report.migrationChangedTables = changed(report.fingerprints.beforeMigration, report.fingerprints.afterMigrationComparable);
    if (report.migrationChangedTables.length) fail('MIGRATION_CHANGED_PROTECTED_DATA');
    report.fingerprints.beforeBrowser = snapshot(copiedDb);
    report.fingerprints.beforeBrowserBusiness = snapshot(copiedDb, null, true);
    const activeDb = new DatabaseSync(copiedDb, { readOnly: true });
    try { report.activeStateVersion = Number(activeDb.prepare("SELECT version FROM app_state WHERE tenant_id='internal' AND state_key='main'").get().version); }
    finally { activeDb.close(); }
    if (interrupted) fail('REVIEW_INTERRUPTED');
    const origin = `http://127.0.0.1:${port}`;
    report.stage = 'browser';
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--disable-background-networking', '--disable-component-update'] });
    if (interrupted) fail('REVIEW_INTERRUPTED');
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', acceptDownloads: false, extraHTTPHeaders: { 'X-CWS-Local-User-Email': IDENTITY } });
    await context.addCookies([{ name: 'cws_company', value: 'internal', url: origin, httpOnly: true, sameSite: 'Lax' }]);
    let current;
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), method = request.method();
      if (url.origin !== origin) { report.network.externalBlocked++; if (current) current.externalBlocked++; await route.abort('blockedbyclient'); return; }
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        report.network.mutationAttempts++; if (current) current.mutationAttempts++;
        if (STATE_WRITES.has(url.pathname)) { report.network.stateMutationAttempts++; if (current) current.stateMutationAttempts++; }
        await route.fulfill({ status: 403, contentType: 'application/json', body: '{"ok":false,"code":"REVIEW_READ_ONLY","error":"Lokale review: wijzigingen zijn geblokkeerd."}' }); return;
      }
      await route.continue();
    });
    if (typeof context.routeWebSocket === 'function') await context.routeWebSocket('**/*', socket => socket.close());
    for (const id of COMPANY_MODULES) {
      if (interrupted) fail('REVIEW_INTERRUPTED');
      current = { id, status: 'not_loaded', loadMs: null, consoleErrors: 0, consoleWarnings: 0, pageErrors: 0, failedRequests: 0, httpErrors: 0, mutationAttempts: 0, stateMutationAttempts: 0, externalBlocked: 0, errorLocations: [] };
      report.modules.push(current);
      const page = await context.newPage(), module = current, started = performance.now();
      page.setDefaultTimeout(timeout); page.on('dialog', dialog => dialog.dismiss().catch(() => {}));
      page.on('requestfailed', () => { module.failedRequests++; report.network.failedRequests++; });
      page.on('response', response => { if (response.status() >= 400) module.httpErrors++; });
      page.on('pageerror', () => { module.pageErrors++; report.console.errors++; });
      page.on('console', message => {
        if (message.type() === 'warning') { module.consoleWarnings++; report.console.warnings++; }
        if (message.type() !== 'error') return;
        module.consoleErrors++; report.console.errors++;
        const location = message.location(); let pathname = '';
        try { const url = new URL(location.url); if (url.origin === origin && /^\/(?:js|layers)\/[a-zA-Z0-9_./-]+$/.test(url.pathname)) pathname = url.pathname; } catch {}
        if (module.errorLocations.length < 20) module.errorLocations.push({ source: pathname || 'not_recorded', line: location.lineNumber, column: location.columnNumber });
      });
      try {
        await bounded((async () => {
          await page.goto(`${origin}/app/?app=${id}`, { waitUntil: 'domcontentloaded', timeout });
          await page.waitForFunction(() => document.body.dataset.cwsReady === 'true' || document.body.dataset.cwsBootError === 'true', null, { timeout });
          if (await page.evaluate(() => document.body.dataset.cwsBootError === 'true')) fail('APP_BOOT_ERROR');
          await page.waitForFunction(id => { const frame = document.getElementById('appFrame'); return frame?.dataset.loadedApp === id && frame.contentDocument?.readyState === 'complete' && frame.contentDocument.body?.childElementCount > 0; }, id, { timeout });
          await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
          module.loadMs = Math.round(performance.now() - started);
          await page.waitForTimeout(1000); // Observe deferred rendering and automatic save attempts without clicking controls.
          module.loaded = await page.evaluate(() => ({ remoteVersion: window.CWS?.getRemoteVersion?.(), projectCount: window.CWS?.getStateMetrics?.()?.projectCount, stateSource: window.CWS?.storageStatus?.stateSource === 'remote-d1' ? 'remote-d1' : 'other' }));
          if (module.loaded.stateSource !== 'remote-d1') fail('STATE_NOT_LOADED_FROM_COPY');
          if (module.loaded.remoteVersion !== report.activeStateVersion) fail('ACTIVE_STATE_VERSION_MISMATCH');
          if (args.screenshots) { module.screenshot = `${String(report.modules.length).padStart(2, '0')}-${id}.png`; await page.screenshot({ path: path.join(output, module.screenshot), fullPage: false, timeout }); }
          module.status = module.pageErrors || module.consoleErrors || module.httpErrors || module.failedRequests || module.externalBlocked || module.stateMutationAttempts ? 'review_needed' : 'loaded';
        })(), timeout, 'MODULE_LOAD_TIMEOUT');
      } catch (error) { module.status = 'failed'; module.failure = error.reviewCode || 'BROWSER_OPERATION_FAILED'; }
      finally { await bounded(page.close(), 10000, 'PAGE_CLOSE_TIMEOUT'); }
      console.log(`${id}: ${module.status}; ${module.loadMs ?? '-'} ms; errors=${module.pageErrors + module.consoleErrors}; state-write-attempts=${module.stateMutationAttempts}`);
    }
    report.status = report.modules.every(module => module.status === 'loaded') && !report.network.mutationAttempts ? 'review_checks_passed' : 'review_needed';
  } catch (error) { report.status = 'failed'; report.failure = error.reviewCode || 'LOCAL_OPERATION_FAILED'; }
  finally {
    await cleanup();
    if (copiedDb && report.fingerprints.beforeBrowser) {
      try {
        report.fingerprints.afterBrowser = snapshot(copiedDb);
        report.fingerprints.afterBrowserBusiness = snapshot(copiedDb, report.fingerprints.beforeBrowserBusiness);
        report.exactChangedTables = changed(report.fingerprints.beforeBrowser, report.fingerprints.afterBrowser);
        report.businessChangedTables = changed(report.fingerprints.beforeBrowserBusiness, report.fingerprints.afterBrowserBusiness);
        report.activityTimestampOnly = report.exactChangedTables.length === 1 && report.exactChangedTables[0] === 'cws_memberships' && !report.businessChangedTables.length;
        if (report.businessChangedTables.length) { report.status = 'failed'; report.failure = 'BROWSER_CHANGED_PROTECTED_DATA'; }
      } catch { report.status = 'failed'; report.failure = 'FINAL_FINGERPRINT_FAILED'; }
    }
    if (backupHash) {
      report.originalBackupUnchanged = await fileHash(backup).then(hash => hash === backupHash, () => false);
      if (!report.originalBackupUnchanged) { report.status = 'failed'; report.failure = 'ORIGINAL_BACKUP_CHANGED'; }
    }
    if (interrupted || report.server.forcedStop || report.browserCloseFailed) report.status = 'failed';
    report.finishedAt = new Date().toISOString(); report.server.exit = childExit || null;
    report.limitations = ['Read-only load review, not editing/payment/Cloudflare/R2 verification.', 'GET identity can update last_seen_at; exact and business fingerprints are reported separately.', 'All non-GET/HEAD/OPTIONS browser requests were blocked, including audit writes.', 'Console contents, URLs with queries, customer names and planning records are not logged.', 'Screenshots, when requested, contain real copied data and remain local.'];
    if (output) { try { await writeFile(path.join(output, 'review.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); } catch { report.status = 'failed'; report.failure = 'REPORT_WRITE_FAILED'; } }
    process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', interrupt);
    if (report.profile) console.log(`Review ${report.profile}: ${report.status}. Rapport: review.json in de gekozen uitvoermap.`);
    else if (report.failure) console.error(`Lokale review gestopt: ${report.failure}. Gebruik --help voor vereisten.`);
    if (report.status !== 'review_checks_passed' && report.stage !== 'arguments') process.exitCode = interrupted ? 130 : 1;
    else if (report.failure) process.exitCode = 1;
  }
}
