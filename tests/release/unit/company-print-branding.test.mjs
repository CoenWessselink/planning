import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const ORIGIN='https://planning.example.test';
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf9sAAAAASUVORK5CYII=';
const PNG_B='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const company=(id,name,logo='')=>({companyId:id,company:{id,name,settings:{}},logo});
const quietConsole={...console,warn(){}};

function harness(file){
  let selected=company('internal','CWS Planning');
  let reply=async()=>({ok:true,status:200,headers:{get:()=>selected?.companyId},blob:async()=>({type:'image/png',size:80,dataUrl:PNG})});
  const requests=[];
  const state={company:{name:'Tasche Staalbouw'},settings:{tables:{departments:[],employees:[],company:[{name:'Tasche Staalbouw'}]}},projects:{order:[],byId:{},deptHours:[]},resources:{order:[],byId:{}},departments:{order:[],byId:{}},gantt:{hoursByDay:{},sourcesByDay:{}},planningAssignments:[]};
  const fetch=async(url,options)=>{requests.push({url,options});return reply(url,options);};
  const owner={get:()=>selected,companyName:()=>selected?.company.name,logoUrl:()=>selected?.logo||'',fetch};
  const cws={getState:()=>state,getCompanyName:()=>state.company.name,getCompanyLogo:()=>'',getCurrentUser:()=>({name:''})};
  const document={readyState:'complete',addEventListener(){},querySelector(){return null;},getElementById(id){return ['boardWrap','chartPane','tableRows'].includes(id)?{}:null;}};
  const window={CWS:cws,CWSCompany:owner,location:{origin:ORIGIN},addEventListener(){},CWS_GANTT_PRINT_SOURCE:{getBwsPrintModel:()=>({project:{name:'Voorbeeldproject',client:'Klant'},rows:[],range:{start:'2026-12-01',end:'2026-12-10'}})}};
  window.parent=window;
  class FileReader{readAsDataURL(blob){this.result=blob.dataUrl;queueMicrotask(()=>this.onload());}}
  const context=vm.createContext({window,document,fetch,FileReader,URL,Date,Map,Set,Math,structuredClone,console:quietConsole});
  vm.runInContext(readFileSync(new URL('../../../js/core/'+file,import.meta.url),'utf8'),context);
  return {context,window,state,requests,setCompany:value=>{selected=value;},setReply:value=>{reply=value;},owner};
}

for(const file of ['gantt-r02-print.js','gantt_print_bws_a3_final.js']){
  test(file+': internal report keeps the legacy logo; customers get their own escaped name',async()=>{
    const h=harness(file),p=h.window.CWS_BWS_A3_PRINT;
    const internal=p.buildPrintModel();
    assert.equal(await p.resolveLogoDataUrl(internal),PNG);
    assert.equal(h.requests[0].url,ORIGIN+'/assets/tasche-logo.png');
    assert.equal(h.requests[0].options.headers['X-CWS-Company'],'internal');
    assert.match(p.buildPrintHtml(internal),/Tasche Staalbouw/);

    h.setCompany(company('co_customer','Klant & "Partners" <test>'));
    const external=p.buildPrintModel();
    external.company={name:'Tasche Staalbouw',logo:PNG};
    const html=p.buildPrintHtml(external);
    assert.match(html,/Klant &amp; &quot;Partners&quot; &lt;test&gt;/);
    assert.doesNotMatch(html,/Tasche Staalbouw|tasche-logo\.png|data:image/);
    assert.equal(await p.resolveLogoDataUrl(external),'');
    assert.equal(h.requests.length,1);
    assert.throws(()=>p.buildPrintHtml(internal),/bedrijfskeuze is gewijzigd/);
  });

  test(file+': logo cache is scoped to the current company and logo value',async()=>{
    const h=harness(file),p=h.window.CWS_BWS_A3_PRINT;
    h.setCompany(company('co_a','A',PNG));
    const a=p.buildPrintModel();
    await p.resolveLogoDataUrl(a);
    assert.ok(p.buildPrintHtml(a).includes(PNG));
    h.setCompany(company('co_b','B'));
    const b=p.buildPrintModel();
    assert.doesNotMatch(p.buildPrintHtml(b),/data:image/);
    h.setCompany(company('co_b','B',PNG_B));
    await p.resolveLogoDataUrl(b);
    const html=p.buildPrintHtml(b);
    assert.ok(html.includes(PNG_B));
    assert.ok(!html.includes(PNG));
  });

  test(file+': unsafe logos and missing tenant context never fall back to Tasche',async()=>{
    const h=harness(file),p=h.window.CWS_BWS_A3_PRINT;
    for(const logo of ['data:image/svg+xml;base64,PHN2Zy8+','https://outside.example/logo.png','javascript:alert(1)','/assets/tasche-logo.png','/api/files?id=one&preview=0','data:image/png;base64,AAA" onload="alert(1)']){
      h.setCompany(company('co_a','A',logo));
      const data=p.buildPrintModel();
      assert.equal(await p.resolveLogoDataUrl(data),'',logo);
      assert.doesNotMatch(p.buildPrintHtml(data),/data:image|<image|tasche-logo|onload=/);
    }
    h.setCompany(null);
    const data=p.buildPrintModel();
    assert.equal(await p.resolveLogoDataUrl(data),'');
    assert.match(p.buildPrintHtml(data),/>Bedrijf<\/text>/);
    assert.equal(h.requests.length,0);
  });

  test(file+': private file logo uses pinned company and discards a late result after switching',async()=>{
    const h=harness(file),p=h.window.CWS_BWS_A3_PRINT;
    h.setCompany(company('co_a','A','/api/files?id=logo-a&preview=1'));
    let finish;
    h.setReply(()=>new Promise(resolve=>{finish=resolve;}));
    const a=p.buildPrintModel(),pending=p.resolveLogoDataUrl(a);
    assert.equal(h.requests[0].options.headers['X-CWS-Company'],'co_a');
    assert.equal(h.requests[0].options.credentials,'same-origin');
    h.setCompany(company('co_b','B'));
    finish({ok:true,status:200,headers:{get:()=> 'co_a'},blob:async()=>({type:'image/png',size:80,dataUrl:PNG})});
    assert.equal(await pending,'');
    assert.doesNotMatch(p.buildPrintHtml(p.buildPrintModel()),/data:image/);
  });

  test(file+': iframe reads its parent company context and rejects wrong-company responses',async()=>{
    const h=harness(file),p=h.window.CWS_BWS_A3_PRINT;
    h.setCompany(company('co_a','Parent company','/api/files?id=logo-a&preview=1'));
    h.window.parent={CWSCompany:h.owner,CWS:h.window.CWS};
    delete h.window.CWSCompany;
    h.setReply(async()=>({ok:true,status:200,headers:{get:()=> 'co_other'},blob:async()=>({type:'image/png',size:80,dataUrl:PNG})}));
    const model=p.buildPrintModel();
    assert.equal(model.printCompanyId,'co_a');
    assert.equal(await p.resolveLogoDataUrl(model),'');
    assert.match(p.buildPrintHtml(model),/Parent company/);
  });
}

test('capacity report keeps internal branding but never uses legacy customer name or logo',()=>{
  const h=harness('capacity_print_tasche_a3_v161_core.js'),p=h.window.CWS_CapacityPrintTascheA3;
  const internal=p.buildPrintModel({today:'2026-12-01'});
  const internalHtml=p.renderHtml(internal);
  assert.match(internalHtml,/src="https:\/\/planning\.example\.test\/assets\/tasche-logo\.png"/);
  assert.match(internalHtml,/<h1>CAPACITEITSOVERZICHT<\/h1><div>Tasche Staalbouw<\/div>/);
  h.setCompany(company('co_customer','Klant & Partners'));
  const model=p.buildPrintModel({today:'2026-12-01'});
  const html=p.renderHtml(model);
  assert.match(html,/<h1>CAPACITEITSOVERZICHT<\/h1><div>Klant &amp; Partners<\/div>/);
  assert.doesNotMatch(html,/Tasche Staalbouw|tasche-logo\.png|<img /);
  assert.throws(()=>p.renderHtml(internal),/bedrijfskeuze is gewijzigd/);
  h.setCompany(company('co_customer','Klant & Partners','/api/files?id=customer-logo&preview=1'));
  assert.match(p.renderHtml(model),/src="https:\/\/planning\.example\.test\/api\/files\?id=customer-logo&amp;preview=1"/);
  h.setCompany(company('co_customer','Klant & Partners','data:image/svg+xml;base64,PHN2Zy8+'));
  assert.doesNotMatch(p.renderHtml(model),/<img /);
});

test('legacy Gantt print header uses parent context and escapes names without an internal fallback',()=>{
  const h=harness('gantt-r02-print.js');
  const source=readFileSync(new URL('../../../layers/laag4_gantt.html',import.meta.url),'utf8');
  const snippet=source.slice(source.indexOf('    function companyName(st){'),source.indexOf('    function safeFilePart(v){'));
  h.context.CWS=h.window.CWS;
  h.context.esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  vm.runInContext(snippet,h.context);
  assert.match(h.context.logoHtml(h.state),/tasche-logo\.png/);
  h.setCompany(company('co_customer','<& Customer','https://outside.example/logo.svg'));
  h.window.parent={CWSCompany:h.owner};
  delete h.window.CWSCompany;
  assert.equal(h.context.companyName(h.state),'<& Customer');
  assert.match(h.context.logoHtml(h.state),/>&lt;&amp;<\/div>/);
  assert.doesNotMatch(h.context.logoHtml(h.state),/<img|tasche|outside\.example/);
  h.setCompany(null);
  assert.equal(h.context.companyName(h.state),'Bedrijf');
  assert.doesNotMatch(h.context.logoHtml(h.state),/tasche/);
});

test('capacity print embeds its protected file before printing and keeps the company header pinned',async()=>{
  const h=harness('capacity_print_tasche_a3_v161_core.js'),p=h.window.CWS_CapacityPrintTascheA3;
  h.setCompany(company('co_customer','Klant','/api/files?id=customer-logo&preview=1'));
  let html='',prints=0;
  const frame={setAttribute(){},style:{},remove(){},contentDocument:{images:[],open(){},write(value){html=value;},close(){}},contentWindow:{focus(){},print(){prints++;}}};
  h.context.document.createElement=()=>frame;
  h.context.document.body={appendChild(){}};
  h.context.setTimeout=()=>0;
  h.context.alert=message=>assert.fail(message);
  const model=p.printCurrentDocument({today:'2026-12-01'});
  assert.equal(model.printCompanyId,'co_customer');
  await new Promise(setImmediate);
  assert.equal(prints,1);
  assert.ok(html.includes(PNG));
  assert.doesNotMatch(html,/tasche-logo\.png|src="https:\/\/planning\.example\.test\/api/);
  assert.equal(h.requests[0].options.headers['X-CWS-Company'],'co_customer');
});

test('capacity print aborts a pending protected-logo request after a company switch',async()=>{
  const h=harness('capacity_print_tasche_a3_v161_core.js'),p=h.window.CWS_CapacityPrintTascheA3;
  h.setCompany(company('co_a','A','/api/files?id=logo-a&preview=1'));
  let finish,frames=0,notice='';
  h.setReply(()=>new Promise(resolve=>{finish=resolve;}));
  h.context.document.createElement=()=>{frames++;throw new Error('No frame should be created');};
  h.context.alert=message=>{notice=message;};
  p.printCurrentDocument({today:'2026-12-01'});
  h.setCompany(company('co_b','B'));
  finish({ok:true,status:200,headers:{get:()=> 'co_a'},blob:async()=>({type:'image/png',size:80,dataUrl:PNG})});
  await new Promise(setImmediate);
  assert.equal(frames,0);
  assert.match(notice,/Controleer de bedrijfsomgeving/);
});

for(const file of ['gantt-r02-print.js','gantt_print_bws_a3_final.js','capacity_print_tasche_a3_v161_core.js'])test('R10 '+file+': permitted 2 MB raster is preserved and canonical clearing cannot revive an old inline logo',async()=>{
  const h=harness(file),p=h.window.CWS_BWS_A3_PRINT||h.window.CWS_CapacityPrintTascheA3;
  const large='data:image/png;base64,'+Buffer.alloc(2*1024*1024,65).toString('base64');
  h.setCompany(company('co_a','A','/api/files?id=large&preview=1'));
  h.setReply(async()=>({ok:true,status:200,headers:{get:()=> 'co_a'},blob:async()=>({type:'image/png',size:2*1024*1024,dataUrl:large})}));
  const model=p.buildPrintModel();assert.equal(await p.resolveLogoDataUrl(model),large);
  h.window.CWS.getCompanyLogo=()=>PNG;
  h.setCompany({...company('co_a','A','/assets/cws-mark.svg'),company:{id:'co_a',name:'A',settings:{logoFileId:''}}});
  const cleared=p.buildPrintModel();assert.equal(await p.resolveLogoDataUrl(cleared),'');
  const html=p.buildPrintHtml?p.buildPrintHtml(cleared):p.renderHtml(cleared);
  assert.ok(!html.includes(PNG));assert.ok(!html.includes(large));
});

for(const file of ['gantt-r02-print.js','gantt_print_bws_a3_final.js','capacity_print_tasche_a3_v161_core.js'])test('R10 '+file+': an explicitly removed internal logo stays removed in the print header',async()=>{
  const h=harness(file),p=h.window.CWS_BWS_A3_PRINT||h.window.CWS_CapacityPrintTascheA3;
  h.setCompany({...company('internal','Interne omgeving','/assets/cws-mark.svg'),company:{id:'internal',name:'Interne omgeving',settings:{logoFileId:''}}});
  h.window.CWS.getCompanyLogo=()=>PNG;
  const model=p.buildPrintModel();assert.equal(await p.resolveLogoDataUrl(model),'');
  const html=p.buildPrintHtml?p.buildPrintHtml(model):p.renderHtml(model);assert.doesNotMatch(html,/<image|<img|tasche-logo\.png/);assert.equal(h.requests.length,0);
});
