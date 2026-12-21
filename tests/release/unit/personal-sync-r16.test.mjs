import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync('js/core/personal-planning.js','utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const el=()=>({
  dataset:{}, children:[], append(...nodes){this.children.push(...nodes);},
  replaceChildren(){this.children=[];}, setAttribute(k,v){this[k]=v;}, removeAttribute(k){delete this[k];},
  closest(){return null;}, click(){this.onclick({stopPropagation(){}});}
});
function setup(server=new Map(),storage=new Map(),opts={}){
  const who={email:'private@example.test',companyId:'test-company',...opts};
  const calls=[],toasts=[],listeners={},status={companyId:who.companyId};
  const document={body:el(),hidden:false,getElementById:()=>null,createElement:el,createElementNS:el};
  const company={get:()=>who,async fetch(url,req){
    const screen=url.split('=')[1];
    calls.push({screen,...req});
    const result=(data,status=200)=>({ok:status===200,status,json:()=>structuredClone(data)});
    const prior=server.get(screen)||{version:0,settings:{}};
    if(req.method==='GET')return result(prior);
    if(company.beforeWrite)await company.beforeWrite(screen,req);
    const input=JSON.parse(req.body);
    if((server.get(screen)?.version||0)!==input.version)return result({code:'VERSION_CONFLICT'},409);
    const updated={version:input.version+1,settings:input.settings};
    server.set(screen,updated);
    return result(updated);
  }};
  const window={CWSCompany:company,document,UI:{toast:x=>toasts.push(x)},
    CWS:{getCurrentUser:()=>({email:who.email}),storageStatus:status},
    addEventListener:(type,fn)=>listeners[type]=fn};
  const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  runInNewContext(source,{parent:window,window,document,localStorage});
  const api=window.CWSPersonalPlanning;
  async function toggle(id){
    const host=el();
    api.pin(host,id,()=>{});
    host.children[0].click();
    await api.refresh();
  }
  async function visit(count,notes='',options={}){
    const rows=Array.from({length:count},(_,i)=>({id:'sensitive-task-'+i,name:'Customer task',notes:i?'':notes}));
    const render=()=>api.prepare({st:{},pid:'sensitive-project',model:{rows,...options},scheduleMap:{},viewing:true,render,clear(){}});
    render();
    await settle();
    const host=el();
    api.controls(host);
    return host.children[0]?.children.find(node=>node.dataset.personal==='changes')?.textContent||'';
  }
  return {api,who,company,calls,server,storage,toasts,listeners,status,toggle,visit,document};
}

test('Favorites are migrated from R15 and removals from another browser survive a later sync',async()=>{
  const a=setup();
  await a.toggle('sensitive-project');
  const storage=new Map([...a.storage].filter(([key])=>key.endsWith('.pins')));
  const b=setup(new Map(),storage);
  await b.api.refresh();
  assert.equal(b.server.get('personal-favorites').settings.favorites.length,1);
  assert.doesNotMatch(JSON.stringify([...b.server]),/sensitive|private|test-company/);
  const c=setup(b.server);
  await c.api.refresh();
  assert.ok(c.api.isFavorite('sensitive-project'));
  await c.toggle('sensitive-project');
  await b.api.refresh();
  assert.equal(b.api.isFavorite('sensitive-project'),false);
});
test('Version conflict merges a concurrent favorite from a different browser',async()=>{
  const a=setup(),b=setup(a.server);
  await Promise.all([a.api.refresh(),b.api.refresh()]);
  a.company.beforeWrite=async()=>{delete a.company.beforeWrite;await b.toggle('second');};
  await a.toggle('first');
  assert.equal(a.server.get('personal-favorites').settings.favorites.length,2);
  assert.ok(a.api.isFavorite('first')&&a.api.isFavorite('second'));
});
test('The previous account cannot change a newly selected company',async()=>{
  const a=setup();
  const host=el();
  a.api.pin(host,'A',()=>{});
  a.who.companyId='other';
  host.children[0].click();
  await settle();
  assert.equal(a.server.size,0);
  assert.equal(a.api.isFavorite('A'),false);
});
test('Demo, support, hidden and old revision visits never acknowledge live schedule changes',async()=>{
  for(const opts of [{demoSector:'demo'},{supportSession:{id:'s'}}]){
    const a=setup(new Map(),new Map(),opts);
    await a.visit(2);
    assert.equal(a.calls.length,0);
  }
  const b=setup();
  await b.visit(1,'',{_revision:true});
  await b.visit(1,'',{_previewOnly:true});
  b.document.hidden=true;
  await b.visit(1);
  assert.equal(b.calls.some(c=>c.screen.includes('visit')),false);
});
test('Changed task from another device appears once, using only checksums',async()=>{
  const a=setup();
  assert.equal(await a.visit(2,'first note'),'');
  const b=setup(a.server);
  assert.equal(await b.visit(2,'another note'),'Gewijzigd · 1');
  assert.doesNotMatch(JSON.stringify([...a.server]),/note|sensitive|Customer|private/);
  assert.equal(await setup(a.server).visit(2,'another note'),'');
});
test('Four thousand rows round-trip through bounded preference pages',async()=>{
  const a=setup();
  await a.visit(4000);
  const writes=a.calls.filter(c=>c.method==='PUT');
  assert.equal(writes.length,3);
  assert.ok(writes.every(c=>c.body.length<=64000));
  assert.equal(await setup(a.server).visit(4000,'changed'),'Gewijzigd · 1');
});
test('An interrupted page write retains the preceding complete baseline',async()=>{
  const a=setup();
  await a.visit(1700);
  const b=setup(a.server);
  b.company.beforeWrite=async screen=>{if(screen.endsWith('-0'))throw Error('offline');};
  await b.visit(1700,'different');
  assert.equal(b.toasts.length,1);
  assert.equal(await setup(a.server).visit(1700,'different'),'Gewijzigd · 1');
});
test('An offline favorite is preserved locally until a successful reconnect',async()=>{
  const a=setup();
  a.company.beforeWrite=async()=>{throw Error('offline');};
  await a.toggle('first');
  assert.ok(a.api.isFavorite('first'));
  assert.equal(a.server.size,0);
  delete a.company.beforeWrite;
  a.listeners.online();
  await a.api.refresh();
  assert.equal(a.server.get('personal-favorites').settings.favorites.length,1);
});
