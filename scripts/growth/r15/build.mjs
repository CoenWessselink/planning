import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const read=f=>fs.readFileSync(new URL('./'+f,import.meta.url),'utf8');
const data=JSON.parse(read('projects.json')),ids=data.map(p=>p.id);
const counts=[30,40,50,35,30,30,35,30,25,25];
assert.deepEqual(data.map(p=>p.tasks.length),counts);
assert.equal(new Set(ids).size,10);
export function localized(i){
 return data.map(p=>({...p,project:p.project[i],intro:p.intro[i],label:p.label[i],
    tasks:p.tasks.map(t=>({...t,name:t.name[i]})),crews:p.crews.map(c=>({...c,name:c.name[i]}))}));
}
export function catalog(projects=data){
 return read('model.js')+'\nwindow.CWSBuildProjects='+JSON.stringify(projects).replaceAll('<','\\u003c')+';\n';
}
export function appCatalog(out){
 fs.writeFileSync(path.join(out,'js/core/construction-catalog15.js'),catalog());
 const cacheTargets=['index.html','app/index.html','planning-delen/index.html','js/core/dayplanning-dialog-loader.js',
   'layers/laag3_projecten.html','layers/laag8_planbord.html','layers/laag10_instellingen.html','layers/laag14_afdelingsplanning.html','layers/laag18_mijn_werk.html'];
 for(const name of cacheTargets){
   const f=path.join(out,name),s=fs.readFileSync(f,'utf8');
   fs.writeFileSync(f,s.replace(/((?:personal-work|dayplanning_dialogs|dayplanning-dialog-loader|planning-share|trial-start|smart-import)\.js\?v=)[a-zA-Z0-9._-]+/g,(_,prefix)=>prefix+'20261229-build15'));
 }
}
export function reader(){
 const source=read('../../../js/core/import_excel.js');
 const end=source.indexOf('  function headerScore(');
 assert(end>0&&source.includes('      analyzeSheet(sheet);'));
 // Only the existing bounded workbook parser. No authenticated app UI or state.
 return source.slice(0,end).replace('window.CWS_ExcelImport =','window.CWS15Reader =').replace('      analyzeSheet(sheet);','')+'  return {parseWorkbook};\n})();\n';
}
const client=()=>['workbook.js','pdf.js','planner.js'].map(x=>read(x)).join('\n');
export function standalone(i,jspdf){
 const lang=['nl','en','de'][i];
 const code=jspdf+'\n;'+reader()+'\n'+catalog(localized(i))+client();
 return '<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CWS Planning · R15</title><style>body{margin:0;background:#eff5fb}#bouwplanning{min-height:100vh}'+read('planner.css')+'</style></head><body><main><section id="bouwplanning"></section></main><script>'+code.replace(/<\/script/gi,'<\\/script').replace("const rootURL=lang==='nl'?'/':'/'+lang+'/';","const rootURL='https://www.cws-planning.com/'+(lang==='nl'?'':lang+'/');")+'</script></body></html>';
}
export function construction(out){
 const folder='/assets/website/r15/',dest=path.join(out,folder),updates=new Set();
 fs.mkdirSync(dest,{recursive:true});
 const write=(f,v)=>fs.writeFileSync(path.join(dest,f),v);
 for(const name of ['jspdf.umd.min.js','LICENSE']){
   const file=name==='LICENSE'?'LICENSE':'dist/'+name;
   fs.copyFileSync(path.resolve('node_modules/jspdf',file),path.join(dest,name==='LICENSE'?'JSPDF-LICENSE.txt':name));
 }
 write('planner.css',read('planner.css'));write('planner.js',client());write('reader.js',reader());
 const css='<link rel="stylesheet" href="'+folder+'planner.css">';
 function apply(route,fn){
   const f=path.join(out,route,'index.html'),old=fs.readFileSync(f,'utf8');
   const h=fn(old);
   assert.notEqual(h,old,route);assert.equal(h.match(/<h1\b/g)?.length,1,route);
   fs.writeFileSync(f,h.replace('</head>',css+'</head>'));
   updates.add(route);
 }
 for(const [i,lang] of ['nl','en','de'].entries()){
   const t=s=>s.split('|')[i],prefix=i?'/'+lang+'/':'/',items=localized(i);
   const area=prefix+'functies/'+t('praktijkvoorbeelden|worked-examples|praxisbeispiele')+'/';
   write('catalog-'+lang+'.js',catalog(items));
   const link=p=>'<a href="'+prefix+'#bouwplanning?project='+p.id+'">'+p.label+' · '+p.tasks.length+' '+t('taken|tasks|Aufgaben')+' ↗</a>';
   const panel=projects=>'<aside class="b15-branch"><strong>'+t('Zelf een planning aanpassen|Try a schedule|Plan selbst anpassen')+'</strong><p>'+projects[0].intro+'</p><div class="b15-more">'+projects.map(link).join('')+'</div></aside>';
   apply(prefix,h=>{
     h=h.replace(/analytics\.js\?v=[a-zA-Z0-9._-]+/g,'analytics.js?v=20261229-build15');
     const src='<script defer src="/assets/website/r14/board.js"></script>';
     assert(h.includes(src));h=h.replace(src,'<script defer src="'+folder+'catalog-'+lang+'.js"></script><script defer src="'+folder+'planner.js"></script>');
     const hero=h.indexOf('<section class="hero hx-hero"'),show=h.indexOf('<div class="hx-showcase"',hero),end=h.indexOf('<dialog class="screen-dialog"',show);
     assert(hero>=0&&show>hero&&end>show);
     const proof=h.slice(hero,show).match(/<figure class="customer-proof"[\s\S]*?<\/figure>/)?.[0];
     assert(proof);
     const gallery=h.slice(show,end).trim().replace(/<\/div>\s*$/,'');
     const more=h.match(/<div class="bp-next">(.*?)<\/div>/)?.[1];assert(more);
     const extra='<div class="b15-extras"><div class="b15-more">'+more+'</div><div class="b15-steel"><div><h2>'+t('Zo plant een staalbouwer twee hallen|How a steel fabricator schedules two halls|Zwei Hallen im Stahlbau planen')+'</h2><p>'+t('Bekijk dezelfde twee hallen in het projectoverzicht, de Gantt-planning, de capaciteitsberekening en het planbord.|Follow the same two halls through projects, the Gantt chart, capacity and the board.|Verfolgen Sie beide Hallen in der Projektübersicht, im Gantt-Diagramm, in der Kapazität und auf der Plantafel.')+'</p></div>'+gallery+'</div></div>';
     h=h.slice(0,show).replace('class="hero hx-hero"','class="hero hx-hero b15-hero"')+'</div>'+h.slice(end);
     const marker='<section class="section cws-workflow cws-wf-full';
     const stop=h.lastIndexOf('</section>',h.indexOf(marker));
     assert(stop>h.indexOf('id="bouwplanning"'));
     h=h.slice(0,stop)+extra+h.slice(stop);
     assert(h.includes(extra));
     return h.replace(/(<a class="bp-jump" href="#bouwplanning"><svg.*?<\/svg>).*?<\/a>/s,'$1'+t('Kies uit 10 bouwplanningen|Explore 10 construction schedules|10 Bauzeitenpläne entdecken')+'</a>');
   });
   apply(area,h=>h.replace(/<p class="lead">.*?<\/p>/s,v=>v+panel(items)));
   for(const sector of new Set(items.map(p=>p.sector))){
     const matching=items.filter(p=>p.sector===sector);
     apply(prefix+'voor-wie/'+sector+'/',h=>h.replace(/(<section class="page-hero[\s\S]*?<\/section>)/,s=>s+panel(matching)));
   }
   for(const entry of fs.readdirSync(path.join(out,area),{withFileTypes:true})){
     if(!entry.isDirectory())continue;
     const route=area+entry.name+'/';
     const h=fs.readFileSync(path.join(out,route,'index.html'),'utf8');
     const id=h.match(/data-r14-trade="([^"]+)"/)?.[1];
     if(!id)continue;
     const example=items.find(p=>p.id===({renovatie:'renovation','timmer-houtbouw':'prefab',betonbouw:'hall',metselwerk:'housing',afbouw:'apartments',schilderwerk:'renovation',grondwerk:'civil',sloopwerk:'renovation',restauratie:'maintenance',isolatie:'envelope',kozijnen:'envelope','bestrating-terrein':'civil','productie-montage':'steel',interieurbouwer:'renovation',engineering:'hall'}[id]))||items.find(p=>p.sector===id);
     if(example)apply(route,s=>s.replace(/<p data-r14-trade="[^"]+">.*?<\/p>/s,x=>x+panel([example])));
   }
 }
 const sitemap=path.join(out,'sitemap.xml');
 let count=0;
 fs.writeFileSync(sitemap,fs.readFileSync(sitemap,'utf8').replace(/<url>\s*<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g,(item,loc)=>{
   if(!updates.has(new URL(loc).pathname))return item;
   count++;const date='<lastmod>2026-12-29</lastmod>';
   return item.includes('<lastmod>')?item.replace(/<lastmod>.*?<\/lastmod>/,date):item.replace('</loc>','</loc>'+date);
 }));
 assert.equal(count,process.env.CWS_PUBLIC_INDEXING==='true'?updates.size:0);
 console.log('R15 public projects: '+updates.size+' localized pages, 10 schedules, 330 tasks.');
}
