(() => {
  'use strict';
  const copy = {
    nl:['Revisievergelijking','Eerste revisie','Toegevoegd','Verwijderd','Gewijzigd','Volgorde gewijzigd','Overige gegevens','Afdrukinstellingen','Geen verschillen','Sluiten','Laden…','Vergelijken met','Veld','Vorige waarde','Nieuwe waarde','Regel','Kolom','Planning','Begindatum','Einddatum','Naam','Uren','Verschillen doorzoeken','Meer tonen','Revisie niet beschikbaar','Leeg'],
    en:['Revision comparison','First revision','Added','Removed','Changed','Order changed','Other data','Print settings','No differences','Close','Loading…','Compare with','Field','Previous value','New value','Row','Column','Schedule','Start date','End date','Name','Hours','Search changes','Show more','Revision unavailable','Empty'],
    de:['Revisionsvergleich','Erste Revision','Hinzugefügt','Entfernt','Geändert','Reihenfolge geändert','Weitere Daten','Druckeinstellungen','Keine Unterschiede','Schließen','Wird geladen…','Vergleichen mit','Feld','Vorheriger Wert','Neuer Wert','Zeile','Spalte','Planung','Anfangsdatum','Enddatum','Name','Stunden','Änderungen durchsuchen','Mehr anzeigen','Revision nicht verfügbar','Leer']
  };
  const labels=()=>copy[window.CWSLocale?.get?.()]||copy.nl;
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  function keyed(rows){
    if(!Array.isArray(rows))return null;
    const map=new Map();
    for(const row of rows){
      if(!object(row)||!row.id||map.has(String(row.id)))return null;
      map.set(String(row.id),row);
    }
    return map;
  }
  function differences(before,after,words){
    const changes=[],names=new Map(),columns=new Map();
    const old=before?.snapshot||{},now=after.snapshot||{};
    for(const snapshot of [old,now]){
      for(const row of Array.isArray(snapshot.rows)?snapshot.rows:[]){
        if(row?.id)names.set(String(row.id),row.name||row.title||row.id);
      }
      for(const column of Array.isArray(snapshot.columns)?snapshot.columns:[]){
        if(column?.id)columns.set(String(column.id),column.name||column.id);
      }
    }
    const fieldLabels=new Map([['start',words[18]],['end',words[19]],['name',words[20]],['hours',words[21]],['sched',words[17]]]);
    const keys=(a,b)=>new Set([...Object.keys(a),...Object.keys(b)]);
    function add(path,a,b,kind=a===undefined?2:b===undefined?3:4){
      changes.push({kind,path:path.join(' › '),before:a,after:b});
    }
    function visit(path,a,b,depth=0){
      if(a===b)return;
      if(depth<20&&object(a)&&object(b)){
        for(const key of keys(a,b))visit([...path,fieldLabels.get(key)||key],Object.hasOwn(a,key)?a[key]:undefined,Object.hasOwn(b,key)?b[key]:undefined,depth+1);
      }else if(JSON.stringify(a)!==JSON.stringify(b))add(path,a,b);
    }
    const handled=new Set();
    function compareList(key,label,map){
      const a=keyed(old[key]??[]),b=keyed(now[key]??[]);
      if(!a||!b)return;
      handled.add(key);
      const left=[...a.keys()].filter(id=>b.has(id)),right=[...b.keys()].filter(id=>a.has(id));
      const positions=new Map(left.map((id,i)=>[id,i]));
      for(const [index,id] of right.entries()){
        const previous=positions.get(id);
        if(previous!==index)add([label,map.get(id)||id],previous+1,index+1,5);
      }
      const all=[...new Set([...a.keys(),...b.keys()])];
      for(const [i,id] of all.entries()){
        const prior=a.get(id),current=b.get(id);
        const path=[label+' '+(i+1),map.get(id)||id];
        if(!prior||!current){
          const describe=row=>row?.cells?Object.entries(row.cells).map(([field,value])=>(columns.get(field)||field)+' · '+(object(value)?JSON.stringify(value):String(value))).join(' / ')||words[25]:row;
          add(path,describe(prior),describe(current));
          continue;
        }
        for(const field of keys(prior,current)){
          const from=Object.hasOwn(prior,field)?prior[field]:undefined,to=Object.hasOwn(current,field)?current[field]:undefined;
          if(field==='cells'&&object(from??{})&&object(to??{})){
            for(const col of keys(from||{},to||{}))visit([...path,columns.get(col)||col],Object.hasOwn(from||{},col)?from[col]:undefined,Object.hasOwn(to||{},col)?to[col]:undefined);
          }else visit([...path,fieldLabels.get(field)||field],from,to);
        }
      }
    }
    compareList('rows',words[15],names);
    compareList('columns',words[16],columns);
    if(object(old.sched??{})&&object(now.sched??{})){
      handled.add('sched');
      const a=old.sched||{},b=now.sched||{};
      for(const id of keys(a,b))visit([words[17],names.get(id)||id],Object.hasOwn(a,id)?a[id]:undefined,Object.hasOwn(b,id)?b[id]:undefined);
    }
    for(const key of keys(old,now))if(!handled.has(key))
      visit([words[6],key],Object.hasOwn(old,key)?old[key]:undefined,Object.hasOwn(now,key)?now[key]:undefined);
    visit([words[7]],before?.presentation||{},after.presentation||{});
    return changes;
  }
  function render(host,before,after){
    const doc=host.ownerDocument,l=labels();
    const element=(tag,value='')=>{const el=doc.createElement(tag);el.textContent=value;return el;};
    const changes=differences(before,after,l);
    host.replaceChildren(element('p',before?before.revNo+' → '+after.revNo:l[1]));
    if(!changes.length){host.append(element('p',l[8]));return;}
    const summary=element('p'),search=element('input'),table=element('table'),head=table.createTHead().insertRow(),body=table.createTBody(),more=element('button',l[23]);
    const show=value=>value===undefined?'—':value===''?l[25]:typeof value==='string'?value:JSON.stringify(value);
    table.style.cssText='width:100%;table-layout:fixed;border-collapse:collapse;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left';
    search.type='search';search.style.cssText='border:1px solid #9aacc0;border-radius:4px;padding:.45rem;background:white;color:#163a5a';search.placeholder=l[22];search.setAttribute('aria-label',l[22]);search.style.width='100%';
    more.type='button';more.className='btn';summary.setAttribute('aria-live','polite');
    for(const field of [l[12],l[13],l[14]])head.append(element('th',field));
    let limit=50;
    function draw(){
      const query=search.value.trim().toLocaleLowerCase();
      const matches=query?changes.filter(change=>[l[change.kind],change.path,show(change.before),show(change.after)].join(' ').toLocaleLowerCase().includes(query)):changes;
      summary.textContent=[2,3,4,5].map(kind=>l[kind]+' '+matches.filter(c=>c.kind===kind).length).join(' · ');
      body.replaceChildren();
      for(const change of matches.slice(0,limit)){
        const row=body.insertRow();
        for(const value of [l[change.kind]+' · '+change.path,show(change.before),show(change.after)]){
          const cell=row.insertCell();cell.textContent=value;
          cell.style.cssText='vertical-align:top;padding:.4rem;border-bottom:1px solid #d5e0eb;white-space:pre-wrap;overflow-wrap:anywhere';
        }
      }
      more.hidden=limit>=matches.length;
    }
    search.oninput=()=>{limit=50;draw();};more.onclick=()=>{limit+=50;draw();};
    host.append(search,summary,table,more);draw();
  }
  window.CWSCompareRevision=async function(doc,projectId,current,revisions){
    const l=labels(),modal=doc.createElement('dialog'),title=doc.createElement('h2'),content=doc.createElement('section'),close=doc.createElement('button');
    window.CWSRevisionSharing?.style?.(doc);
    modal.className='cws-revision-comparison cws-sharing';modal.setAttribute('aria-label',l[0]);
    modal.style.cssText='width:min(900px,94vw);max-height:88vh;overflow:auto;background:white;color:#163a5a;border:1px solid #bfd2e3;border-radius:8px;padding:1rem';
    title.textContent=l[0]+' · '+current.revNo;content.setAttribute('aria-live','polite');content.textContent=l[10];
    close.type='button';close.className='btn';close.textContent=l[9];close.onclick=()=>modal.close();modal.onclose=()=>modal.remove();
    const header=doc.createElement('header');header.append(title,close);
    modal.append(header,content);doc.body.append(modal);modal.showModal();
    const context=()=>{const {companyId,email}=window.CWSCompany.get?.()||{};return JSON.stringify([companyId,email]);};
    try{
      const identity=context();
      // Older archived entries may only have a revision ID. Restrict the
      // compact comparison to the fields identified by the authorised API.
      if(!current.sequence && current.snapshot && Array.isArray(revisions)){
        const res=await window.CWSCompany.fetch('/api/revisions?'+new URLSearchParams({projectId,changesFor:current.id}),{cache:'no-store'});
        const data=await res.json();
        if(!modal.isConnected)return;
        if(!res.ok||!data.ok||!data.changes||identity!==context()||(data.projectId&&data.projectId!==projectId))throw Error(l[24]);
        const labels=l;
        content.replaceChildren();const changes=data.changes,previous=revisions.find(r=>r.id===changes.previousId);
        const note=doc.createElement('p');note.textContent=changes.previousId?(previous?.revNo||'#'+changes.previousSequence)+' → '+current.revNo:labels[1];content.append(note);
        const names=new Map([...(previous?.snapshot?.rows||[]),...(current.snapshot?.rows||[])].map(r=>[r.id,r.name||r.title||r.id]));
        const list=doc.createElement('dl');
        function group(label,values){if(!values?.length)return;const dt=doc.createElement('dt'),dd=doc.createElement('dd');dt.textContent=label+' · '+values.length;dd.textContent=values.join('\n');list.append(dt,dd);}
        const name=id=>names.get(id)||id;
        group(labels[2],changes.rows?.added?.map(name));group(labels[3],changes.rows?.removed?.map(name));
        const before=new Map((previous?.snapshot?.rows||[]).map(row=>[row.id,row]));
        const after=new Map((current.snapshot?.rows||[]).map(row=>[row.id,row]));
        function changedValue(id,key){
          const left=before.get(id),right=after.get(id);
          if(!left||!right)return key;
          const oldValue=left[key],newValue=right[key];
          if([oldValue,newValue].some(v=>v!=null&&!['string','number','boolean'].includes(typeof v)))return key;
          return key+' · '+(oldValue??'—')+' → '+(newValue??'—');
        }
        group(labels[4],changes.rows?.edited?.map(r=>name(r.id)+' · '+r.fields.map(field=>changedValue(r.id,field)).join(', ')));
        if(changes.rows?.reordered){const p=doc.createElement('p');p.textContent=labels[5];content.append(p);}
        group(labels[6],changes.snapshotFields);group(labels[7],changes.presentationFields);
        if(list.children.length)content.append(list);else if(!changes.rows?.reordered){const p=doc.createElement('p');p.textContent=labels[8];content.append(p);}
  
        return;
      }

      async function history(before){
        const params=new URLSearchParams({projectId,limit:'50'});
        if(before)params.set('before',String(before));
        const res=await window.CWSCompany.fetch('/api/revisions?'+params,{cache:'no-store'});
        const data=await res.json();
        if(identity!==context()||!res.ok||data.projectId!==projectId||!Array.isArray(data.revisions))throw Error(l[24]);
        if(data.nextBefore!=null&&(!Number.isSafeInteger(data.nextBefore)||data.nextBefore<=0||(before&&data.nextBefore>=before)))throw Error(l[24]);
        return data;
      }
      // Seek directly to the chosen revision, including older archive pages.
      const data=await history(Number.isSafeInteger(current.sequence)?current.sequence+1:null);
      if(!modal.isConnected)return;
      const all=data.revisions,chosen=all.findIndex(row=>row.id===current.id);
      if(chosen<0)throw Error(l[24]);
      const candidates=all.slice(chosen+1);
      if(!candidates.length&&all[chosen].sequence>1){content.textContent=l[24];return;}
      if(candidates.length){
        const select=doc.createElement('select');
        select.setAttribute('aria-label',l[11]);
        function addOption(revision){
          const option=doc.createElement('option');option.value=revision.id;option.textContent=[revision.revNo,revision.revisionDate,revision.description].filter(Boolean).join(' · ');select.append(option);
        }
        candidates.forEach(addOption);
        const label=doc.createElement('label');label.append(l[11]+' ',select);content.before(label);
        let cursor=data.nextBefore;
        if(cursor){
          const more=doc.createElement('button'),notice=doc.createElement('span');
          more.type='button';more.className='btn';notice.setAttribute('role','status');
          more.textContent=({en:'Load older revisions',de:'Ältere Revisionen laden'})[window.CWSLocale?.get?.()]||'Oudere revisies laden';
          more.onclick=async()=>{
            if(more.disabled||!cursor)return;
            if(identity!==context()){modal.close();return;}
            more.disabled=true;notice.textContent=l[10];
            try{
              const page=await history(cursor);
              if(!modal.isConnected)return;
              page.revisions.forEach(addOption);
              candidates.push(...page.revisions);
              cursor=page.nextBefore;
              notice.textContent='';
              if(!cursor)more.remove();
              select.focus();
            }catch(_){notice.textContent=l[24];}
            finally{more.disabled=false;}
          };
          content.before(more,notice);
        }
        select.onchange=()=>{
          if(identity!==context()){modal.close();return;}
          render(content,candidates.find(row=>row.id===select.value),all[chosen]);
        };
      }
      render(content,candidates[0],all[chosen]);
    }catch(error){content.textContent=error.message;}
  };
  window.CWSCompareRevision.render=render;
})();
