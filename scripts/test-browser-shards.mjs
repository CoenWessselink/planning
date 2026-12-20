#!/usr/bin/env node
// Optional full-suite sharding. Each Playwright process owns its server, fresh
// database, browser profile and reports. The shared dist is only read in parallel.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const cli = require.resolve('@playwright/test/cli');
const [executable, command, ...args] = process.argv.slice(2);

async function main() {
  if (executable !== 'playwright' || command !== 'test') throw Error('Expected the explicit playwright test command.');
  const requested = process.env.PLAYWRIGHT_SHARDS || '1';
  if (!/^[1-4]$/.test(requested)) throw Error('PLAYWRIGHT_SHARDS must be an integer from 1 through 4.');
  const count = Number(requested);
  const basePort = Number(process.env.PLAYWRIGHT_LOCAL_PORT || 8788);
  const lastPort = count === 1 ? basePort : basePort + count + 3;
  if (!Number.isInteger(basePort) || basePort < 1024 || lastPort > 65535) throw Error('PLAYWRIGHT_LOCAL_PORT must leave room for every non-privileged shard port.');
  if (count > 1) {
    if (args.some(arg => /^--(?:shard|workers|retries|output|test-list(?:-invert)?)(?:=|$)/.test(arg))) throw Error('The shard runner owns shard, workers, retries, output and test lists when PLAYWRIGHT_SHARDS is greater than one.');
    // npm run verify builds dist before this stage. Validate it once, then keep
    // all parallel web servers from rebuilding that shared directory.
    const verified = spawnSync(process.execPath, ['scripts/verify-dist.mjs'], { cwd:root, stdio:'inherit' });
    if (verified.error || verified.status !== 0) throw Error('Parallel browser checks require an existing verified dist. Run npm run build first.');
  }
  let files = [], templates = [], performance = [], largeGrids = [];
  if (count > 1) {
    // Ask the pinned Playwright CLI for its actual selected file inventory.
    // The 73-project template journey retains one long trace. Give it a fresh
    // process without competing renderers, then isolate the frame-time suite.
    const listed = spawnSync(process.execPath, [cli, 'test', ...args, '--list', '--reporter=json'], {
      cwd:root, env:{...process.env, PLAYWRIGHT_LOCAL_PORT:String(basePort), PLAYWRIGHT_PREBUILT:'true'},
      encoding:'utf8', maxBuffer:32*1024*1024,
    });
    if (listed.error || listed.status !== 0) throw Error('Could not obtain the complete Playwright file inventory.');
    const inventory = JSON.parse(listed.stdout);
    if (inventory.errors?.length || !inventory.config?.rootDir) throw Error('Playwright file inventory contains collection errors.');
    const paths = new Set();
    const walk = suites => {
      for (const suite of suites || []) {
        if (suite.specs?.length) paths.add(suite.file);
        walk(suite.suites);
      }
    };
    walk(inventory.suites);
    files = [...paths].sort();
    if (!files.length) throw Error('Playwright did not collect any test files.');
    performance = files.filter(file => /(?:^|\/)gantt-performance-r03\.spec\.js$/.test(file));
    templates = files.filter(file => /(?:^|\/)all-templates-91002\.spec\.mjs$/.test(file));
    // A trace of 23,296 capacity cells or a multi-year Gantt can saturate
    // small CI runners alongside three other browsers. Retain the same
    // assertions, traces, time limits and no retries; run these files alone.
    largeGrids = files.filter(file => /(?:^|\/)(?:gantt-overview-scales|capacity-periods-r10)\.spec\.mjs$/.test(file));
    files = files.filter(file => !performance.includes(file) && !templates.includes(file) && !largeGrids.includes(file));
    if (files.length + templates.length + performance.length + largeGrids.length !== paths.size) throw Error('Overlapping Playwright file lists.');
    console.log('[browser-shards] '+paths.size+' collected files; '+files.length+' parallel, '+largeGrids.length+' large grids, '+templates.length+' template and '+performance.length+' performance files.');
  }
  const listDirectory = count > 1 ? await mkdtemp(path.join(tmpdir(), 'cws-browser-shards-')) : null;
  const children = new Set();
  let interrupted = false;
  const interrupt = signal => {
    interrupted = true;
    for (const child of children) child.kill(signal);
  };
  const onInterrupt = () => interrupt('SIGINT');
  const onTerminate = () => interrupt('SIGTERM');
  process.on('SIGINT', onInterrupt);
  process.on('SIGTERM', onTerminate);
  try {
    const parallelList = listDirectory && files.length ? path.join(listDirectory,'parallel.txt') : null;
    const gridList = listDirectory && largeGrids.length ? path.join(listDirectory,'large-grids.txt') : null;
    if (gridList) await writeFile(gridList,largeGrids.join('\n')+'\n');
    const performanceList = listDirectory && performance.length ? path.join(listDirectory,'performance.txt') : null;
    const templateList = listDirectory && templates.length ? path.join(listDirectory,'templates.txt') : null;
    if (parallelList) await writeFile(parallelList,files.join('\n')+'\n');
    if (templateList) await writeFile(templateList,templates.join('\n')+'\n');
    if (performanceList) await writeFile(performanceList,performance.join('\n')+'\n');
    if (interrupted) { process.exitCode = 1; return; }
    const run = (label, port, shardArgs, testList) => {
      const env = {...process.env, PLAYWRIGHT_LOCAL_PORT:String(port),
        ...(count > 1 ? {PLAYWRIGHT_PREBUILT:'true'} : {})};
      if (count > 1) console.log('[browser-shards] '+label+' on port '+port+' (fresh database; prebuilt dist).');
      return new Promise(resolve => {
        let child;
        try {
          child = spawn(process.execPath, [cli, 'test', ...args, ...shardArgs, ...(testList ? ['--test-list='+testList] : [])], {cwd:root, env, stdio:'inherit', shell:false, windowsHide:true});
        } catch (error) {
          console.error('[browser-shards] '+label+': '+error.message);resolve(1);return;
        }
        children.add(child);
        let settled = false;
        const finish = code => {
          if (settled) return;
          settled = true; children.delete(child); resolve(code);
        };
        child.once('error', error => { console.error('[browser-shards] '+label+': '+error.message); finish(1); });
        child.once('close', (code, signal) => {
          if (signal) console.error('[browser-shards] '+label+' ended with '+signal+'.');
          finish(Number.isInteger(code) ? code : 1);
        });
      });
    };
    const results = count === 1 ? [await run('1/1',basePort,[],null)] :
      await Promise.all(files.length ? Array.from({length:count}, (_, index) =>
        run((index+1)+'/'+count,basePort+index+1,['--shard='+(index+1)+'/'+count,'--workers=1','--retries=0'],parallelList)) : []);
    if (!interrupted && largeGrids.length) results.push(await run('large grids (serial)',basePort+count+3,['--workers=1','--retries=0'],gridList));
    if (!interrupted && templates.length) results.push(await run('templates (serial)',basePort+count+1,['--workers=1','--retries=0'],templateList));
    if (!interrupted && performance.length) results.push(await run('performance (serial)',basePort+count+2,['--workers=1','--retries=0'],performanceList));
    if (interrupted || results.some(code => code !== 0)) process.exitCode = 1;
  } finally {
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
    if (listDirectory) await rm(listDirectory,{recursive:true,force:true});
  }
}

main().catch(error => { console.error('[browser-shards] '+error.message); process.exitCode = 1; });
