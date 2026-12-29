import test from 'node:test';
import assert from 'node:assert/strict';
import {addCollaboration} from '../../../scripts/growth/collaboration.mjs';

const host='https://www.cws-planning.com';
const root=l=>l==='nl'?'/':'/'+l+'/';
const pages={
  nl:['planning-delen','planning-delen-opdrachtgever',/tegenvoorstel/i,/gratis/i,/abonnement/i],
  en:['share-project-schedules','share-schedules-with-clients',/propos|suggest/i,/free/i,/subscription/i],
  de:['projektplanung-teilen','planung-mit-auftraggebern-teilen',/Gegenvorschl|schlagen Sie einen (?:neuen Montagetermin|anderen Beginn oder ein anderes Ende) vor/i,/kostenlos/i,/Abo/]
};
const url=(lang,idx)=>root(lang)+'functies/'+pages[lang][idx]+'/';

function generate(l,index){
  const files=new Map(),extra=[],i=Object.keys(pages).indexOf(l);
  addCollaboration({l,index,root,host,extra,name:'CWS Planning',defaultLang:'nl',dir:'/assets/cws-growth/',
    readingURL:root(l)+'functies/',comparisonURL:root(l)+'functies/',image:'/example.webp',
    demo:root(l)+'demo/',price:root(l)+'tarieven/',t:s=>s.split('|')[i],write:(file,html)=>files.set(file,html)});
  return {files,extra};
}
for(const lang of Object.keys(pages)){
  test('Partner planning and guest replies · '+lang,()=>{
    const {files,extra}=generate(lang,true);
    const preview=generate(lang,false);
    assert.deepEqual(preview.extra,[]);
    const titles=new Set();
    for(const i of [0,1]){
      const route=url(lang,i),file=route+'index.html',html=files.get(file);
      assert.match(preview.files.get(file),/content="noindex,follow"/);
      assert.match(html,/content="index,follow,/);
      assert.equal(html.match(/<h1>/g)?.length,1);
      assert.doesNotMatch(html,/undefined|NaN|[?&](?:token|projectId|invite)=/);
      const item=extra.find(r=>r.loc===host+route);
      assert.ok(item?.lastmod);
      assert.ok(html.includes('rel="canonical" href="'+item.loc+'"'));
      for(const code of [...Object.keys(pages),'x-default']){
        const href=host+url(code==='x-default'?'nl':code,i);
        assert.equal(item.alternates[code],href);
        assert.ok(html.includes('hreflang="'+code+'" href="'+href+'"'));
      }
      const node=JSON.parse(html.match(/application\/ld\+json">([^<]+)</)[1])['@graph'][0];
      assert.equal(node.inLanguage,lang);
      assert.equal(node.url,item.loc);
      assert.equal(node.name,html.match(/<title>(.*?)<\/title>/)[1]);
      assert.equal(node.headline,html.match(/<h1>(.*?)<\/h1>/)[1]);
      assert.equal(node.description,html.match(/name="description" content="(.*?)"/)[1]);
      titles.add(node.name);
      const main=html.match(/<main>(.*?)<\/main>/s)[1];
      for(const word of pages[lang].slice(2))assert.match(main,word);
      const actions=main.match(/<section data-partner-planning>(.*?)<\/section>/s)[1];
      const inbox=root(lang)+'inloggen/?next='+encodeURIComponent('/ketenplanning/?lang='+lang);
      assert.ok(main.match(/<div class="hero">(.*?)<article>/s)[1].includes('href="'+inbox+'"'));
      for(const path of [url(lang,1-i),inbox,root(lang)+'tarieven/']){
        assert.ok(actions.includes('href="'+path+'"'));
      }
    }
    assert.equal(titles.size,2);
  });
}
