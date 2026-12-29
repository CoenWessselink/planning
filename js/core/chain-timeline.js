// Display projections only. A drag edits the local draft; the API validates the
// company calendar, calculates successors and persists explicit decisions.
(() => {
 'use strict';
 const DAY=86400000;
 const day=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)?Date.parse(value)/DAY:NaN;
 const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
 const valid=t=>t&&Number.isFinite(day(t.start))&&day(t.end)>=day(t.start);
 function workdays(from,to){
   let a=day(from),b=day(to),sign=1;
   if(!Number.isFinite(a+b))return 0;
   if(a>b){[a,b]=[b,a];sign=-1;}
   let n=5*Math.floor((b-a)/7);
   for(let i=1;i<=(b-a)%7;i++)if(new Date((a+i)*DAY).getUTCDay()%6)n++;
   return n*sign;
 }
 function monday(n){return n-(new Date(n*DAY).getUTCDay()+6)%7;}
 function week(n){const thu=monday(n)+3;return Math.floor((thu-monday(Date.UTC(new Date(thu*DAY).getUTCFullYear(),0,4)/DAY))/7)+1;}
 function collect(opts){
   const tasks=new Map(),future=new Map(),direct=new Set();
   for(const t of [...(opts.tasks||[]),...(opts.contextTasks||[])])if(valid(t)&&!t.unavailable&&!tasks.has(t.id))tasks.set(t.id,t);
   for(const t of opts.changes??Array.from(tasks.values(),r=>({id:r.id,start:r.proposedStart,end:r.proposedEnd,deltaDays:r.deltaDays}))){
     if(valid(t)&&tasks.has(t.id)){future.set(t.id,t);direct.add(t.id);}
   }
   for(const t of opts.impacts??Array.from(tasks.values()).flatMap(t=>t.impacts||[])){
     if(!valid(t)||direct.has(t.id))continue;
     if(!tasks.has(t.id)&&valid({start:t.oldStart,end:t.oldEnd}))tasks.set(t.id,{id:t.id,title:t.title,start:t.oldStart,end:t.oldEnd});
     if(tasks.has(t.id))future.set(t.id,t);
   }
   return {tasks,future,direct};
 }
 function render(host,opts={}){
   if(!host)return;
   const doc=host.ownerDocument,{tasks,future,direct}=collect(opts);
   const lang=opts.lang||'nl', t=(nl,en,de)=>({nl,en,de}[lang]||nl);
   const add=(parent,tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;parent.append(el);return el;};
   const date=new Intl.DateTimeFormat(lang,{month:'short',day:'numeric',timeZone:'UTC'});
   const fmt=v=>date.format(new Date(v)).replaceAll('.','');
   const range=v=>fmt(v.start)+(v.start===v.end?'':' – '+fmt(v.end));
   const previous=host.querySelector('.ct-scroll'),scroll=[previous?.scrollLeft||0,previous?.scrollTop||0];
   let mode=previous?.dataset.mode||'both';
   host.replaceChildren();
   const panel=add(host,'div','ct-chart');
   if(!tasks.size){add(panel,'p','ct-empty',t('Geen zichtbare taken','No visible tasks','Keine sichtbaren Aufgaben'));return;}
   const ordered=[...tasks.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
   let start=Infinity,end=-Infinity;
   for(const item of [...ordered,...future.values()]){start=Math.min(start,day(item.start));end=Math.max(end,day(item.end));}
   start=monday(start);end=monday(end)+6;
   const len=end-start+1,unit=Math.max(1,Math.ceil(len/770)),step=unit*7;
   const title=add(panel,'div','ct-controls');
   add(title,'strong','ct-period',range({start:iso(start),end:iso(end)})+' '+iso(end).slice(0,4));
   const nav=add(title,'div','ct-choices');
   const wrap=add(panel,'div','ct-scroll');
   wrap.tabIndex=0;
   const detail=!!opts.details;
   const table=add(wrap,'div','ct-table'+(detail?' ct-detailed':''));
   table.style.setProperty('--ct-weeks',Math.ceil(len/step));
   table.style.setProperty('--ct-min',Math.min(10240,Math.max(345,len/unit*15))+'px');
   table.style.setProperty('--ct-unit',(700/len)+'%');
   const hdr=add(table,'div','ct-row ct-heading');
   add(hdr,'span','ct-name',t('Taak / partner','Task / partner','Aufgabe / Partner'));
   if(detail)for(const label of ['Status',t('Door','By','Von'),t('Wanneer','When','Wann')])add(hdr,'span','ct-meta',label);
   const weeks=add(hdr,'div','ct-weeks');
   for(let n=start;n<=end;n+=step){
     const label=add(weeks,'span','ct-week',unit===1?t('Week ','Week ','KW ')+week(n):fmt(iso(n)));
     if(unit===1)add(label,'small','',fmt(iso(n))+' – '+fmt(iso(n+6)));
     label.style.width=(Math.min(end-n+1,step)*100/len)+'%';
   }
   const legend=add(panel,'div','ct-legend');
   const legendItem=(cls,str)=>{const key=add(legend,'span','ct-key');add(key,'i','ct-swatch ct-'+cls);key.append(str);};
   legendItem('base',t('Huidige planning','Current dates','Aktuelle Termine'));
   legendItem('offer',t('Tegenvoorstel','Proposed dates','Gegenvorschlag'));
   legendItem('effect',t('Gevolg bij akkoord','Impact if accepted','Folge bei Zustimmung'));
   const labels={
    accepted:t('Geaccepteerd','Accepted','Angenommen'),pending:t('Geen reactie','Pending','Ausstehend'),counter:t('Tegenvoorstel','Counterproposal','Gegenvorschlag'),
    rejected:t('Afgewezen','Rejected','Abgelehnt'),review:t('Opnieuw beoordelen','Needs review','Erneut prüfen'),declined:t('Doet niet mee','Not joining','Nimmt nicht teil'),
    changed:t('Gewijzigd','Changed','Geändert'),partial:t('Deels akkoord','Partly agreed','Teilweise bestätigt')
   };
   for(const r of ordered){
     const next=future.get(r.id),sel=r.id===opts.selectedId;
     const row=add(table,'div','ct-row ct-task'+(sel?' ct-selected':'')+(next?' ct-dual':''));
     row.dataset.taskId=r.id;
     const name=add(row,opts.onSelect?'button':'div','ct-name');
     if(opts.onSelect){name.type='button';name.onclick=()=>opts.onSelect(r.id);}
     const title=add(name,'b','ct-title',r.title||r.id);
     title.title=title.textContent;
     if(r.partner||r.externalCompany)add(name,'small','ct-party',r.partner||r.externalCompany);
     if(next){
       const delta=Number.isFinite(next.deltaDays)?next.deltaDays:workdays(r.start,next.start);
       add(name,'small','ct-shift '+(direct.has(r.id)?'ct-amber':'ct-purple'),(delta>0?'+':'')+delta+t(' wd',' wd',' AT'));
     }
     if(detail){
       const cell=add(row,'div','ct-meta');
       if(labels[r.status]){
        add(cell,'span','ct-tag ct-state-'+r.status,labels[r.status]);
        if(r.extra)add(cell,'small','ct-sub',r.extra);
       }else cell.textContent='—';
       const by=add(row,'div','ct-meta');
       add(by,'b','',r.actorName||r.actor||'—');
       if(r.actorCompany)add(by,'small','',r.actorCompany);
       const when=add(row,'div','ct-meta');
       if(r.at&&Number.isFinite(Date.parse(r.at))){
        const dt=new Date(r.at);
        add(when,'b','',dt.toLocaleDateString(lang,{day:'numeric',month:'short'}));
        add(when,'small','',dt.toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit'}));when.title=dt.toLocaleString(lang);
       }else when.textContent='—';
     }
     const lane=add(row,'div','ct-lane'+(unit>1?' ct-long':''));
     function bar(v,cls){
       const text=range(v),days=day(v.end)-day(v.start)+1;
       const item=add(lane,'div','ct-band ct-'+cls+(r.milestone?' ct-stone':''));
       item.title=(r.title||'')+' · '+text;
       item.style.left=((day(v.start)-start+(r.milestone ? .5 : 0))*100/len)+'%';
       item.style.width=(days*100/len)+'%';
       if(!r.milestone&&days*parseFloat(table.style.getPropertyValue('--ct-min'))/len>=106)item.textContent=text;
       else{
          const hint=add(item,'span','ct-bar-date',text);
          if(day(v.start)+days/2>start+len/2)hint.classList.add('ct-before');
       }
       if(cls==='offer'&&sel&&opts.onMove){
        item.classList.add('ct-movable');item.tabIndex=0;item.setAttribute('role','button');
        item.setAttribute('aria-label',item.title+' · '+t('Versleep of gebruik de pijltjestoetsen','Drag or use arrow keys','Ziehen oder Pfeiltasten verwenden'));
        const move=n=>{if(n)opts.onMove(r.id,iso(day(v.start)+n),iso(day(v.end)+n));};
        item.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}};
        item.onpointerdown=e=>{
          if(e.button!==0||!e.isPrimary)return;
          e.preventDefault();item.setPointerCapture(e.pointerId);
          const origin=e.clientX,factor=lane.getBoundingClientRect().width/len;
          let n=0;
          const reset=()=>{item.style.translate='';item.onpointermove=item.onpointerup=item.onpointercancel=item.onlostpointercapture=null;doc.removeEventListener('keydown',cancel,true);};
          function cancel(ev){if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();reset();}}
          doc.addEventListener('keydown',cancel,true);
          item.onpointermove=ev=>{n=Math.round((ev.clientX-origin)/factor);item.style.translate=(n*factor)+'px';};
          item.onpointerup=()=>{reset();move(n);};item.onpointercancel=item.onlostpointercapture=reset;
        };
       }
       return item;
     }
     bar(r,'base');
     if(next)bar(next,direct.has(r.id)?'offer':'effect');
   }
   if(!future.size)mode='both';
   function choose(next){
     mode=next;wrap.dataset.mode=mode;
     for(const btn of nav.children)btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
   }
   if(future.size)for(const [key,text] of [['current',t('Huidig','Current','Aktuell')],['both',t('Vergelijken','Compare','Vergleichen')],['next',t('Voorstel','Proposal','Vorschlag')],['diff',t('Verschillen','Changes','Änderungen')]]){
     const btn=add(nav,'button','ct-mode',text);btn.type='button';btn.dataset.mode=key;btn.onclick=()=>choose(key);
   }
   choose(mode);wrap.scrollLeft=scroll[0];wrap.scrollTop=scroll[1];
 }
 window.CWSChainTimeline={render,workdays};
})();
