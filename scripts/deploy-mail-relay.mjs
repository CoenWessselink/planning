import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, acquireReleaseLock, parseArguments, runWrangler, validateMailConfig } from './build-release.mjs';
import { requireProductionChecks, validateRelease } from './deploy-release.mjs';

// Copy the complete literal ESM dependency graph, including frozen-workboard
// permission revalidation. Every byte must still match the verified snapshot.
export function mailPackageDependencies(root=ROOT){
  const files=new Set(['workers/mail-relay/wrangler.toml','workers/mail-relay/README.md']);
  function visit(name){
    if(files.has(name))return;
    if(!/^(?:workers\/mail-relay\/|functions\/api\/|js\/core\/)[a-zA-Z0-9_./-]+\.(?:js|mjs|json)$/.test(name)||name.split('/').includes('..'))throw Error('Ongeldige mailafhankelijkheid.');
    files.add(name);if(name.endsWith('.json'))return;
    const source=readFileSync(path.join(root,name),'utf8');
    const patterns=[/\b(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?['"]([^'"]+)['"]/g,/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];
    for(const pattern of patterns)for(const match of source.matchAll(pattern)){
      const specifier=match[1];if(!specifier.startsWith('.'))continue;
      visit(path.posix.normalize(path.posix.join(path.posix.dirname(name),specifier)));
    }
  }
  visit('workers/mail-relay/index.mjs');return [...files].sort();
}
export const MAIL_PACKAGE_FILES=mailPackageDependencies();
const digest = value => createHash('sha256').update(value).digest('hex');

export async function assertMailPackage(directory, source) {
  for (const name of MAIL_PACKAGE_FILES) {
    const expected = source.files[name];
    if (!expected || digest(await readFile(path.join(directory, name))) !== expected) {
      throw new Error('Mail-Worker wijkt af van de geverifieerde bron. Geen deployment uitgevoerd.');
    }
  }
  validateMailConfig(await readFile(path.join(directory, 'workers/mail-relay/wrangler.toml'), 'utf8'));
}

export async function deployMailRelay(options, root = ROOT) {
  if (options.environment !== 'production') throw new Error('De private mail-Worker is uitsluitend voor productie; preview heeft geen mailbinding.');
  const unlock = await acquireReleaseLock(root, 'deploy-mail');
  try {
    const manifest = await validateRelease(options, root);
    const directory = path.join(root, '.release', 'mail-relay');
    await mkdir(directory, {recursive: true});
    for (const name of MAIL_PACKAGE_FILES) {
      await mkdir(path.dirname(path.join(directory,name)),{recursive:true});
      await writeFile(path.join(directory,name),await readFile(path.join(root,name)));
    }
    await assertMailPackage(directory, manifest.source);
    await runWrangler(['deploy', '--dry-run', '--config=workers/mail-relay/wrangler.toml', '--outdir='+path.join(root,'.release','.checks','mail-relay')], {
      cwd: directory, logPath: path.join(root, '.release', 'compile-mail-relay.log'),
    });
    await validateRelease(options, root);
    await assertMailPackage(directory, manifest.source);
    const gate = await requireProductionChecks(manifest.commit);
    const receipt = {schemaVersion: 1, gate, worker: 'cws-planning-mail', commit: manifest.commit,
      sourceFingerprint: manifest.source.fingerprint, startedAt: new Date().toISOString(),
      publicRoutes: false, sender: 'noreply@cws-planning.com', emailsSentByDeployment: false, scheduledLiveMailRetries: true, requiredMigrations:['0035_service_mail.sql','0040_support_session_scope.sql','0041_platform_operations.sql','0042_activity_notifications.sql','0043_workboard_publications.sql','0044_planning_command_idempotency.sql','0045_board_participants.sql','0046_provider_observations.sql','0047_mail_board_invitation_index.sql']};
    // CreateNew records the attempt before any cloud mutation. An interrupted
    // deployment must be inspected at the provider, never blindly retried.
    await writeFile(path.join(root, '.release', 'mail-deployment-attempt.json'), JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
    await runWrangler(['deploy', '--config=workers/mail-relay/wrangler.toml'], {
      cwd: directory, logPath: path.join(root, '.release', 'deploy-mail-relay.log'),
    });
    const result = {...receipt, completedAt: new Date().toISOString(), status: 'deployed'};
    await writeFile(path.join(root, '.release', 'mail-deployment-result.json'), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
    console.log('Private mail-Worker gedeployed. Controleer providerbinding en uitgeschakelde openbare routes voordat de Pages-binding wordt gepubliceerd. De cron pakt nieuwe LIVE-facturen, aangevraagde revisiemails en bevestigde afwijzingen op; controleer de outbox vóór publicatie.');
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
