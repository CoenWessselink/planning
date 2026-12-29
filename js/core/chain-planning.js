// The app and the recipient page use the same presentation and status vocabulary.
// Only the sender shell loads the company store. Responses never mutate a local Gantt.
(() => {
  'use strict';
  const lang = () => window.CWSLocale?.get?.() || 'nl';
  const locale = () => window.CWSLocale?.locale?.() || 'nl-NL';
  const word = (nl,en,de) => ({nl,en,de}[lang()] || nl);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels = {
    CHAIN_EXISTS:['Deze partij is al uitgenodigd. Trek de eerdere uitnodiging eerst in.','This participant already has an invitation. Revoke the earlier one first.','Diese Partei wurde bereits eingeladen. Widerrufen Sie zuerst die frühere Einladung.'],
    CHAIN_INVALID:['Controleer de ontvanger, taken en datums.','Check the recipient, tasks and dates.','Bitte Empfänger, Aufgaben und Termine prüfen.'],
    CHAIN_FORBIDDEN:['Controleer de ontvanger en de geldigheidsduur van je projectrechten.','Check the recipient and the expiry of your project permissions.','Prüfen Sie Empfänger und Gültigkeit Ihrer Projektrechte.'],
    CHAIN_NOT_FOUND:['Voor dit account is geen uitnodiging gevonden.','No invitation found for this account.','Für dieses Konto wurde keine Einladung gefunden.'],
    CHAIN_CLOSED:['De uitnodiging is ingetrokken of verlopen.','This invitation was revoked or expired.','Die Einladung wurde widerrufen oder ist abgelaufen.'],
    CHAIN_PROJECT_UNAVAILABLE:['Het project is niet meer beschikbaar.','The project is no longer available.','Das Projekt ist nicht mehr verfügbar.'],
    CHAIN_LOCAL_CONFLICT:['De gekoppelde taak is lokaal aangepast of verwijderd. Controleer je eigen planning.','The linked task was changed or deleted locally. Check your own schedule.','Die verknüpfte Aufgabe wurde lokal geändert oder gelöscht. Prüfen Sie Ihren Plan.'],
    CHAIN_SCHEDULE_CONFLICT:['Controleer de kalender, vergrendelde taken, afhankelijkheden en bestaande boekingen.','Check the calendar, locked tasks, dependencies and existing bookings.','Bitte Kalender, gesperrte Aufgaben, Abhängigkeiten und bestehende Buchungen prüfen.'],
    CHAIN_SUBSCRIPTION_REQUIRED:['Overnemen vereist een actief abonnement en planningsrechten bij je eigen bedrijf.','Import requires an active subscription and planning rights at your company.','Die Übernahme erfordert ein aktives Abo und Planungsrechte in Ihrem Unternehmen.'],
    CHAIN_ACCEPT_FIRST:['Geef eerst akkoord op de gewenste werkzaamheden.','Agree to the relevant tasks first.','Bitte zuerst den gewünschten Aufgaben zustimmen.'],
    CHAIN_WAIT:['Wacht één minuut voor een nieuwe herinnering.','Wait one minute before sending another reminder.','Bitte eine Minute bis zur nächsten Erinnerung warten.'],
    noExpiry:['Geen einddatum','No expiry','Kein Ablaufdatum'],
    heading:['Ketenplanning','Shared schedule','Gemeinsame Planung'],
    inbox:['Ontvangen planningen','Received schedules','Erhaltene Pläne'],
    share:['Planning ter goedkeuring delen','Share for approval','Plan zur Freigabe teilen'],
    pending:['Nog geen reactie','Awaiting response','Antwort ausstehend'],
    accepted:['Akkoord','Agreed','Zugestimmt'],
    partial:['Deels akkoord','Partly agreed','Teilweise zugestimmt'],
    counter:['Tegenvoorstel','Counterproposal','Gegenvorschlag'],
    rejected:['Niet akkoord','Disagreed','Nicht zugestimmt'],
    declined:['Doet niet mee','Not participating','Nimmt nicht teil'],
    review:['Opnieuw beoordelen','Needs review','Erneut prüfen'],
    revoked:['Ingetrokken','Revoked','Widerrufen'],
    expired:['Verlopen','Expired','Abgelaufen'],
    invite:['Uitnodiging','Invitation','Einladung'],
    respond:['Reactie','Response','Antwort'],
    import:['Overgenomen','Imported','Übernommen'],
    remind:['Herinnering','Reminder','Erinnerung'],
    revoke:['Ingetrokken','Revoked','Widerrufen'],
    sync:['Bijgewerkt','Updated','Aktualisiert'],
    task:['Taak','Task','Aufgabe'],
    status:['Status','Status','Status'],
    start:['Start','Start','Beginn'],end:['Einde','End','Ende'],
    accept:['Akkoord geven','Agree','Zustimmen'],
    reject:['Afwijzen','Reject','Ablehnen'],
    reason:['Toelichting','Explanation','Begründung'],
    history:['Geschiedenis','History','Verlauf'],
    original:['Huidige planning','Current dates','Aktuelle Termine'],
    proposal:['Voorgesteld','Proposed','Vorgeschlagen'],
    impact:['Gevolgen voor vervolgtaken','Impact on subsequent tasks','Folgen für nachfolgende Aufgaben'],
    days:['werkdagen','working days','Arbeitstage'],
    expires:['Geldig tot','Valid until','Gültig bis'],
    all:['Alle','All','Alle'],
    loading:['Planning laden…','Loading schedule…','Plan wird geladen…'],
    refresh:['Vernieuwen','Refresh','Aktualisieren'],
    close:['Sluiten','Close','Schließen'],
    cancel:['Annuleren','Cancel','Abbrechen'],
    busy:['Bezig…','Working…','Wird bearbeitet…'],
    empty:['Geen gedeelde werkzaamheden.','No tasks shared.','Keine Aufgaben geteilt.'],
    saveFirst:['Sla de planning eerst op.','Save your schedule first.','Bitte den Plan zuerst speichern.'],
    error:['De aanvraag is niet gelukt. Probeer het opnieuw.','Request failed. Please try again.','Aktion fehlgeschlagen. Bitte erneut versuchen.'],
    stale:['De planning is gewijzigd. Vernieuw de gegevens en controleer je keuze.','The schedule changed. Refresh and check your selection.','Der Plan hat sich geändert. Daten aktualisieren und Auswahl prüfen.'],
    free:['Je kunt als gast gratis reageren. Alleen voor overname in je eigen planning heb je een actief abonnement nodig.','Guests can respond for free. You only need an active subscription to import work into your own schedule.','Gäste können kostenlos antworten. Nur für die Übernahme in den eigenen Plan ist ein aktives Abo erforderlich.']
  };
  const t = key => Object.hasOwn(labels,key) ? word(...labels[key]) : '';
  const states=['rejected','counter','review','declined','partial','pending','accepted','revoked','expired'];
  const status = key => states.includes(key) ? key : 'pending';
  const closed = item => ['expired','revoked'].includes(item.status);
  const pill = key => '<span class="chain-pill chain-'+status(key)+'">'+t(status(key))+'</span>';
  const party = i => i.externalCompany || i.displayName || i.email;
  const href = (inviteId='') => '/ketenplanning/?'+new URLSearchParams({lang:lang(),...(inviteId?{inviteId}:{})});
  const inboxLink = () => '<a class="chain-link" href="'+esc(href())+'" target="_blank" rel="noopener noreferrer">'+t('inbox')+' ↗</a>';
  function fmt(value, time=false) {
    if(!value) return '—';
    const date=new Date(value);
    if(!Number.isFinite(date.getTime()))return '—';
    return date.toLocaleString(locale(),time?{dateStyle:'medium',timeStyle:'short'}:{dateStyle:'medium',timeZone:'UTC'});
  }
  const span = (start,end) => !end||end===start ? fmt(start) : fmt(start)+' – '+fmt(end);
  const range = r => span(r.start,r.end);
  const btn = (label,action,style='') => '<button class="chain-btn '+style+'" type="button" data-action="'+action+'">'+esc(label)+'</button>';
  function shift(r) {
    if(Number.isFinite(r.deltaDays))return (r.deltaDays>0?'+':'')+r.deltaDays+' '+t('days');
    const days=(Date.parse(r.proposedStart)-Date.parse(r.start))/86400000;
    if(!Number.isInteger(days))return '';
    if(!days)return '0 '+t('days');
    const d=new Date(days<0?r.proposedStart:r.start);
    let workdays=5*Math.floor(Math.abs(days)/7);
    for(let i=0;i<Math.abs(days)%7;i++){
      d.setUTCDate(d.getUTCDate()+1);
      if(d.getUTCDay()%6)workdays++;
    }
    return (days<0?'−':'+')+workdays+' '+t('days')+' ('+word('ma–vr','Mon–Fri','Mo–Fr')+')';
  }
  function detail(r) {
    const proposed=r.proposedStart&&r.proposedEnd;
    const impacts=r.impacts||[];
    return '<div class="chain-dates"><span>'+t('original')+' · '+range(r)+'</span>'+
      (r.oldStart?'<span>'+word('Eerder','Previously','Bisher')+' · '+span(r.oldStart,r.oldEnd)+'</span>':'')+
      (proposed?'<strong>'+t('proposal')+' · '+span(r.proposedStart,r.proposedEnd)+' · '+shift(r)+'</strong>':'')+'</div>'+
      (r.conflict?'<p class="chain-notice chain-error">'+t('CHAIN_SCHEDULE_CONFLICT')+'</p>':'')+
      (r.reason?'<p class="chain-quote">'+esc(r.reason)+'</p>':'')+
      (r.actor||r.at?'<small>'+esc([r.actor,r.at?fmt(r.at,true):''].filter(Boolean).join(' · '))+'</small>':'')+
      (r.impactCount||impacts.length?'<details><summary>'+t('impact')+' ('+esc(r.impactCount||impacts.length)+')</summary>'+
        impacts.map(i=>'<p><strong>'+esc(i.title)+'</strong> · '+span(i.oldStart,i.oldEnd)+' → '+range(i)+'</p>').join('')+'</details>':'');
  }
  function history(i) {
    if(!i.history?.length)return '';
    const names=new Map(i.tasks.map(r=>[r.id,r.title]));
    return '<details class="chain-history"><summary>'+t('history')+' ('+i.history.length+')</summary><ol>'+
      i.history.map(x=>'<li><strong>'+esc([x.taskId?names.get(x.taskId)||x.taskId:'',t(x.status)||t(x.action)||x.action].filter(Boolean).join(' · '))+'</strong>'+
        '<small>'+esc([x.actor,fmt(x.at,true)].filter(Boolean).join(' · '))+'</small>'+
        (x.start?'<span>'+(x.oldStart?span(x.oldStart,x.oldEnd)+' → ':'')+range(x)+'</span>':'')+(x.reason?'<p class="chain-quote">'+esc(x.reason)+'</p>':'')+'</li>').join('')+'</ol></details>';
  }
  async function api(query,body) {
    const url='/api/chain-planning?'+new URLSearchParams({lang:lang(),...query});
    const call=window.CWSCompany?.fetch||window.fetch.bind(window);
    const response=await call(url,{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{method:'POST',body:JSON.stringify({...body,lang:body.lang||lang()})}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||result.ok!==true)throw Object.assign(new Error(t(result.code)||(response.status===409?t('stale'):lang()==='nl'&&result.error||t('error'))),{status:response.status,code:result.code});
    return result;
  }
  const shared={lang,word,esc,t,status,closed,states,pill,party,href,inboxLink,fmt,span,range,btn,detail,history,api};
  window.CWSChain=shared;
  if(!document.getElementById('appFrame'))return;
  // Manager controls live in the app shell while task rows belong to the Gantt frame.
  const owner=()=>window.CWSCompany?.get?.();
  const currentUser=()=>window.CWS?.getCurrentUser?.()||{};
  const supported=()=>!window.CWS_DEMO_CONFIG&&!window.CWS?.recovery?.isLocalTestMode?.()&&
    !document.body.dataset.companyBlocked&&!owner()?.supportSession&&!currentUser().supportReadOnly;
  const canSend=id=>!!(id&&supported()&&owner()?.companyId&&window.CWS_ProjectAccess?.canManage?.(id));
  const signature=()=>JSON.stringify([owner()?.companyId,owner()?.email,currentUser().role,currentUser().accessScope,currentUser().projectGrants,lang()]);
  let frame=null,active=null;
  const valid=s=>s&&s.identity===signature()&&canSend(s.id)&&s.dialog?.open;
  const live=f=>frame===f&&f.bar.isConnected&&f.doc===document.getElementById('appFrame')?.contentDocument&&
    canSend(f.id)&&f.identity===signature()&&f.doc.defaultView?.CWS_GanttFrameAPI?.getProjectId?.()===f.id;
  const scopedTasks=i=>(i.tasks||[]).filter(r=>!r.unavailable);
  // A partner can reject one task and propose a new date on another.
  // Show both actionable exceptions until each has been resolved.
  function categories(item){
    const keys=new Set([status(item.status)]);
    if(!closed(item))for(const r of item.tasks||[])if(['counter','rejected','review'].includes(r.status))keys.add(r.status);
    return keys;
  }
  function counts(items){
    const map=new Map();
    for(const item of items)for(const key of categories(item))map.set(key,(map.get(key)||0)+1);
    return states.filter(key=>map.has(key)).map(key=>[key,map.get(key)]);
  }
  function mark(f){
    if(!live(f)||!f.data)return;
    const {doc,bar,data}=f;
    const revision=doc.defaultView.CWS_GanttFrameAPI?.getUi?.()?.revisionId;
    const rows=doc.querySelector('#tableRows')?.firstElementChild,cards=doc.querySelector('#mobileGanttList')?.firstElementChild;
    if(f.marked===data&&f.rows===rows&&f.cards===cards&&f.revision===revision)return;
    Object.assign(f,{marked:data,rows,cards,revision});
    const invites=revision?[]:data.invites.filter(i=>!closed(i));
    let strip=bar.querySelector('.chain-strip');
    if(!invites.length){
      strip?.remove();
      doc.querySelectorAll('[data-chain-mark]').forEach(n=>n.remove());
      return;
    }
    const key=JSON.stringify(counts(invites));
    if(!strip||strip.dataset.stats!==key){
      if(!strip){strip=doc.createElement('div');strip.className='chain-strip';bar.append(strip);}
      strip.dataset.stats=key;
      strip.innerHTML='<strong>'+t('heading')+'</strong>'+counts(invites).map(([k,n])=>
        '<button type="button" class="chain-pill chain-'+k+'" data-chain-filter="'+k+'">'+t(k)+' <b>'+n+'</b></button>').join('');
      strip.onclick=e=>{const target=e.target.closest('[data-chain-filter]');if(target)open(f.id,{filter:target.dataset.chainFilter});};
    }
    const tasks=new Map();
    for(const i of invites)for(const r of i.tasks){
      const id=String(r.id);
      if(!tasks.has(id))tasks.set(id,[]);
      tasks.get(id).push({status:r.status,name:party(i)});
    }
    for(const row of doc.querySelectorAll('#tableRows tr[data-id],#mobileGanttList [data-mobile-row]')){
      const id=row.dataset.id||row.dataset.mobileRow,entries=tasks.get(id);
      let mark=row.querySelector('[data-chain-mark]');
      if(!entries){mark?.remove();continue;}
      const place=row.querySelector('.taskcell,.mobile-gantt-card-head');
      if(!place)continue;
      if(!mark){
        mark=doc.createElement('button');mark.type='button';mark.dataset.chainMark=id;
        mark.setAttribute('aria-haspopup','dialog');
        mark.onclick=e=>{e.stopPropagation();open(f.id,{task:id});};
        for(const ev of ['pointerdown','mousedown','dblclick'])mark.addEventListener(ev,e=>e.stopPropagation());
        place.prepend(mark);
      }
      const tooltip=entries.map(r=>r.name+' · '+t(status(r.status))).join(' / ');
      const [k]=counts(entries)[0];
      if(mark.title!==tooltip){
        mark.title=tooltip;mark.setAttribute('aria-label',tooltip);
        mark.className='chain-mark chain-'+k;
        mark.textContent=({accepted:'✓',rejected:'!',declined:'−',counter:'↔',review:'↻',pending:'…',partial:'±'})[k]||'·';
      }
    }
  }
  async function check(f){
    if(!live(f)||f.loading||document.hidden||window.CWS?.hasPendingChanges?.())return;
    f.loading=true;f.time=Date.now();const tick=++f.tick;
    try{
      const data=await api({projectId:f.id});
      if(live(f)&&f.tick===tick){
        f.data=data;mark(f);
        if(valid(active)&&active.id===f.id&&!active.busy&&active.data&&JSON.stringify(data)!==JSON.stringify(active.data)){
          if(active.dirty||active.view!=='list')notice(active,t('stale'),true);
          else{active.data=data;render(active);}
        }
      }
    }catch(error){
      if(live(f)&&f.tick===tick){
        f.data={invites:[]};mark(f);
        if(valid(active))notice(active,error.message,true);
      }
    }finally{f.loading=false;}
  }
  function attach({doc,app,bar,id,manage}){
    if(active&&!valid(active))active.dialog.close();
    if(!(supported()&&window.CWS?.isStateReady?.()&&owner()?.companyId)){
      frame=null;bar.querySelector('[data-chain-open]')?.remove();bar.querySelector('.chain-strip')?.remove();return;
    }
    const sender=manage&&canSend(id);
    let button=bar.querySelector('[data-chain-open]');
    const label=sender?t('heading'):t('inbox');
    if(!button||button.dataset.chainOpen!==label){
      button?.remove();
      button=doc.createElement('button');button.type='button';button.className='pa-button';
      button.dataset.chainOpen=label;button.textContent=label;
      button.onclick=()=>sender?open(id):window.open(href(),'_blank','noopener,noreferrer');
      bar.querySelector('.pa-actions')?.append(button);
    }
    if(!sender||app!=='gantt'){frame=null;return;}
    if(!frame||frame.doc!==doc||frame.id!==id||frame.bar!==bar||frame.identity!==signature()){
      frame={doc,bar,id,identity:signature(),tick:0,time:0};
      if(!doc.getElementById('chainStyle')){
        const css=doc.createElement('link');css.rel='stylesheet';css.id='chainStyle';css.href='/css/chain-planning.css?v=20261229-21';doc.head.append(css);
      }
    }
    const url=new URL(location.href);
    if(url.searchParams.get('chain')&&!url.searchParams.has('projectId')){
      const inviteId=url.searchParams.get('chain');url.searchParams.delete('chain');historyReplace(url);
      open(id,{inviteId});return;
    }
    if(Date.now()-frame.time>30000)void check(frame);
    mark(frame);
  }
  const historyReplace=url=>window.history.replaceState(window.history.state,'',url);
  setInterval(()=>{if(frame&&Date.now()-frame.time>29000)void check(frame);},10000);
  document.addEventListener('visibilitychange',()=>{if(frame&&!document.hidden)void check(frame);});
  function notice(s,message,error=false){
    s.notice.hidden=!message;s.notice.textContent=message;s.notice.className='chain-notice'+(error?' chain-error':'');
  }
  function selected(id){
    const api=document.getElementById('appFrame')?.contentWindow?.CWS_GanttFrameAPI;
    if(!api||api.getProjectId?.()!==id||api.getUi?.()?.revisionId)return [];
    return (api.getUi?.()?.selectedRows||[]).map(String);
  }
  async function flush(){
    const store=window.CWS;
    if(store?.hasPendingChanges?.()){
      const result=await store.persistNow('before-chain-planning');
      if(result===false||result?.ok===false||store.hasPendingChanges())throw new Error(t('saveFirst'));
    }
  }
  function open(id,options={}){
    if(!canSend(id))return;
    active?.dialog.close();
    const dialog=document.createElement('dialog');
    dialog.className='chain-ui chain-dialog';dialog.setAttribute('aria-labelledby','chainTitle');
    dialog.innerHTML='<header class="chain-top"><div><small>'+t('heading')+'</small><h2 id="chainTitle"></h2></div>'+
      btn(t('refresh'),'refresh')+btn(t('close'),'close')+'</header><div class="chain-notice" role="status" hidden></div>'+
      '<div class="chain-body"><p>'+t('loading')+'</p></div>';
    const s=active={id,identity:signature(),dialog,body:dialog.querySelector('.chain-body'),notice:dialog.querySelector('.chain-notice'),
      view:'list',filter:'',task:'',inviteId:'',...options};
    dialog.addEventListener('close',()=>{if(active===s)active=null;dialog.remove();});
    dialog.addEventListener('cancel',e=>{if(s.busy)e.preventDefault();});
    dialog.addEventListener('input',()=>{s.dirty=true;});
    dialog.addEventListener('click',e=>{
      const control=e.target.closest('[data-action]');
      if(control&&valid(s)&&!s.busy)dispatch(s,control);
    });
    dialog.addEventListener('submit',e=>{
      e.preventDefault();
      if(!valid(s)||s.busy)return;
      if(e.target.matches('[data-invite-form]')){
        const form=new FormData(e.target);
        const taskIds=form.getAll('tasks');
        if(!taskIds.length){notice(s,word('Kies minstens één taak.','Select at least one task.','Mindestens eine Aufgabe auswählen.'),true);return;}
        void update(s,{action:'invite',email:form.get('email').trim(),externalCompany:form.get('externalCompany').trim(),
          displayName:form.get('displayName').trim(),taskIds,lang:form.get('lang'),
          ...(form.get('expires')?{expiresAt:new Date(form.get('expires')).toISOString()}:{})});
      }else if(e.target.matches('[data-review]')){
        const data=new FormData(e.target),value=data.get('decision'),reason=data.get('reason').trim();
        if(value==='rejected'&&!reason){e.target.elements.reason.required=true;e.target.elements.reason.reportValidity();return;}
        void update(s,{action:'review',inviteId:s.item.id,revision:s.item.revision,responses:[{taskId:s.row.id,status:value,reason}]});
      }
    });
    document.body.append(dialog);dialog.showModal();
    void update(s);
  }
  async function update(s,body=null){
    if(!valid(s)||s.busy)return;
    s.busy=true;s.body.inert=true;s.dialog.setAttribute('aria-busy','true');notice(s,'');
    if(frame?.id===s.id)frame.tick++;
    try{
      await flush();
      if(!valid(s))return;
      if(body){
        const result=await api({},{...body,projectId:s.id});
        if(!valid(s))return;
        if(result.stateChanged){
          if(window.CWS.hasPendingChanges()){notice(s,t('saveFirst'),true);return;}
          const url=new URL(location.href);url.searchParams.set('app','gantt');url.searchParams.set('projectId',s.id);
          url.searchParams.set('chain',body.inviteId);
          try{sessionStorage.setItem('cws.load-server-once.r02','1');}catch{}
          location.assign(url.href);return;
        }
        s.view='list';s.filter='';s.task='';s.inviteId=result.invite?.id||body.inviteId||'';
        s.delivery=body.action==='invite'||body.action==='remind'?result:null;
        notice(s,word('Opgeslagen.','Saved.','Gespeichert.'));
        s.body.replaceChildren();
      }
      const data=await api({projectId:s.id});
      if(!valid(s))return;
      s.data=data;s.dirty=false;
      if(frame?.id===s.id&&live(frame)){frame.tick++;frame.data=data;frame.time=Date.now();mark(frame);}
      if(!body&&s.view==='review')s.view='list';
      render(s);
    }catch(error){if(valid(s))notice(s,error.message||t('error'),true);}
    finally{s.busy=false;s.body.inert=false;s.dialog.setAttribute('aria-busy','false');}
  }
  function dispatch(s,control){
    const action=control.dataset.action;
    if(action==='close'){s.dialog.close();return;}
    if(action==='refresh'){
      if(s.dirty&&!window.confirm(word('Je invoer wissen en vernieuwen?','Discard your changes and refresh?','Eingaben verwerfen und aktualisieren?')))return;
      s.view='list';s.delivery=null;void update(s);return;
    }
    if(!s.data)return;
    const invitation=control.closest('[data-idx]'),row=control.closest('[data-rix]');
    if(invitation)s.item=s.data.invites[+invitation.dataset.idx];
    if(row)s.row=s.item.tasks[+row.dataset.rix];
    if(action==='confirm-revoke'||action==='confirm-remind'){
      void update(s,{action:action.slice(8),inviteId:s.item.id,revision:s.item.revision});return;
    }
    s.view=['invite','review','revoke','remind'].includes(action)?action:'list';
    if(action==='filter'){s.filter=control.dataset.filter;s.task='';s.inviteId='';}
    if(action==='clear'){s.filter='';s.task='';s.inviteId='';}
    s.dirty=false;s.delivery=null;notice(s,'');render(s);
  }
  function compose(s){
    const tasks=s.data.tasks||[];
    const picked=new Set(selected(s.id));
    const preselect=tasks.some(r=>picked.has(String(r.id)));
    const taskLabel=word('Te delen taken','Tasks to share','Aufgaben teilen');
    s.body.innerHTML='<form class="chain-form" data-invite-form><h3>'+t('share')+'</h3>'+
      '<p>'+word('De ontvanger ziet alleen de gekozen taken en datums en kan gratis reageren.','The recipient sees only the selected tasks and dates and can respond for free.','Empfänger sehen nur die ausgewählten Aufgaben und Termine und können kostenlos antworten.')+'</p>'+
      '<div class="chain-grid"><label>'+word('E-mailadres','Email','E-Mail')+'<input required type="email" name="email" maxlength="254"></label>'+
      '<label>'+word('Bedrijf','Company','Unternehmen')+'<input name="externalCompany" maxlength="140"></label>'+
      '<label>'+word('Contactpersoon','Contact name','Kontaktperson')+'<input name="displayName" maxlength="100"></label>'+
      '<label>'+word('Taal uitnodiging','Invitation language','Sprache der Einladung')+'<select name="lang">'+
      ['nl','en','de'].map((l,n)=>'<option value="'+l+'"'+(lang()===l?' selected':'')+'>'+['Nederlands','English','Deutsch'][n]+'</option>').join('')+
      '</select></label><label>'+t('expires')+' ('+word('optioneel','optional','optional')+')<input name="expires" type="datetime-local"></label></div><fieldset><legend>'+taskLabel+'</legend>'+
      (tasks.length?'<label class="chain-check"><input type="checkbox" name="all">'+word('Alle taken','All tasks','Alle Aufgaben')+'<output></output></label>':t('empty'))+
      tasks.map(r=>'<label class="chain-check"><input type="checkbox" name="tasks" value="'+esc(r.id)+'"'+(!preselect||picked.has(String(r.id))?' checked':'')+'><span>'+esc(r.title)+'</span><small>'+range(r)+'</small></label>').join('')+
      '</fieldset><div class="chain-actions">'+btn(t('cancel'),'back')+
      (tasks.length?'<button class="chain-btn chain-primary" type="submit">'+word('Uitnodiging versturen','Send invitation','Einladung senden')+'</button>':'')+'</div></form>';
    const all=s.body.querySelector('[name=all]');
    if(!all)return;
    const boxes=[...s.body.querySelectorAll('[name=tasks]')];
    const tally=()=>{const n=boxes.filter(b=>b.checked).length;all.checked=n===boxes.length;all.indeterminate=n>0&&n<boxes.length;
      s.body.querySelector('output').textContent=n+' / '+boxes.length;};
    all.onchange=()=>{for(const box of boxes)box.checked=all.checked;tally();};
    s.body.onchange=tally;tally();
  }
  function review(s){
    const r=s.row,i=s.item;
    s.body.innerHTML='<form class="chain-form" data-review><h3>'+esc(party(i))+' · '+esc(r.title)+'</h3>'+detail(r)+
      '<label>'+t('counter')+'<select name="decision" required><option value="">'+word('Kies je reactie','Choose a response','Antwort wählen')+'</option><option value="accepted">'+
      word('Accepteren en planning bijwerken','Accept and update schedule','Annehmen und Plan aktualisieren')+'</option><option value="rejected">'+t('reject')+'</option></select></label>'+
      '<label>'+t('reason')+'<textarea name="reason" maxlength="1000" rows="3"></textarea></label><div class="chain-actions">'+btn(t('cancel'),'back')+
      '<button class="chain-btn chain-primary" type="submit">'+word('Besluit bevestigen','Confirm decision','Entscheidung bestätigen')+'</button></div></form>';
    const controls=s.body.querySelector('form').elements;
    controls.decision.onchange=()=>{controls.reason.required=controls.decision.value==='rejected';};
  }
  const actionLabel=k=>k==='revoke'?word('Uitnodiging intrekken','Revoke invitation','Einladung widerrufen'):word('Herinnering sturen','Send reminder','Erinnerung senden');
  const syncLabel=i=>i.syncStatus==='paused'?word('Synchronisatie gepauzeerd. Controleer de eigen planning.','Sync paused. Check your own schedule.','Synchronisierung pausiert. Eigenen Plan prüfen.'):
    i.syncStatus==='synced'?word('Gesynchroniseerd','Synced','Synchronisiert'):'';
  function delivery(result){
    if(!result)return '';
    const msg=({sent:word('Aangeboden aan de maildienst.','Submitted to the email provider.','An den E-Mail-Dienst übergeben.'),
      queued:word('E-mail in de wachtrij.','Email queued.','E-Mail in Warteschlange.')})[result.deliveryStatus]||
      word('Verzending niet bevestigd.','Sending not confirmed.','Versand nicht bestätigt.');
    return '<div class="chain-notice">'+msg+(result.inviteUrl?'<label>'+word('Persoonlijke uitnodigingslink','Personal invitation link','Persönlicher Einladungslink')+
      '<input readonly value="'+esc(result.inviteUrl)+'"></label>':'')+'</div>';
  }
  function dashboard(s){
    const invites=s.data.invites||[];
    const filter=(key,label,count)=>'<button type="button" class="chain-pill chain-'+(key||'all')+'" data-action="filter" data-filter="'+key+'" aria-pressed="'+(s.filter===key&&!s.task)+'">'+label+' <b>'+count+'</b></button>';
    const task=s.task&&s.data.tasks.find(r=>String(r.id)===s.task);
    let list='';
    for(const [index,i] of invites.entries()){
      if(s.filter&&!categories(i).has(s.filter))continue;
      if(s.task&&(!i.tasks.some(r=>String(r.id)===s.task)||closed(i)))continue;
      const expand=s.task||s.inviteId===i.id||s.filter||invites.length===1;
      const who=[i.displayName,i.email].filter(n=>n&&n!==party(i)).join(' · ');
      const taskRows=i.tasks.map((r,n)=>{
        if(s.task&&String(r.id)!==s.task)return '';
        return '<article class="chain-row" data-rix="'+n+'"><div class="chain-line"><strong>'+esc(r.title)+'</strong>'+pill(r.status)+'</div>'+detail(r)+
          (r.unavailable?'<strong>'+word('Taak niet meer beschikbaar','Task no longer available','Aufgabe nicht mehr verfügbar')+'</strong>':
          r.status==='counter'&&!i.blocked&&!closed(i)?btn(word('Tegenvoorstel beoordelen','Review counterproposal','Gegenvorschlag prüfen'),'review','chain-primary'):'')+'</article>';
      }).join('');
      const blocked=i.blocked?'<p class="chain-notice chain-error">'+word('De toegang is geblokkeerd. Controleer de rechten of trek de uitnodiging in.','Access suspended. Check permissions or revoke the invitation.','Zugang gesperrt. Rechte prüfen oder Einladung widerrufen.')+'</p>':'';
      list+='<details class="chain-invite"  data-idx="'+index+'"'+(expand?' open':'')+'><summary><span>'+esc(party(i))+
        (who?'<small>'+esc(who)+'</small>':'')+'</span>'+[...categories(i)].map(pill).join('')+'</summary>'+
        '<div class="chain-content"><div class="chain-line"><small>'+(i.expiresAt?t('expires')+' · '+fmt(i.expiresAt,true):t('noExpiry'))+'</small><small>'+esc(syncLabel(i))+'</small></div>'+blocked+
        (i.deliveryStatus?delivery({deliveryStatus:i.deliveryStatus}):'')+taskRows+history(i)+
        (closed(i)?'':'<div class="chain-actions">'+(!i.blocked&&scopedTasks(i).some(r=>['pending','review'].includes(r.status))?btn(actionLabel('remind'),'remind'):'')+btn(actionLabel('revoke'),'revoke','chain-danger')+'</div>')+'</div></details>';
    }
    s.body.innerHTML='<div class="chain-line">'+btn(t('share'),'invite','chain-primary')+inboxLink()+'</div>'+delivery(s.delivery)+
      (invites.length?'<div class="chain-filters">'+filter('',t('all'),invites.length)+counts(invites).map(([k,n])=>filter(k,t(k),n)).join('')+'</div>':'')+
      (task?'<div class="chain-line"><strong>'+esc(task.title)+'</strong>'+btn(word('Alle taken','All tasks','Alle Aufgaben'),'clear')+'</div>':'')+
      (list||'<p class="chain-empty">'+t('empty')+'</p>');
    if(s.inviteId){
      const index=invites.findIndex(i=>i.id===s.inviteId);
      s.body.querySelector('[data-idx="'+index+'"]')?.scrollIntoView({block:'nearest'});
    }
    s.body.querySelectorAll('[readonly]').forEach(n=>n.onclick=()=>n.select());
  }
  function render(s){
    s.body.onchange=null;s.body.scrollTop=0;
    s.dialog.querySelector('#chainTitle').textContent=s.data.project?.name||s.id;
    if(s.view==='invite')return compose(s);
    if(s.view==='review')return review(s);
    if(['revoke','remind'].includes(s.view)){
      s.body.innerHTML='<h3>'+actionLabel(s.view)+'?</h3><p>'+esc(party(s.item))+' · '+esc(s.item.email)+'</p><div class="chain-actions">'+
        btn(t('cancel'),'back')+btn(actionLabel(s.view),'confirm-'+s.view,s.view==='revoke'?'chain-danger':'chain-primary')+'</div>';return;
    }
    dashboard(s);
  }
  Object.assign(shared,{attach,open,supported});
})();
