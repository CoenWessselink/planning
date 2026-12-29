import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {loadWebsiteTranslations,translateAuthoredHTML} from '../../../website/i18n.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const ORIGIN = 'https://www.cws-planning.com';
const APP = 'https://planning-cop.pages.dev';
const PRODUCT_IMAGE_VERSION = '?v=20261220-r11';
const decode = value => String(value).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const visibleText = source => decode(source.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<!--.*?-->/gs,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
async function generated(t, {videoUploadDate = ''} = {}) {
  const temporary = await mkdtemp(path.join(os.tmpdir(),'cws-search-audit-'));
  t.after(() => rm(temporary,{recursive:true,force:true}));
  await cp(path.join(ROOT,'website'),path.join(temporary,'website'),{recursive:true,filter:source => !path.relative(path.join(ROOT,'website'),source).split(path.sep).includes('public')});
  await cp(path.join(ROOT,'assets/website'),path.join(temporary,'assets/website'),{recursive:true,filter:source => !source.includes('photos') && (!path.extname(source) || /^locale-(?:catalog|dynamic)\.js$/.test(path.basename(source)))});
  const run = spawnSync(process.execPath,[path.join(temporary,'website/generate.mjs')],{cwd:temporary,encoding:'utf8',env:{...process.env,CWS_PUBLIC_ORIGIN:ORIGIN,CWS_APP_ORIGIN:APP,CWS_PUBLIC_INDEXING:'true',CWS_VIDEO_UPLOAD_DATE:videoUploadDate}});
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

test('ordering stays on the public localized checkout before scripts load and tariffs describe four released modules',async t=>{
  const {directory,pages}=await generated(t);
  for(const [prefix,expected]of [['','4 modules'],['en/','4 modules'],['de/','4 Module']]){
    for (const page of pages.filter(page => !page.path.startsWith('/betalen/'))) {
      const source=await readFile(path.join(directory,prefix,page.file),'utf8');
      const links=[...source.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*\bdata-order-link\b/g)];
      assert.ok(links.length,page.path+' has an order link');
      for (const [,href] of links) assert.equal(new URL(decode(href),ORIGIN).href,ORIGIN+'/'+prefix+'betalen/');
    }
    const signup=await readFile(path.join(directory,prefix,'aanmelden/index.html'),'utf8');
    const protectedLinks=[...signup.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match=>new URL(decode(match[1]),ORIGIN)).filter(url=>url.origin===APP);
    assert.equal(protectedLinks.length,0,'No direct Access links before JavaScript loads');
    const signupLinks=[...signup.matchAll(/<a\b[^>]*data-signup-start[^>]*href="([^"]+)"/g)];
    assert.ok(signupLinks.length,'Account signup remains available');
    for(const [,href] of signupLinks){
      const chooser=new URL(decode(href),ORIGIN);
      assert.equal(chooser.origin+chooser.pathname,ORIGIN+'/'+prefix+'inloggen/');
      const target=new URL(chooser.searchParams.get('next'),APP);
      assert.equal(target.origin+target.pathname,APP+'/beheer/');
      assert.equal(target.searchParams.get('start'),'1');
      assert.equal(target.searchParams.get('lang'),prefix.slice(0,-1)||'nl');
    }
    const source=await readFile(path.join(directory,prefix,'tarieven/index.html'),'utf8');
    assert.ok(visibleText(source).includes(expected));
    assert.doesNotMatch(visibleText(source),/19 (?:modules|Module)/);
  }
});

test('published video metadata matches the 96-second edit and its versioned media', async t => {
  const videoUploadDate = '2026-12-03T20:00:00Z';
  const {directory} = await generated(t, {videoUploadDate});
  for (const prefix of ['', 'de/', 'en/']) {
    const source = await readFile(path.join(directory,prefix,'demo/index.html'),'utf8');
    const graph = JSON.parse(source.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
    const video = graph.find(entity=>entity['@type']==='VideoObject');
    assert.equal(video.duration,'PT96S');
    assert.equal(video.name, {'':'CWS Planning in 96 seconden','de/':'CWS Planning in 96 Sekunden','en/':'CWS Planning in 96 seconds'}[prefix]);
    assert.equal(video.uploadDate,videoUploadDate);
    assert.equal(video.inLanguage,'nl-NL','The film itself has Dutch on-screen text and captions');
    assert.equal(video.contentUrl,ORIGIN+'/assets/website/product-demo.mp4?v=20261229-bouw-r03');
    const poster=prefix?'/assets/website/product-demo-poster.'+prefix.slice(0,-1)+'.png?v=20261229-bouw-r03':'/assets/website/product-demo-poster.webp?v=20261229-bouw-r03';
    assert.equal(video.thumbnailUrl,ORIGIN+poster);
    assert.ok(source.includes('poster="'+poster+'"'),'The video preview uses the page language');
    const home=await readFile(path.join(directory,prefix,'index.html'),'utf8');
    assert.ok(home.includes('src="'+poster+'"'),'The homepage teaser uses the same localized preview');
    const config = JSON.parse(source.match(/<script type="application\/json" id="cws-public-config">([^<]+)<\/script>/)[1]);
    assert.equal(config.videoDuration,96);
    assert.deepEqual([...source.matchAll(/data-seek="([^"]+)"/g)].map(match=>Number(match[1])),[0,8,16,24,40,48]);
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
  const version = '20261216-revision-login-templates';
  const expectedVersion = asset => ['/site.js','/locale-catalog.js'].some(a=>asset.endsWith(a)) ? '20261229-bouw-r03' : asset.endsWith('/site.css') || asset.endsWith('/locale-dynamic.js') ? '20261218-r04-final' : version;
  for (const page of pages) {
    const source = await readFile(path.join(directory,page.file),'utf8');
    for (const asset of ['/assets/website/site.css','/js/core/locale.js','/assets/website/locale-catalog.js','/assets/website/locale-dynamic.js','/assets/website/locale-ui.js','/assets/website/site.js']) {
      const skip = !page.private && ['/assets/website/locale-catalog.js','/assets/website/locale-dynamic.js'].includes(asset);
      assert.equal(source.split(asset+'?v='+expectedVersion(asset)+'"').length - 1,skip ? 0 : 1,page.path+' loads expected '+asset);
      if (skip) assert.ok(!source.includes('src="'+asset));
    }
    for (const language of ['en','de']) {
      const localized = await readFile(path.join(directory,language,page.file),'utf8');
      for (const dict of ['locale-catalog','locale-dynamic']) {
        assert.equal(localized.split('/assets/website/'+dict+'.js?v='+expectedVersion('/'+dict+'.js')+'"').length-1,1,language+page.path+' loads '+dict);
      }
    }
    if (page.path === '/') {
      for (const language of ['nl','en','de']) {
        const home = language === 'nl' ? source : await readFile(path.join(directory,language,page.file),'utf8');
        assert.ok(home.includes('imagesrcset="/assets/website/planning-gantt-'+language+'-840.webp'+PRODUCT_IMAGE_VERSION+' 840w'));
        assert.ok(home.includes('srcset="/assets/website/product-demo-poster-'+language+'-800.webp?v=20261229-bouw-r03 800w'));
        assert.ok(!home.includes('__CWS_'));
      }
    }
    if (['/voor-wie/','/demo/'].includes(page.path)) assert.ok(source.includes('/assets/website/branches.js?v='+version+'"'));
  }
  for (const branch of branches) {
    const source = await readFile(path.join(directory,'voor-wie',branch.slug,'index.html'),'utf8');
    const projects = [...source.matchAll(/<article class="branch-project">[\s\S]*?<h3\b([^>]*)>([^<]+)<\/h3>/g)];
    assert.deepEqual(projects.map(match=>decode(match[2])),branch.projects);
    const phases = [...source.matchAll(/<article class="branch-workflow-step">[\s\S]*?<h3\b([^>]*)>([^<]+)<\/h3>/g)];
    assert.deepEqual(phases.map(match=>decode(match[2])),branch.phases);
    for (const match of projects) {
      assert.match(match[1],/\btranslate="no"/);
      assert.doesNotMatch(match[1],/data-cws-i18n/,'Fictional project names must match the demo');
    }
    for (const match of phases) {
      assert.match(match[1],/data-cws-i18n=/,'Workflow phases are authored interface text');
      assert.doesNotMatch(match[1],/translate="no"/);
    }
    const exercise = source.match(/<div class="branch-practice">([\s\S]*?)<\/div>/)?.[1];
    assert.ok(exercise?.includes('<strong translate="no">'+branch.projects[1]+'</strong>'));
    assert.match(exercise,/data-cws-i18n-node="[^>]*Open het voorbeeldproject/);
  }
});

test('all branch workflow headings and sector phase tags are localized in every public language', async t => {
  const {directory} = await generated(t);
  const branches = JSON.parse(await readFile(path.join(ROOT,'website/branches.json'),'utf8'));
  const translate = await loadWebsiteTranslations();
  for (const language of ['en','de','nl']) {
    const prefix = language === 'nl' ? '' : language;
    for (const branch of branches) {
      const source = await readFile(path.join(directory,prefix,'voor-wie',branch.slug,'index.html'),'utf8');
      const phases = [...source.matchAll(/<article class="branch-workflow-step">[\s\S]*?<h3\b([^>]*)>([^<]+)<\/h3>/g)];
      assert.deepEqual(phases.map(match=>decode(match[2])),branch.phases.map(phase=>translate(phase,language)),language+' '+branch.slug);
      for (const match of phases) assert.doesNotMatch(match[1],/translate="no"/);
      if (branch.slug === 'onderhoud' && language !== 'nl') {
        assert.deepEqual(phases.slice(1).map(match=>decode(match[2])),language==='en'
          ? ['Work preparation','Execution','Inspection and handover']
          : ['Arbeitsvorbereitung','Ausführung','Kontrolle und Übergabe']);
      }
    }
    for (const route of ['voor-wie','demo']) {
      const source = await readFile(path.join(directory,prefix,route,'index.html'),'utf8');
      const tags = [...source.matchAll(/<div class="branch-phase-tags">([\s\S]*?)<\/div>/g)];
      assert.equal(tags.length,branches.length,language+' '+route);
      const actual = tags.flatMap(match=>[...match[1].matchAll(/<span\b([^>]*)>([^<]+)<\/span>/g)].map(span=>{
        assert.doesNotMatch(span[1],/translate="no"/);
        return decode(span[2]);
      })).sort();
      const expected = branches.flatMap(branch=>branch.phases.slice(0,3).map(phase=>translate(phase,language))).sort();
      assert.deepEqual(actual,expected,language+' '+route);
    }
  }
});

test('public pages retain illustrative photography without stock-photo labels in any website language', async t => {
  const {directory,pages} = await generated(t);
  const forbidden = /stockfotografie|stock photography|stock images?|stock photos?|stockbeelden?|stockbilder?|symbolfoto/i;
  for (const language of ['nl','en','de']) for (const page of pages) {
    const source = await readFile(path.join(directory,language==='nl'?'':language,page.file),'utf8');
    assert.doesNotMatch(visibleText(source), forbidden, language+' '+page.path);
  }
  const css = await readFile(path.join(ROOT,'assets/website/site.css'),'utf8');
  assert.doesNotMatch(css,/\.hero-photo~\.container \.hero-note:after/,'No generated photo credit text');
  const branches = JSON.parse(await readFile(path.join(ROOT,'website/branches.json'),'utf8'));
  for (const language of ['nl','en','de']) for(const branch of branches){
    const source = await readFile(path.join(directory,language==='nl'?'':language,'voor-wie',branch.slug,'index.html'),'utf8');
    assert.match(source,/<figure class="branch-hero-image">[\s\S]*?<img\b[^>]+alt="/);
    assert.ok(visibleText(source).includes({nl:'Sfeerbeeld',en:'Illustrative image',de:'Illustratives Bild'}[language]));
    assert.ok(visibleText(source).includes(branch.projects[0]),'Demo project identification remains accurate');
  }
});

test('all public languages are complete static documents with self canonicals and reciprocal alternates', async t => {
  const {pages,directory} = await generated(t);
  const languages = ['nl','de','en'], publicPages = pages.filter(page=>!page.private);
  const paths = new Set(publicPages.map(page=>page.path));
  const titles = new Map(languages.map(language=>[language,new Set()]));
  const descriptions = new Map(languages.map(language=>[language,new Set()]));
  const expectedURLs = [];
  for (const page of publicPages) {
    const sourceNL = await readFile(path.join(directory,page.file),'utf8');
    const dutchDescription = decode(sourceNL.match(/<meta name="description" content="([^"]+)">/)[1]);
    for (const language of languages) {
      const route = language==='nl'?page.path:'/'+language+page.path;
      expectedURLs.push(ORIGIN+route);
      const file = language==='nl'?page.file:language+'/'+page.file;
      const source = await readFile(path.join(directory,file),'utf8');
      assert.match(source,new RegExp('<html lang="'+language+'" data-cws-static-locale="'+language+'">'));
      const title = decode(source.match(/<title\b[^>]*>([^<]+)<\/title>/)[1]);
      const description = decode(source.match(/<meta name="description" content="([^"]+)">/)[1]);
      assert.equal(titles.get(language).has(title),false,route+' has its own title');titles.get(language).add(title);
      assert.equal(descriptions.get(language).has(description),false,route+' has its own description');descriptions.get(language).add(description);
      if(language!=='nl')assert.notEqual(description,dutchDescription,route+' has a translated search description');
      assert.equal(decode(source.match(/<link rel="canonical" href="([^"]+)">/)[1]),ORIGIN+route);
      assert.equal(decode(source.match(/<meta property="og:url" content="([^"]+)">/)[1]),ORIGIN+route);
      assert.equal(decode(source.match(/<meta property="og:title" content="([^"]+)">/)[1]),title);
      const alternates=Object.fromEntries([...source.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(match=>[match[1],decode(match[2])]));
      assert.deepEqual(alternates,{nl:ORIGIN+page.path,de:ORIGIN+'/de'+page.path,en:ORIGIN+'/en'+page.path,'x-default':ORIGIN+page.path});
      const graph=JSON.parse(source.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
      const webpage=graph.find(item=>['WebPage','ContactPage'].includes(item['@type']));
      assert.equal(webpage.url,ORIGIN+route);assert.equal(webpage.name,title);assert.equal(webpage.description,description);
      assert.equal(webpage.inLanguage,{nl:'nl-NL',de:'de-DE',en:'en-GB'}[language]);
      const breadcrumb=graph.find(item=>item['@type']==='BreadcrumbList');
      if(breadcrumb)assert.ok(breadcrumb.itemListElement.every(item=>new URL(item.item).pathname.startsWith(language==='nl'?'/':'/'+language+'/')));
      const languageNavigation=source.match(/<nav class="footer-legal language-links"[^>]*>(.*?)<\/nav>/s)?.[1];
      assert.ok(languageNavigation,'Crawlable language links are visible without JavaScript');
      assert.equal([...languageNavigation.matchAll(/hreflang="/g)].length,3);
      assert.equal([...source.matchAll(/<h1(?:\s|>)/g)].length,1);
      // Check the actual static link targets, not a client-rendered DOM.
      for (const match of source.matchAll(/<a\b([^>]*?)href="([^"]+)"([^>]*)>/g)) {
        const href=decode(match[2]),target=new URL(href,ORIGIN+route);
        if(target.origin!==ORIGIN)continue;
        const basePath=target.pathname.replace(/^\/(?:de|en)(?=\/)/,'');
        if(paths.has(basePath)&&!((match[1]+match[3]).includes('hreflang=')))assert.equal(target.pathname,language==='nl'?basePath:'/'+language+basePath,route+' keeps its language in '+href);
        if(!paths.has(basePath))continue;
        const targetFile=path.join(directory,target.pathname.slice(1),'index.html');
        assert.ok((await stat(targetFile)).isFile(),route+' points to an emitted HTML document');
      }
    }
  }
  const sitemap=await readFile(path.join(directory,'sitemap.xml'),'utf8');
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]),expectedURLs);
  assert.equal(expectedURLs.length,96,'Only released customer features, including Planbord within Capacity, and public information enter the sitemap');
  assert.equal([...sitemap.matchAll(/<xhtml:link rel="alternate"/g)].length,expectedURLs.length*4);
  assert.match(sitemap,/xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/);
  for(const page of pages.filter(page=>page.private)){
    for(const language of ['de','en']){
      const source=await readFile(path.join(directory,language,page.file),'utf8');
      assert.match(source,new RegExp('<html lang="'+language+'" data-cws-static-locale="'+language+'">'));
      assert.ok(source.includes('<meta name="robots" content="noindex,follow">'));
      assert.ok(!sitemap.includes('<loc>'+ORIGIN+'/'+language+page.path+'</loc>'));
    }
  }
});

test('German and English landing content is rendered before JavaScript, with preserved fictional project identities',async t=>{
  const {directory}=await generated(t);
  const en=visibleText(await readFile(path.join(directory,'en/index.html'),'utf8'));
  const de=visibleText(await readFile(path.join(directory,'de/index.html'),'utf8'));
  assert.ok(en.includes('Project planning software for construction and fabrication. Schedule projects, people and department hours with Gantt in one overview.'));
  assert.ok(de.includes('Projektplanungssoftware für Bau und Fertigung. Planen Sie Projekte, Mitarbeitende und Abteilungsstunden mit Gantt in einer Übersicht.'));
  for(const content of [en,de])assert.ok(!content.includes('Eén heldere planning voor uw projecten, mensen en afdelingen.'));
  const englishFeatures=visibleText(await readFile(path.join(directory,'en/functies/projectplanning/index.html'),'utf8'));
  const germanFeatures=visibleText(await readFile(path.join(directory,'de/functies/projectplanning/index.html'),'utf8'));
  assert.ok(englishFeatures.includes('Project planning'));
  assert.ok(germanFeatures.includes('Projektplanung'));
  for(const [language,expectedText,expectedLink] of [
    ['en','Prices are shown above. Enable JavaScript to check current online ordering availability, or','request information'],
    ['de','Die Preise stehen oben. Aktivieren Sie JavaScript, um die aktuelle Verfügbarkeit der Online-Bestellung zu prüfen, oder','fordern Sie Informationen an']
  ]){
    const pricing=await readFile(path.join(directory,language,'tarieven/index.html'),'utf8');
    const fallback=pricing.match(/<noscript>(.*?)<\/noscript>/s)?.[1];
    assert.ok(fallback,'The no-JavaScript pricing fallback is retained');
    assert.ok(visibleText(fallback).includes(expectedText));
    assert.ok(visibleText(fallback).includes(expectedLink));
    assert.ok(!visibleText(fallback).includes('De tarieven staan hierboven'));
    assert.ok(fallback.includes('href="/'+language+'/contact/?interest=tarieven"'));
  }
  const branches=JSON.parse(await readFile(path.join(ROOT,'website/branches.json'),'utf8'));
  for(const language of ['en','de'])for(const branch of branches){
    const source=await readFile(path.join(directory,language,'voor-wie',branch.slug,'index.html'),'utf8');
    const visible=visibleText(source);
    for(const project of branch.projects)assert.ok(visible.includes(project),'Fixture identity is retained: '+project);
    assert.ok(source.includes('/'+language+'/demo/aanvragen/?sector='+branch.slug));
    assert.ok(source.includes(ORIGIN+'/'+language+'/inloggen/?next=%2Fbeheer%2F%3F'));
    assert.ok(!source.includes('href="'+APP+'/beheer/'));
  }
});

test('translated customer steps and legal information are complete static documents and remain noindex', async t => {
  const {directory} = await generated(t);
  const headings = {
    en:{'/demo/aanvragen/':'demo','/inloggen/':'secure login page','/aanmelden/':'company','/betalen/':'payment','/privacy/':'Privacy','/voorwaarden/':'Terms'},
    de:{'/demo/aanvragen/':'Demo','/inloggen/':'geschützten Anmeldeseite','/aanmelden/':'Unternehmen','/betalen/':'Zahlung','/privacy/':'Datenschutz','/voorwaarden/':'Bedingungen'},
  };
  for (const [language,routes] of Object.entries(headings)) for (const [route,word] of Object.entries(routes)) {
    const source=await readFile(path.join(directory,language,route.slice(1),'index.html'),'utf8');
    assert.ok(visibleText(source).toLowerCase().includes(word.toLowerCase()),language+route+' renders translated content without JavaScript');
    assert.ok(source.includes('<meta name="robots" content="noindex,follow">'));
    assert.ok(source.includes('"pageLanguage":"'+language+'"'));
  }
  for (const language of ['nl','en','de']) {
    const prefix=language==='nl'?'':language+'/';
    const features=await readFile(path.join(directory,prefix,'functies/index.html'),'utf8');
    assert.equal([...features.matchAll(/class="module-card"/g)].length,4);
    const video=await readFile(path.join(directory,prefix,'demo/index.html'),'utf8');
    const players = [...video.matchAll(/<video\b[^>]*>.*?<\/video>/gs)].map(m=>m[0]);
    assert.equal(players.length,2);
    for(const player of players) {
      const tracks=[...player.matchAll(/<track\b[^>]*>/g)].map(m=>m[0]);
      assert.equal(tracks.length,3);
      assert.deepEqual(tracks.map(track=>track.match(/srclang="([a-z]+)"/)[1]).sort(),['de','en','nl']);
      assert.deepEqual(tracks.filter(track=>track.includes(' default>')),tracks.filter(track=>track.includes('srclang="'+language+'"')));
    }
    for (const route of ['dashboard','transportplanning','rapporten']) {
      const source=await readFile(path.join(directory,prefix,'functies/modules',route,'index.html'),'utf8');
      assert.ok(source.includes('<meta name="robots" content="noindex,follow">'));
      assert.ok(visibleText(source).includes({nl:'In ontwikkeling',en:'In development',de:'In Entwicklung'}[language]));
    }
  }
});

test('textarea hints are translated in static HTML while entered text is preserved',async t=>{
  const {directory}=await generated(t);
  const expected={
    en:{'demo/aanvragen':'For example: the utilisation of our installation teams.',contact:'Briefly describe what you would like to discuss.'},
    de:{'demo/aanvragen':'Zum Beispiel: die Auslastung unserer Montageteams.',contact:'Beschreiben Sie kurz, was Sie besprechen möchten.'},
  };
  for(const [language,routes] of Object.entries(expected))for(const [route,placeholder] of Object.entries(routes)){
    const source=await readFile(path.join(directory,language,route,'index.html'),'utf8');
    const textarea=source.match(/<textarea\b[^>]*\bid="message"[^>]*>/)?.[0];
    assert.ok(textarea?.includes('data-cws-i18n-placeholder='),language+'/'+route+' binds its authored hint');
    assert.ok(textarea.includes('placeholder="'+placeholder+'"'),language+'/'+route+' serves the translated hint before scripts load');
  }
  const translate=await loadWebsiteTranslations();
  const source='<textarea placeholder="Vertel kort wat u wilt bespreken." data-cws-i18n-placeholder="Vertel kort wat u wilt bespreken.">Opslaan</textarea>';
  const rendered=translateAuthoredHTML(source,'de',translate);
  assert.ok(rendered.includes('placeholder="Beschreiben Sie kurz, was Sie besprechen möchten."'));
  assert.ok(rendered.endsWith('>Opslaan</textarea>'),'A customer value remains exact even when it matches an interface translation key');
});

test('localized Gantt captures, public provider information and links work before hydration', async t => {
  const {directory} = await generated(t);
  for (const language of ['nl', 'de', 'en']) {
    const prefix = language === 'nl' ? '' : language+'/';
    const source = await readFile(path.join(directory,prefix,'index.html'),'utf8');
    const capture = '/assets/website/planning-gantt-' + language + '.png';
    assert.ok(source.includes('href="'+capture+PRODUCT_IMAGE_VERSION+'" data-screen-link'));
    assert.ok(source.includes('src="'+capture+PRODUCT_IMAGE_VERSION+'"'));
    const bytes = await readFile(path.join(ROOT,capture));
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1680,800]);
    assert.ok(bytes.length < 250000);
    const optimized = capture.replace('.png', '.webp');
    const webp = await readFile(path.join(ROOT,optimized));
    assert.equal(webp.toString('ascii',12,16),'VP8L','Use lossless WebP to preserve small text');
    assert.ok(webp.length < bytes.length/2);
    assert.ok(source.includes('as="image" type="image/webp" href="'+optimized+PRODUCT_IMAGE_VERSION+'" fetchpriority="high"'));
    const responsive = optimized.replace('.webp','-840.webp')+PRODUCT_IMAGE_VERSION+' 840w, '+optimized+PRODUCT_IMAGE_VERSION+' 1680w';
    assert.ok(source.includes('<source type="image/webp" srcset="'+responsive+'"'));
    assert.ok(source.includes('imagesrcset="'+responsive+'"'));
    const viewport = source.indexOf('<meta name="viewport"');
    assert.ok(viewport >= 0 && viewport < source.indexOf('imagesrcset='));
    const mobileCapture = await readFile(path.join(ROOT,optimized.replace('.webp','-840.webp')));
    assert.equal(mobileCapture.toString('ascii',8,12),'WEBP');
    assert.ok(mobileCapture.length < webp.length);
    const graph = JSON.parse(source.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
    const app = graph.find(node => node['@type'] === 'SoftwareApplication');
    assert.equal(app.screenshot, ORIGIN+capture+PRODUCT_IMAGE_VERSION);
    assert.equal(app.url, ORIGIN+'/'+prefix);
    assert.equal(graph.find(node => node['@type'] === 'WebPage').mainEntity['@id'], app['@id']);
    assert.ok(source.includes('href="/'+prefix+'tarieven/"'));
    for (const route of ['','contact/','demo/','voor-wie/','voor-wie/staalbouwer/']) {
      const html = await readFile(path.join(directory,prefix,route,'index.html'),'utf8');
      assert.doesNotMatch(html, /planning-team|tel:\+31|PostalAddress|streetAddress|telephone":/);
      assert.match(html, /mailto:info@cws-planning\.nl/);
    }
  }
});


test('released Planbord is public within Capacity and mobile Gantt uses actual locale-specific captures',async t=>{
 const {pages,directory}=await generated(t);
 const page=pages.find(p=>p.path==='/functies/modules/planbord/');assert.equal(page.private,false);
 const expected={nl:['Planbord binnen Capaciteit','Tijd boven of tijd links','Werkvoorraad'],en:['Planning board within Capacity','Time across the top or down the left','Backlog'],de:['Plantafel unter Kapazität','Zeit oben oder links','Arbeitsvorrat']};
 for(const language of ['nl','en','de']){
  const prefix=language==='nl'?'':language+'/';
  const board=await readFile(path.join(directory,prefix,'functies/modules/planbord/index.html'),'utf8');
  for(const copy of expected[language])assert.ok(visibleText(board).includes(copy),language+' contains '+copy);
  assert.ok(board.includes('/assets/website/planning-planbord-'+language+'.png'+PRODUCT_IMAGE_VERSION));
  assert.ok(!board.includes('content="noindex,follow"'));
  for(const route of ['index.html','functies/index.html','functies/capaciteitsplanning/index.html']){
   const source=await readFile(path.join(directory,prefix,route),'utf8');
   assert.ok(source.includes('/'+prefix+'functies/modules/planbord/'));
  }
  const gantt=await readFile(path.join(directory,prefix,'functies/modules/gantt/index.html'),'utf8');
  assert.ok(gantt.includes('/assets/website/planning-gantt-mobile-'+language+'.png'+PRODUCT_IMAGE_VERSION));
 }
 // Every reference to each refreshed image must bypass the prior immutable URL,
 // including lightbox links, preload/srcset entries and structured screenshots.
 const expectedImages=new Set(['nl','en','de'].flatMap(language=>[
  'planning-gantt-'+language+'.png','planning-gantt-'+language+'.webp','planning-gantt-'+language+'-840.webp',
  'planning-planbord-'+language+'.png','planning-gantt-mobile-'+language+'.png'
 ])),seen=new Set();
 for(const language of ['nl','en','de'])for(const page of pages){
  const source=await readFile(path.join(directory,language==='nl'?'':language,page.file),'utf8');
  for(const match of source.matchAll(/\/assets\/website\/(planning-(?:gantt|planbord)[a-z0-9-]*\.(?:png|webp))([^\s"'<>]*)/g))if(expectedImages.has(match[1])){
   assert.equal(match[2],PRODUCT_IMAGE_VERSION,language+page.path+' versions '+match[1]);seen.add(match[1]);
  }
 }
 assert.deepEqual([...seen].sort(),[...expectedImages].sort(),'All fifteen refreshed product image URLs are versioned');
});

test('capacity guide and application module point to each other in the selected language within the page body', async t => {
  const { directory } = await generated(t);
  const guide = 'functies/capaciteitsplanning/', app = 'functies/modules/capaciteit/';
  for (const [prefix, label] of [['', 'Capaciteitsplanning per afdeling'], ['en/', 'Capacity planning by department'], ['de/', 'Kapazitätsplanung je Abteilung']]) {
    for (const [source, target] of [[app, guide], [guide, app]]) {
      const page = await readFile(path.join(directory, prefix, source, 'index.html'), 'utf8');
      const body = page.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
      assert.ok(body);
      const links = [...body.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs)];
      const link = links.find(([, href]) => href === '/' + prefix + target);
      assert.ok(link, prefix + source + ' → ' + target);
      if (target === guide) assert.equal(visibleText(link[2]), label);
    }
  }
});

test('P30 actual multi-project captures match the script, all delivered image bytes and localised homepage links',async t=>{
  const {createHash}=await import('node:crypto');
  const hash=async file=>createHash('sha256').update(await readFile(path.join(ROOT,file))).digest('hex');
  const metadata=JSON.parse(await readFile(path.join(ROOT,'docs/media/planning-release-captures.json'),'utf8'));
  assert.equal(metadata.captureScriptSha256,await hash('scripts/media/capture-release-products.mjs'));
  assert.equal(metadata.caseSourceSha256,await hash('website/example-project.mjs'));
  assert.equal(metadata.stateAdapterSha256,await hash('scripts/media/website-example-state.mjs'));
  assert.equal(metadata.origin,'isolated localhost only');
  assert.equal(Object.keys(metadata.assets).length,18);
  for(const [file,record] of Object.entries(metadata.assets))assert.equal(await hash('assets/website/'+file),record.sha256,file);
  assert.deepEqual(metadata.rows.map(r=>r.language),['nl','en','de']);
  const {directory}=await generated(t);
  for(const row of metadata.rows){
    assert.equal(row.pageErrors,0);
    const boardPng=await readFile(path.join(ROOT,'assets/website',row.board));
    assert.deepEqual(row.boardImageSize,{width:boardPng.readUInt32BE(16),height:boardPng.readUInt32BE(20)});
    assert.equal(row.boardRegion,'.dp-timeline');
    assert.equal(new Set(row.boardView.projects).size,2);
    assert.equal(row.boardView.jobs.length,5);
    assert.equal(new Set(row.heroView.people).size,4);
    assert.equal(row.case.id,'halls-example');
    assert.deepEqual(row.case.capacity,{available:32,required:16,assigned:13,unassigned:3});
    assert.deepEqual(row.heroView.projects,row.boardView.projects);
    const prefix=row.language==='nl'?'':row.language+'/';
    const home=await readFile(path.join(directory,prefix,'index.html'),'utf8');
    const section=home.match(/<section class="section release-planboard-section"[^>]*>(.*?)<\/section>/s)?.[1];
    assert.ok(section);
    assert.ok(section.includes(`width="${row.boardImageSize.width}" height="${row.boardImageSize.height}"`));
    for(const project of row.boardView.projects)assert.ok(section.includes(project));
    for(const img of [row.board,row.mobile])assert.ok(section.includes('href="/assets/website/'+img+PRODUCT_IMAGE_VERSION+'"'));
    for(const path of ['demo/','functies/modules/planbord/','functies/modules/gantt/'])assert.ok(section.includes('href="/'+prefix+path+'"'));
    assert.ok(home.indexOf(section)<home.indexOf('class="section home-video-section"'));
  }
});
