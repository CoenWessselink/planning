import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source=await readFile(new URL('../../../js/core/mobile_adapter.js',import.meta.url),'utf8');
function node(){const classes=new Set();return{dataset:{},classes,classList:{add:(...values)=>values.forEach(v=>classes.add(v)),remove:(...values)=>values.forEach(v=>classes.delete(v)),toggle:(value,force)=>force?classes.add(value):classes.delete(value)}};}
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

test('live text changes do not rescan every chart control while a newly inserted dialog still receives enhancement',()=>{
  const parent=documentAt('https://planning.example.test/app/','https://planning.example.test/'),frame=documentAt('https://planning.example.test/layers/laag4_gantt.html');
  const observers=[],scheduled=[];let scans=0;
  frame.querySelectorAll=()=>{scans++;return [];};parent.getElementById=()=>({contentDocument:frame});
  class Observer{constructor(callback){observers.push(callback);}disconnect(){}observe(){}}
  const window={location:{href:parent.URL},innerWidth:1440,navigator:{maxTouchPoints:0}},adapter=vm.runInNewContext(source+'\nCWS_MobileAdapter;',{document:parent,window,URL,Node:Object,MutationObserver:Observer,requestAnimationFrame:callback=>scheduled.push(callback)});
  adapter.apply();assert.equal(observers.length,1);const before=scans;
  for(let n=0;n<61;n++)observers[0]([{addedNodes:[{nodeType:3,isConnected:true}]}]);
  assert.equal(scheduled.length,0);assert.equal(scans,before,'A moving duration/end-date label must not rescan the entire chart');
  observers[0]([{addedNodes:[{nodeType:1,isConnected:true}]}]);assert.equal(scheduled.length,1);scheduled.shift()();assert.ok(scans>before,'A newly inserted control or modal still receives accessibility and responsive enhancement');
});
