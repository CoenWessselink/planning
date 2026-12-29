import {build4D} from './build-4d.mjs';
import {copyFile, cp, mkdir, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {TRIAL_SECTORS} from '../functions/api/_trial_sectors.js';
import {DEMO_SECTORS} from '../demo/functions/_demo_core.js';
import {splitAppCatalogs} from './split-app-catalogs.mjs';
import {bundleAppAssets} from './bundle-app-assets.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
function origin(value) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Ongeldige demo-websiteorigin.');
  return url.origin;
}
async function walk(directory, relative = '') {
  const result = [];
  for (const entry of await readdir(path.join(directory, relative), {withFileTypes: true})) {
    const name = path.join(relative, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Symlinks zijn niet toegestaan in de demobuild.');
    if (entry.isDirectory()) result.push(...await walk(directory, name));
    else result.push(name);
  }
  return result;
}

export async function buildDemo({root = ROOT, output = path.join(root, 'dist-demo'), publicOrigin = process.env.CWS_PUBLIC_ORIGIN || process.env.CWS_PUBLIC_URL || 'https://www.cws-planning.com'} = {}) {
  const website = origin(publicOrigin);
  await rm(output, {recursive: true, force: true});
  await mkdir(output, {recursive: true});
  // Only the planning frontend is reused. No production Functions, portal,
  // website forms or database migrations enter the served demo directory.
  // Versioned contract documents belong to the public website. They are not
  // planning app pages and must not receive the fictitious demo runtime.
  for (const entry of ['assets', 'css', 'js', 'layers']) await cp(path.join(root, entry), path.join(output, entry), {
    recursive: true,
    filter: source => path.relative(root, source) !== path.join('assets', 'legal'),
  });
  await rm(path.join(output, 'js/portal'), {recursive: true, force: true});
  await build4D(root,output);
  for (const film of ['product-demo.mp4','planning-delen.mp4']) await rm(path.join(output, 'assets/website',film), {force:true});
  await mkdir(path.join(output, 'app'), {recursive: true});
  await copyFile(path.join(root, 'index.html'), path.join(output, 'index.html'));
  await copyFile(path.join(root, 'index.html'), path.join(output, 'app/index.html'));
  await copyFile(path.join(root, 'assets/website/cws-logo.svg'), path.join(output, 'assets/cws-mark.svg'));
  for (const route of ['start', 'keuze']) await cp(path.join(root, 'demo', route), path.join(output, route), {recursive: true});
  const config = {build: 'cws-public-demo-v1', websiteUrl: website + '/', signupUrl: website + '/aanmelden/', sectors: DEMO_SECTORS, trialSectors: Object.keys(TRIAL_SECTORS)};
  await writeFile(path.join(output, 'js/demo/config.js'), 'window.CWS_DEMO_CONFIG=Object.freeze(' + JSON.stringify(config).replaceAll('<', '\\u003c') + ');\n');
  const inject = '\n<script src="/js/core/locale.js?v=20261203-branches-languages"></script><script src="/js/demo/locale.js?v=20261213-workflows-r01"></script><script src="/js/demo/config.js?v=20261203-branches-languages"></script><script src="/js/demo/fixtures.js?v=20261203-branches-languages"></script><script src="/js/demo/runtime.js?v=20261213-workflows-r01"></script>\n<link rel="stylesheet" href="/css/demo.css?v=20261203-branches-languages">';
  let htmlCount = 0;
  for (const relative of await walk(output)) {
    if (!relative.endsWith('.html') || ['start/index.html', 'keuze/index.html'].includes(relative.split(path.sep).join('/'))) continue;
    const file = path.join(output, relative), html = await readFile(file, 'utf8');
    if (!/<head\b[^>]*>/i.test(html)) throw new Error('Demo-HTML mist head: ' + relative);
    // Blocking injection deliberately precedes existing inline/frame startup.
    await writeFile(file, html.replace(/<head\b[^>]*>/i, '$&' + inject));
    htmlCount++;
  }
  await splitAppCatalogs(output);
  await bundleAppAssets(output);
  await writeFile(path.join(output, '_routes.json'), JSON.stringify({version: 1, include: ['/*'], exclude: []}, null, 2) + '\n');
  await writeFile(path.join(output, '_headers'), '/*\n  Cache-Control: private, no-store\n  X-Robots-Tag: noindex, nofollow, noarchive\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n  Strict-Transport-Security: max-age=31536000; includeSubDomains\n');
  await writeFile(path.join(output, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  const files = await walk(output);
  for (const name of files) if (/\.(?:sql|sqlite|db|env|toml|zip|log)$/i.test(name) || /(^|[/\\])(?:functions|migrations|node_modules|tests|scripts|\.git)(?:[/\\]|$)/.test(name)) throw new Error('Niet-openbaar demobestand: ' + name);
  for (const name of files.filter(file => file.endsWith('.html'))) {
    const html = await readFile(path.join(output, name), 'utf8');
    const base = html.includes('<base href="/">') ? '' : path.dirname(name);
    for (const [, ref] of html.matchAll(/(?:src|href)=["']([^"'#?]+)(?:[?#][^"']*)?["']/gi)) {
      if (/^(?:https?:|data:|blob:|mailto:|tel:|javascript:)/i.test(ref) || ref.startsWith('/cdn-cgi/access/') || ref.includes('${') || ref.includes('{{')) continue;
      const target = path.resolve(output, ref.startsWith('/') ? ref.slice(1) : path.join(base, ref));
      if (target !== output && !target.startsWith(output + path.sep)) throw new Error('Demoverwijzing buiten build: ' + ref);
      try { await stat(target); } catch { throw new Error('Ontbrekende demoverwijzing: ' + name + ' → ' + ref); }
    }
  }
  return {output, files: files.length, htmlCount};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildDemo();
  console.log(`Afgeschermde demobuild gereed: ${result.files} bestanden, ${result.htmlCount} apppagina’s; ${result.output}`);
}
