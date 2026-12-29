import { profile } from './analysis.js';

// Deliberate export allowlist. No source file, account, task links or work estimates.
const strings=['id','globalId','mark','name','kind','phase','position','grid','material','type','zone','level','partMark','assembly'];
const clean=v=>typeof v==='string'||typeof v==='number'?String(v).slice(0,512):'';
function describe(o){
  const item={profile:profile(o)};
  for(const field of strings)if(clean(o[field]))item[field]=clean(o[field]);
  for(const field of ['kg','length'])if(Number.isFinite(o[field]))item[field]=o[field];
  return item;
}

// A full block has a multiple of three bytes, so only the last block needs padding.
function binary(chunks,bytes) {
  for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
}

export async function offline({objects,grids=[],filename,documents=[],camera={},states=new Map(),snapshot,settings={}}){
  if(!objects?.length)throw new Error('Kies minstens één modelobject om te delen.');
  const result=await fetch(new URL('./viewer.js',import.meta.url),{mode:'same-origin'});
  const src=await result.text();
  if(!result.ok||!(/export\s+function\s+createViewer\b/.test(src))||/<\/script/i.test(src))
    throw new Error('De lokale 3D-weergave kon niet worden opgenomen. Vernieuw de pagina.');
  const viewer=src.replace(/export\s+function\s+createViewer\b/,'function createViewer');
  const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  const preview=typeof snapshot==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(snapshot)?snapshot:'';
  const fields=[...strings,'profile','kg','length'];
  const labels=Array.isArray(settings.labelFields)?settings.labelFields.filter(k=>fields.includes(k)):['mark'];
  const view={};
  for(const k of ['yaw','tilt','zoom','x','y'])if(Number.isFinite(camera?.[k]))view[k]=camera[k];
  if(camera?.pivot?.length===3&&camera.pivot.every(Number.isFinite))view.pivot=Array.from(camera.pivot);
  const clip=settings.clip;
  const cut=clip&&['x','y','z'].includes(clip.axis)&&Number.isFinite(clip.value)?
    {axis:clip.axis,value:clip.value,reverse:!!clip.reverse}:null;
  const data={name:clean(filename),view,cut,labels,labelsOn:settings.labels!==false&&settings.showLabels!==false,
    axesOn:settings.grids!==false&&settings.showGrids!==false,stage:clean(settings.stage),phase:clean(settings.phase),phaseMode:clean(settings.phaseMode),
    axes:grids.map(g=>({label:clean(g.label),points:g.points.map(p=>[+p[0],+p[1],+p[2]])})),objects:[],docs:[]};
  const chunks=[shell.replace('NONCE',nonce).replace('PREVIEW',preview?'<img alt="Opgeslagen modelbeeld" src="'+preview+'">':'')];
  // Review notes are private unless the sender explicitly included the checks map.
  const checks=Object.hasOwn(settings,'checks')?settings.checks:null;
  chunks.push('<script type="application/octet-stream" id="geometry">');
  for(const o of objects){
    const members=new Map(),state=states?.get(o.id);
    const item={...describe(o),members:[],meshes:[],state:['built','active','late','soon','future','review','hidden'].includes(state)?state:'built'};
    const color=settings.colors?.get?.(o.id),phase=clean(settings.proposals?.get?.(o.id));
    if(Number.isInteger(color))item.color=color&0xffffff;
    if(phase)item.phase=phase;
    const check=checks?.get?.(o.id);
    if(check){
      const status=['open','checked','attention'].includes(check.status)?check.status:'';
      const note=typeof check.note==='string'?check.note:'';
      if(status||note)item.check={status,note};
    }
    for(const m of o.meshes||[]){
      const p=m.positions,t=m.indices;
      if(!(p instanceof Float32Array)||!(t instanceof Uint32Array)||!p.length||!t.length||p.length%3||t.length%3)
        throw new Error('Een onderdeel bevat geen geldige, ingelezen driehoeken.');
      if(m.member&&!members.has(m.member.id))members.set(m.member.id,item.members.push(describe(m.member))-1);
      item.meshes.push([p.length,t.length,m.member?members.get(m.member.id):-1]);
      // Each position and index triple spans 12 bytes. Exclude unused bytes of subviews.
      binary(chunks,new Uint8Array(p.buffer,p.byteOffset,p.byteLength));
      binary(chunks,new Uint8Array(t.buffer,t.byteOffset,t.byteLength));
    }
    data.objects.push(item);
  }
  chunks.push('</script>');
  for(const {file,ids=[],phase} of documents){
    if(!(file instanceof Blob)||!/^%PDF-/.test(await file.slice(0,8).text()))throw new Error('Alleen geldige PDF-bijlagen kunnen worden ingesloten.');
    const i=data.docs.length;
    data.docs.push({name:clean(file.name)||'Tekening.pdf',ids:Array.from(ids,clean),phase:clean(phase)});
    chunks.push('<script type="application/octet-stream" id="pdf'+i+'">');
    binary(chunks,new Uint8Array(await file.arrayBuffer()));
    chunks.push('</script>');
  }
  chunks.push('<script type="application/json" id="payload">',JSON.stringify(data).replaceAll('<','\\u003c'),'</script>',
    '<script nonce="'+nonce+'">\n"use strict";\n',viewer,'\n(',start.toString(),')(createViewer);\n</script></body></html>');
  return new Blob(chunks,{type:'text/html;charset=utf-8'});
}

// Serialized into the file and intentionally independent of the app's modules and services.
function start(createViewer){
  const el=id=>document.getElementById(id);
  const node=(parent,tag,value,cls)=>{
    const n=document.createElement(tag);n.textContent=value??'';if(cls)n.className=cls;parent.append(n);return n;
  };
  function bytes(id){
    const s=el(id).textContent;
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
    const out=new Uint8Array(s.length/4*3-(s.endsWith('==')?2:s.endsWith('=')?1:0));
    let offset=0;
    for(let i=0;i<s.length;i+=32768){
      const str=atob(s.slice(i,i+32768));
      for(let j=0;j<str.length;j++)out[offset++]=str.charCodeAt(j);
    }
    return out;
  }
  const data=JSON.parse(el('payload').textContent);el('payload').remove();
  el('title').textContent=document.title=data.name||'Montageviewer';
  const buffer=bytes('geometry').buffer;el('geometry').remove();
  const parts=[],owners=new Map(),names={mark:'Merk',profile:'Profiel',name:'Naam',phase:'Fase',grid:'Stramien',
    position:'Positie',material:'Materiaal',length:'Lengte',kg:'Gewicht',kind:'Klasse',type:'Type',zone:'Zone',
    level:'Niveau',assembly:'Samenstelling',partMark:'Deelmerk',id:'Objectcode',globalId:'IFC-GUID'};
  const pretty=(o,k)=>k==='length'||k==='kg'?Number.isFinite(o[k])?o[k].toLocaleString('nl-NL',{maximumFractionDigits:3})+(k==='kg'?' kg':' m'):'':o[k]||'';
  const title=o=>[o.mark,o.name].filter(Boolean).join(' · ')||o.id;
  const summary=o=>Object.keys(names).map(k=>o[k]).join(' ').toLowerCase();
  let offset=0;
  for(const o of data.objects){
    const groups=new Map(),b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
    for(const [nv,ni,member] of o.meshes){
      const positions=new Float32Array(buffer,offset,nv);offset+=nv*4;
      const indices=new Uint32Array(buffer,offset,ni);offset+=ni*4;
      if(!groups.has(member)){
        const part={id:String(parts.length),meshes:[]};
        groups.set(member,part);parts.push(part);owners.set(part.id,{o,member:o.members[member]});
      }
      groups.get(member).meshes.push({positions,indices});
      for(let i=0;i<nv;i+=3)for(let k=0;k<3;k++){
        b[k]=Math.min(b[k],positions[i+k]);b[3+k]=Math.max(b[3+k],positions[i+k]);
      }
    }
    o.center=[0,1,2].map(k=>(b[k]+b[k+3])/2);
    o.parts=[...groups.values()].map(p=>p.id);
    o.search=[summary(o),...o.members.map(summary)].join(' ');
    delete o.meshes;
  }
  const phases=[...new Set(data.objects.map(o=>o.phase).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl',{numeric:true}));
  const phaseIndex=new Map(phases.map((p,i)=>[p,i]));
  const phase=el('phase'),search=el('search'),schedule=el('schedule');
  for(const p of phases)phase.add(new Option('Fase '+p,p));
  const timeline=!['phase','material','steel','revision'].includes(data.stage);
  if(!timeline)el('scheduleTitle').textContent='Opgeslagen stand';
  el('grid').disabled=!data.axes.length;
  let selected=null,memberId='',isolate=false,visible=[],shown=new Map(),pending=0;
  const viewer=createViewer(el('model'),id=>select(owners.get(id).o,id),{
    camera(){el('loading').hidden=true;labelSoon();},
    measure({distance}){el('measureInfo').textContent=distance===null?'Tik op het tweede punt':distance.toLocaleString('nl-NL',{maximumFractionDigits:3})+' m';}
  });
  viewer.load(parts,data.axes);
  function restore(){
    search.value='';
    phase.value=data.stage==='phase'&&data.phaseMode!=='free'&&phaseIndex.has(data.phase)?data.phase:'';
    el('through').checked=data.phaseMode==='through';
    schedule.checked=true;
    el('grid').checked=data.axesOn;
    el('labels').checked=data.labelsOn&&data.labels.length>0;
    viewer.restore(data.view);viewer.setGrids(data.axesOn);viewer.clip(data.cut);
    select(null);
  }
  function labelSoon(){
    if(!pending)pending=requestAnimationFrame(()=>{
      pending=0;
      const layer=el('tags');layer.replaceChildren();
      if(!el('labels').checked)return;
      const occupied=[],w=layer.clientWidth,h=layer.clientHeight;
      for(const o of selected?[selected,...visible]:visible){
        if(occupied.length>=56)break;
        const pos=viewer.project(o.center);
        if(!pos)continue;
        const [x,y]=pos;
        if(x<28||y<14||x>w-28||y>h-14||occupied.some(([a,b])=>Math.abs(a-x)<115&&Math.abs(b-y)<28))continue;
        const line=data.labels.map(k=>pretty(o,k)).filter(Boolean).join(' · ')||o.mark;
        if(!line)continue;
        const tag=node(layer,'span',line,o===selected?'chosen':'');
        tag.style.left=x+'px';tag.style.top=y+'px';occupied.push(pos);
      }
    });
  }
  function docList(){
    const host=el('docs');host.replaceChildren();
    data.docs.forEach((d,i)=>{
      const linked=selected?(d.ids.includes(selected.id)||d.ids.includes(owners.get(memberId)?.member?.id)||d.phase&&d.phase===selected.phase):
        phase.value&&phase.value===d.phase;
      const a=node(host,'a',(linked?'Gekoppeld · ':'')+d.name+(d.phase?' · Fase '+d.phase:''),linked?'linked':'');
      a.href='#';a.download=d.name.replace(/[\\/\x00-\x1f]/g,'_').replace(/(?:\.pdf)?$/i,'.pdf');
      a.onclick=()=>{
        if(!d.url)d.url=URL.createObjectURL(new Blob([bytes('pdf'+i)],{type:'application/pdf'}));
        a.href=d.url;
      };
    });
  }
  function details(){
    const panel=el('detail');panel.replaceChildren();
    if(selected){
      const member=owners.get(memberId)?.member;
      const o=member||selected;
      if(member){
        const back=node(panel,'button','← '+title(selected),'back');back.onclick=()=>select(selected);
      }
      node(panel,'h2',title(o));
      const dl=node(panel,'dl');
      if(!member&&selected.check){
        const {status,note}=selected.check;
        const label={open:'Open',checked:'Gecontroleerd',attention:'Aandacht nodig'}[status];
        if(label){node(dl,'dt','Controle');node(dl,'dd',label);}
        if(note){node(dl,'dt','Opmerking');node(dl,'dd',note,'check-note');}
      }
      for(const k of Object.keys(names)){
        if(['name','mark'].includes(k)||!pretty(o,k)||(k==='position'&&o.grid===o.position))continue;
        node(dl,'dt',names[k]);node(dl,'dd',pretty(o,k));
      }
      const row=node(panel,'div',null,'row');
      node(row,'button','In beeld').onclick=()=>viewer.focus(memberId?[memberId]:selected.parts);
      node(row,'button',isolate?'Alles tonen':'Isoleer').onclick=()=>{isolate=!isolate;refresh();};
      node(row,'button','Sluit').onclick=()=>select(null);
      if(!member&&selected.members.length){
        const list=node(panel,'details');
        node(list,'summary',selected.members.length+' onderdelen');
        for(const id of selected.parts){
          const m=owners.get(id).member;
          if(m)node(list,'button',title(m),'item').onclick=()=>select(selected,id);
        }
      }
    }
    docList();
  }
  function select(o,id=''){
    if(selected!==o||id!==memberId)isolate=false;
    selected=o;memberId=owners.get(id)?.member?id:'';
    if(!o)isolate=false;
    refresh();
  }
  function refresh(){
    visible=[];shown=new Map();
    const words=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const p=phase.value,limit=phaseIndex.get(p),colors=new Map();
    for(const o of data.objects){
      const state=schedule.checked?o.state:'built';
      const allowed=state!=='hidden'&&(!p||o.phase===p||(el('through').checked&&o.phase&&phaseIndex.get(o.phase)<limit))&&
        words.every(w=>o.search.includes(w))&&(!isolate||selected===o);
      if(allowed)visible.push(o);
      for(const id of o.parts){
        shown.set(id,allowed&&(!isolate||!memberId||memberId===id)?state:'hidden');
        if(schedule.checked&&o.color!=null)colors.set(id,o.color);
      }
    }
    viewer.update(shown,memberId||null,selected&&!memberId?new Set(selected.parts):null,colors);
    el('count').textContent=visible.length+' van '+data.objects.length+' objecten';
    const list=el('list');list.replaceChildren();
    for(const o of visible.slice(0,80)){
      const b=node(list,'button',title(o),'item'+(o===selected?' chosen':''));
      node(b,'small',[o.phase?'Fase '+o.phase:'',o.profile,o.grid].filter(Boolean).join(' · '));
      b.onclick=()=>select(o);
    }
    if(visible.length>80)node(list,'small','Eerste 80 resultaten. Verfijn je zoekopdracht.');
    el('legend').hidden=!schedule.checked||!timeline;
    details();labelSoon();
  }
  for(const id of ['search','phase','through','schedule'])el(id).oninput=()=>{
    if(data.stage==='phase'&&(id==='phase'||id==='through'))schedule.checked=false;
    select(null);
  };
  for(const id of ['prev','next'])el(id).onclick=()=>{
    phase.selectedIndex=Math.max(0,Math.min(phase.options.length-1,phase.selectedIndex+(id==='prev'?-1:1)));phase.oninput();
  };
  el('home').onclick=()=>{viewer.home();viewer.clip(null);select(null);};
  el('restore').onclick=restore;
  el('top').onclick=()=>viewer.view('top');
  el('front').onclick=()=>viewer.view('front');
  if(typeof viewer.zoom==='function'){
    for(const [id,symbol,label,factor] of [['zoomIn','+','Inzoomen',1.25],['zoomOut','−','Uitzoomen',0.8]]){
      const button=node(el('home').parentElement,'button',symbol,'zoom');
      button.id=id;button.title=label;button.setAttribute('aria-label',label);
      button.onclick=()=>viewer.zoom(factor);
    }
  }
  el('grid').onchange=()=>viewer.setGrids(el('grid').checked);
  el('labels').onchange=labelSoon;
  el('measure').onchange=()=>{viewer.mode(el('measure').checked?'measure':'orbit');el('measureInfo').textContent=el('measure').checked?'Tik op het eerste punt':'';};
  el('docsPanel').hidden=!data.docs.length;
  el('docsPanel').open=!!data.docs.length;
  el('docCount').textContent='PDF-bijlagen ('+data.docs.length+')';
  restore();
}

const shell=`<!doctype html>
<html lang="nl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-NONCE'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>Montageviewer</title><style>
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto 1fr;height:100vh;height:100dvh;color:#193857;background:#fff;font:14px/1.4 system-ui,sans-serif}
header,nav,.row,.tools,#legend{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
header{padding:10px 16px;background:#102e4c;color:white;gap:12px;flex-wrap:nowrap}
header strong{flex:none;color:#9be0d5;font-weight:750}
header b{font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
header span{flex:none;font-size:12px;color:#c5d5e4}
nav{padding:8px 14px;border-bottom:1px solid #d5e0e9;gap:12px}
button,input,select{font:inherit;color:inherit;accent-color:#086dd5}
button,input[type=search],select{border:1px solid #c6d5e2;border-radius:7px;background:white;padding:7px 10px;max-width:100%;min-width:0}
button,select,label,summary{cursor:pointer}button:hover,.chosen{background:#e5f3ff;border-color:#76b9ed}
label{display:flex;align-items:center;gap:4px;padding-block:5px}
main{display:grid;grid-template-columns:1fr minmax(270px,310px);min-height:0}
#scene{position:relative;min-width:0;min-height:0;overflow:hidden;background:#f2f6fb}
#model,#tags,#loading{position:absolute;inset:0}
#tags,#legend,#measureInfo{pointer-events:none}
#tags span{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:112px;background:#fffef0ed;border-radius:4px;padding:2px 6px;font-size:11px;border:1px solid #b5c5d5}
#tags span.chosen{color:white;background:#066c8e}
#loading{z-index:5;display:flex;align-items:center;justify-content:center;flex-direction:column;background:#f2f6fb;text-align:center;padding:12px}
#loading img{width:100%;height:auto;max-height:85%;object-fit:contain}
.tools,#measureInfo,#legend{position:absolute;left:12px;margin:0;padding:5px 8px;background:#fffffff5;border-radius:8px;box-shadow:0 1px 5px #223a5f18;font-size:12px}
.tools{top:12px;max-width:calc(100% - 24px)}
.tools button{padding:5px 8px}
.tools .zoom{min-width:32px;font-size:17px;line-height:1;font-weight:600}
#measureInfo{bottom:59px;font-weight:600}#measureInfo:empty{display:none}
#legend{bottom:12px;gap:10px;max-width:calc(100% - 24px)}
#legend span:before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--tone);margin-right:4px}
aside{padding:14px;min-height:0;overflow:auto;border-left:1px solid #d5e0e9}
input[type=search]{width:100%;margin-bottom:10px}
h2{font-size:16px;margin:4px 0 7px;overflow-wrap:anywhere}
small,#count,dt{color:#5d7186;font-size:12px}#count{display:block;margin-bottom:8px}
dl{display:grid;grid-template-columns:94px 1fr;gap:4px 6px;margin:6px 0 10px}
dd{margin:0;overflow-wrap:anywhere}
.check-note{white-space:pre-wrap}
aside button{font-size:13px}.back{border:none;padding:3px 0;color:#006bb6}
.item{display:block;width:100%;text-align:left;margin-bottom:4px;overflow-wrap:anywhere}
.item small{display:block}
#detail:not(:empty),details{border-bottom:1px solid #d5e0e9;margin-bottom:12px;padding-bottom:12px}
details{margin-top:10px}summary{font-weight:650;margin-bottom:5px}
a{display:block;color:#0869b3;padding:6px 0;overflow-wrap:anywhere}.linked{font-weight:650}
@media(max-width:740px){
 header{padding:8px 10px;gap:8px}header strong{font-size:12px}nav{gap:4px 9px;padding:6px 8px;font-size:12px}
 nav .row{flex:1 1 100%;min-width:0;flex-wrap:nowrap}select{flex:1}
 main{grid-template-columns:1fr;grid-template-rows:minmax(0,1.8fr) minmax(0,1fr)}
 aside{padding:10px 12px;border-left:none;border-top:1px solid #d5e0e9}
 .tools{top:6px;left:6px;gap:4px;font-size:11px;padding:3px;max-width:calc(100% - 12px)}
 .tools button{padding:5px 6px}#legend{left:6px;bottom:6px;gap:5px;font-size:10px}
}
@media(max-height:500px) and (orientation:landscape){
 main{grid-template-columns:1fr 240px;grid-template-rows:1fr}nav .row{flex:1 1 auto}
}
</style><noscript><style>
body{display:flex;flex-direction:column}nav,aside,.tools{display:none}main{display:flex;flex:1}#scene{flex:1}
</style></noscript></head>
<body>
<header><strong>CWS · Montage</strong><b id="title">Montageviewer</b><span>Offline</span></header>
<nav aria-label="Modelinstellingen">
<div class="row"><button id="prev" aria-label="Vorige fase">‹</button><select id="phase" aria-label="Fase"><option value="">Alle fasen</option></select><button id="next" aria-label="Volgende fase">›</button>
<label><input id="through" type="checkbox">t/m fase</label></div>
<label><input id="schedule" type="checkbox"><span id="scheduleTitle">Planning</span></label><label><input id="grid" type="checkbox">Assen</label><label><input id="labels" type="checkbox">Labels</label><label><input id="measure" type="checkbox">Meten</label>
</nav>
<main><section id="scene" aria-label="3D-weergave">
<div id="model"></div><div id="tags"></div>
<div class="tools"><button id="home">3D</button><button id="top">Boven</button><button id="front">Voor</button><button id="restore">Opgeslagen beeld</button></div>
<p id="measureInfo" role="status"></p>
<div id="legend" hidden><span style="--tone:#259669">Gereed</span><span style="--tone:#0878e8">Actief</span><span style="--tone:#e4443c">Te laat</span><span style="--tone:#f3a318">Binnenkort</span><span style="--tone:#8550cc">Controle</span><span style="--tone:#6a8fb2">Later</span></div>
<div id="loading">PREVIEW<p>Open dit bestand in een browser voor het interactieve 3D-model.</p></div>
</section>
<aside aria-label="Onderdelen en tekeningen"><input id="search" type="search" placeholder="Zoek merk, profiel of materiaal" aria-label="Zoek in het model">
<span id="count" role="status"></span><section id="detail"></section>
<details id="docsPanel" hidden><summary id="docCount"></summary><div id="docs"></div></details><div id="list"></div></aside></main>`;
