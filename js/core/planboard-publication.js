(() => {
  'use strict';
  const labels = {
    nl:['Revisies en delen','Revisie publiceren','Opgeslagen bordversie','Ontvangers (e-mailadressen, gescheiden door komma’s)','Opgeslagen PDF','Geen PDF','Ik deel het volledige opgeslagen bord, inclusief alle rijen, kolommen en opmerkingen. Dit geldt ook voor gefilterde of verborgen gegevens.','Volledig bord publiceren','Gepubliceerde revisies','Ontvanger toevoegen','Persoonlijke link','Ontvangst bevestigd','Ontvangst open','Ingetrokken','Link intrekken','Sluiten','Laden…','Geen revisies','Meer laden','Persoonlijke links zijn klaar om te kopiëren.','Kopieer link','Link gekopieerd','Geldig tot','Wilt u deze persoonlijke link intrekken?','Deze persoon krijgt toegang tot het volledige opgeslagen bord en de bijgevoegde PDF.','Revisie zonder ontvangers opgeslagen.','Geen ontvangers','Uw eigen bedrijfs-PDF’s in de categorie Planning zonder project.','Verlopen','Persoonlijke link per e-mail versturen','Opnieuw e-mailen','E-mail'],
    en:['Revisions and sharing','Publish revision','Saved board version','Recipients (email addresses separated by commas)','Saved PDF','No PDF','I am sharing the entire saved board, including all rows, columns and comments. This includes filtered or hidden data.','Publish full board','Published revisions','Add recipient','Personal link','Receipt acknowledged','Awaiting acknowledgement','Revoked','Revoke link','Close','Loading…','No revisions','Load more','Personal links are ready to copy.','Copy link','Link copied','Expires','Revoke this personal link?','This person will receive access to the entire saved board and its attached PDF.','Revision saved without recipients.','No recipients','Your own company PDFs in the Planning category without a project.','Expired','Email the personal link','Retry email','Email'],
    de:['Revisionen und Freigabe','Revision veröffentlichen','Gespeicherte Plantafelversion','Empfänger (E-Mail-Adressen durch Kommas trennen)','Gespeicherte PDF','Keine PDF','Ich teile die gesamte gespeicherte Plantafel mit allen Zeilen, Spalten und Anmerkungen. Dies umfasst auch gefilterte oder ausgeblendete Daten.','Gesamte Plantafel veröffentlichen','Veröffentlichte Revisionen','Empfänger hinzufügen','Persönlicher Link','Empfang bestätigt','Empfang ausstehend','Widerrufen','Link widerrufen','Schließen','Wird geladen…','Keine Revisionen','Mehr laden','Persönliche Links stehen zum Kopieren bereit.','Link kopieren','Link kopiert','Gültig bis','Diesen persönlichen Link widerrufen?','Diese Person erhält Zugriff auf die gesamte gespeicherte Plantafel und die zugehörige PDF.','Revision ohne Empfänger gespeichert.','Keine Empfänger','Ihre eigenen Firmen-PDFs der Kategorie Planung ohne Projekt.','Abgelaufen','Persönlichen Link per E-Mail senden','E-Mail erneut senden','E-Mail']
  };
  const locale = () => window.CWSLocale?.get?.() || parent.CWSLocale?.get?.() || 'nl';
  const keys = 'title publish version recipients pdf noPdf confirm publishFull history add link acknowledged waiting revoked revoke close loading empty more ready copy copied expires revokePrompt newGrant saved none pdfHint expired notify retryMail mail'.split(' ');
  function getLabels() {
    const values=labels[locale()] || labels.nl;
    return Object.fromEntries(keys.map((name,index)=>[name,values[index]]));
  }
  function element(tag,text) {
    const node=document.createElement(tag);
    if(text!=null) node.textContent=text;
    return node;
  }
  function button(text,action) {
    const node=element('button',text);
    node.type='button';
    node.onclick=action;
    return node;
  }
  function label(text,input) {
    const node=element('label');
    node.append(text,input);
    return node;
  }
  function choice(text,required=false) {
    const node=element('label'), box=element('input');
    box.type='checkbox';box.required=required;node.className='pb-confirm';node.append(box,text);
    return node;
  }
  function open({board,owner,email,api,contextValid}) {
    const l=getLabels(), lang=locale(), dialog=element('dialog'), title=element('h2',l.title), header=element('header');
    const endpoint='/api/planboard-revisions', params='?boardId='+encodeURIComponent(board.boardId);
    let listCursor=null, detailGeneration=0, pending=false;
    const ids=new Map();
    const status=element('p');status.setAttribute('role','status');
    async function run(action) {
      if(pending||!contextValid())return;
      pending=true; dialog.setAttribute('aria-busy','true');
      try { await action(); } catch(error) { status.textContent=error.message; }
      finally { pending=false;dialog.removeAttribute('aria-busy'); }
    }
    async function submitOnce(payload) {
      const signature=JSON.stringify(payload);
      if(!ids.has(signature))ids.set(signature,crypto.randomUUID());
      const result=await api(endpoint,{...payload,requestId:ids.get(signature)});
      ids.delete(signature);return result;
    }
    const close=()=>{if(!pending)dialog.close();};
    dialog.className='pb-revisions';dialog.setAttribute('aria-label',l.title);header.append(title,button(l.close,close));
    dialog.oncancel=event=>{if(pending)event.preventDefault();};
    dialog.onclose=()=>dialog.remove();

    const publish=element('form'), emails=element('input'), pdf=element('select'), submit=element('button',l.publishFull);
    emails.type='email';emails.multiple=true;emails.name='recipients';pdf.name='pdf';
    pdf.append(new Option(l.noPdf,''));
    const pdfHint=element('small',l.pdfHint),publishMail=choice(l.notify);
    publish.append(element('h3',l.publish),element('p',board.name+' · '+l.version+' '+board.version),
      label(l.recipients,emails),label(l.pdf,pdf),pdfHint,publishMail,choice(l.confirm,true),submit);
    const history=element('section'), revisions=element('select'), detail=element('div');
    revisions.setAttribute('aria-label',l.history);revisions.onchange=()=>run(()=>loadDetail());
    const more=button(l.more,()=>run(()=>loadRevisions(false)));
    history.append(element('h3',l.history),revisions,more,detail);more.hidden=true;
    dialog.append(header,publish,status,history);owner.append(dialog);dialog.showModal();

    async function loadPdfs() {
      const q=new URLSearchParams({projectId:'__none__',category:'planning',type:'pdf',audience:'company',limit:100});
      let offset=0;
      do {
        q.set('offset',String(offset));
        const result=await api('/api/files?'+q);
        if(!dialog.isConnected||!contextValid())return;
        for(const file of result.files) if(!file.projectId && file.createdBy.toLowerCase()===email.toLowerCase())
          pdf.append(new Option(file.name+(file.revision?' · '+file.revision:''),file.id));
        offset+=result.files.length;
        if(!result.hasMore||!result.files.length)break;
      } while(dialog.isConnected);
    }
    async function loadRevisions(reset=true, selected) {
      const result=await api(endpoint+params+(!reset&&listCursor?'&before='+listCursor:''));
      if(!dialog.isConnected||!contextValid())return;
      if(reset)revisions.replaceChildren();
      for(const row of result.revisions)revisions.append(new Option(row.revNo+' · v'+row.version+' · '+new Date(row.createdAt).toLocaleString(lang),row.sequence));
      listCursor=result.before;more.hidden=result.revisions.length<100;
      if(selected)revisions.value=String(selected);
      revisions.hidden=!revisions.length;
      if(revisions.length)await loadDetail();else detail.replaceChildren(element('p',l.empty));
    }
    const mailLabels={
      nl:{queued:'In wachtrij',sending:'Wordt verzonden',sent:'Verzonden',delivered:'Afgeleverd',not_configured:'Verzending niet ingesteld',failed:'Mislukt',uncertain:'Aflevering onzeker',cancelled:'Geannuleerd'},
      en:{queued:'Queued',sending:'Sending',sent:'Sent',delivered:'Delivered',not_configured:'Mail not configured',failed:'Failed',uncertain:'Delivery unconfirmed',cancelled:'Cancelled'},
      de:{queued:'In Warteschlange',sending:'Wird gesendet',sent:'Gesendet',delivered:'Zugestellt',not_configured:'Versand nicht eingerichtet',failed:'Fehlgeschlagen',uncertain:'Zustellung unklar',cancelled:'Abgebrochen'}
    };
    function showDelivery(host,delivery) {
      const row=element('div');row.className='pb-delivery';
      const expiry=new Date(delivery.expiresAt), expired=expiry.getTime()<=Date.now();
      row.append(element('strong',delivery.recipient),element('small',delivery.revokedAt?l.revoked:expired?l.expired:
        (delivery.acknowledgedAt?l.acknowledged:l.waiting)+' · '+l.expires+' '+expiry.toLocaleString(lang)));
      const mailLabel=(mailLabels[lang]||mailLabels.nl)[delivery.mailStatus];
      if(mailLabel) row.append(element('small',l.mail+' · '+mailLabel));
      if(!delivery.revokedAt&&!expired) {
        if(['failed','not_configured'].includes(delivery.mailStatus) && delivery.createdBy.toLowerCase()===email.toLowerCase())
          row.append(button(l.retryMail,()=>run(async()=>{
            await api(endpoint,{action:'retry-mail',id:delivery.id,mailAttempts:delivery.mailAttempts});await loadDetail();
          })));
        const url=new URL('/revisie/',location.origin);
        url.search=new URLSearchParams({kind:'planboard',id:delivery.id,lang});
        const link=element('a',l.link);link.href=url;link.target='_blank';link.rel='noopener noreferrer';
        row.append(link,button(l.copy,()=>run(async()=>{await navigator.clipboard.writeText(url.href);status.textContent=l.copied;})),
          button(l.revoke,()=>run(async()=>{
            if(!window.confirm(l.revokePrompt))return;
            await api(endpoint,{action:'revoke',id:delivery.id});await loadDetail();
          })));
      }
      host.append(row);
    }
    async function loadDetail() {
      const sequence=Number(revisions.value), generation=++detailGeneration;
      if(!sequence)return;
      const path=endpoint+params+'&sequence='+sequence;
      const result=await api(path);
      if(!dialog.isConnected||generation!==detailGeneration||!contextValid())return;
      const deliveries=element('div'),form=element('form'),address=element('input');
      address.type='email';address.required=true;address.name='recipient';
      const add=element('button',l.add),shareMail=choice(l.notify);
      form.append(label(l.add,address),shareMail,choice(l.newGrant,true),add);
      form.onsubmit=event=>{event.preventDefault();void run(async()=>{
        await submitOnce({action:'share',boardId:board.boardId,sequence,recipient:address.value.trim().toLowerCase(),sendEmail:shareMail.querySelector('input').checked});
        await loadDetail();status.textContent=l.ready;
      });};
      let cursor=result.before;
      const next=button(l.more,()=>run(async()=>{
        const part=await api(path+'&before='+cursor);
        if(!dialog.isConnected||generation!==detailGeneration||!contextValid())return;
        part.deliveries.forEach(row=>showDelivery(deliveries,row));cursor=part.before;next.hidden=part.deliveries.length<100;
      }));
      next.hidden=result.deliveries.length<100;
      result.deliveries.forEach(row=>showDelivery(deliveries,row));
      if(!result.deliveries.length)deliveries.append(element('p',l.none));
      detail.replaceChildren(deliveries,next,form);
    }
    publish.onsubmit=event=>{event.preventDefault();void run(async()=>{
      const payload={action:'publish',boardId:board.boardId,version:board.version,presentation:{scope:'full-board',view:board.document.view},
        originalRecipients:emails.value.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean),pdfFileId:pdf.value||null,sendEmail:publishMail.querySelector('input').checked};
      const response=await submitOnce(payload);
      publish.reset();await loadRevisions(true,response.revision.sequence);
      status.textContent=response.revision.revNo+' · '+(response.deliveries.length?l.ready:l.saved);
    });};
    void run(async()=>{await Promise.all([loadPdfs(),loadRevisions()]);});
  }
  window.CWSBoardPublication={open,label:()=>getLabels().title};
})();
