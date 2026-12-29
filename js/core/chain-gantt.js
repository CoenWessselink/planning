// Display the latest authenticated API projection, never persist partner metadata
// into the normal Gantt model, exports or older read-only project revisions.
(() => {
 'use strict';
 const C=()=>window.CWSChain;
 const live=new WeakMap();
 let sheet;
 const actor=r=>r.actorName||r.actor||'';
 const label=(r)=>r.status==='review'&&r.oldStart?C().word('Gewijzigd','Changed','Geändert'):C().t(r.status);
 function records(data){
   const map=new Map();
   for(const i of data.invites){
     if(C().closed(i)||i.blocked)continue;
     for(const r of i.tasks){
       if(r.unavailable)continue;
       if(!map.has(r.id))map.set(r.id,[]);
       map.get(r.id).push({i,r});
     }
   }
   for(const items of map.values())items.sort((a,b)=>String(b.r.at||'').localeCompare(String(a.r.at||'')));
   return map;
 }
 function summary(r){
   return [label(r),actor(r),r.actorCompany,r.at?C().fmt(r.at,true):''].filter(Boolean).join(' · ');
 }
 function clear(doc){
   if(!live.has(doc))return;
   live.delete(doc);
   doc.querySelectorAll('[data-ct-inline],[data-ct-open]').forEach(x=>x.remove());
   if(sheet?.source===doc)sheet.close();
 }
 function node(parent,tag,cls,txt){
   const n=parent.ownerDocument.createElement(tag);n.className=cls;
   if(txt!=null)n.textContent=txt;
   parent.append(n);return n;
 }
 function action(el,label,fn,primary=false){
   const b=node(el,'button','ct-button'+(primary?' ct-primary':''),label);
   b.type='button';b.onclick=fn;return b;
 }
 function dialogFor(doc){
   const ctx=live.get(doc);if(!ctx)return;
   const {word:w,t,party,lang}=C();
   sheet?.close();
   const dialog=node(document.body,'dialog','ct-dialog');
   sheet=dialog;dialog.source=doc;
   dialog.onclose=()=>{dialog.remove();if(sheet===dialog)sheet=null;};
   dialog.setAttribute('aria-label',w('Reacties per taak','Replies per task','Antworten je Aufgabe'));
   const top=node(dialog,'div','ct-top');
   node(top,'h2','',ctx.data.project?.name||ctx.id);
   node(top,'b','ct-kicker',w('Reacties per taak','Replies per task','Antworten je Aufgabe'));
   const close=action(top,t('close'),()=>dialog.close());
   const controls=node(dialog,'div','ct-filters');
   function pick(title){
     const label=node(controls,'label','',title);
     return node(label,'select','');
   }
   const partner=pick(w('Partner','Partner','Partner')),state=pick('Status');
   partner.add(new Option(w('Alle partners','All partners','Alle Partner'),''));
   for(const inv of ctx.data.invites.filter(i=>!C().closed(i)&&!i.blocked))partner.add(new Option(party(inv)+' · '+inv.displayName,inv.id));
   state.add(new Option(w('Alle reacties','All replies','Alle Antworten'),''));
   for(const k of ['accepted','counter','rejected','review','declined','pending'])state.add(new Option(t(k),k));
   const print=action(controls,w('Afdrukken','Print','Drucken'),()=>window.print());
   print.classList.add('ct-print');
   const chart=node(dialog,'div','ct-slot');
   const foot=node(dialog,'div','ct-focus');
   const warn=node(dialog,'div','ct-warning');
   let focusId='',focusInvite='';
   function draw(){
     const fresh=live.get(doc);
     if(!fresh||fresh.id!==ctx.id||!fresh.bar.isConnected){dialog.close();return;}
     const data=fresh.data,map=fresh.map;
     const tasks=[],options=[];
     for(const task of data.tasks||[]){
       const items=map.get(task.id)||[];
       const entries=items.filter(({r,i})=>(!partner.value||partner.value===i.id)&&(!state.value||state.value===r.status));
       if(!entries.length&&(state.value||partner.value))continue;
       const picked=entries.find(x=>x.i.id===focusInvite&&x.r.id===focusId)||entries[0];
       if(!picked){tasks.push({...task,status:'',actor:'',at:''});continue;}
       const {i,r}=picked;
       const extra=entries.length>1?'+'+(entries.length-1)+' '+w('reacties','replies','Antworten'):
        r.status==='review'?t('review'):r.status==='counter'?w('Wacht op akkoord','Awaiting approval','Freigabe offen'):'';
       tasks.push({...task,...r,partner:party(i),status:r.status==='review'&&r.oldStart?'changed':r.status,extra});
       options.push(...entries);
     }
     const selected=options.find(({r,i})=>r.id===focusId&&i.id===focusInvite)||options.find(x=>x.r.status==='counter')||options[0];
     foot.replaceChildren();warn.replaceChildren();
     const r=selected?.r,i=selected?.i,counter=r?.status==='counter';
     if(selected){
       focusId=r.id;focusInvite=i.id;
       const info=node(foot,'div','ct-description');
       node(info,'strong','',r.title+' · '+party(i));
       node(info,'div','',summary(r));
       if(r.reason)node(info,'div','ct-reason',r.reason);
       const comments=(i.history||[]).filter(e=>e.action==='comment'&&(!e.taskId||e.taskId===r.id));
       if(comments[0])node(info,'div','ct-reason',[actor(comments[0]),comments[0].note].filter(Boolean).join(' · '));
       const same=options.filter(x=>x.r.id===r.id);
       if(same.length>1){
         const sel=node(foot,'select','');sel.setAttribute('aria-label',t('status'));
         for(const entry of same)sel.add(new Option(party(entry.i)+' · '+label(entry.r),entry.i.id,false,entry.i.id===i.id));
         sel.onchange=()=>{focusInvite=sel.value;draw();};
       }
       const launch=view=>{dialog.close();fresh.open(ctx.id,{task:r.id,inviteId:i.id,...(view?{view}: {})});};
       action(foot,w('Reacties en historie','Replies and history','Antworten und Verlauf'),()=>launch(''));
       if(counter)action(foot,w('Voorstel beoordelen','Review proposal','Vorschlag prüfen'),()=>launch('review'),true);
       if(r.conflict)warn.textContent=t('CHAIN_SCHEDULE_CONFLICT');
       if(counter&&!r.conflict){
         const overlaps=(r.impacts||[]).filter(x=>x.oldStart<=r.proposedEnd&&x.oldEnd>=r.proposedStart);
         if(overlaps.length)warn.textContent=w('Overlap met','Overlaps','Überschneidung mit')+' '+overlaps.map(x=>x.title).join(', ');
       }
     }
     window.CWSChainTimeline.render(chart,{tasks,details:true,lang:lang(),selectedId:r?.id,
       changes:counter?[{id:r.id,start:r.proposedStart,end:r.proposedEnd,deltaDays:r.deltaDays}]:[],
       impacts:counter&&!partner.value&&!state.value?r.impacts||[]:counter?(r.impacts||[]).filter(v=>tasks.some(task=>task.id===v.id)):[],
       onSelect:taskId=>{
         const entry=options.find(x=>x.r.id===taskId);
         if(!entry)return;
         focusId=taskId;focusInvite=entry.i.id;draw();
       }});
   }
   dialog.update=draw;partner.onchange=state.onchange=draw;
   draw();
   dialog.showModal();close.focus();
 }
 function render(ctx){
   const {doc,bar,data,id,revision}=ctx;
   if(revision||!data?.invites?.length)return clear(doc);
   const map=records(data);
   if(!map.size)return clear(doc);
   if(!doc.getElementById('ctTimelineStyle')){
     const link=node(doc.head,'link','');link.id='ctTimelineStyle';link.rel='stylesheet';link.href='/css/chain-timeline.css?v=r19';
   }
   live.set(doc,{...ctx,map});
   let trigger=bar.querySelector('[data-ct-open]');
   if(!trigger){
     trigger=node(bar.querySelector('.pa-actions')||bar,'button','pa-button ct-open',C().word('Reacties per taak','Replies per task','Antworten je Aufgabe'));
     trigger.type='button';trigger.dataset.ctOpen='';trigger.onclick=()=>dialogFor(doc);
   }
   if(sheet?.source===doc&&sheet.open)sheet.update();
   const tl=doc.getElementById('timeline'),px=Number(tl?.dataset.dayWidth),start=Date.parse(tl?.dataset.rangeStart);
   const board=doc.getElementById('lanes');
   if(!board)return;
   const impacted=new Map();
   for(const entries of map.values())for(const {r} of entries)if(r.status==='counter'&&!r.conflict)
     for(const v of r.impacts||[])if(!impacted.has(v.id))impacted.set(v.id,{value:v,source:r.id});
   for(const lane of board.querySelectorAll('.lane[data-id]')){
     const key=lane.dataset.id,all=map.get(key),r=all?.[0].r;
     lane.querySelectorAll('[data-ct-inline]').forEach(n=>n.remove());
     const current=lane.querySelector('.bar[data-start]');
     function badge(text,left,cls,task){
       const el=node(lane,'button','ct-native '+cls,text);
       el.type='button';el.dataset.ctInline=key;el.style.left=Math.max(0,left)+'px';
       el.onclick=e=>{e.stopPropagation();ctx.open(id,{task});};
       for(const event of ['pointerdown','mousedown','dblclick'])el.addEventListener(event,e=>e.stopPropagation());
       el.title=text;return el;
     }
     if(current&&r){
       const name=actor(r)||C().party(all[0].i);
       const s=badge(label(r)+' · '+name+(all.length>1?' +'+(all.length-1):''),current.offsetLeft+current.offsetWidth+6,'ct-state-'+C().status(r.status),key);
       s.title=all.map(x=>summary(x.r)).join('\n');
     }
     if(!px||!Number.isFinite(start))continue;
     const counter=all?.find(x=>x.r.status==='counter')?.r,imp=impacted.get(key);
     const a=counter?.proposedStart||imp?.value.start,b=counter?.proposedEnd||imp?.value.end;
     if(!a||!b)continue;
     const left=(Date.parse(a)-start)/86400000*px,right=(1+(Date.parse(b)-start)/86400000)*px;
     if(right<=0||left>=board.clientWidth)continue;
     const band=badge(C().span(a,b),left,'ct-projected '+(counter?'ct-offer':'ct-effect'),counter?key:imp.source);
     band.style.width=Math.max(4,Math.min(right,board.clientWidth)-Math.max(0,left))+'px';
   }
 }
 window.CWSChainGantt={render,clear};
})();
