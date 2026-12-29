/* Pure project-week model. Dates in the assistant are relative to the chosen Monday. */
(() => {
  'use strict';
  const range = n=>Array.from({length:n},(_,i)=>i);
  const sum = a=>a.reduce((x,y)=>x+y,0);
  const total = d=>sum(d.tasks.map(t=>sum(t.alloc)));
  const copy = x=>JSON.parse(JSON.stringify(x));
  const text = s=>String(s??'').trim();
  const day = 86400000;
  const date = (start,n=0)=>new Date(Date.parse(start+'T00:00:00Z')+day*n).toISOString().slice(0,10);
  function monday(){
    const n=new Date(),u=new Date(Date.UTC(n.getFullYear(),n.getMonth(),n.getDate()));
    return date(u.toISOString().slice(0,10), (8-u.getUTCDay())%7);
  }
  function distribute(h,n){return range(n).map(i=>Math.floor(h/n)+(i<h%n?1:0));}
  const capacity=d=>d.crews.map((c,index)=>range(d.weeks).map(w=>{
    const need=sum(d.tasks.filter(t=>t.crew===index).map(t=>t.alloc[w+1-t.first]||0));
    return {week:w+1,crew:index,available:c.available,need,free:c.available-need};
  }));
  function validate(d){
    if(!d.tasks.length||d.tasks.length>100||!d.crews.length||d.crews.length>18||!Number.isInteger(d.weeks)||d.weeks>52||d.weeks<1)throw Error('limit');
    if(d.crews.some(c=>!c.name||!Number.isSafeInteger(c.available)||c.available<1||c.available>10000))throw Error('crew');
    for(const [i,t] of d.tasks.entries()){
      if(!t.name||!d.crews[t.crew]||!Number.isInteger(t.first)||!Number.isInteger(t.last)||t.first<1||t.last>d.weeks||t.last<t.first||t.alloc.length!==1+t.last-t.first||!sum(t.alloc)||t.alloc.some(h=>!Number.isInteger(h)||h<0||h>10000))throw Error('task');
      if(t.after.some(id=>!Number.isInteger(id)||id<1||id>i||d.tasks[id-1].last>=t.first))throw Error('order');
    }
    return d;
  }
  function init(project,start=monday()){
    const d=copy(project);d.start=start;
    for(const t of d.tasks){t.alloc=t.alloc||Array(t.last-t.first+1).fill(t.hours);t.after=t.after||[];}
    return validate(d);
  }
  function edit(source,i,patch){
    const d=copy(source),t=d.tasks[i];
    if(!t||!Number.isInteger(patch.first)||patch.first<1||patch.first>52)throw Error('task');
    const min=Math.max(1,...t.after.map(n=>d.tasks[n-1].last+1));
    if(patch.first<min)throw Error('order');
    const delta=patch.first-t.first;
    t.first+=delta;t.last+=delta;
    if(patch.name!=null)t.name=text(patch.name).slice(0,140);
    if(patch.crew!=null)t.crew=patch.crew;
    if(patch.hours!=null&&patch.hours!==sum(t.alloc)){
      if(!Number.isSafeInteger(patch.hours)||patch.hours<1||patch.hours>10000)throw Error('task');
      t.alloc=distribute(patch.hours,t.alloc.length);
    }
    for(const a of d.tasks){
      const late=Math.max(0,...a.after.map(k=>d.tasks[k-1].last+1-a.first));
      a.first+=late;a.last+=late;
    }
    d.weeks=Math.max(d.weeks,...d.tasks.map(t=>t.last));
    return validate(d);
  }
  function proposal(source){
    const rows=capacity(source),over=rows.flat().filter(c=>c.free<0).sort((a,b)=>a.week-b.week);
    for(const c of over){
      for(const [id,t] of source.tasks.entries()){
        const at=c.week-t.first;
        if(t.crew!==c.crew||!t.alloc[at])continue;
        for(let j=at+1;j<t.alloc.length;j++){
          const free=rows[t.crew][t.first+j-1].free;
          if(free<=0)continue;
          const amount=Math.min(-c.free,free,t.alloc[at]);
          const d=copy(source);d.tasks[id].alloc[at]-=amount;d.tasks[id].alloc[j]+=amount;
          return {d:validate(d),id,from:c.week,to:t.first+j,amount};
        }
      }
    }
    return null;
  }
  const headers=[
    ['Regeltype','Projectnummer','Projectnaam','Taak-ID','Taak','Ploeg','Startdatum','Einddatum','Uren','Voorgangers','Beschikbaar per week'],
    ['Row type','Project number','Project name','Task ID','Task','Crew','Start date','End date','Hours','Predecessors','Available per week'],
    ['Row type','Projektnummer','Projektname','Vorgangsnummer','Aufgabe','Mannschaft','Beginn','Ende','Stunden','Vorgänger','Verfügbar pro Woche']
  ];
  // The number on a CWS export encodes its original Monday. W1 may be
  // empty after moving all activities. Never infer that Monday from a random
  // project number, an incomplete header or a mixed set of project rows.
  function sheetStart(header,root,body){
    if(!Array.isArray(header)||header.length<12||header.length>63||!Array.isArray(root)||
       !Array.isArray(body)||!body.length||body.length>100)return null;
    const lang=headers.findIndex(set=>set.every((v,n)=>v===header[n]));
    if(lang<0||root[0]!==['Project','Project','Projekt'][lang])return null;
    for(let n=11;n<header.length;n++)if(header[n]!=='W'+(n-10))return null;
    const match=/^CWS-([A-Z]+)-(\d{4})(\d{2})(\d{2})$/.exec(String(root[1]||''));
    if(!match||match[1]!=='LOCAL'&&!globalThis.CWSBuildProjects?.some(p=>p.id.toUpperCase()===match[1]))return null;
    const start=match[2]+'-'+match[3]+'-'+match[4],mondayUTC=new Date(start+'T00:00:00Z');
    if(mondayUTC.getUTCDay()!==1||date(start)!==start)return null;
    for(const [i,row] of body.entries()){
      if(!Array.isArray(row)||row[0]!==['Taak','Task','Aufgabe'][lang]||row[1]!==root[1]||row[3]!=='T'+(i+1))return null;
    }
    return start;
  }
  function sheet(d,lang){
    const l=['nl','en','de'].indexOf(lang);
    const head=headers[l].concat(range(d.weeks).map(w=>'W'+(w+1)));
    const nr='CWS-'+d.id.toUpperCase()+'-'+d.start.replaceAll('-','');
    return [head,[l===2?'Projekt':'Project',nr,d.project],...d.tasks.map((t,i)=>[
      ['Taak','Task','Aufgabe'][l],nr,'','T'+(i+1),t.name,d.crews[t.crew].name,
      date(d.start,(t.first-1)*7),date(d.start,(t.last-1)*7+4),sum(t.alloc),
      t.after.map(v=>'T'+v).join(';'),d.crews[t.crew].available,...range(d.weeks).map(w=>t.alloc[w+1-t.first]??'')
    ])];
  }
  globalThis.CWSBuild15={range,sum,copy,total,date,monday,capacity,edit,init,proposal,distribute,validate,sheet,sheetStart,headers};
})();
