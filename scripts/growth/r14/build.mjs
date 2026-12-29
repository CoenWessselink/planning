import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {addBoard} from './home.mjs';
import {enrichTrades} from './trades.mjs';

export function addConstruction(out){
  addBoard(out);
  enrichTrades(out);
  const updated=new Set();
  for(const [i,base] of ['/','/en/','/de/'].entries()){
    const t=s=>s.split('|')[i];
    const branch=base+'voor-wie/', production=branch+'productie-montage/';
    const cases=base+'functies/'+t('praktijkvoorbeelden|worked-examples|praxisbeispiele')+'/';
    const branchFile=path.join(out,branch,'index.html');
    const before=fs.readFileSync(branchFile,'utf8');
    const title=t('Productie en montage|Production and installation|Fertigung und Montage');
    const copy=t('Controleer of de werkplaats alle onderdelen op tijd vrijgeeft voor transport en montage.|Check whether the workshop will release each component in time for transport and installation.|Prüfen Sie, ob die Werkstatt alle Teile rechtzeitig für Transport und Montage freigibt.');
    const example=cases+t('productie-en-montage|production-and-installation|fertigung-und-montage')+'/';
    const card='<article class="sector-card branch-card" data-sector-card="productie-montage" data-sector-category="maak" data-sector-search="'+(title+' '+copy).toLowerCase()+'">'+
      '<a class="branch-card-photo" href="'+production+'" tabindex="-1" aria-hidden="true"><img src="/assets/website/photos/planning-team-800.webp" loading="lazy" decoding="async" width="800" height="533" alt=""><span>'+title+'</span></a>'+
      '<div class="branch-card-body"><h3><a href="'+production+'">'+title+'</a></h3><p>'+copy+'</p><div class="branch-phase-tags">'+
      [t('Werkplaats|Workshop|Werkstatt'),'Transport',t('Montage|Installation|Montage')].map(s=>'<span>'+s+'</span>').join('')+
      '</div><div class="branch-card-actions"><a class="text-link" href="'+production+'">'+t('Bekijk de toepassing|See the workflow|Ablauf ansehen')+'</a>'+
      '<a class="branch-demo-link" href="'+example+'">'+t('Praktijkvoorbeeld|Worked example|Praxisbeispiel')+'</a></div></div></article>';
    const after=before.replace(/(<article class="sector-card branch-card" data-sector-card="staalbouwer".*?<\/article>)/s,'$1'+card)
      .replace(/(<p class="branch-count"[^>]*>)11 /,(_,open)=>open+'12 ');
    assert.equal(after.match(/data-sector-card="productie-montage"/g)?.length,1);
    fs.writeFileSync(branchFile,after);
    const file=path.join(out,cases,'index.html');
    const intro='<p><a class="text-link" href="'+base+'#bouwplanning">'+t('Bekijk de bouwplanning voor zes rijwoningen met 30 taken en twee afdrukvoorbeelden|See the six-house schedule with 30 tasks and two print previews|Bauzeitenplan für sechs Reihenhäuser mit 30 Aufgaben und zwei Druckansichten')+' →</a></p>';
    const h=fs.readFileSync(file,'utf8').replace(/(<p class="lead">.*?<\/p>)/s,'$1'+intro);
    assert.ok(h.includes(intro));
    fs.writeFileSync(file,h);
    for(const entry of fs.readdirSync(path.join(out,cases),{withFileTypes:true})){
      if(entry.isDirectory() && fs.readFileSync(path.join(out,cases,entry.name,'index.html'),'utf8').includes('data-r14-trade="'))updated.add(cases+entry.name+'/');
    }
    [base,branch,cases].forEach(url=>updated.add(url));
  }
  assert.equal(updated.size,81);
  const site=path.join(out,'sitemap.xml');
  let count=0;
  const map=fs.readFileSync(site,'utf8').replace(/<url>\s*<loc>(.*?)<\/loc>[\s\S]*?<\/url>/g,(entry,loc)=>{
    if(!updated.has(new URL(loc).pathname))return entry;
    count++;
    const stamp='<lastmod>2026-12-29</lastmod>';
    return entry.includes('<lastmod>')?entry.replace(/<lastmod>.*?<\/lastmod>/,stamp):entry.replace('</loc>','</loc>'+stamp);
  });
  assert.equal(count,process.env.CWS_PUBLIC_INDEXING==='true'?updated.size:0);
  fs.writeFileSync(site,map);
  console.log('R14: '+updated.size+' pages updated, including 3 homepages and 6 downloadable A3 examples.');
}
