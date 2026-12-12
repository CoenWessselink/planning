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
  function recipientField(host,projectId,selected=[]){
    const doc=host.ownerDocument,chosen=new Set(selected),people=new Map(),search=doc.createElement('input'),options=doc.createElement('div'),status=text(doc,'p','');
    search.type='search';search.placeholder=t('Ontvangers zoeken');search.setAttribute('aria-label',search.placeholder);
    style(doc);
    host.classList.add('share-contacts');options.className='share-options';
    status.className='share-selection';status.setAttribute('aria-live','polite');
    function describe(){
      const addresses=[...chosen].filter(email=>people.has(email));
      const selection=addresses.length?t('Geselecteerd')+' ('+addresses.length+') · '+addresses.join(', '):'';
      const noMatches=people.size&&!options.childElementCount?t('Geen zoekresultaten'):'';
      status.textContent=[noMatches,selection].filter(Boolean).join(' · ');
    }
    host.replaceChildren(search,options,status);
    function draw(){
      options.replaceChildren();const q=search.value.toLocaleLowerCase();
      for(const [email,label] of people){
        if(!label.toLocaleLowerCase().includes(q))continue;
        const row=doc.createElement('label'),box=doc.createElement('input');box.type='checkbox';box.checked=chosen.has(email);
        box.onchange=()=>{if(box.checked)chosen.add(email);else chosen.delete(email);describe();};
        row.append(box,doc.createTextNode(' '+label));options.append(row);
      }
      describe();
    }
    search.oninput=draw;
    api('/api/project-members?projectId='+encodeURIComponent(projectId)).then(data=>{
      if(!host.isConnected)return;
      const candidates=(data.candidates||[]).filter(p=>p.hasCompanyAccess);
      const members=(data.members||[]).filter(p=>p.active&&(p.hasCompanyAccess||p.scopeKind==='project')&&(!p.expiresAt||Date.parse(p.expiresAt)>Date.now()));
      for(const p of [...candidates,...members]){
        const email=p.email.trim().toLowerCase();people.set(email,[p.displayName,p.email,(p.departmentIds||[]).join(', ')].filter(Boolean).join(' · '));
      }
      draw();if(!people.size)status.textContent=t('Geen bevoegde ontvangers gevonden.');
    }).catch(error=>{status.textContent=error.message;});
    return ()=>[...chosen].filter(email=>people.has(email));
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
    const ids=new Map(),completed=new Map();
    return async function(recipients,sendEmail){
      const results=[];
      for(const address of new Set(recipients)){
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
      stats.textContent=data.deliveries.length?t('Ontvangst bevestigd')+' · '+data.deliveries.filter(d=>d.acknowledgedAt).length+' / '+data.deliveries.length:'';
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
  window.CWSRevisionSharing={style,recipientField,loadProjectPdfs,deliver,open};
})();
