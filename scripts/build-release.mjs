import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { copyFile, cp, lstat, mkdir, mkdtemp, open, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { finished } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC_API_ROUTES, PUBLIC_WEBSITE_ROUTES } from '../functions/_website-routing.js';

export const ROOT = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
export const WRANGLER_VERSION = '4.120.0';
export const COMPATIBILITY_DATE = '2026-08-12';
export const TARGETS = Object.freeze({
  app: { project: 'planning', config: 'wrangler.toml' },
  website: { project: 'cws-planning', config: 'wrangler.website.toml' },
  demo: { project: 'cws-planning-demo', config: 'wrangler.demo.toml' },
});
export const ENVIRONMENTS = Object.freeze({
  production: { branch: 'main', databaseName: 'cws-planning-intern', databaseId: '731abdc6-5a69-44e8-a35e-12b543367a98',
    accessAudience: 'c6b45e3bed2ca483b0b56e179b577022a60714466528545d2de8f7c2d49fcba7',
    appOrigin: 'https://planning-cop.pages.dev', publicOrigin: 'https://www.cws-planning.com',
    demoOrigin: 'https://cws-planning-demo.pages.dev', demoDatabaseName: 'cws-planning-demo-access', demoDatabaseId: 'd469cbc7-4643-4933-9d7a-0a2dfde577e4' },
  preview: { branch: 'r05-staging', databaseName: 'cws-planning-staging', databaseId: '9767a572-3d06-4d1e-aea1-c0291166f025',
    accessAudience: 'ccbd49b3c205d513542db9f56dded714640ba7252dd120ff60fe42614e645f39',
    appOrigin: 'https://r05-staging.planning-cop.pages.dev', publicOrigin: 'https://r05-staging.cws-planning.pages.dev',
    demoOrigin: 'https://r05-staging.cws-planning-demo.pages.dev', demoDatabaseName: 'cws-planning-demo-access-staging', demoDatabaseId: 'a602165e-3dda-4230-9158-9d13897df0fc' },
});
export { PUBLIC_API_ROUTES };
export const PUBLIC_ROUTES = PUBLIC_WEBSITE_ROUTES;
// Functions import these browser/server models by their original relative path.
// They must exist beside functions, outside the publicly served dist directory.
export const PRIVATE_SHARED_MODULES = Object.freeze([
  "js/core/project-split-model.js",
  'js/core/project_status_model.js',
  'js/core/project_lifecycle_model.js',
  'js/core/capacity-r02-model.js',
  'js/core/gantt-hierarchy.js',
  'js/core/gantt-r02-engine.js',
  'js/core/gantt-edit-r17.js',
  'js/core/activity-details-model.js',
  'js/core/dayplanning_model.js',
  'js/core/planning-calendar-model.js',
  'js/core/planboard-team-model.js',
  'js/core/planboard-staffing-model.js',
  'js/core/planboard-work-model.js',
  'js/core/planboard-fields.js',
]);
export const PRIVATE_DEMO_MODULES = Object.freeze(['demo/functions/_demo_core.js']);
// Keep the current handover/acceptance/provenance documents in the frozen
// private source copy. The public builders retain their separate allowlists.
export const RELEASE_DOCUMENTS = Object.freeze([
  'docs/CWS_OWNER_HANDBOOK_R01.md', 'docs/GENERAL_1_20_ACCEPTANCE_R04.md',
  'docs/GENERAL_21_37_ACCEPTANCE_R04.md', 'docs/SMART_IMPORT_38_ACCEPTANCE_R04.md',
  'docs/PLANBOARD_R10_TRACEABILITY.md', 'docs/PLANBOARD_BOOKING_CONTRACT_R10.md',
  'docs/PLATFORM_MAIL_TRIAL_R04.md', 'docs/media/planning-release-captures.json',
  'docs/operations/activity-notifications-r04.md', 'docs/operations/planning-progress-summary.md',
  'docs/operations/planboard-performance.md',
]);
const INPUTS = [...RELEASE_DOCUMENTS, 'index.html', '_headers', 'assets', 'css', 'js', 'layers', 'functions', 'workers', 'migrations', 'portal', 'website', 'demo', 'recovery',
  'scripts', 'tests', 'package.json', 'package-lock.json', 'playwright.config.js', 'playwright.website-examples.config.mjs', 'wrangler.toml', 'wrangler.website.toml', 'wrangler.demo.toml', '.env.example'];
const sha = value => createHash('sha256').update(value).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
const fail = message => { throw new Error(message); };
const shaPattern = /^[a-f0-9]{40}$/;
let npmCli;

export function parseArguments(argv, { build = false } = {}) {
  const values = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--help') { values.help = true; continue; }
    const match = /^--(environment|commit|verification)(?:=(.*))?$/.exec(argv[i]);
    if (!match || (match[1] === 'verification' && !build)) fail(`Onbekend argument: ${argv[i]}`);
    if (Object.hasOwn(values, match[1])) fail(`Argument dubbel opgegeven: --${match[1]}`);
    const value = match[2] ?? argv[++i];
    if (!value || value.startsWith('--')) fail(`Waarde ontbreekt voor --${match[1]}`);
    values[match[1]] = value;
  }
  if (values.help) return values;
  if (!Object.hasOwn(ENVIRONMENTS, values.environment || '')) fail('--environment=preview of --environment=production is verplicht.');
  if (values.commit && !shaPattern.test(values.commit)) fail('--commit moet de volledige lowercase Git-SHA van 40 tekens zijn.');
  return values;
}

export function resolveCommit(root, supplied) {
  if (!existsSync(path.join(root, '.git'))) {
    if (!supplied || !shaPattern.test(supplied)) fail('Bronpakket zonder Git: --commit=<volledige SHA> is verplicht.');
    return { sha: supplied, provenance: 'explicit-source-package' };
  }
  const git = args => {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    if (r.error || r.status !== 0) fail(`Git-controle mislukt: ${r.error?.message || r.stderr || args[0]}`);
    return r.stdout.trim();
  };
  const commit = git(['rev-parse', 'HEAD']);
  if (!shaPattern.test(commit)) fail('Ongeldige Git-commit.');
  if (supplied && supplied !== commit) fail('--commit wijkt af van de huidige Git HEAD.');
  if (git(['status', '--porcelain=v1', '--untracked-files=all'])) fail('Release vereist een schone Git-werkboom. Commit de geteste bronwijzigingen eerst.');
  return { sha: commit, provenance: 'clean-git-head' };
}

async function filesUnder(root, relative, skip = () => false) {
  if (skip(relative)) return [];
  const item = await lstat(path.join(root, relative));
  if (item.isSymbolicLink()) fail(`Symlink is niet toegestaan in release-input: ${relative}`);
  if (item.isFile()) return [relative.split(path.sep).join('/')];
  if (!item.isDirectory()) fail(`Onbekend bestandstype: ${relative}`);
  const files = [];
  for (const entry of (await readdir(path.join(root, relative))).sort()) files.push(...await filesUnder(root, path.join(relative, entry), skip));
  return files;
}

async function snapshotFiles(root, filenames) {
  const files = {};
  for (const name of filenames.sort()) files[name] = sha(await readFile(path.join(root, name)));
  return { algorithm: 'sha256', fingerprint: sha(JSON.stringify(Object.entries(files))), files };
}

export async function sourceSnapshot(root = ROOT) {
  const paths = [];
  for (const item of INPUTS) paths.push(...await filesUnder(root, item, name => name.split(path.sep).join('/') === 'website/public'));
  return snapshotFiles(root, paths);
}

export async function packageSnapshot(root, target = 'app') {
  if (!Object.hasOwn(TARGETS, target)) fail('Onbekend releasepakket.');
  const allowed = new Set(target === 'demo' ? ['dist', 'functions', 'wrangler.toml'] : ['dist', 'functions', 'wrangler.toml', 'js', 'demo']);
  for (const entry of await readdir(root)) if (!allowed.has(entry) && entry !== '.wrangler') fail(`Onverwacht releasebestand: ${root}/${entry}`);
  if (target !== 'demo') {
    const shared = await filesUnder(root, 'js');
    if (JSON.stringify(shared.sort()) !== JSON.stringify([...PRIVATE_SHARED_MODULES].sort())) fail('De private js-map moet exact de goedgekeurde gedeelde modellen bevatten.');
    const demo = await filesUnder(root, 'demo');
    if (JSON.stringify(demo.sort()) !== JSON.stringify([...PRIVATE_DEMO_MODULES].sort())) fail('De private demo-map moet exact de goedgekeurde grantmodule bevatten.');
  } else {
    const functions = await filesUnder(root, 'functions');
    const expected = ['functions/_demo_core.js', 'functions/_gateway.js', 'functions/_middleware.js', 'functions/api/demo/exchange.js', 'functions/api/demo/session.js', 'functions/api/demo/sector.js'];
    if (JSON.stringify(functions.sort()) !== JSON.stringify(expected.sort())) fail('De demo mag uitsluitend de afzonderlijke toegangsgateway bevatten.');
  }
  const files = [];
  for (const entry of [...allowed]) files.push(...await filesUnder(root, entry));
  return snapshotFiles(root, files);
}

export async function copyPrivateSharedModules(sourceRoot, packageRoot) {
  for (const name of [...PRIVATE_SHARED_MODULES, ...PRIVATE_DEMO_MODULES]) {
    const destination = path.join(packageRoot, name);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(sourceRoot, name), destination);
  }
}

export function assertSnapshot(actual, expected, label) {
  if (!expected || expected.algorithm !== 'sha256' || actual.fingerprint !== expected.fingerprint ||
      JSON.stringify(actual.files) !== JSON.stringify(expected.files)) fail(`${label} is gewijzigd of ontbreekt. Bouw en verifieer dezelfde bron opnieuw.`);
}

// Only the small, reviewed configuration grammar used by our release TOMLs is
// accepted. Unsupported settings cannot silently bypass a deployment guard.
export function parseReleaseToml(text) {
  const sections = { '': {} }, arrays = {};
  let current = sections[''];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let m = /^\[\[([a-zA-Z0-9_.]+)\]\]$/.exec(line);
    if (m) { current = {}; (arrays[m[1]] ||= []).push(current); continue; }
    m = /^\[([a-zA-Z0-9_.]+)\]$/.exec(line);
    if (m) { if (sections[m[1]]) fail(`Dubbele TOML-sectie: ${m[1]}`); current = sections[m[1]] = {}; continue; }
    m = /^([a-zA-Z0-9_]+)\s*=\s*(.+)$/.exec(line);
    if (!m || Object.hasOwn(current, m[1])) fail('Onbekende of dubbele instelling in release-TOML.');
    try { current[m[1]] = JSON.parse(m[2]); } catch { fail(`Onverwachte TOML-waarde voor ${m[1]}.`); }
  }
  return { sections, arrays };
}

const varsFor = environment => ({
  ACCESS_TEAM_DOMAIN: 'https://dry-queen-2690.cloudflareaccess.com',
  ACCESS_AUD: ENVIRONMENTS[environment].accessAudience,
  CWS_ACCESS_AUTO_DISCOVERY: 'false', CWS_PLATFORM_ADMIN_EMAILS: 'coen.wesselink@taschestaalbouw.nl',
  CWS_ACCESS_LOGIN_METHODS: environment==='production' ? '[{"type":"passkeys","enabled":true},{"type":"google","enabled":true},{"type":"oidc","purpose":"cws-password","enabled":true}]' : '[]',
  CWS_BOOTSTRAP_ADMIN_EMAIL: 'coen.wesselink@taschestaalbouw.nl', CWS_SIGNUP_ENABLED: 'true',
  CWS_APP_URL: ENVIRONMENTS[environment].appOrigin, CWS_PUBLIC_URL: ENVIRONMENTS[environment].publicOrigin,
  CWS_DEMO_URL: ENVIRONMENTS[environment].demoOrigin,
});
const databaseFor = environment => ({ binding: 'DB', database_name: ENVIRONMENTS[environment].databaseName,
  database_id: ENVIRONMENTS[environment].databaseId, migrations_dir: 'migrations' });
const demoVarsFor = environment => ({CWS_PUBLIC_URL: ENVIRONMENTS[environment].publicOrigin, CWS_DEMO_URL: ENVIRONMENTS[environment].demoOrigin});
const demoDatabaseFor = environment => ({binding: 'DEMO_DB', database_name: ENVIRONMENTS[environment].demoDatabaseName,
  database_id: ENVIRONMENTS[environment].demoDatabaseId, migrations_dir: 'demo/migrations'});

export function validateConfig(text, target) {
  if (!Object.hasOwn(TARGETS, target)) fail('Onbekend releasedoel.');
  const variables = target === 'demo' ? demoVarsFor : environment => ({...varsFor(environment),
    CWS_MAIL_PROVIDER: environment === 'production' ? 'cloudflare-worker' : 'none', CWS_INBOX_EMAIL: 'info@cws-planning.nl',
    ...(target === 'app' ? {CWS_MATERIAL_ORIGIN: environment === 'production'
      ? 'https://www.cws-material.nl' : 'https://upgrade-910-integration-r01.cws-materiaal.pages.dev'} : {})});
  const database = target === 'demo' ? demoDatabaseFor : databaseFor;
  const expected = { sections: {
    '': { name: TARGETS[target].project, compatibility_date: COMPATIBILITY_DATE, pages_build_output_dir: 'dist' },
    placement: { mode: 'off' }, vars: variables('production'),
    'env.production.vars': variables('production'), 'env.preview.vars': variables('preview'),
  }, arrays: {
    d1_databases: [database('production')], 'env.production.d1_databases': [database('production')],
    'env.preview.d1_databases': [database('preview')],
  } };
  if (target === 'app' || target === 'website') {
    const mailer = {binding: 'CWS_MAILER', service: 'cws-planning-mail'};
    expected.arrays.services = [mailer];
    expected.arrays['env.production.services'] = [mailer];
    expected.sections['env.preview'] = {services: []};
  }
  try { assert.deepEqual(parseReleaseToml(text), expected); }
  catch { fail(`Wranglerconfig ${target} wijkt af van de gecontroleerde projecten, origins, Access-config of databases. Geen deployment uitgevoerd.`); }
}

export function validateMailConfig(text) {
  const expected = {sections: {'': {name: 'cws-planning-mail', main: 'index.mjs',
    compatibility_date: '2026-11-30', workers_dev: false, preview_urls: false},
    vars:{CWS_APP_URL:'https://planning-cop.pages.dev',CWS_MONITOR_ENABLED:'true'},triggers:{crons:['*/5 * * * *']}},
  arrays: {send_email: [{name: 'EMAIL', allowed_sender_addresses: ['noreply@cws-planning.com']}],
    d1_databases:[{binding:'DB',database_name:'cws-planning-intern',database_id:'731abdc6-5a69-44e8-a35e-12b543367a98'}]}};
  try { assert.deepEqual(parseReleaseToml(text), expected); }
  catch { fail('Mail-Worker moet privaat blijven, zonder routes, secrets of andere afzenders. Geen deployment uitgevoerd.'); }
}

export async function validateDemoRoutes(packageRoot) {
  const routes = JSON.parse(await readFile(path.join(packageRoot, 'dist', '_routes.json'), 'utf8'));
  try { assert.deepEqual(routes, {version: 1, include: ['/*'], exclude: []}); }
  catch { fail('Elke demoroute en asset moet door de toegangsgateway gaan; uitsluitingen zijn niet toegestaan.'); }
}

export async function validatePublicRoutes(packageRoot) {
  const routes = JSON.parse(await readFile(path.join(packageRoot, 'dist', '_routes.json'), 'utf8'));
  if (routes.version !== 1 || !Array.isArray(routes.include) || !Array.isArray(routes.exclude) || routes.exclude.length ||
      JSON.stringify([...routes.include].sort()) !== JSON.stringify([...PUBLIC_ROUTES].sort())) fail('De openbare _routes.json moet exact de goedgekeurde openbare API-routes, het productvideopad en de marketingdocumentgroepen bevatten.');
}

export async function acquireReleaseLock(root, operation) {
  const directory = path.join(root, '.release');
  if (existsSync(directory) && (await lstat(directory)).isSymbolicLink()) fail('.release mag geen symlink zijn.');
  await mkdir(directory, { recursive: true });
  const lock = path.join(directory, 'release.lock');
  let handle;
  try { handle = await open(lock, 'wx'); }
  catch { fail('Er is al een releasehandeling actief, of een eerdere handeling is afgebroken. Controleer .release/release.lock voordat u verdergaat.'); }
  await handle.writeFile(json({ operation, pid: process.pid, startedAt: new Date().toISOString() }));
  await handle.close();
  return async () => { await rm(lock, { force: true }); };
}

async function npmPath() {
  if (npmCli) return npmCli;
  const candidates = [process.env.npm_execpath,
    path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'),
    path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')].filter(Boolean);
  for (const candidate of candidates) if (/npm(?:-cli)?\.js$/.test(candidate) && existsSync(candidate)) return npmCli = candidate;
  // Only constant arguments pass through the Windows command shim. Actual
  // build/deploy arguments use node + npm-cli without a shell.
  const lookup = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['root', '--global'], {
    encoding: 'utf8', shell: process.platform === 'win32', windowsHide: true,
  });
  if (lookup.status === 0) {
    const candidate = path.join(lookup.stdout.trim(), 'npm/bin/npm-cli.js');
    if (existsSync(candidate)) return npmCli = candidate;
  }
  fail('npm-cli.js is niet gevonden. Start dit script via npm run build:release of npm run deploy:release.');
}

export async function run(command, args, { cwd = ROOT, env = process.env, logPath } = {}) {
  const output = logPath ? createWriteStream(logPath) : null;
  const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, shell: false });
  child.stdout.on('data', chunk => { process.stdout.write(chunk); output?.write(chunk); });
  child.stderr.on('data', chunk => { process.stderr.write(chunk); output?.write(chunk); });
  let error;
  const status = await new Promise(resolve => {
    child.once('error', value => { error = value; resolve(-1); });
    child.once('close', code => resolve(code ?? -1));
  });
  if (output) { output.end(); await finished(output); }
  if (error || status !== 0) fail(`Commando mislukt (${status}): ${path.basename(command)} ${args.join(' ')}${error ? ': ' + error.message : ''}`);
}
export async function runNpm(args, options) { return run(process.execPath, [await npmPath(), ...args], options); }
export async function runWrangler(args, options) {
  return runNpm(['exec', '--yes', `--package=wrangler@${WRANGLER_VERSION}`, '--', 'wrangler', ...args], {
    ...options, env: { ...(options?.env || process.env), WRANGLER_SEND_METRICS: 'false' },
  });
}

function safeBuildEnvironment(environment, { indexing = false, verification = false } = {}) {
  const env = { ...process.env };
  const videoDate = env.CWS_VIDEO_UPLOAD_DATE;
  for (const key of Object.keys(env)) if (/^(CWS_|MOLLIE_|RESEND_|ACCESS_|CLOUDFLARE_)/.test(key) || key === 'POLICY_AUD') delete env[key];
  const target = ENVIRONMENTS[environment];
  return { ...env, CWS_PUBLIC_ORIGIN: verification ? '' : target.publicOrigin,
    CWS_APP_ORIGIN: verification ? '' : target.appOrigin, CWS_APP_URL: verification ? '' : target.appOrigin,
    CWS_DEMO_URL: verification ? '' : target.demoOrigin,
    CWS_PUBLIC_INDEXING: indexing && environment === 'production' ? 'true' : 'false',
    ...(!verification && videoDate ? { CWS_VIDEO_UPLOAD_DATE: videoDate } : {}) };
}

async function copySource(root, destination, source) {
  await rm(destination, { recursive: true, force: true });
  for (const name of Object.keys(source.files)) {
    const to = path.join(destination, name); await mkdir(path.dirname(to), { recursive: true });
    await copyFile(path.join(root, name), to);
  }
  assertSnapshot(await sourceSnapshot(destination), source, 'Geïsoleerde bronkopie');
}

export async function loadVerification(filename, commit, source) {
  const location = path.resolve(filename), report = JSON.parse(await readFile(location, 'utf8'));
  if (report.schemaVersion !== 1 || report.command !== 'npm run verify' || report.status !== 'passed' || report.exitCode !== 0 ||
      report.commit !== commit || report.sourceFingerprint !== source.fingerprint || !report.startedAt || !report.finishedAt ||
      !/^[a-f0-9]{64}$/.test(report.logSha256 || '') || report.logFile !== path.basename(report.logFile || '') || !report.logFile) fail('Verificatierapport past niet bij deze exacte commit en bron, of is niet geslaagd.');
  const log = await readFile(path.join(path.dirname(location), report.logFile));
  if (!log.length || sha(log) !== report.logSha256) fail('Het verificatielog ontbreekt of is gewijzigd.');
  return { report, log };
}

async function verify(work, releaseRoot, environment, commit, source) {
  const logPath = path.join(releaseRoot, 'verification.log'), startedAt = new Date().toISOString();
  const env = safeBuildEnvironment(environment, { verification: true });
  // Static tests inspect dist, so create its clean default version first.
  await run(process.execPath, ['scripts/build-static.mjs'], { cwd: work, env });
  await runNpm(['run', 'verify'], { cwd: work, env, logPath });
  assertSnapshot(await sourceSnapshot(work), source, 'Geteste bronkopie');
  const log = await readFile(logPath);
  return { report: { schemaVersion: 1, command: 'npm run verify', status: 'passed', exitCode: 0,
    commit, sourceFingerprint: source.fingerprint, startedAt, finishedAt: new Date().toISOString(),
    nodeVersion: process.version, logFile: 'verification.log', logSha256: sha(log) }, log };
}

async function packageTarget(work, releaseRoot, target, environment) {
  const config = ENVIRONMENTS[environment], env = safeBuildEnvironment(environment, { indexing: target === 'website' });
  const directory = path.join(releaseRoot, target);
  await rm(directory, { recursive: true, force: true }); await mkdir(directory, { recursive: true });
  if (target === 'app') {
    await run(process.execPath, ['scripts/build-static.mjs'], { cwd: work, env });
    await run(process.execPath, ['scripts/verify-dist.mjs'], { cwd: work, env });
  } else await run(process.execPath, [target === 'demo' ? 'scripts/build-demo.mjs' : 'scripts/build-website.mjs'], { cwd: work, env });
  await cp(path.join(work, target === 'app' ? 'dist' : target === 'demo' ? 'dist-demo' : 'dist-website'), path.join(directory, 'dist'), { recursive: true });
  await cp(path.join(work, target === 'demo' ? 'demo/functions' : 'functions'), path.join(directory, 'functions'), { recursive: true });
  if (target !== 'demo') await copyPrivateSharedModules(work, directory);
  await copyFile(path.join(work, TARGETS[target].config), path.join(directory, 'wrangler.toml'));
  validateConfig(await readFile(path.join(directory, 'wrangler.toml'), 'utf8'), target);
  if (target === 'website') await validatePublicRoutes(directory);
  if (target === 'demo') await validateDemoRoutes(directory);
  const compiled = path.join(releaseRoot, '.checks', target); await mkdir(compiled, { recursive: true });
  await runWrangler(['pages', 'functions', 'build', 'functions', `--outdir=${compiled}`,
    `--compatibility-date=${COMPATIBILITY_DATE}`], { cwd: directory, env, logPath: path.join(releaseRoot, `compile-${target}.log`) });
  if (target === 'website') await validatePublicRoutes(directory);
  if (target === 'demo') await validateDemoRoutes(directory);
  return { project: TARGETS[target].project, branch: config.branch, databaseName: target === 'demo' ? config.demoDatabaseName : config.databaseName,
    databaseId: target === 'demo' ? config.demoDatabaseId : config.databaseId, origin: target === 'app' ? config.appOrigin : target === 'demo' ? config.demoOrigin : config.publicOrigin,
    directory: target, output: 'dist', functionsCompiled: true, ...await packageSnapshot(directory, target) };
}

// Failed browser runs are otherwise removed along with the disposable server.
// Keep only individual Playwright failure files in a private, unserved folder.
export async function retainBrowserFailures(work, releaseRoot, commit, fingerprint, reason) {
  const source = path.join(work, 'playwright-artifacts');
  if (!existsSync(source) || !(await lstat(source)).isDirectory()) return null;
  const out = await mkdtemp(path.join(releaseRoot, 'failed-browser-'));
  const names = [], limit = 256 * 1024 * 1024;
  let bytes = 0, omitted = 0;
  async function visit(parts) {
    const here = path.join(source, ...parts);
    for (const name of (await readdir(here)).sort()) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const file = path.join(here, name), stat = await lstat(file);
      if (stat.isDirectory() && parts.length < 2) {
        if (parts.length || /^e2e(?:-\d+)?$/.test(name)) await visit([...parts, name]);
      } else if (parts.length === 2 && stat.isFile() && stat.nlink === 1 &&
          /^(?:trace\.zip|test-failed-\d+\.png|error-context\.md)$/.test(name)) {
        if (names.length >= 512 || bytes + stat.size > limit) { omitted++; continue; }
        const relative = [...parts, name].join('/');
        await mkdir(path.join(out, ...parts), { recursive: true, mode: 0o700 });
        await copyFile(file, path.join(out, relative));
        bytes += stat.size;
        names.push(relative);
      }
    }
  }
  await visit([]);
  await writeFile(path.join(out, 'failure.json'), json({ commit, fingerprint, failedAt: new Date().toISOString(),
    reason: String(reason).slice(0, 400), bytes, omitted, files: names }), { mode: 0o600 });
  return out;
}

export async function buildRelease(options, root = ROOT) {
  if (!Object.hasOwn(ENVIRONMENTS, options.environment || '')) fail('Geldige releaseomgeving ontbreekt.');
  const commit = resolveCommit(root, options.commit), source = await sourceSnapshot(root);
  for (const [target, settings] of Object.entries(TARGETS)) validateConfig(await readFile(path.join(root, settings.config), 'utf8'), target);
  validateMailConfig(await readFile(path.join(root, 'workers/mail-relay/wrangler.toml'), 'utf8'));
  // Load reusable evidence before replacing an artifact or its log.
  const evidence = options.verification ? await loadVerification(options.verification, commit.sha, source) : null;
  const unlock = await acquireReleaseLock(root, 'build'), releaseRoot = path.join(root, '.release'), work = path.join(releaseRoot, '.work');
  try {
    await rm(path.join(releaseRoot, 'release-manifest.json'), { force: true });
    await copySource(root, work, source);
    // Both paths start with a clean copy. Even with verified evidence,
    // the PDF and import bundles still need the lockfile-pinned packages.
    await runNpm(['ci', '--ignore-scripts'], {
      cwd: work, env: safeBuildEnvironment(options.environment, { verification: true }),
    });
    const verified = evidence || await verify(work, releaseRoot, options.environment, commit.sha, source);
    await writeFile(path.join(releaseRoot, 'verification.log'), verified.log);
    const report = { ...verified.report, logFile: 'verification.log' };
    await writeFile(path.join(releaseRoot, 'verification.json'), json(report));
    // The generators share source/output assets. Build/copy sequentially.
    const targets = {};
    for (const target of ['app', 'website', 'demo']) targets[target] = await packageTarget(work, releaseRoot, target, options.environment);
    assertSnapshot(await sourceSnapshot(root), source, 'Bron sinds verificatie');
    assertSnapshot(await sourceSnapshot(work), source, 'Gebouwde bronkopie');
    if (resolveCommit(root, options.commit).sha !== commit.sha) fail('Git HEAD wijzigde tijdens de build.');
    const manifest = { schemaVersion: 1, environment: options.environment, branch: ENVIRONMENTS[options.environment].branch,
      commit: commit.sha, commitProvenance: commit.provenance, wranglerVersion: WRANGLER_VERSION,
      createdAt: new Date().toISOString(), videoUploadDate: process.env.CWS_VIDEO_UPLOAD_DATE || null, source, verification: report, targets };
    await writeFile(path.join(releaseRoot, 'release-manifest.json'), json(manifest));
    console.log(`Release gereed: ${options.environment} ${commit.sha}\nManifest: ${path.join(releaseRoot, 'release-manifest.json')}\nEr zijn geen migraties of deployments uitgevoerd.`);
    return manifest;
  } catch (error) {
    try {
      const diagnostic = await retainBrowserFailures(work, releaseRoot, commit.sha, source.fingerprint, error.message);
      if (diagnostic) console.error('Lokale browserdiagnose:', diagnostic);
    } catch { console.warn('Browserdiagnose kon niet worden bewaard.'); }
    throw error;
  } finally { await rm(work, { recursive: true, force: true }); await unlock(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArguments(process.argv.slice(2), { build: true });
    if (options.help) console.log('Gebruik: node scripts/build-release.mjs --environment=preview|production [--commit=<40-char-sha>] [--verification=<rapport.json>]\nZonder exact passend verificatierapport draait npm run verify. Geen migrations/deploy.');
    else await buildRelease(options);
  } catch (error) { console.error(`Releasebuild gestopt: ${error.message}`); process.exitCode = 1; }
}
