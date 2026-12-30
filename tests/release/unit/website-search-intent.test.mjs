import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import test from 'node:test';
const root=new URL('../../../',import.meta.url);
const unescape=s=>s.replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'");

test('search landings publish the chosen language, one canonical identity and crawlable related workflows without JavaScript',async t=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'cws-intent-'));
  t.after(()=>rm(tmp,{recursive:true,force:true}));
  await cp(new URL('website/',root),path.join(tmp,'website'),{recursive:true,filter:f=>!f.includes('/public/')&&!f.endsWith('/public')});
  await cp(new URL('assets/website/',root),path.join(tmp,'assets/website'),{recursive:true,filter:f=>!path.extname(f)||/^locale-(?:catalog|dynamic)\.js$/.test(path.basename(f))});
  const result=spawnSync(process.execPath,['website/generate.mjs'],{cwd:tmp,encoding:'utf8',env:{...process.env,CWS_PUBLIC_ORIGIN:'https://www.cws-planning.com',CWS_APP_ORIGIN:'https://planning-cop.pages.dev',CWS_PUBLIC_INDEXING:'true'}});
  assert.equal(result.status,0,result.stderr);
  const intents=JSON.parse(await readFile(new URL('website/search-intent.json',root),'utf8'));
  const sitemap=await readFile(path.join(tmp,'website/public/sitemap.xml'),'utf8');
  const accepted=(await readFile(new URL('js/core/smart-import-formats.js',root),'utf8')).match(/const accepted='([^']+)'/)[1];
  const extensions=accepted.split(',').map(ext=>ext.slice(1).toUpperCase());
  const titles=new Set();
  for(const [route,locales] of Object.entries(intents))for(const lang of ['nl','de','en']){
    const authored=locales[lang],prefix=lang==='nl'?'':'/'+lang;
    const source=await readFile(path.join(tmp,'website/public',prefix+route,'index.html'),'utf8');
    if(route==='/functies/modules/gantt/') {
      const visible=source.split('<main')[1].split('</main>')[0].replace(/<[^>]+>/g,' ');
      assert.match(authored.title,/4D/);
      assert.match(visible, {nl:/apart venster op een tweede beeldscherm/,en:/separate window on a second screen/,de:/separaten Fenster auf einem zweiten Bildschirm/}[lang]);
      assert.match(visible, {nl:/gesynchroniseerd/,en:/stays in sync/,de:/synchronisiert/}[lang]);
      for(const token of [...extensions,'IFC','RVT','STEP','STP','Project XML','MPP14','Microsoft Project','Primavera P6','Asta Powerproject','GanttProject','WebM','MP4','HTML']){
        assert.match(visible,new RegExp('\\b'+token+'\\b','i'));
      }
      const features=await readFile(path.join(tmp,'website/public',prefix+'/functies/index.html'),'utf8');
      for(const anchor of ['4d-planning','import-export']){
        assert.ok(source.includes('id="'+anchor+'"'));
        assert.ok(features.includes('href="'+prefix+route+'#'+anchor+'"'));
      }
    }
    const canonical='https://www.cws-planning.com'+prefix+route;
    assert.equal(unescape(source.match(/<title[^>]*>([^<]+)<\/title>/)[1]),authored.title);
    assert.equal(titles.has(authored.title),false,'distinct localized titles');titles.add(authored.title);
    assert.ok(source.includes('<h1>'+authored.h1.replaceAll('&','&amp;')+'</h1>'));
    assert.equal([...source.matchAll(/<h1\b/g)].length,1);
    assert.ok(source.includes('data-cws-search-intent="20261219-r01"'));
    assert.ok(source.includes('<link rel="canonical" href="'+canonical+'">'));
    assert.ok(source.includes('<meta name="robots" content="index,follow,max-image-preview:large">'));
    assert.ok(sitemap.includes('<loc>'+canonical+'</loc><lastmod>2026-12-19</lastmod>'));
    const graph=JSON.parse(source.match(/<script type="application\/ld\+json">([^<]+)/)[1])['@graph'];
    assert.equal(graph.find(n=>n['@type']==='WebPage').name,authored.title);
    for(const linked of authored.links)assert.ok(source.includes('href="'+prefix+linked+'"'),'localized crawlable internal link '+lang+linked);
    assert.ok(!source.includes('data-cws-i18n="'+authored.h1+'"'),'authored heading is not overwritten by an older runtime translation');
  }
});
