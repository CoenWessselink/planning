import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

function fixture(fetcher){
  let company={companyId:'A',company:{name:'Bedrijf A'}};
  const document={getElementById:()=>null};
  const window={CWS:{getState:()=>({projects:{byId:{}},ganttV2:{byProject:{}},resources:{order:[],byId:{}},departments:{order:[],byId:{}},gantt:{sourcesByDay:{}}})},CWSCompany:{get:()=>company,companyName:()=>company.company.name,fetch:fetcher},fetch:fetcher};
  vm.runInNewContext(fs.readFileSync('js/core/global_search.js','utf8'),{window,document,console,setTimeout,clearTimeout,AbortController,URL,Date,Map,Set,WeakSet});
  return {search:window.CWS_GlobalSearch,change:value=>{company=value;}};
}

test('globale zoekfunctie voegt meerdere documenten met hetzelfde project toe binnen het eigen bedrijf',async()=>{
  const scope=fixture(async(url,options)=>{assert.match(url,/q=Atlas/);assert.equal(options.cache,'no-store');return Response.json({companyId:'A',files:[{id:'one',name:'Atlas tekening.pdf',projectId:'P1',revision:'R02',type:'pdf'},{id:'two',name:'Atlas montage.pdf',projectId:'P1',revision:'R03',type:'pdf'}]});});
  await scope.search.searchDocuments('Atlas');
  const results=scope.search.buildResults('Atlas');assert.equal(results.length,2);assert.equal(results[0].type,'document');assert.equal(results[0].companyId,'A');assert.equal(results[0].defaultModule,'documenten');
  assert.equal(scope.search.buildResults('Orion').length,0,'oude zoektermresultaten verdwijnen direct');
  scope.change({companyId:'B',company:{name:'Bedrijf B'}});assert.equal(scope.search.buildResults('Atlas').length,0,'ander bedrijf ziet geen oude resultaten');
});

test('late zoekreacties of verkeerde bedrijfsmetadata mogen geen documentnamen tonen',async()=>{
  let resolve;
  const scope=fixture(()=>new Promise(done=>{resolve=done;}));
  const pending=scope.search.searchDocuments('Geheim');
  scope.change({companyId:'B',company:{name:'Bedrijf B'}});
  resolve(Response.json({companyId:'A',files:[{id:'secret',name:'Geheim.pdf'}]}));await pending;
  assert.equal(scope.search.buildResults('Geheim').length,0);
  const other=fixture(async()=>Response.json({companyId:'B',files:[{id:'secret',name:'Geheim.pdf'}]}));
  await other.search.searchDocuments('Geheim');assert.equal(other.search.buildResults('Geheim').length,0);
});

test('latere zoekopdracht blijft behouden wanneer een eerdere response later arriveert',async()=>{
  const resolvers=[];const scope=fixture(()=>new Promise(done=>resolvers.push(done)));
  const first=scope.search.searchDocuments('Atlas'),second=scope.search.searchDocuments('Orion');
  resolvers[1](Response.json({companyId:'A',files:[{id:'orion',name:'Orion.pdf'}]}));await second;
  resolvers[0](Response.json({companyId:'A',files:[{id:'atlas',name:'Atlas.pdf'}]}));await first;
  assert.equal(scope.search.buildResults('Orion').length,1);assert.equal(scope.search.buildResults('Atlas').length,0);
});

test('netwerkfout laat lokale resultaten bruikbaar en doet geen wijzigingsverzoek',async()=>{
  const scope=fixture(async(_,options)=>{assert.equal(options.method,undefined);return Response.json({error:'Niet bereikbaar'},{status:503});});
  assert.equal((await scope.search.searchDocuments('Atlas')).length,0);
  assert.equal(scope.search.buildResults('Atlas').length,0);
});
