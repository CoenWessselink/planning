import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,cp,rm,readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {splitAppCatalogs} from '../../../scripts/split-app-catalogs.mjs';

const root=await mkdtemp(path.join(tmpdir(),'cws-locales-'));
after(()=>rm(root,{recursive:true,force:true}));
const documents=['index.html','app/index.html','layers/laag14_afdelingsplanning.html'];
for(const name of [...documents,'js/core/locale.js','js/core/locale-catalog.js']){
  const source=name==='app/index.html'?'index.html':name;
  await cp(new URL('../../../'+source,import.meta.url),path.join(root,name));
}
const read=file=>readFile(path.join(root,file),'utf8');
const {loader,paths}=await splitAppCatalogs(root);
const helper=await read(loader);
const chunks={en:await read(paths.en),de:await read(paths.de)};
const original=await read('js/core/locale-catalog.js');

test('shell and board share a hashed loader and both chunks preserve every authored translation',async()=>{
  for(const file of documents){
    const html=await read(file);
    assert.ok(html.includes('src="'+loader+'"'));
    assert.doesNotMatch(html,/core\/locale-catalog\.js/);
  }
  let source;
  vm.runInNewContext(original,{window:{CWSLocale:{register(data){source=data;}}}});
  for(const language of ['en','de']){
    let entries;
    vm.runInNewContext(chunks[language],{window:{CWSLocale:{registerCatalog(lang,data){
      assert.equal(lang,language);entries=data;
    }}}});
    assert.deepEqual(Object.keys(entries),Object.keys(source));
    for(const key of Object.keys(source))assert.equal(entries[key],source[key][language]);
    assert.ok(gzipSync(helper).length+gzipSync(chunks[language]).length<gzipSync(original).length);
  }
});

function setup(initial=''){
  const scripts=[],writes=[],events=[],timers=new Map();
  const document={documentElement:{},cookie:'',readyState:'loading',querySelectorAll:()=>[],
    addEventListener(){},createElement:()=>({remove(){}}),write:tag=>writes.push(tag),
    head:{append(script){scripts.push(script);}}};
  const page={document,location:new URL('https://app.cws-planning.com/'+initial),URL,Intl,
    history:{replaceState(...args){writes.push(args.at(-1));}},addEventListener(){},
    dispatchEvent:event=>events.push(event.detail.language),
    CustomEvent:class{constructor(type,options){this.detail=options.detail;}},
    setTimeout: (callback,ms)=>{timers.set(callback,ms);return callback;},clearTimeout:id=>timers.delete(id)};
  page.window=page;vm.createContext(page);vm.runInContext(helper,page);
  return {locale:page.CWSLocale,document,writes,events,scripts,timers,complete(language){
    vm.runInContext(chunks[language],page);
    scripts.findLast(script=>script.src===paths[language])?.onload?.();
  }};
}
const turn=()=>new Promise(resolve=>setImmediate(resolve));

test('initial Dutch fetches no dictionary, a selected language only its own',()=>{
  const nl=setup();
  assert.deepEqual(nl.writes,[]);assert.ok(nl.locale.ready());
  for(const lang of ['en','de']){
    const env=setup('?lang='+lang);
    assert.deepEqual(env.writes,['<script src="'+paths[lang]+'"></script>']);
    assert.throws(()=>env.locale.ready(),/unavailable/);
    env.complete(lang);assert.ok(env.locale.ready());
    assert.equal(env.locale.t('Opslaan'),lang==='de'?'Speichern':'Save');
  }
});

test('older downloads do not overwrite a newer choice or touch browser preferences',async()=>{
  const env=setup(),L=env.locale;
  assert.equal(L.set('de'),false);
  const old=L.setAsync('de');await turn();
  const active=L.setAsync('en');await turn();
  assert.deepEqual(env.scripts.map(script=>script.src),[paths.de,paths.en]);
  assert.equal(env.document.cookie,'');assert.equal(L.get(),'nl');
  env.complete('en');assert.equal(await active,true);
  env.complete('de');assert.equal(await old,false);
  assert.deepEqual(env.events,['en']);assert.equal(L.get(),'en');
  assert.match(env.document.cookie,/cws_language=en/);assert.equal(env.writes.length,1);
});

test('stale failed company preference cannot reject a subsequent successful explicit choice',async()=>{
  const env=setup(),L=env.locale;
  const old=L.usePreferenceAsync('de');
  const active=L.setAsync('en');await turn();
  env.complete('en');assert.equal(await active,true);
  env.scripts[0].onerror();assert.equal(await old,'en');
  assert.equal(await L.usePreferenceAsync('de'),'en');
});

test('deduplicates requests, times out and retries without prematurely saving a choice',async()=>{
  const env=setup(),L=env.locale;
  const first=L.setAsync('de');await turn();
  const second=L.setAsync('de');await turn();
  assert.equal(env.scripts.length,1);
  const [[timeout,delay]]=[...env.timers];assert.equal(delay,15000);timeout();
  assert.equal(await first,false);assert.equal(await second,false);
  assert.equal(env.document.cookie,'');assert.equal(L.hasPreference(),false);
  const retry=L.setAsync('de');await turn();
  assert.equal(env.scripts.length,2);env.complete('de');
  assert.equal(await retry,true);assert.equal(env.timers.size,0);
});

test('an editor opened during a download still blocks the pending language change',async()=>{
  const env=setup(),L=env.locale;
  let editing=false;
  const result=L.setAsync('de',{beforeChange:()=>!editing});await turn();
  editing=true;env.complete('de');
  assert.equal(await result,false);assert.equal(L.get(),'nl');assert.deepEqual(env.events,[]);
  assert.equal(await L.setAsync('de'),true);assert.equal(env.scripts.length,1);
});
