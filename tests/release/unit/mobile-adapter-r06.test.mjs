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
  assert.equal(frame.links[0].href,'https://planning.example.test/css/r02.css?v=20261218-r04-final');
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

test('adapter skips live text and detached elements, coalescing inserted controls',()=>{
  const parent=documentAt('https://planning.example.test/app/','https://planning.example.test/');
  const frame=documentAt('https://planning.example.test/layers/laag4_gantt.html');
  const scheduled=[];
  let scans=0,notify;
  frame.querySelectorAll=()=>{scans++;return [];};
  parent.getElementById=()=>({contentDocument:frame});
  class Observer {
    constructor(callback){this.callback=callback;}
    disconnect(){notify=null;}
    observe(body){assert.equal(body,frame.body);notify=this.callback;}
  }
  const window={location:{href:parent.URL},innerWidth:1440,navigator:{maxTouchPoints:0}};
  const adapter=vm.runInNewContext(source+'\nCWS_MobileAdapter;',{
    document:parent,window,URL,Node:Object,MutationObserver:Observer,
    requestAnimationFrame:callback=>scheduled.push(callback)
  });
  adapter.apply();
  const before=scans;
  for(let n=0;n<61;n++) notify([{addedNodes:[{nodeType:3,isConnected:true}]}]);
  notify([{addedNodes:[{nodeType:1,isConnected:false}]}]);
  assert.equal(scheduled.length,0);
  assert.equal(scans,before);
  notify([{addedNodes:[]},{addedNodes:[{nodeType:3,isConnected:true},{nodeType:1,isConnected:true}]}]);
  notify([{addedNodes:[{nodeType:1,isConnected:true}]}]);
  assert.equal(scheduled.length,1);
  scheduled.shift()();
  assert.ok(scans>before);
});
