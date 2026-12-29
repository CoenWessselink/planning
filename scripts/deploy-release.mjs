import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, WRANGLER_VERSION, ENVIRONMENTS, TARGETS, acquireReleaseLock, assertSnapshot, loadVerification,
  packageSnapshot, parseArguments, resolveCommit, run, runWrangler, sourceSnapshot, validateConfig, validatePublicRoutes, validateDemoRoutes } from './build-release.mjs';

function fail(message) { throw new Error(message); }

const repository = 'CoenWessselink/planning';
const workflow = 'cws-release-gate.yml';
const requiredJobs = ['source', 'integration', 'website', 'extended',
  ...Array.from({ length: 8 }, (_, i) => 'app-' + (i + 1))].map(part => 'Controle / ' + part).concat('CWS vrijgave');

// Use only public GitHub metadata. Unknown evidence, old commits and queued
// or superseded runs block deployment before the first production write.
export async function requireProductionChecks(commit, request = fetch) {
  if (!/^[a-f0-9]{40}$/.test(commit)) fail('Volledige GitHub-commit ontbreekt.');
  async function get(route) {
    const response = await request('https://api.github.com/repos/' + repository + route, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CWS-Planning-release', 'Cache-Control': 'no-cache' },
      redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) fail('GitHub-bewijs ontbreekt. HTTP ' + response.status);
    return response.json();
  }
  const main = await get('/git/ref/heads/main');
  if (main.object?.sha !== commit) fail('De geteste versie wijkt af van GitHub main.');
  const result = await get('/actions/workflows/' + workflow + '/runs?branch=main&event=push&head_sha=' + commit + '&per_page=1');
  const latest = result.workflow_runs?.[0];
  if (!Number.isSafeInteger(latest?.id) || latest.head_sha !== commit || latest.head_branch !== 'main' ||
      latest.event !== 'push' || latest.path !== '.github/workflows/' + workflow ||
      latest.repository?.full_name !== repository || latest.status !== 'completed' || latest.conclusion !== 'success') {
    fail('Geen volledig geslaagde GitHub-eindcontrole voor ' + commit + '.');
  }
  const { jobs } = await get('/actions/runs/' + latest.id + '/jobs?filter=latest&per_page=100');
  if (!Array.isArray(jobs) || !jobs.length || jobs.some(job =>
    job.head_sha !== commit || job.run_id !== latest.id || job.status !== 'completed' || job.conclusion !== 'success')) {
    fail('GitHub-controle mislukt, niet uitgevoerd of onvolledig.');
  }
  for (const name of requiredJobs) {
    const matching = jobs.filter(job => job.name === name);
    if (matching.length !== 1) fail('GitHub-controle ontbreekt of is dubbel uitgevoerd: ' + name);
    const step = name === 'CWS vrijgave' ? 'Blokkeer bij fouten, annulering of ontbrekende resultaten' : 'Test de samengevoegde versie';
    if (!matching[0].steps?.some(item => item.name === step && item.conclusion === 'success')) fail('Bewijs ontbreekt voor ' + name);
  }
  return { commit, runId: latest.id, jobs: requiredJobs.length, checkedAt: new Date().toISOString() };
}

export async function validateRelease(options, root = ROOT) {
  if (!Object.hasOwn(ENVIRONMENTS, options.environment || '')) fail('Geldige releaseomgeving ontbreekt.');
  const manifest = JSON.parse(await readFile(path.join(root, '.release/release-manifest.json'), 'utf8'));
  const environment = ENVIRONMENTS[options.environment];
  const commit = resolveCommit(root, options.commit);
  if (manifest.schemaVersion !== 1 || manifest.environment !== options.environment || manifest.branch !== environment.branch ||
      manifest.commit !== commit.sha || manifest.wranglerVersion !== WRANGLER_VERSION) fail('Manifest past niet bij de gekozen omgeving, branch, commit of Wrangler-versie.');
  const source = await sourceSnapshot(root); assertSnapshot(source, manifest.source, 'Releasebron');
  const evidence = await loadVerification(path.join(root, '.release/verification.json'), commit.sha, source);
  if (JSON.stringify(evidence.report) !== JSON.stringify(manifest.verification)) fail('Verificatiebewijs wijkt af van het release-manifest.');
  if (!manifest.targets || JSON.stringify(Object.keys(manifest.targets).sort()) !== JSON.stringify(['app', 'demo', 'website'])) fail('Alle drie releasedoelen zijn verplicht.');
  for (const target of ['app', 'website', 'demo']) {
    const item = manifest.targets[target], expected = TARGETS[target], directory = path.join(root, '.release', target);
    if (item.project !== expected.project || item.branch !== environment.branch || item.databaseId !== (target === 'demo' ? environment.demoDatabaseId : environment.databaseId) ||
        item.databaseName !== (target === 'demo' ? environment.demoDatabaseName : environment.databaseName) || item.origin !== (target === 'app' ? environment.appOrigin : target === 'demo' ? environment.demoOrigin : environment.publicOrigin) ||
        item.directory !== target || item.output !== 'dist' || item.functionsCompiled !== true) fail(`Onjuist releasedoel: ${target}.`);
    validateConfig(await readFile(path.join(directory, 'wrangler.toml'), 'utf8'), target);
    assertSnapshot(await packageSnapshot(directory, target), item, `Releasepakket ${target}`);
    if (target === 'website') await validatePublicRoutes(directory);
    if (target === 'demo') await validateDemoRoutes(directory);
  }
  return manifest;
}

export async function deployRelease(options, root = ROOT) {
  const unlock = await acquireReleaseLock(root, 'deploy');
  try {
    const manifest = await validateRelease(options, root), results = [];
    console.log(`Deploy gecontroleerde ${options.environment}-release ${manifest.commit} op branch ${manifest.branch}.\nD1: ${ENVIRONMENTS[options.environment].databaseName}. Dit script voert geen databasemigraties uit.`);
    // Install the receipt handler before the demo starts reporting new activations.
    // Never publish artifacts changed since the verified manifest.
    for (const target of ['app', 'website', 'demo']) {
      await validateRelease(options, root);
      if (options.environment === 'production') {
        const receipt = await requireProductionChecks(manifest.commit);
        await writeFile(path.join(root, '.release', 'github-' + target + '.json'), JSON.stringify(receipt, null, 2));
      }
      const directory = path.join(root, '.release', target);
      await runWrangler(['pages', 'deploy', 'dist', `--project-name=${TARGETS[target].project}`,
        `--branch=${manifest.branch}`, `--commit-hash=${manifest.commit}`, '--commit-dirty=false',
        `--commit-message=CWS Planning ${options.environment} ${manifest.commit.slice(0, 12)}`], {
        cwd: directory, logPath: path.join(root, '.release', `deploy-${target}.log`),
      });
      if (target === 'website') await validatePublicRoutes(directory);
      if (target === 'demo') await validateDemoRoutes(directory);
      results.push({ target, project: TARGETS[target].project, branch: manifest.branch, completedAt: new Date().toISOString() });
      await writeFile(path.join(root, '.release/deployment-result.json'), JSON.stringify({
        environment: options.environment, commit: manifest.commit, results,
      }, null, 2) + '\n');
    }
    if (options.environment === 'production') {
      await run(process.execPath, ['scripts/review-deployment.mjs', '--environment=production',
        '--expected-billing-mode=live', '--expected-checkout=enabled', '--output=.release/live-review.json'], { cwd: root });
    }
    console.log('Alle drie Pages-deployments zijn uitgevoerd. Controleer de geretourneerde URLs en gescheiden runtimebindingen.');
    return results;
  } finally { await unlock(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArguments(process.argv.slice(2));
    if (options.help) console.log('Gebruik: node scripts/deploy-release.mjs --environment=preview|production [--commit=<40-char-sha>]\nVereist een onveranderd, geverifieerd release-manifest. Geen --config, --force of migraties.');
    else await deployRelease(options);
  } catch (error) { console.error(`Deployment gestopt: ${error.message}`); process.exitCode = 1; }
}
