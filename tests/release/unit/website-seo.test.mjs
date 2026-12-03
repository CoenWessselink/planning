import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const ORIGIN = 'https://www.cws-planning.nl';
const decode = value => String(value).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
async function generated(t) {
  const temporary = await mkdtemp(path.join(os.tmpdir(),'cws-search-audit-'));
  t.after(() => rm(temporary,{recursive:true,force:true}));
  await cp(path.join(ROOT,'website'),path.join(temporary,'website'),{recursive:true,filter:source => !path.relative(path.join(ROOT,'website'),source).split(path.sep).includes('public')});
  const run = spawnSync(process.execPath,[path.join(temporary,'website/generate.mjs')],{cwd:temporary,encoding:'utf8',env:{...process.env,CWS_PUBLIC_ORIGIN:ORIGIN,CWS_APP_ORIGIN:'https://app.cws-planning.nl',CWS_PUBLIC_INDEXING:'true',CWS_VIDEO_UPLOAD_DATE:''}});
  assert.equal(run.status,0,run.stderr||run.stdout);
  const pages = JSON.parse(await readFile(path.join(temporary,'website/pages.json'),'utf8'));
  return {pages, directory:path.join(temporary,'website/public')};
}

test('all public search pages have distinct titles, consistent metadata and factual linked entities', async t => {
  const {pages,directory} = await generated(t), titles = new Set(), descriptions = new Set();
  for (const page of pages.filter(page => !page.private)) {
    const source = await readFile(path.join(directory,page.file),'utf8');
    const titleMatch = source.match(/<title\b[^>]*>([^<]+)<\/title>/);
    assert.ok(titleMatch,page.path+' has a title element');
    const title = decode(titleMatch[1]);
    const description = decode(source.match(/<meta name="description" content="([^"]+)">/)?.[1]);
    assert.ok(title && description,page.path+' has a useful search preview');
    assert.equal(titles.has(title),false,'duplicate title '+page.path);titles.add(title);
    assert.equal(descriptions.has(description),false,'duplicate description '+page.path);descriptions.add(description);
    assert.equal(decode(source.match(/<meta property="og:title" content="([^"]+)">/)?.[1]),title);
    assert.equal(decode(source.match(/<meta name="twitter:description" content="([^"]+)">/)?.[1]),description);
    assert.equal([...source.matchAll(/<h1(?:\s|>)/g)].length,1,page.path);
    const graph = JSON.parse(source.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1])['@graph'];
    const organization = graph.find(entity=>entity['@type']==='Organization');
    assert.equal(organization.legalName,'CWS Projectmanagement & Engineering');
    assert.equal(organization.identifier.value,'98090097');
    assert.equal(organization.email,'info@cws-planning.nl');
    const webpage = graph.find(entity=>['WebPage','ContactPage'].includes(entity['@type']));
    assert.equal(webpage.url,ORIGIN+page.path);
    assert.equal(webpage.name,title);
    assert.equal(webpage.publisher['@id'],organization['@id']);
    assert.ok(!graph.some(entity=>entity.aggregateRating||entity.review),'No invented ratings');
    assert.ok(!graph.some(entity=>entity['@type']==='VideoObject'),'No fabricated video publication date');
  }
});

test('nested breadcrumb markup follows the same navigable hierarchy that visitors see', async t => {
  const {directory} = await generated(t);
  for (const [file,expected] of [
    ['functies/modules/gantt/index.html',['/','/functies/','/functies/modules/gantt/']],
    ['voor-wie/staalbouwer/index.html',['/','/voor-wie/','/voor-wie/staalbouwer/']],
    ['demo/capaciteit/index.html',['/','/demo/','/demo/capaciteit/']]
  ]) {
    const source = await readFile(path.join(directory,file),'utf8');
    const graph = JSON.parse(source.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
    const crumbs = graph.find(entity=>entity['@type']==='BreadcrumbList').itemListElement;
    assert.deepEqual(crumbs.map(item=>new URL(item.item).pathname),expected);
    const nav = source.match(/<nav class="breadcrumb" aria-label="Kruimelpad"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav,'A visible breadcrumb navigation is present');
    assert.deepEqual([...nav.matchAll(/<a href="([^"]+)"[^>]*>/g)].map(match=>match[1]),expected.slice(0,-1));
    assert.ok(nav.includes('aria-current="page"'));
    for (const crumb of crumbs)assert.ok(decode(nav).includes(crumb.name));
  }
});

test('all website fragment links resolve and legal downloads are excluded from search results', async t => {
  const {pages,directory} = await generated(t), routes = new Map(pages.map(page=>[page.path,page]));
  for (const page of pages) {
    const source = await readFile(path.join(directory,page.file),'utf8');
    const ids = [...source.matchAll(/\bid=["']([^"']+)["']/g)].map(match=>match[1]);
    assert.equal(new Set(ids).size,ids.length,page.path+' must not contain duplicate anchor IDs');
    for (const match of source.matchAll(/\bhref=["']([^"']+#[^"']+)["']/g)) {
      const target = new URL(decode(match[1]),ORIGIN+page.path);
      if(target.origin!==ORIGIN || !routes.has(target.pathname))continue;
      const targetSource = await readFile(path.join(directory,routes.get(target.pathname).file),'utf8');
      const fragment = decodeURIComponent(target.hash.slice(1));
      assert.ok([...targetSource.matchAll(/\bid=["']([^"']+)["']/g)].some(id=>id[1]===fragment),page.path+' → '+target.pathname+target.hash+' must resolve');
    }
  }
  const headers = await readFile(path.join(ROOT,'_headers'),'utf8');
  assert.match(headers,/\/assets\/legal\/\*\s+X-Robots-Tag: noindex, nofollow/);
  const sitemap = await readFile(path.join(directory,'sitemap.xml'),'utf8');
  for(const page of pages.filter(page=>page.private))assert.ok(!sitemap.includes('<loc>'+ORIGIN+page.path+'</loc>'));
  assert.ok(!sitemap.includes('/assets/legal/'));
});

test('all eleven branch pages are discoverable and their previews describe the actual branch example', async t => {
  const {pages, directory} = await generated(t);
  const branches = JSON.parse(await readFile(path.join(ROOT,'website/branches.json'),'utf8'));
  assert.equal(branches.length,11);
  const sitemap = await readFile(path.join(directory,'sitemap.xml'),'utf8');
  const overview = await readFile(path.join(directory,'voor-wie/index.html'),'utf8');
  const home = await readFile(path.join(directory,'index.html'),'utf8');
  const demo = await readFile(path.join(directory,'demo/index.html'),'utf8');
  const request = await readFile(path.join(directory,'demo/aanvragen/index.html'),'utf8');
  assert.equal([...overview.matchAll(/data-sector-card="/g)].length,11);
  assert.match(demo, /<details class="branch-disclosure"><summary\b[^>]*>Bekijk de elf branchevoorbeelden<\/summary>/);
  assert.doesNotMatch(request, /[Dd]rie (?:branches|voorbeeldbedrijven)/);
  const config = JSON.parse(overview.match(/<script type="application\/json" id="cws-public-config">([^<]+)<\/script>/)[1]);
  assert.deepEqual(config.demoSectors,branches.map(branch=>({id:branch.slug,name:branch.name})));
  const summaries = new Set();
  for(const branch of branches){
    const route = `/voor-wie/${branch.slug}/`;
    const entry = pages.find(page=>page.path===route);
    assert.ok(entry && !entry.private,route+' is a public page');
    assert.ok(sitemap.includes('<loc>'+ORIGIN+route+'</loc>'),route+' is in the sitemap');
    for(const html of [overview,home,demo])assert.ok(html.includes('href="'+route+'"'),route+' can be reached from discovery');
    const source = await readFile(path.join(directory,entry.file),'utf8');
    assert.ok(source.includes('href="/demo/aanvragen/?sector='+branch.slug+'"'),route+' retains the branch for the requested demo');
    assert.ok(source.includes('id="werkproces"'));
    for(const project of branch.projects)assert.ok(decode(source).includes(project),route+' names its real fictitious fixture');
    for(const phase of branch.phases)assert.ok(decode(source).includes(phase),route+' describes its departments');
    const socialImage=source.match(/<meta property="og:image" content="([^"]+)">/)[1];
    assert.equal(socialImage,ORIGIN+entry.image.path);
    assert.equal(Number(source.match(/<meta property="og:image:width" content="(\d+)">/)[1]),branch.photo.width);
    assert.equal(Number(source.match(/<meta property="og:image:height" content="(\d+)">/)[1]),branch.photo.height);
    assert.equal(summaries.has(branch.bottleneck),false,route+' has its own planning problem');
    summaries.add(branch.bottleneck);
  }
});

test('locale-ready branch pages keep fixture names intact and load one interface asset version', async t => {
  const {pages, directory} = await generated(t);
  const branches = JSON.parse(await readFile(path.join(ROOT,'website/branches.json'),'utf8'));
  const version = '20261203-branches-languages';
  for (const page of pages) {
    const source = await readFile(path.join(directory,page.file),'utf8');
    for (const asset of ['/assets/website/site.css','/js/core/locale.js','/assets/website/locale-catalog.js','/assets/website/locale-dynamic.js','/assets/website/locale-ui.js','/assets/website/site.js']) {
      assert.equal(source.split(asset+'?v='+version+'"').length - 1,1,page.path+' loads '+asset+' once with the current version');
    }
    if (['/voor-wie/','/demo/'].includes(page.path)) assert.ok(source.includes('/assets/website/branches.js?v='+version+'"'));
  }
  for (const branch of branches) {
    const source = await readFile(path.join(directory,'voor-wie',branch.slug,'index.html'),'utf8');
    const projects = [...source.matchAll(/<article class="branch-project">[\s\S]*?<h3\b([^>]*)>([^<]+)<\/h3>/g)];
    assert.deepEqual(projects.map(match=>decode(match[2])),branch.projects);
    const phases = [...source.matchAll(/<article class="branch-workflow-step">[\s\S]*?<h3\b([^>]*)>([^<]+)<\/h3>/g)];
    assert.deepEqual(phases.map(match=>decode(match[2])),branch.phases);
    for (const match of [...projects,...phases]) {
      assert.match(match[1],/\btranslate="no"/);
      assert.doesNotMatch(match[1],/data-cws-i18n/,'Fixture data must not acquire authored UI translations');
    }
    const exercise = source.match(/<div class="branch-practice">([\s\S]*?)<\/div>/)?.[1];
    assert.ok(exercise?.includes('<strong translate="no">'+branch.projects[1]+'</strong>'));
    assert.match(exercise,/data-cws-i18n-node="[^>]*Open het voorbeeldproject/);
  }
});
