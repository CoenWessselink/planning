(() => {
  'use strict';
  const t=value=>window.CWSLocale?.t?.(value)||value;
  const text=(doc,tag,value)=>{const el=doc.createElement(tag);el.textContent=value;return el;};
  async function api(url,body){
    const res=await window.CWSCompany.fetch(url,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
      headers:{Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const result=await res.json().catch(()=>({}));if(!res.ok||!result.ok)throw Error(result.error||t('De aanvraag is niet gelukt.'));
    return result;
  }
  const languageLabels={
    nl:['Afdeling','Ploeg','Selecteer groep','Ontvangers toevoegen','Geselecteerd','Selectie wissen','Geselecteerde ontvangers','Opnieuw openen na bedrijfswissel','Ontvangers','Aflevering bevestigd','Ontvangst bevestigd','Verzending mislukt','Verlopen of ingetrokken','Alleen geselecteerde personen tonen'],
    en:['Department','Crew','Choose group','Add recipients','Selected','Clear selection','Selected recipients','Reopen after changing company','Recipients','Delivery confirmed','Acknowledged','Send failed','Expired or revoked','Show selected recipients only'],
    de:['Abteilung','Team','Gruppe wählen','Empfänger hinzufügen','Ausgewählt','Auswahl löschen','Ausgewählte Empfänger','Nach Firmenwechsel erneut öffnen','Empfänger','Zustellung bestätigt','Empfang bestätigt','Versand fehlgeschlagen','Abgelaufen oder widerrufen','Nur ausgewählte Personen anzeigen']
  };
  const ui=()=>languageLabels[window.CWSLocale?.get?.()]||languageLabels.nl;
  function companyKey(){
    const identity=window.CWSCompany?.get?.()||{};
    return JSON.stringify([identity.companyId,identity.email]);
  }
  function recipientField(host,projectId,selected=[]){
    const doc=host.ownerDocument,normalize=email=>String(email||'').trim().toLowerCase(),chosen=new Set(selected.map(normalize)),people=new Map(),l=ui(),scope=companyKey();
    const search=doc.createElement('input'),options=doc.createElement('div'),status=text(doc,'p','');
    search.type='search';search.placeholder=t('Ontvangers zoeken');search.setAttribute('aria-label',search.placeholder);
    options.style.cssText='max-height:10rem;overflow:auto;display:grid;gap:.2rem';
    const tools=doc.createElement('div'),group=doc.createElement('select'),add=text(doc,'button',l[3]),clear=text(doc,'button',l[5]),review=text(doc,'label',''),only=doc.createElement('input');
    const groups=[];
    tools.style.cssText='display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin:.45rem 0';
    group.style.maxWidth='100%';
    group.setAttribute('aria-label',l[2]);group.append(text(doc,'option',l[2]));
    add.type=clear.type='button';add.className=clear.className='btn';only.type='checkbox';review.append(only,' '+l[13]);
    tools.append(group,add,clear,review);tools.hidden=true;
    host.replaceChildren(search,tools,options,status);
    const get=()=>scope===companyKey()?[...chosen].filter(email=>people.has(email)):[];
    function draw(){
      if(scope!==companyKey()){host.replaceChildren(text(doc,'p',l[7]));return;}
      options.replaceChildren();const q=search.value.trim().toLocaleLowerCase();
      for(const [email,label] of people){
        if(!label.toLocaleLowerCase().includes(q)||(only.checked&&!chosen.has(email)))continue;
        const row=doc.createElement('label'),box=doc.createElement('input');box.type='checkbox';box.checked=chosen.has(email);
        box.onchange=()=>{
          if(box.checked)chosen.add(email);else chosen.delete(email);
          if(only.checked)draw();else count();
        };
        row.append(box,doc.createTextNode(' '+label));options.append(row);
      }
      count();
    }
    function count(){
      const n=get().length;
      status.textContent=people.size?l[4]+' · '+n+' / '+people.size:t('Geen bevoegde ontvangers gevonden.');
      clear.disabled=!n;
    }
    function register(name,addresses){
      const ids=[...new Set(addresses)].filter(email=>people.has(email));
      if(!ids.length)return;
      groups.push(ids);
      group.append(text(doc,'option',name+' ('+ids.length+')'));
    }
    search.oninput=only.onchange=draw;
    group.onchange=()=>{add.disabled=group.selectedIndex<1;};
    add.onclick=()=>{
      for(const email of groups[group.selectedIndex-1]||[])chosen.add(email);
      search.value='';only.checked=true;draw();
    };
    clear.onclick=()=>{chosen.clear();only.checked=false;search.value='';draw();};
    api('/api/project-members?projectId='+encodeURIComponent(projectId)).then(data=>{
      if(!host.isConnected||scope!==companyKey())return;
      const candidates=(data.candidates||[]).filter(p=>p.hasCompanyAccess);
      const members=(data.members||[]).filter(p=>p.active&&(p.hasCompanyAccess||p.scopeKind==='project')&&(!p.expiresAt||Date.parse(p.expiresAt)>Date.now()));
      const departments=new Map((data.departments||[]).map(d=>[String(d.id),d.name]));
      const byDepartment=new Map();
      for(const p of [...candidates,...members]){
        const email=normalize(p.email);if(!email)continue;
        const scopes=(p.departmentIds||[]).map(String);
        if(!people.has(email))people.set(email,[p.displayName,p.email,scopes.map(id=>departments.get(id)||id).join(', ')].filter(Boolean).join(' · '));
        for(const id of scopes){
          if(!byDepartment.has(id))byDepartment.set(id,[]);
          byDepartment.get(id).push(email);
        }
      }
      for(const [id,addresses] of byDepartment)register(l[0]+' · '+(departments.get(id)||id),addresses);
      const state=window.CWS?.getState?.()||{},dataset=state.settings?.datasets?.teams;
      const employees=new Map(Object.entries(state.resources?.byId||{}).filter(([,row])=>row?.active!==false&&(!row?.type||row.type==='employee')).map(([id,row])=>[id,normalize(row.email)]));
      for(const employee of state.settings?.tables?.employees||[]){
        const id=String(employee.id||employee.email||employee.name||'');
        if(employee.active===false)employees.delete(id);else if(employee.email)employees.set(id,normalize(employee.email));
      }
      for(const id of dataset?.order||[]){
        const crew=dataset.byId?.[id];
        if(crew?.name&&crew.active!==false&&Array.isArray(crew.employeeIds))
          register(l[1]+' · '+crew.name,crew.employeeIds.map(id=>employees.get(String(id))));
      }
      tools.hidden=!people.size;group.hidden=add.hidden=!groups.length;group.onchange();draw();
    }).catch(error=>{status.textContent=error.message;});
    return get;
  }
  function deliverySummary(deliveries){
    const l=ui(),active=deliveries.filter(d=>!d.revokedAt&&Date.parse(d.expiresAt)>Date.now());
    const recipients=new Set(deliveries.map(d=>String(d.recipient||'').trim().toLowerCase()));
    const count=f=>active.filter(f).length;
    return [l[8]+' '+recipients.size,l[9]+' '+count(d=>d.mailStatus==='delivered'),l[10]+' '+count(d=>d.acknowledgedAt),l[11]+' '+count(d=>d.mailStatus==='failed'),l[12]+' '+(deliveries.length-active.length)].join(' · ');
  }
  async function loadProjectPdfs(select, projectId) {
    const email = String(window.CWS?.getCurrentUser?.()?.email || '').toLowerCase();
    const query = new URLSearchParams({projectId, category:'planning', type:'pdf', limit:'100'});
    let offset = 0;
    try {
      while (select.isConnected) {
        query.set('offset', String(offset));
        const data = await api('/api/files?' + query);
        if (!select.isConnected) return;
        for (const file of data.files) {
          if (file.projectId !== projectId || file.createdBy.toLowerCase() !== email || file.contentType !== 'application/pdf') continue;
          const option = select.ownerDocument.createElement('option');
          option.value = file.id;
          option.textContent = file.name + (file.revision ? ' · ' + file.revision : '');
          select.append(option);
        }
        offset += data.files.length;
        if (!data.hasMore || !data.files.length) break;
      }
    } catch (error) {
      const notice = text(select.ownerDocument, 'span', error.message);
      notice.setAttribute('role', 'status');
      select.after(notice);
    }
  }
  function deliver(projectId,revisionId){
    const ids=new Map(),completed=new Map(),identity=companyKey();
    return async function(recipients,sendEmail){
      const results=[];
      for(const address of new Set(recipients.map(value=>String(value).trim().toLowerCase()).filter(Boolean))){
        if(identity!==companyKey())throw Error(ui()[7]);
        const key=address+'|'+sendEmail;
        if(!ids.has(key))ids.set(key,crypto.randomUUID());
        try{
          if(!completed.has(key)){
            const result=await api('/api/revision-deliveries',{action:'share',projectId,revisionId,recipient:address,sendEmail,requestId:ids.get(key)});
            completed.set(key,result.delivery);
          }
          results.push({address,delivery:completed.get(key)});
        }catch(error){results.push({address,error:error.message});}
      }
      return results;
    };
  }
  function open(doc,projectId,revision){
    const modal=doc.createElement('dialog'),heading=text(doc,'h2',t('Revisie delen')+' · '+revision.revNo);
    modal.style.cssText='width:min(650px,90vw);border:1px solid #9aacc0;border-radius:8px;padding:1rem';
    const picker=doc.createElement('div'),mail=doc.createElement('input'),label=doc.createElement('label'),share=text(doc,'button',t('Delen')),close=text(doc,'button',t('Sluiten')),log=text(doc,'pre',''),summary=text(doc,'p','');
    mail.type='checkbox';label.append(mail,doc.createTextNode(' '+t('E-mail versturen')));share.type=close.type='button';
    log.style.whiteSpace='pre-wrap';summary.setAttribute('role','status');
    modal.append(heading,picker,label,doc.createElement('hr'),share,close,summary,text(doc,'h3',t('Verzendhistorie')),log);
    doc.body.append(modal);modal.showModal();const get=recipientField(picker,projectId),send=deliver(projectId,revision.id);
    const refresh=async()=>{
      const data=await api('/api/revision-deliveries?'+new URLSearchParams({projectId,revisionId:revision.id}));
      log.textContent=(data.deliveries?.length?deliverySummary(data.deliveries)+'\n':'')+(data.deliveries||[]).map(d=>[d.recipient,d.mailStatus,d.acknowledgedAt?t('Ontvangen')+' '+d.acknowledgedAt:'',d.revokedAt?t('Ingetrokken'):''].filter(Boolean).join(' · ')).join('\n')||t('Nog niet gedeeld.');
    };
    void refresh().catch(error=>{log.textContent=error.message;});
    close.onclick=()=>modal.close();modal.onclose=()=>modal.remove();
    share.onclick=async()=>{
      const recipients=get();if(!recipients.length){summary.textContent=t('Kies minstens één ontvanger.');return;}
      share.disabled=true;
      try{
        const results=await send(recipients,mail.checked);summary.textContent=results.map(x=>x.address+' · '+(x.error||x.delivery.mailStatus)).join(' / ');
        await refresh();
      }catch(error){summary.textContent=error.message;}finally{share.disabled=false;}
    };
  }
  window.CWSRevisionSharing={recipientField,loadProjectPdfs,deliver,open};
})();
