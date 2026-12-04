import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, acquireReleaseLock, parseArguments, runWrangler, validateMailConfig } from './build-release.mjs';
import { validateRelease } from './deploy-release.mjs';

const files = ['index.mjs', 'wrangler.toml', 'README.md'];
const digest = value => createHash('sha256').update(value).digest('hex');

export async function assertMailPackage(directory, source) {
  for (const name of files) {
    const expected = source.files['workers/mail-relay/' + name];
    if (!expected || digest(await readFile(path.join(directory, name))) !== expected) {
      throw new Error('Mail-Worker wijkt af van de geverifieerde bron. Geen deployment uitgevoerd.');
    }
  }
  validateMailConfig(await readFile(path.join(directory, 'wrangler.toml'), 'utf8'));
}

export async function deployMailRelay(options, root = ROOT) {
  if (options.environment !== 'production') throw new Error('De private mail-Worker is uitsluitend voor productie; preview heeft geen mailbinding.');
  const unlock = await acquireReleaseLock(root, 'deploy-mail');
  try {
    const manifest = await validateRelease(options, root);
    const directory = path.join(root, '.release', 'mail-relay');
    await mkdir(directory, {recursive: true});
    for (const name of files) await writeFile(path.join(directory, name), await readFile(path.join(root, 'workers/mail-relay', name)));
    await assertMailPackage(directory, manifest.source);
    await runWrangler(['deploy', '--dry-run', '--config=wrangler.toml', '--outdir=../.checks/mail-relay'], {
      cwd: directory, logPath: path.join(root, '.release', 'compile-mail-relay.log'),
    });
    await validateRelease(options, root);
    await assertMailPackage(directory, manifest.source);
    const receipt = {schemaVersion: 1, worker: 'cws-planning-mail', commit: manifest.commit,
      sourceFingerprint: manifest.source.fingerprint, startedAt: new Date().toISOString(),
      publicRoutes: false, sender: 'noreply@cws-planning.com', emailsSentByDeployment: false};
    // CreateNew records the attempt before any cloud mutation. An interrupted
    // deployment must be inspected at the provider, never blindly retried.
    await writeFile(path.join(root, '.release', 'mail-deployment-attempt.json'), JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
    await runWrangler(['deploy', '--config=wrangler.toml'], {
      cwd: directory, logPath: path.join(root, '.release', 'deploy-mail-relay.log'),
    });
    const result = {...receipt, completedAt: new Date().toISOString(), status: 'deployed'};
    await writeFile(path.join(root, '.release', 'mail-deployment-result.json'), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
    console.log('Private mail-Worker gedeployed. Controleer providerbinding en uitgeschakelde openbare routes voordat de Pages-binding wordt gepubliceerd. Er is geen e-mail verstuurd.');
    return result;
  } finally { await unlock(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArguments(process.argv.slice(2));
    if (options.help) console.log('Gebruik: node scripts/deploy-mail-relay.mjs --environment=production [--commit=<40-char-sha>]\nVereist het ongewijzigde release-manifest en npm run verify. Voer dit uit vóór de Pages-binding.');
    else await deployMailRelay(options);
  } catch (error) { console.error(`Maildeployment gestopt: ${error.message}`); process.exitCode = 1; }
}
