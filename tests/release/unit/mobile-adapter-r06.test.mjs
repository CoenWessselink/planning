import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source=await readFile(new URL('../../../js/core/mobile_adapter.js',import.meta.url),'utf8');
function node(){const classes=new Set();return{dataset:{},classes,classList:{add:(...values)=>values.forEach(v=>classes.add(v)),remove:(...values)=>values.forEach(v=>classes.delete(v))}};}
function documentAt(url,baseURI=url){
  const links=[];
  return{URL:url,baseURI,links,body:node(),documentElement:node(),head:{appendChild:link=>links.push(link)},
    createElement:()=>({dataset:{}}),querySelectorAll:()=>[],
    querySelector:selector=>selector.includes('css/r02.css')?links.find(link=>link.href.includes('css/r02.css'))||null:null};
}

test('R06 nested app shell resolves responsive CSS against its base and never loads CSS into transient frames',()=>{
  const parent=documentAt('https://planning.example.test/app/?app=dashboard','https://planning.example.test/');
  const window={location:{href:parent.URL},innerWidth:1440,navigator:{maxTouchPoints:0}};
  const adapter=vm.runInNewContext(source+'\nCWS_MobileAdapter;',{document:parent,window,URL});
  const frame=documentAt('https://planning.example.test/layers/laag9_dashboard.html');
  adapter.enhanceDocument(frame);
  assert.equal(frame.links.length,1);
  assert.equal(frame.links[0].href,'https://planning.example.test/css/r02.css?v=20261203-language-complete2');
  adapter.enhanceDocument(frame);
  assert.equal(frame.links.length,1,'Repeated enhancement must not issue another stylesheet load');
  for(const url of ['about:blank','about:srcdoc']){
    const transient=documentAt(url,parent.baseURI);
    adapter.enhanceDocument(transient);
    assert.equal(transient.links.length,0,'The inline loading screen must not request a stylesheet');
    assert.equal(transient.body.dataset.cwsViewport,'desktop');
    assert.ok(transient.body.classes.has('cws-responsive-frame'),'Other enhancement stays active');
  }
});
