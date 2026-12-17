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
  const selectionLabels={
    nl:['Te delen gegevens','Zichtbare selectie','Volledig opgeslagen bord','Datumkolom','Datum van de gekoppelde inzet','Deel alleen zichtbare regels en gekozen kolommen. Interne opmerkingen, links en verborgen waarden blijven privé. De PDF wordt automatisch gemaakt.','Kolommen kiezen','regels','kolommen','Alleen volledige datums tellen mee, zoals 14-12-2026. Zonder periode gelden alle zichtbare regels.','De ontvanger krijgt uitsluitend de opgeslagen selectie en de bijbehorende PDF.','Geen passende regels. Controleer de datumkolom, periode en filters.','Periode verwijderen om het volledige bord te kunnen kiezen.','Kies ten minste één kolom.','Berekeningen met uitgesloten brongegevens blijven leeg.','Selectie opslaan'],
    en:['Data to share','Visible selection','Entire saved board','Date column','Linked assignment date','Share only visible rows and selected columns. Internal comments, links and hidden values stay private. The PDF is generated automatically.','Select columns','rows','columns','Use complete dates, such as 2026-12-14. With no period all visible rows are included.','The recipient gets only the saved selection and its matching PDF.','No matching rows. Check the date column, period and filters.','Clear the date range to select the entire board.','Select at least one column.','Calculations with excluded source values stay blank.','Save selection'],
    de:['Freigabeumfang','Sichtbare Auswahl','Gesamte gespeicherte Plantafel','Datumsspalte','Datum des verknüpften Einsatzes','Nur sichtbare Zeilen und ausgewählte Spalten werden geteilt. Interne Kommentare, Links und ausgeblendete Werte bleiben privat. Die PDF wird automatisch erstellt.','Spalten auswählen','Zeilen','Spalten','Nur vollständige Daten wie 14.12.2026 zählen. Ohne Zeitraum werden alle sichtbaren Zeilen verwendet.','Der Empfänger erhält nur die gespeicherte Auswahl und die zugehörige PDF.','Keine passenden Zeilen. Datumsspalte, Zeitraum und Filter prüfen.','Zeitraum löschen, um die gesamte Plantafel auszuwählen.','Mindestens eine Spalte auswählen.','Berechnungen mit ausgeschlossenen Werten bleiben leer.','Auswahl speichern']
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
  function open({board,owner,email,api,contextValid,visible,picked}) {
    const l=getLabels(), lang=locale(), dialog=element('dialog'), title=element('h2',l.title), header=element('header');
    const captured=board.document.capture?.format===1;
    const endpoint='/api/planboard-revisions', params='?boardId='+encodeURIComponent(board.boardId);
    style();
    const words=descriptions[lang]||descriptions.nl;
    let listCursor=null, detailGeneration=0, pending=false;
    const ids=new Map(),published=new Map();
    const status=element('p');status.setAttribute('role','status');
    async function run(action) {
      if(pending||!contextValid())return;
      pending=true; dialog.setAttribute('aria-busy','true');
      revisions.disabled=submit.disabled=true;
      status.textContent='';
      try { await action(); } catch(error) { status.textContent=error.message; }
      finally { revisions.disabled=false;pending=false;dialog.removeAttribute('aria-busy');recount(); }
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
    submit.className='primary';
    emails.type='email';emails.multiple=true;emails.name='recipients';pdf.name='pdf';
    pdf.append(new Option(l.noPdf,''));
    const pdfHint=element('small',l.pdfHint),publishMail=choice(l.notify);
    const sel=selectionLabels[lang]||selectionLabels.nl;
    const singular=({nl:['regel','kolom'],en:['row','column'],de:['Zeile','Spalte']})[lang]||['regel','kolom'];
    const cols=board.document.columns||[],rows=board.document.rows||[];
    const shown=visible||rows.flatMap((r,i)=>r.hidden?[]:[i]);
    const mode=element('select'),dateCol=element('select');
    mode.name='scope';dateCol.name='dateColumn';
    mode.append(new Option(sel[1],'visible'),new Option(sel[2],'full-board'));
    const selectedCells=()=>mode.value==='cells-v1';
    const selectionText=({nl:'Geselecteerde cellen',en:'Selected cells',de:'Ausgewählte Zellen'})[lang]||'Selected cells';
    if(picked?.count)mode.append(new Option(selectionText+' · '+picked.count,'cells-v1'));
    mode.value=cols.length?'visible':'full-board';
    const initialMode=mode.value;
    const restricted=()=>mode.value!=='full-board';
    const dateField=label(sel[3],dateCol);
    dateCol.append(new Option(sel[4],''));
    const options=element('details'),columnList=element('div');
    columnList.className='share-options';
    options.append(element('summary',sel[6]),columnList);
    const columnInputs=[];
    let firstDate=null;
    cols.forEach((column,i)=>{
      if(column.hidden)return;
      const title=column.name||window.CWSBoardFields.columnLetter(i);
      if(!column.formula){
        dateCol.append(new Option(title,column.id));
        if(!firstDate&&shown.some(j=>window.CWSBoardFields.calendarDay(rows[j].cells[column.id])))firstDate=column.id;
      }
      const option=choice(title),box=option.querySelector('input');
      box.name='column';box.value=String(i);box.checked=box.defaultChecked=true;
      columnInputs.push(box);columnList.append(option);
    });
    function setDateColumn(){
      const named=cols.find(c=>!c.hidden&&!c.formula&&/^(datum|dag|date|tag|start|startdatum)$/i.test(c.name.trim()));
      dateCol.value=firstDate||named?.id||'';
    }
    setDateColumn();
    const chosen=()=>columnInputs.filter(b=>b.checked).map(b=>Number(b.value));
    const fullConfirm=choice(l.confirm,true),pdfField=label(l.pdf,pdf);
    const extraRows=Math.max(0,rows.length-new Set(shown).size),extraCols=cols.filter(c=>c.hidden).length;
    const fullNotice=element('strong',({
      nl:`Ook buiten beeld gedeeld: ${extraRows} rijen en ${extraCols} kolommen. Kies de zichtbare selectie om deze weg te laten.`,
      en:`Also included outside the current view: ${extraRows} rows and ${extraCols} columns. Choose the visible selection to exclude them.`,
      de:`Zusätzlich außerhalb der Ansicht enthalten: ${extraRows} Zeilen und ${extraCols} Spalten. Mit der sichtbaren Auswahl schließen Sie diese aus.`
    })[lang]||l.confirm);
    fullNotice.className='share-notice';fullNotice.dataset.fullBoardWarning='true';
    fullNotice.setAttribute('aria-live','polite');
    const selectionStatus=element('strong');selectionStatus.className='share-stats';
    selectionStatus.setAttribute('aria-live','polite');
    const tip=element('small',sel[5]),help=element('small',sel[9]),formulaTip=element('small',sel[14]);
    const modeHint=element('small',sel[12]);
    const periodWords=periodLabels[lang]||periodLabels.nl;
    const period=element('fieldset'),start=element('input'),end=element('input');
    start.type=end.type='date';start.name='start';end.name='end';
    period.className='share-period';
    period.append(element('legend',periodWords[0]),label(periodWords[1],start),label(periodWords[2],end),dateField,help);
    const sharing=window.parent.CWSRevisionSharing;
    if(sharing?.periodField)start.parentElement.before(sharing.periodField(start,end));
    const fileHint=element('small',periodWords[5]);fileHint.hidden=true;
    pdf.onchange=()=>{fileHint.hidden=!pdf.value;};
    const details=element('details'),note=element('textarea'),count=element('small');
    note.maxLength=2000;note.rows=3;note.name='note';note.setAttribute('aria-label',words[0]);
    if(captured){
      const source=board.document.capture,version=({nl:'Bronversie',en:'Source version',de:'Quellversion'})[lang]||'Source version';
      note.defaultValue=note.value=version+' '+source.stateVersion+(source.period?' · '+source.period.start+' – '+source.period.end:'');
    }
    details.append(element('summary',words[0]),note);
    const people=element('details'),picker=element('div');
    let selected=null;
    people.hidden=!sharing?.recipientField;
    people.append(element('summary',({
      nl:'Medewerkers, afdelingen en ploegen kiezen',en:'Choose employees, departments and crews',
      de:'Mitarbeiter, Abteilungen und Teams auswählen'
    })[lang]||'Recipients'),picker);
    people.ontoggle=()=>{
      if(!people.open||selected||!contextValid())return;
      selected=sharing.recipientField(picker,null,[],{
        load:async()=>{
          const data=await api(endpoint+params+'&recipients=1');
          if(!contextValid()||data.companyId!==window.parent.CWSCompany.get().companyId)throw Error(l.expired);
          return data;
        },
        onChange:()=>recount()
      });
    };
    const recipients=()=>[...new Set([...(selected?.()||[]),...emails.value.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean)])];
    const review=element('small');
    review.className='share-selection';review.setAttribute('aria-live','polite');
    function recount(){
      const addresses=recipients(),n=addresses.length;
      review.textContent=addresses.join(', ');
      review.hidden=!n;
      end.min=start.value;start.required=!!end.value;end.required=!!start.value;
      const dated=!!(start.value||end.value);
      if(dated)mode.value='visible';
      mode.options[1].disabled=dated||captured;
      if(captured&&mode.value==='full-board')mode.value='visible';
      if(mode.options[2])mode.options[2].disabled=dated;
      modeHint.hidden=!dated;
      const limited=restricted(),range=start.value&&end.value?{start:start.value,end:end.value}:null;
      for(const field of [tip,selectionStatus])field.hidden=!limited;
      options.hidden=period.hidden=!limited||selectedCells();
      dateField.hidden=help.hidden=!dated;
      formulaTip.hidden=!limited||!cols.some(c=>c.formula);
      for(const field of [fullConfirm,pdfField,pdfHint])field.hidden=limited;
      fullNotice.hidden=limited||!(extraRows||extraCols);
      fullConfirm.querySelector('input').disabled=pdf.disabled=limited;
      if(limited)pdf.value='';
      fileHint.hidden=!pdf.value;
      const rowCount=range?shown.filter(i=>window.CWSBoardFields.inPeriod(rows[i],range,dateCol.value)).length:shown.length;
      const colCount=chosen().length;
      selectionStatus.textContent=!rowCount?sel[11]:!colCount?sel[13]:
        rowCount+' '+(rowCount===1?singular[0]:sel[7])+' · '+colCount+' '+(colCount===1?singular[1]:sel[8]);
      if(selectedCells())selectionStatus.textContent=selectionText+' · '+picked.count;
      submit.disabled=pending||n>200||(limited&&!selectedCells()&&(!rowCount||!colCount));
      submit.textContent=limited?(n?periodWords[4]:sel[15]):l.publishFull;
      count.textContent=words[1]+' · '+n;
      if(n>200)count.textContent+=' / 200';
      publishMail.querySelector('input').disabled=!n;
    }
    for(const input of [emails,start,end,dateCol,mode,...columnInputs])input.addEventListener('input',recount);
    mode.onchange=()=>{fullConfirm.querySelector('input').checked=false;recount();};
    recount();
    publish.append(element('h3',l.publish),element('p',board.name+' · '+l.version+' '+board.version),
      label(sel[0],mode),modeHint,period,selectionStatus,tip,
      people,label(l.recipients,emails),count,review,details,options,formulaTip,pdfField,pdfHint,fileHint,publishMail,fullNotice,fullConfirm,submit);
    const history=element('section'), revisions=element('select'), detail=element('div');
    revisions.setAttribute('aria-label',l.history);revisions.onchange=()=>run(()=>loadDetail());
    const more=button(l.more,()=>run(()=>loadRevisions(false)));
    const tools=element('div');tools.className='share-tools';
    tools.append(element('h3',l.history),button(words[3],()=>run(()=>Promise.all([
      loadRevisions(true,Number(revisions.value)),grantReview.hidden?null:loadReview()
    ]))));
    const reviewLabels={
      nl:['Volledige links controleren','Controle sluiten','Deze links geven nog toegang tot het hele opgeslagen bord, inclusief verborgen en gefilterde gegevens. Intrekken geldt alleen voor de gekozen link.','Geen actieve links naar het volledige bord.','Gedeeld op'],
      en:['Review full-board links','Close review','These links still grant access to the entire saved board, including hidden and filtered data. Revoking a link only affects that link.','No active links to the entire board.','Shared on'],
      de:['Vollständige Freigaben prüfen','Prüfung schließen','Diese Links gewähren noch Zugriff auf die gesamte gespeicherte Plantafel, auch auf ausgeblendete und gefilterte Daten. Nur der ausgewählte Link wird widerrufen.','Keine aktiven Links zur gesamten Plantafel.','Geteilt am']
    };
    const reviewText=reviewLabels[lang]||reviewLabels.nl;
    const grantReview=element('div'),grants=element('ul'),description=element('p',reviewText[2]);
    const toggle=button(reviewText[0],()=>run(()=>grantReview.hidden?loadReview():closeReview()));
    let reviewCursor=null;
    const older=button(l.more,()=>run(()=>loadReview(reviewCursor)));
    grantReview.dataset.fullLinkReview='true';grantReview.setAttribute('role','region');
    grantReview.setAttribute('aria-label',reviewText[0]);
    description.className='share-notice';
    grantReview.append(description,grants,older);
    function closeReview(){
      grantReview.hidden=true;toggle.textContent=reviewText[0];toggle.setAttribute('aria-expanded','false');
      grants.replaceChildren();reviewCursor=null;older.hidden=true;
    }
    async function loadReview(cursor){
      if(!cursor)closeReview();
      const page=await api(endpoint+params+'&review=full-board'+(cursor?'&before='+cursor:''));
      if(!dialog.isConnected||!contextValid())return;
      if(!Array.isArray(page.fullLinks))throw Error(l.empty);
      for(const grant of page.fullLinks){
        const row=element('li'),date=timestamp=>new Date(timestamp).toLocaleString(lang);
        const heading=grant.recipient+' · '+grant.revNo+' · v'+grant.version+(grant.hasPdf?' · PDF':'');
        const issued=reviewText[4]+' '+date(grant.createdAt);
        row.append(element('strong',heading),element('div',issued+' · '+l.expires+' '+date(grant.expiresAt)),
          button(l.revoke,()=>run(async()=>{
            if(!window.confirm(heading+'\n'+issued+'\n'+l.revokePrompt))return;
            await api(endpoint,{action:'revoke',id:grant.id});
            status.textContent=l.revoked;
            await Promise.all([loadReview(),loadDetail()]);
          })));
        grants.append(row);
      }
      reviewCursor=page.before;
      older.hidden=!reviewCursor;
      description.textContent=grants.childElementCount?reviewText[2]:reviewText[3];
      grantReview.hidden=false;toggle.textContent=reviewText[1];toggle.setAttribute('aria-expanded','true');
    }
    closeReview();
    tools.append(toggle);
    history.append(tools,grantReview,revisions,more,detail);more.hidden=true;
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
      if(reset){revisions.replaceChildren();published.clear();detail.replaceChildren();}
      for(const item of result.revisions)published.set(item.sequence,item);
      for(const row of result.revisions)revisions.append(new Option(row.revNo+' · v'+row.version+' · '+new Date(row.createdAt).toLocaleString(lang),row.sequence));
      listCursor=result.before;more.hidden=result.revisions.length<100;
      // Keep the selected revision, even if a newer publication pushed it onto an older page.
      if(selected&&listCursor>selected&&!more.hidden)return loadRevisions(false,selected);
      if(selected&&published.has(selected))revisions.value=String(selected);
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
            await api(endpoint,{action:'revoke',id:delivery.id});closeReview();await loadDetail();
          })));
      }
      host.append(row);
    }
    // Only the manager may load both archived documents. The reader path never receives a live board.
    async function publishedSnapshot(doc,p) {
      if(p.scope===undefined||p.scope==='full-board')return doc;
      if(!['visible','period','cells-v1'].includes(p.scope)||p.format!==1||!p.digest)throw Error(l.empty);
      // Mirror selectBoardV1 for archived cell masks and verify the digest before any value is displayed.
      const fields=window.CWSBoardFields,invalid=()=>Error(l.empty);
      function indices(values,length) {
        if(!Array.isArray(values)||values.length>length||
           values.some((v,i)=>!Number.isInteger(v)||v<0||v>=length||(i&&values[i-1]>=v)))throw invalid();
        return values;
      }
      
      const cellsOnly=p.scope==='cells-v1';
      if(!cellsOnly&&p.mask!==undefined)throw invalid();
      const period=p.period;
      if(p.scope==='period'){
        if(!period||typeof period.start!=='string'||typeof period.end!=='string'||
           !period.start||!period.end||fields.calendarDay(period.start)!==period.start||
           fields.calendarDay(period.end)!==period.end||period.start>period.end)throw invalid();
        if(p.dateColumn && !doc.columns.some(c=>c.id===p.dateColumn&&!c.hidden&&!c.formula))throw invalid();
      }else if(period)throw invalid();
      const cols=indices(p.columns,doc.columns.length).map(i=>doc.columns[i]).filter(c=>!c.hidden);
      const rows=indices(p.rows,doc.rows.length).map(i=>doc.rows[i]).filter(row=>
        !row.hidden&&fields.inPeriod(row,period,p.dateColumn));
      if(!rows.length||!cols.length)throw invalid();
      const read=fields.reader(doc),selected=new Set(cols.map(c=>c.id));
      const sources=new Map(doc.columns.map(c=>[c.id,c]));
      const covered=new Set();
      for(const merge of doc.merges||[]){
        for(const r of merge.rows)for(const c of merge.columns)
          if(r!==merge.rows[0]||c!==merge.columns[0])covered.add(r+'|'+c);
      }
      // A sparse mouse/keyboard selection is a per-row mask, never the
      // Cartesian product of its rows and columns. Do not ignore a bad mask.
      const allowed=new Map();
      if(cellsOnly){
        if(!Array.isArray(p.mask)||p.mask.length!==rows.length||p.rows.length!==rows.length||
          cols.length!==p.columns.length)throw invalid();
        const used=new Set();
        rows.forEach((row,i)=>{
          const entry=p.mask[i];
          if(typeof entry!=='string'||entry.length>1024||!/^\d{1,3}(,\d{1,3})*$/.test(entry))throw invalid();
          const names=new Set();
          for(const j of indices(entry.split(',').map(Number),doc.columns.length)){
            const key=doc.columns[j].id;
            if(!selected.has(key)||row.cells[key]?.hidden||covered.has(row.id+'|'+key))throw invalid();
            names.add(key);used.add(key);
          }
          allowed.set(row,names);
        });
        if(used.size!==cols.length)throw invalid();
      }
      const dependencies=new Map();
      const blocked=new Set();
      for(const col of cols){
        if(!col.formula)continue;
        const todo=[col.id],seen=new Set();
        dependencies.set(col.id,seen);
        while(todo.length){
          const id=todo.pop();
          if(seen.has(id))continue;
          seen.add(id);
          if(!selected.has(id)){blocked.add(col.id);break;}
          todo.push(...Object.values(sources.get(id)?.formula?.refs||{}));
        }
      }
      const columns=cols.map((c,i)=>({id:'c'+i,name:c.name,width:Math.max(64,Math.min(800,Number(c.width)||140))}));
      const output=rows.map((row,index)=>{
        const cells={};
        const hasMaskedSource=cols.some(c=>row.cells[c.id]?.hidden||covered.has(row.id+'|'+c.id));
        cols.forEach((c,i)=>{
          const permitted=allowed.get(row);
          if(permitted&&(!permitted.has(c.id)||c.formula&&[...dependencies.get(c.id)].some(id=>!permitted.has(id))))return;
          const cell=Object.hasOwn(row.cells,c.id)?row.cells[c.id]:null,style=cell?.style||{};
          if(cell?.hidden||covered.has(row.id+'|'+c.id)||blocked.has(c.id)||(c.formula&&hasMaskedSource))return;
          const value=c.formula ? read(row,c.id) : fields.text(cell);
          if(!value)return;
          const shown={text:value};
          if(style.bold===true)shown.style={bold:true};
          if(typeof style.color==='string'&&/^#[a-f0-9]{6}$/i.test(style.color))shown.style={...shown.style,color:style.color};
          cells['c'+i]=shown;
        });
        return {id:'r'+index,cells};
      });
      const snapshot={view:doc.view,columns,rows:output};
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(snapshot)));
      if([...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')!==p.digest)throw Error(l.empty);
      // Restore stable source IDs only for aligning two manager-side revisions.
      snapshot.columns=columns.map((col,i)=>({...col,id:cols[i].id}));
      snapshot.rows=output.map((row,i)=>({id:rows[i].id,cells:Object.fromEntries(Object.entries(row.cells).map(([id,value])=>[cols[Number(id.slice(1))].id,value]))}));
      return snapshot;
    }
    function comparison(sequence,generation){
      const host=element('div'), select=element('select'), lines=element('div');
      const earlier=[...published.values()].filter(r=>r.sequence<sequence);
      if(!earlier.length)return host;
      const title=({nl:'Vergelijken met',en:'Compare with',de:'Vergleichen mit'})[lang]||'Compare with';
      select.setAttribute('aria-label',title);
      select.append(new Option('—',''));
      for(const revision of earlier)select.append(new Option(revision.revNo+' · v'+revision.version,revision.sequence));
      const documentFor=async revision=>{
        const query=new URLSearchParams({id:board.boardId,version:String(revision.version)});
        const [source,archive]=await Promise.all([api('/api/planboards?'+query),api(endpoint+params+'&sequence='+revision.sequence)]);
        const saved=source.board, settings=archive.revision?.presentation;
        if(!settings||archive.revision.version!==revision.version||archive.revision.sequence!==revision.sequence)throw Error(l.empty);
        if(!saved||saved.boardId!==board.boardId||saved.version!==revision.version)throw Error(l.empty);
        return {...revision,snapshot:await publishedSnapshot(saved.document,settings),presentation:{name:saved.name,PDF:revision.hasPdf,scope:settings.scope,period:settings.period,note:settings.note}};
      };
      select.onchange=()=>{
        lines.replaceChildren();
        const previous=published.get(Number(select.value));
        if(!previous||pending)return;
        void run(async()=>{
          revisions.disabled=select.disabled=true;
          try{
            const [a,b]=await Promise.all([documentFor(previous),documentFor(published.get(sequence))]);
            if(!dialog.isConnected||generation!==detailGeneration||!contextValid())return;
            window.parent.CWSCompareRevision.render(lines,a,b);
          }finally{revisions.disabled=select.disabled=false;}
        });
      };
      host.className='pb-revision-compare';
      host.append(label(title,select),lines);
      return host;
    }
    async function loadDetail() {
      const sequence=Number(revisions.value), generation=++detailGeneration;
      // Remove the previous links and recipient form before switching. A failed
      // request must never leave actions for another revision under this number.
      detail.replaceChildren();
      if(!sequence)return;
      const path=endpoint+params+'&sequence='+sequence;
      const result=await api(path);
      if(!dialog.isConnected||generation!==detailGeneration||!contextValid())return;
      const deliveries=element('div'),form=element('form'),address=element('input');
      address.type='email';address.required=true;address.name='recipient';
      const add=element('button',l.add),shareMail=choice(l.notify);
      const limited=['period','visible','cells-v1'].includes(result.revision?.presentation?.scope);
      form.append(label(l.add,address),shareMail,choice(limited?sel[10]:l.newGrant,true),add);
      form.onsubmit=event=>{event.preventDefault();void run(async()=>{
        await submitOnce({action:'share',boardId:board.boardId,sequence,recipient:address.value.trim().toLowerCase(),sendEmail:shareMail.querySelector('input').checked});
        closeReview();await loadDetail();status.textContent=l.ready;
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
      const dates=result.revision?.presentation?.period;
      if(limited)detail.append(element('p',sel[10]));
      else {
        const warning=element('p',({
          nl:'Deze eerdere uitgifte bevat het volledige toen opgeslagen bord, inclusief verborgen en gefilterde gegevens. Een nieuwe selectie wijzigt bestaande links niet.',
          en:'This earlier release contains the whole saved board, including hidden and filtered data. A new selection does not change existing links.',
          de:'Diese frühere Freigabe enthält die gesamte gespeicherte Plantafel, auch ausgeblendete und gefilterte Daten. Eine neue Auswahl ändert bestehende Links nicht.'
        })[lang]||l.confirm);
        warning.className='share-notice';warning.dataset.fullBoardHistory='true';
        detail.append(warning);
      }
      if(dates?.start&&dates.end){
        detail.append(element('p',dates.start+' – '+dates.end));
        if(!limited)detail.append(element('small',periodWords[3]));
      }
      if(typeof result.revision?.presentation?.note==='string'&&result.revision.presentation.note){
        const message=element('p',result.revision.presentation.note);message.className='share-note share-notice';
        detail.append(element('h3',words[4]),message);
      }
      detail.append(comparison(sequence,generation),deliveries,next,form);
    }
    publish.onsubmit=event=>{event.preventDefault();void run(async()=>{
      const presentation={scope:'full-board',view:board.document.view};
      if(selectedCells())Object.assign(presentation,{scope:'cells-v1',rows:picked.rows,columns:picked.columns,mask:picked.mask,lang});
      else if(restricted())Object.assign(presentation,{scope:start.value?'period':'visible',rows:shown,columns:chosen(),
        dateColumn:start.value?dateCol.value:null,lang});
      if(note.value.trim())presentation.note=note.value.trim();
      if(start.value&&end.value)presentation.period={start:start.value,end:end.value};
      const payload={action:restricted()?'publish-selection':'publish',boardId:board.boardId,version:board.version,presentation,
        originalRecipients:recipients(),pdfFileId:pdf.value||null,sendEmail:!!recipients().length&&publishMail.querySelector('input').checked};
      const response=await submitOnce(payload);
      closeReview();publish.reset();selected?.clear?.();people.open=false;mode.value=initialMode;setDateColumn();fileHint.hidden=true;options.open=details.open=false;recount();
      const {revNo,sequence}=response.revision;
      try {
        await loadRevisions(true,sequence);
        status.textContent=revNo+' · '+(response.deliveries.length?l.ready:l.saved);
      } catch(error) {
        // The publish request already succeeded. Refresh this revision without
        // offering the previous one's actions or asking the planner to resend.
        revisions.replaceChildren(new Option(revNo,sequence));
        revisions.hidden=false;more.hidden=true;detail.replaceChildren();
        const saved=({nl:'Revisie opgeslagen',en:'Revision saved',de:'Revision gespeichert'})[lang]||'Revision saved';
        status.textContent=[revNo,saved,error.message,words[3]].join(' · ');
      }
    });};
    void run(async()=>{await Promise.all([loadPdfs(),loadRevisions()]);});
  }
  window.CWSBoardPublication={open,style,label:()=>getLabels().title};
})();
