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
  function recipientField(host,projectId,selected=[]){
    const doc=host.ownerDocument,chosen=new Set(selected),people=new Map(),search=doc.createElement('input'),options=doc.createElement('div'),status=text(doc,'p','');
    search.type='search';search.placeholder=t('Ontvangers zoeken');search.setAttribute('aria-label',search.placeholder);
    options.style.cssText='max-height:10rem;overflow:auto;display:grid;gap:.2rem';
    host.replaceChildren(search,options,status);
    function draw(){
      options.replaceChildren();const q=search.value.toLocaleLowerCase();
      for(const [email,label] of people){
        if(!label.toLocaleLowerCase().includes(q))continue;
        const row=doc.createElement('label'),box=doc.createElement('input');box.type='checkbox';box.checked=chosen.has(email);
        box.onchange=()=>{if(box.checked)chosen.add(email);else chosen.delete(email);};
        row.append(box,doc.createTextNode(' '+label));options.append(row);
      }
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
    modal.style.cssText='width:min(650px,90vw);border:1px solid #9aacc0;border-radius:8px;padding:1rem';
    const picker=doc.createElement('div'),mail=doc.createElement('input'),label=doc.createElement('label'),share=text(doc,'button',t('Delen')),close=text(doc,'button',t('Sluiten')),log=text(doc,'pre',''),summary=text(doc,'p','');
    mail.type='checkbox';label.append(mail,doc.createTextNode(' '+t('E-mail versturen')));share.type=close.type='button';
    log.style.whiteSpace='pre-wrap';summary.setAttribute('role','status');
    modal.append(heading,picker,label,doc.createElement('hr'),share,close,summary,text(doc,'h3',t('Verzendhistorie')),log);
    doc.body.append(modal);modal.showModal();const get=recipientField(picker,projectId),send=deliver(projectId,revision.id);
    const refresh=async()=>{
      const data=await api('/api/revision-deliveries?'+new URLSearchParams({projectId,revisionId:revision.id}));
      log.textContent=(data.deliveries||[]).map(d=>[d.recipient,d.mailStatus,d.acknowledgedAt?t('Ontvangen')+' '+d.acknowledgedAt:'',d.revokedAt?t('Ingetrokken'):''].filter(Boolean).join(' · ')).join('\n')||t('Nog niet gedeeld.');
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
