(() => {
  'use strict';
  const t=value=>window.CWSLocale?.t?.(value)||value;
  const text=(doc,tag,value)=>{const el=doc.createElement(tag);el.textContent=value;return el;};
  function style(doc){
    if(doc.getElementById('cws-sharing-style'))return;
    const link=doc.createElement('link');
    link.id='cws-sharing-style';link.rel='stylesheet';link.href='/css/revision-dialogs.css';
    doc.head.append(link);
  }
  window.CWSLocale?.register?.({
    'Geselecteerd':{en:'Selected',de:'Ausgewählt'},
    'Geen zoekresultaten':{en:'No results',de:'Keine Treffer'},
    'Ontvangst bevestigd':{en:'Receipt acknowledged',de:'Empfang bestätigt'},
    'Geldig tot':{en:'Expires',de:'Gültig bis'}
  });
  const mailStatuses={
    not_requested:'Geen e-mail aangevraagd',sent:'Geaccepteerd door maildienst',
    delivered:'Aflevering bevestigd door maildienst',failed:'E-mail geweigerd',
    not_configured:'Maildienst niet ingesteld',sending:'Verzendstatus nog onbekend',
  };
  function mailStatus(delivery){
    if(delivery.mailStatus==='sending'&&delivery.nextMailAttemptAt)return t('E-mail staat in de wachtrij');
    return t(mailStatuses[delivery.mailStatus]||'Verzendstatus nog onbekend');
  }
  function displayDate(value){
    const date=new Date(value);
    return Number.isNaN(date.getTime())?'':date.toLocaleString(window.CWSLocale?.locale?.()||'nl-NL',{
      dateStyle:'short',timeStyle:'short',
    });
  }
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
    return JSON.stringify([identity.companyId,identity.email,identity.supportSession?.id]);
  }
  function periodField(start,end){
    const doc=start.ownerDocument;
    const words=({
      nl:['Periode kiezen','Vrije periode','Dag','Week','Maand'],
      en:['Choose period','Custom range','Day','Week','Month'],
      de:['Zeitraum wählen','Freier Zeitraum','Tag','Woche','Monat']
    })[window.CWSLocale?.get?.()||'nl'];
    const label=text(doc,'label',words[0]),mode=doc.createElement('select');
    label.className='field';mode.setAttribute('aria-label',words[0]);mode.dataset.periodPreset='';
    for(const [index,value] of ['custom','day','week','month'].entries()){
      const option=text(doc,'option',words[index+1]);option.value=value;mode.append(option);
    }
    function apply(){
      if(mode.value==='custom')return;
      const today=new Date();
      const from=start.value?new Date(start.value+'T00:00:00Z'):new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()));
      if(!Number.isFinite(from.getTime()))return;
      if(mode.value==='week')from.setUTCDate(from.getUTCDate()-(from.getUTCDay()+6)%7);
      if(mode.value==='month')from.setUTCDate(1);
      const to=new Date(from);
      if(mode.value==='week')to.setUTCDate(to.getUTCDate()+6);
      if(mode.value==='month')to.setUTCMonth(to.getUTCMonth()+1,0);
      start.value=from.toISOString().slice(0,10);end.min=start.value;
      end.value=to.toISOString().slice(0,10);
      end.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
    }
    mode.onchange=apply;
    start.addEventListener('change',()=>{if(start.value)apply();else mode.value='custom';});
    end.addEventListener('change',()=>{mode.value='custom';});
    label.append(mode);return label;
  }
  function recipientField(host,projectId,selected=[],config={}){
    const doc=host.ownerDocument,normalize=email=>String(email||'').trim().toLowerCase(),chosen=new Set(selected.map(normalize)),people=new Map(),l=ui(),scope=companyKey();
    const search=doc.createElement('input'),options=doc.createElement('div'),status=text(doc,'p','');
    search.type='search';search.placeholder=t('Ontvangers zoeken');search.setAttribute('aria-label',search.placeholder);
    style(doc);
    host.classList.add('share-contacts');options.className='share-options';
    status.className='share-selection';status.setAttribute('aria-live','polite');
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
      if(n)status.append(doc.createElement('br'),text(doc,'small',get().join(', ')));
      if(people.size&&!options.childElementCount)status.prepend(t('Geen zoekresultaten')+' · ');
      clear.disabled=!n;
      config.onChange?.(get());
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
    get.clear=clear.onclick;
    const load=config.load||(()=>api('/api/project-members?projectId='+encodeURIComponent(projectId)));
    load().then(data=>{
      if(!host.isConnected||scope!==companyKey())return;
      const candidates=(data.candidates||[]).filter(p=>p.hasCompanyAccess);
      const state=window.CWS?.getState?.()||{};
      const members=(data.members||[]).filter(p=>p.active&&(p.hasCompanyAccess||p.scopeKind==='project')&&(!p.expiresAt||Date.parse(p.expiresAt)>Date.now()));
      const departments=new Map((data.departments||state.settings?.tables?.departments||[]).filter(d=>d&&d.active!==false).map(d=>[String(d.id),d.name]));
      const employeeDepartments=new Map();
      for(const row of [...Object.values(state.resources?.byId||{}),...(state.settings?.tables?.employees||[])]){
        if(!row||row.active===false||(row.type&&row.type!=='employee')||!row.email)continue;
        const id=String(row.dept||row.departmentId||row.department||'');
        if(!departments.has(id))continue;
        const email=normalize(row.email);
        if(!employeeDepartments.has(email))employeeDepartments.set(email,new Set());
        employeeDepartments.get(email).add(id);
      }
      const byDepartment=new Map();
      for(const p of [...candidates,...members]){
        const email=normalize(p.email);if(!email)continue;
        const scopes=[...new Set([...(p.departmentIds||[]).map(String),...(employeeDepartments.get(email)||[])])];
        if(!people.has(email))people.set(email,[p.displayName,p.email,scopes.map(id=>departments.get(id)||id).join(', ')].filter(Boolean).join(' · '));
        for(const id of scopes){
          if(!byDepartment.has(id))byDepartment.set(id,[]);
          byDepartment.get(id).push(email);
        }
      }
      for(const [id,addresses] of byDepartment)register(l[0]+' · '+(departments.get(id)||id),addresses);
      const dataset=state.settings?.datasets?.teams;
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
    modal.className='cws-sharing';modal.setAttribute('aria-label',heading.textContent);
    const picker=doc.createElement('div'),mail=doc.createElement('input'),label=doc.createElement('label'),share=text(doc,'button',t('Delen')),close=text(doc,'button',t('Sluiten')),log=doc.createElement('div'),summary=text(doc,'p','');
    mail.type='checkbox';label.append(mail,doc.createTextNode(' '+t('E-mail versturen')));share.type=close.type='button';
    const reload=text(doc,'button',t('Historie vernieuwen'));
    reload.type='button';
    summary.setAttribute('role','status');
    const header=doc.createElement('header'),history=doc.createElement('div'),tools=doc.createElement('div'),stats=doc.createElement('p');
    header.append(heading,close);label.className='share-email';share.className='primary';
    history.className='share-history';tools.className='share-tools';stats.className='share-stats';
    tools.append(text(doc,'h3',t('Verzendhistorie')),reload);history.append(tools,stats,log);
    modal.append(header,picker,label,share,summary,history);
    doc.body.append(modal);modal.showModal();const get=recipientField(picker,projectId),send=deliver(projectId,revision.id);
    let loadNumber=0;
    async function refresh(){
      const number=++loadNumber;
      const data=await api('/api/revision-deliveries?'+new URLSearchParams({projectId,revisionId:revision.id}));
      if(number!==loadNumber||!modal.isConnected)return;
      log.replaceChildren();
      stats.textContent=data.deliveries.length?deliverySummary(data.deliveries):'';
      if(!data.deliveries.length){log.textContent=t('Nog niet gedeeld.');return;}
      const list=doc.createElement('ul');
      for(const d of data.deliveries){
        const row=doc.createElement('li');

        row.append(text(doc,'strong',d.recipient),text(doc,'div',mailStatus(d)));
        row.append(text(doc,'div',t('Gedeeld door')+' '+d.createdBy+' · '+displayDate(d.createdAt)));
        const active=!d.revokedAt&&Date.parse(d.expiresAt)>Date.now();
        if(d.revokedAt)row.append(text(doc,'div',t('Link ingetrokken op')+' '+displayDate(d.revokedAt)));
        else if(!active)row.append(text(doc,'div',t('Link verlopen op')+' '+displayDate(d.expiresAt)));
        else if(d.nextMailAttemptAt)row.append(text(doc,'div',t('Volgende verzendpoging')+' · '+displayDate(d.nextMailAttemptAt)));
        if(active)row.append(text(doc,'div',t('Geldig tot')+' '+displayDate(d.expiresAt)));
        if(d.acknowledgedAt){
          const receipt=text(doc,'div',t('Ontvangst bevestigd op')+' '+displayDate(d.acknowledgedAt));
          receipt.className='share-receipt';row.append(receipt);
        }
        if(active&&d.url){
          const copy=text(doc,'button',t('Link kopiëren'));
          copy.type='button';
          const address=doc.createElement('input');
          address.type='text';address.readOnly=true;address.value=d.url;address.hidden=true;
          address.setAttribute('aria-label',t('Persoonlijke revisielink'));
          copy.onclick=async()=>{
            try{
              await doc.defaultView.navigator.clipboard.writeText(d.url);
              summary.textContent=t('Link gekopieerd')+' · '+d.recipient;
            }catch{
              address.hidden=false;address.focus();address.select();
            }
          };
          row.append(copy,address);
        }
        function addAction(label,action){
          const button=text(doc,'button',t(label));button.type='button';row.append(button);
          button.onclick=async()=>{
            if(action==='revoke'&&!doc.defaultView.confirm(t('Deze persoonlijke link intrekken?')))return;
            row.querySelectorAll('button').forEach(el=>{el.disabled=true;});
            try{
              const response=await api('/api/revision-deliveries',{action,id:d.id,...(action==='retryEmail'?{mailAttempts:d.mailAttempts}:{})});
              summary.textContent=d.recipient+' · '+(action==='revoke'?t('Link ingetrokken'):mailStatus(response.delivery));
            }catch(error){summary.textContent=error.message;}
            try{await refresh();}catch(error){log.textContent=error.message;}
          };
        }
        if(active&&d.canRetryEmail)addAction('E-mail opnieuw proberen','retryEmail');
        if(active&&d.canRevoke)addAction('Link intrekken','revoke');
        list.append(row);
      }
      log.append(list);
    }
    reload.onclick=()=>refresh().catch(error=>{log.textContent=error.message;});
    void reload.onclick();
    close.onclick=()=>modal.close();modal.onclose=()=>modal.remove();
    share.onclick=async()=>{
      const recipients=get();if(!recipients.length){summary.textContent=t('Kies minstens één ontvanger.');return;}
      share.disabled=true;
      try{
        const results=await send(recipients,mail.checked);summary.textContent=results.map(x=>x.address+' · '+(x.error||mailStatus(x.delivery))).join(' / ');
        await refresh();
      }catch(error){summary.textContent=error.message;}finally{share.disabled=false;}
    };
  }
  window.CWSRevisionSharing={style,periodField,recipientField,loadProjectPdfs,deliver,open};
})();
