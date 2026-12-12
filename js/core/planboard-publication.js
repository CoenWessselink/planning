(() => {
  'use strict';
  const labels = {
    nl:['Revisies en delen','Revisie publiceren','Opgeslagen bordversie','Ontvangers (e-mailadressen, gescheiden door komma’s)','Opgeslagen PDF','Geen PDF','Ik deel het volledige opgeslagen bord, inclusief alle rijen, kolommen en opmerkingen. Dit geldt ook voor gefilterde of verborgen gegevens.','Volledig bord publiceren','Gepubliceerde revisies','Ontvanger toevoegen','Persoonlijke link','Ontvangst bevestigd','Ontvangst open','Ingetrokken','Link intrekken','Sluiten','Laden…','Geen revisies','Meer laden','Persoonlijke links zijn klaar om te kopiëren.','Kopieer link','Link gekopieerd','Geldig tot','Wilt u deze persoonlijke link intrekken?','Deze persoon krijgt toegang tot het volledige opgeslagen bord en de bijgevoegde PDF.','Revisie zonder ontvangers opgeslagen.','Geen ontvangers','Uw eigen bedrijfs-PDF’s in de categorie Planning zonder project.','Verlopen','Persoonlijke link per e-mail versturen','Opnieuw e-mailen','E-mail'],
    en:['Revisions and sharing','Publish revision','Saved board version','Recipients (email addresses separated by commas)','Saved PDF','No PDF','I am sharing the entire saved board, including all rows, columns and comments. This includes filtered or hidden data.','Publish full board','Published revisions','Add recipient','Personal link','Receipt acknowledged','Awaiting acknowledgement','Revoked','Revoke link','Close','Loading…','No revisions','Load more','Personal links are ready to copy.','Copy link','Link copied','Expires','Revoke this personal link?','This person will receive access to the entire saved board and its attached PDF.','Revision saved without recipients.','No recipients','Your own company PDFs in the Planning category without a project.','Expired','Email the personal link','Retry email','Email'],
    de:['Revisionen und Freigabe','Revision veröffentlichen','Gespeicherte Plantafelversion','Empfänger (E-Mail-Adressen durch Kommas trennen)','Gespeicherte PDF','Keine PDF','Ich teile die gesamte gespeicherte Plantafel mit allen Zeilen, Spalten und Anmerkungen. Dies umfasst auch gefilterte oder ausgeblendete Daten.','Gesamte Plantafel veröffentlichen','Veröffentlichte Revisionen','Empfänger hinzufügen','Persönlicher Link','Empfang bestätigt','Empfang ausstehend','Widerrufen','Link widerrufen','Schließen','Wird geladen…','Keine Revisionen','Mehr laden','Persönliche Links stehen zum Kopieren bereit.','Link kopieren','Link kopiert','Gültig bis','Diesen persönlichen Link widerrufen?','Diese Person erhält Zugriff auf die gesamte gespeicherte Plantafel und die zugehörige PDF.','Revision ohne Empfänger gespeichert.','Keine Empfänger','Ihre eigenen Firmen-PDFs der Kategorie Planung ohne Projekt.','Abgelaufen','Persönlichen Link per E-Mail senden','E-Mail erneut senden','E-Mail']
  };
  function style(){
    if(document.getElementById('cws-sharing-style'))return;
    const link=document.createElement('link');
    link.id='cws-sharing-style';link.rel='stylesheet';link.href='/css/revision-dialogs.css';
    document.head.append(link);
  }
  const descriptions={
    nl:['Toelichting voor ontvangers (optioneel)','Ontvangers','Geen e-mail aangevraagd','Historie vernieuwen','Toelichting'],
    en:['Note for recipients (optional)','Recipients','No email requested','Refresh history','Note'],
    de:['Hinweis für Empfänger (optional)','Empfänger','Keine E-Mail angefordert','Verlauf aktualisieren','Hinweis']
  };
  const periodLabels={
    nl:['Periode (optioneel)','Van','Tot en met','De periode is een vermelding op de revisie. Alle rijen blijven zichtbaar.','Delen en revisie maken','Controleer de gekozen PDF. Een bijlage wordt ongewijzigd gedeeld.'],
    en:['Period (optional)','Start date','End date','The period labels the revision. All rows remain visible.','Share and create revision','Check the PDF. Attachments are shared unchanged.'],
    de:['Zeitraum (optional)','Von','Bis einschließlich','Der Zeitraum beschriftet die Revision. Alle Zeilen bleiben sichtbar.','Teilen und Revision erstellen','PDF prüfen. Anhänge werden unverändert geteilt.']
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
  const sharingLabels={
    nl:['Wat wilt u delen?','Volledig bord','Geselecteerde cellen','Alle zichtbare cellen','cellen','Alleen de getoonde waarden en kolomnamen worden gedeeld. Opmerkingen, linkdoelen en PDF blijven privé. De periode is een vermelding.','Ik deel uitsluitend deze cellen en de bijbehorende kolomnamen.','Selectie publiceren','Deze persoon krijgt alleen toegang tot de opgeslagen selectie.','Selectie'],
    en:['What would you like to share?','Full board','Selected cells','All visible cells','cells','Only displayed values and column names are shared. Comments, link targets and PDFs stay private. The period is a label.','I am sharing only these cells and their column names.','Publish selection','This person can access only the saved selection.','Selection'],
    de:['Was möchten Sie teilen?','Gesamte Plantafel','Ausgewählte Zellen','Alle sichtbaren Zellen','Zellen','Nur angezeigte Werte und Spaltennamen werden geteilt. Kommentare, Linkziele und PDFs bleiben privat. Der Zeitraum dient als Beschriftung.','Ich teile nur diese Zellen und die zugehörigen Spaltennamen.','Auswahl veröffentlichen','Diese Person erhält nur Zugriff auf die gespeicherte Auswahl.','Auswahl']
  };
  function open({board,owner,email,api,contextValid,choices={}}) {
    const l=getLabels(), lang=locale(), dialog=element('dialog'), title=element('h2',l.title), header=element('header');
    const endpoint='/api/planboard-revisions', params='?boardId='+encodeURIComponent(board.boardId);
    style();
    const words=descriptions[lang]||descriptions.nl;
    let listCursor=null, detailGeneration=0, pending=false;
    const ids=new Map();
    const status=element('p');status.setAttribute('role','status');
    async function run(action) {
      if(pending||!contextValid())return;
      pending=true; dialog.setAttribute('aria-busy','true');
      revisions.disabled=true;
      try { await action(); } catch(error) { status.textContent=error.message; }
      finally { revisions.disabled=false;pending=false;dialog.removeAttribute('aria-busy'); }
    }
    async function submitOnce(payload) {
      const signature=JSON.stringify(payload);
      if(!ids.has(signature))ids.set(signature,crypto.randomUUID());
      const result=await api(endpoint,{...payload,requestId:ids.get(signature)});
      ids.delete(signature);return result;
    }
    const close=()=>{if(!pending)dialog.close();};
    dialog.className='pb-revisions cws-sharing';dialog.setAttribute('aria-label',l.title);header.append(title,button(l.close,close));
    dialog.oncancel=event=>{if(pending)event.preventDefault();};
    dialog.onclose=()=>dialog.remove();

    const publish=element('form'), emails=element('input'), pdf=element('select'), submit=element('button',l.publishFull);
    emails.type='email';emails.multiple=true;emails.name='recipients';pdf.name='pdf';
    pdf.append(new Option(l.noPdf,''));
    const pdfHint=element('small',l.pdfHint),publishMail=choice(l.notify);
    const sc=sharingLabels[lang]||sharingLabels.nl;
    const visibility=element('select'),confirmation=choice(l.confirm,true);
    visibility.name='scope';
    visibility.append(new Option(sc[1],'full-board'));
    for(const [key,index] of [['selected',2],['visible',3]]){
      if(choices[key]?.count)visibility.append(new Option(sc[index]+' · '+choices[key].count+' '+sc[4],key));
    }
    const limited=()=>visibility.value!=='full-board';
    const periodWords=periodLabels[lang]||periodLabels.nl;
    const period=element('fieldset'),start=element('input'),end=element('input');
    start.type=end.type='date';start.name='start';end.name='end';
    period.className='share-period';
    const hint=element('small',periodWords[3]);
    period.append(element('legend',periodWords[0]),label(periodWords[1],start),label(periodWords[2],end),hint);
    const fileHint=element('small',periodWords[5]);fileHint.hidden=true;
    pdf.onchange=()=>{fileHint.hidden=!pdf.value;};
    const details=element('details'),note=element('textarea'),count=element('small');
    note.maxLength=2000;note.rows=3;note.name='note';note.setAttribute('aria-label',words[0]);
    details.append(element('summary',words[0]),note);
    const recipients=()=>[...new Set(emails.value.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))];
    function recount(){
      const n=recipients().length;
      end.min=start.value;start.required=!!end.value;end.required=!!start.value;
      submit.textContent=limited()?sc[7]:n&&start.value&&end.value?periodWords[4]:l.publishFull;
      count.textContent=words[1]+' · '+n;
      publishMail.querySelector('input').disabled=!n;
    }
    for(const input of [emails,start,end])input.addEventListener('input',recount);recount();
    const pdfField=label(l.pdf,pdf);
    function changeScope(){
      const restricted=limited();
      pdf.value='';pdf.disabled=restricted;pdfField.hidden=pdfHint.hidden=restricted;fileHint.hidden=true;
      confirmation.firstChild.checked=false;
      confirmation.lastChild.textContent=restricted?sc[6]:l.confirm;
      hint.textContent=restricted?sc[5]:periodWords[3];
      recount();
    }
    visibility.onchange=changeScope;
    publish.append(element('h3',l.publish),element('p',board.name+' · '+l.version+' '+board.version),
      label(sc[0],visibility),period,label(l.recipients,emails),count,details,pdfField,pdfHint,fileHint,publishMail,confirmation,submit);
    const history=element('section'), revisions=element('select'), detail=element('div');
    revisions.setAttribute('aria-label',l.history);revisions.onchange=()=>run(()=>loadDetail());
    const more=button(l.more,()=>run(()=>loadRevisions(false)));
    const tools=element('div');tools.className='share-tools';
    tools.append(element('h3',l.history),button(words[3],()=>run(()=>revisions.value?loadDetail():loadRevisions(true))));
    history.append(tools,revisions,more,detail);more.hidden=true;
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
        (delivery.acknowledgedAt?'':l.waiting+' · ')+l.expires+' '+expiry.toLocaleString(lang)));
      const mailLabel=(mailLabels[lang]||mailLabels.nl)[delivery.mailStatus];
      if(delivery.acknowledgedAt)row.append(element('small',l.acknowledged+' · '+new Date(delivery.acknowledgedAt).toLocaleString(lang)));
      if(!mailLabel)row.append(element('small',words[2]));
      if(mailLabel) row.append(element('small',l.mail+' · '+mailLabel));
      if(!delivery.revokedAt&&!expired) {
        if(['failed','not_configured'].includes(delivery.mailStatus) && delivery.createdBy.toLowerCase()===email.toLowerCase())
          row.append(button(l.retryMail,()=>run(async()=>{
            await api(endpoint,{action:'retry-mail',id:delivery.id,mailAttempts:delivery.mailAttempts});await loadDetail();
          })));
        const url=new URL('/revisie/',location.origin);
        url.search=new URLSearchParams({kind:'planboard',id:delivery.id,lang});
        const link=element('a',l.link);link.href=url;link.target='_blank';link.rel='noopener noreferrer';
        const fallback=element('input');fallback.type='text';fallback.readOnly=true;fallback.hidden=true;
        fallback.setAttribute('aria-label',l.link);fallback.value=url.href;
        row.append(link,button(l.copy,()=>run(async()=>{
          try{await navigator.clipboard.writeText(url.href);status.textContent=l.copied;}
          catch{fallback.hidden=false;fallback.focus();fallback.select();}
        })),fallback,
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
      const selected=result.revision?.presentation?.scope==='cells-v1';
      form.append(label(l.add,address),shareMail,choice(selected?sc[8]:l.newGrant,true),add);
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
      detail.replaceChildren();
      if(selected)detail.append(element('p',sc[9]+' · '+result.revision.presentation.count+' '+sc[4]));
      const dates=result.revision?.presentation?.period;
      if(dates?.start&&dates.end){
        detail.append(element('p',dates.start+' – '+dates.end),element('small',selected?sc[5]:periodWords[3]));
      }
      if(typeof result.revision?.presentation?.note==='string'&&result.revision.presentation.note){
        const message=element('p',result.revision.presentation.note);message.className='share-note share-notice';
        detail.append(element('h3',words[4]),message);
      }
      detail.append(deliveries,next,form);
    }
    publish.onsubmit=event=>{event.preventDefault();void run(async()=>{
      const presentation={scope:limited()?'cells-v1':'full-board',view:board.document.view};
      if(note.value.trim())presentation.note=note.value.trim();
      if(start.value&&end.value)presentation.period={start:start.value,end:end.value};
      const payload={action:'publish',boardId:board.boardId,version:board.version,presentation,
        originalRecipients:recipients(),pdfFileId:pdf.value||null,sendEmail:!!recipients().length&&publishMail.querySelector('input').checked};
      if(limited()){
        payload.action='publish-selection';
        payload.selection=choices[visibility.value].rows;
        payload.pdfFileId=null;
      }
      const response=await submitOnce(payload);
      publish.reset();details.open=false;changeScope();await loadRevisions(true,response.revision.sequence);
      status.textContent=response.revision.revNo+' · '+(response.deliveries.length?l.ready:l.saved);
    });};
    void run(async()=>{await Promise.all([loadPdfs(),loadRevisions()]);});
  }
  window.CWSBoardPublication={open,style,label:()=>getLabels().title};
})();
