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
    share:['Partner uitnodigen','Invite partner','Partner einladen'],
    postComment:['Opmerking plaatsen','Post comment','Kommentar schreiben'],
    comment:['Opmerking','Comment','Kommentar'],
    permissions:['Rechten wijzigen','Edit permissions','Rechte ändern'],
    change:['Gewijzigd','Changed','Geändert'],
    pending:['Reactie open','Awaiting response','Antwort ausstehend'],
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
  // Only UI-owned SVG paths are rendered. All project/user text is escaped separately.
  const shapes={
    tree:'M9 3h6v5H9z M12 8v4 M5 16v-4h14v4 M2 16h6v5H2z M16 16h6v5h-6z',
    user:'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M18 7v7 M14.5 10.5h7',
    tasks:'M2 5l2 2 4-4 M11 5h10 M2 12l2 2 4-4 M11 12h10 M2 19l2 2 4-4 M11 19h10',
    shield:'M12 2 3.5 6v5c0 6 5 9.5 8.5 11 3.5-1.5 8.5-5 8.5-11V6Z M8 12l2.5 2.5 5.5-6',
    message:'M4 3h16q1 0 1 2v11q0 1-1 1H8l-5 4V5q0-2 1-2Z M7 8h10 M7 12h7',
    mail:'M3 4h18v16H3z M3 5l9 7 9-7',
    ok:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M8 12l3 3 5-6',
    counter:'M3 8h17l-5-5 M21 16H4l5 5',
    eye:'M2 12q10-16 20 0-10 16-20 0Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
    print:'M6 9V3h12v6 M6 18H2V9h20v9h-4 M6 14h12v8H6z',
    date:'M3 5h18v16H3Z M7 2v6 M17 2v6 M3 10h18 M7 14h3 M14 14h3',
    send:'M2 10 22 2 14 22l-3-9Z M11 13 22 2',
    change:'M4 16 17 3l4 4L8 20l-5 1Z M14 6l4 4'
  };
  const icon=name=>'<svg width="18" height="18" class="ch-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+shapes[name]+'"/></svg>';
  const partnerLabel=()=>word('Partner uitnodigen','Invite partner','Partner einladen');
  const actorLine=r=>[r.actorName||r.actor,r.actorCompany,r.at?fmt(r.at,true):''].filter(Boolean).join(' · ');
  const actionButton=(k,l,a,style='')=>'<button type="button" class="chain-btn '+style+'" data-action="'+a+'">'+icon(k)+esc(l)+'</button>';
  function detail(r) {
    const proposed=r.proposedStart&&r.proposedEnd;
    const impacts=r.impacts||[];
    return '<div class="chain-dates"><span>'+t('original')+' · '+range(r)+'</span>'+
      (r.oldStart?'<span>'+word('Eerder','Previously','Bisher')+' · '+span(r.oldStart,r.oldEnd)+'</span>':'')+
      (proposed?'<strong>'+t('proposal')+' · '+span(r.proposedStart,r.proposedEnd)+' · '+shift(r)+'</strong>':'')+'</div>'+
      (r.conflict?'<p class="chain-notice chain-error">'+t('CHAIN_SCHEDULE_CONFLICT')+'</p>':'')+
      (r.reason?'<p class="chain-quote">'+esc(r.reason)+'</p>':'')+
      (r.actor||r.at?'<small>'+esc(actorLine(r))+'</small>':'')+
      (r.impactCount||impacts.length?'<details><summary>'+t('impact')+' ('+esc(r.impactCount||impacts.length)+')</summary>'+
        impacts.map(i=>'<p><strong>'+esc(i.title)+'</strong> · '+span(i.oldStart,i.oldEnd)+' → '+range(i)+'</p>').join('')+'</details>':'');
  }
  function history(i) {
    if(!i.history?.length)return '';
    const names=new Map(i.tasks.map(r=>[r.id,r.title]));
    return '<details class="chain-history"><summary>'+t('history')+' ('+i.history.length+')</summary><ol>'+
      i.history.map(x=>'<li><strong>'+esc([x.taskId?names.get(x.taskId)||x.taskId:'',x.action==='invite'||x.action==='comment'||x.action==='permissions'?t(x.action):[x.action==='change'?t('change'):'',t(x.status)||t(x.action)||x.action].filter(Boolean).join(' · ')].filter(Boolean).join(' · '))+'</strong>'+
        '<small>'+esc([actorLine(x),x.revision?'R'+x.revision:''].filter(Boolean).join(' · '))+'</small>'+
        (x.start?'<span>'+(x.oldStart?span(x.oldStart,x.oldEnd)+' → ':'')+range(x)+'</span>':'')+(x.note||x.reason?'<p class="chain-quote">'+esc(x.note||x.reason)+'</p>':'')+'</li>').join('')+'</ol></details>';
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
  let frame=null,active=null,binding=null;
  const valid=s=>s&&s.identity===signature()&&canSend(s.id)&&s.dialog?.open;
  const live=f=>frame===f&&f.bar.isConnected&&f.doc===document.getElementById('appFrame')?.contentDocument&&
    canSend(f.id)&&f.identity===signature()&&f.doc.defaultView?.CWS_GanttFrameAPI?.getProjectId?.()===f.id;
  const scopedTasks=i=>(i.tasks||[]).filter(r=>!r.unavailable);
  // A partner can reject one task and propose a new date on another.
  // Show both actionable exceptions until each has been resolved.
  function categories(item){
    const keys=new Set([status(item.status)]);
    if(!closed(item))for(const r of item.tasks||[])if(['counter','rejected','review','pending'].includes(r.status))keys.add(r.status);
    return keys;
  }
  function counts(items){
    const map=new Map();
    for(const item of items)for(const key of categories(item))map.set(key,(map.get(key)||0)+1);
    return states.filter(key=>map.has(key)).map(key=>[key,map.get(key)]);
  }
  const treeTitle=()=>word('Projectketen','Project chain','Projektkette');
  const partnerTotal=n=>n+' '+(n===1?word('partner','partner','Partner'):word('partners','partners','Partner'));
  const via=parent=>word('Via ','Via ','Über ')+party(parent);
  const cascade=()=>word('Ook alle partners die via deze uitnodiging toegang hebben, verliezen die toegang.',
    'All partners who depend on this invitation will also lose access.',
    'Alle Partner, die über diese Einladung Zugriff haben, verlieren ihn ebenfalls.');
  // Keep the entire tree independent of any status or task filter. The API can
  // return children first. Use invitation IDs, not company names, to join rows.
  function tree(data){
    const items=data.invites,byId=new Map(items.map(i=>[i.id,i])),children=new Map();
    for(const i of items){
      const parent=byId.get(i.parentId);
      if(!children.has(parent))children.set(parent,[]);
      children.get(parent).push(i);
    }
    const company=data.companyName||items[0]?.companyName||data.project?.name;
    const html=['<div class="chain-tree-root">'+icon('tree')+'<strong>'+esc(company)+'</strong></div><ul>'];
    const stack=[...(children.get(undefined)||[])].reverse(),visited=new Set();
    while(stack.length){
      const i=stack.pop();
      if(!i){html.push('</ul></li>');continue;}
      if(visited.has(i))continue;
      visited.add(i);
      const parent=byId.get(i.parentId),tasks=scopedTasks(i);
      let start='',end='';
      for(const row of tasks){
        if(!start||start>row.start)start=row.start;
        if(!end||end<row.end)end=row.end;
      }
      const count=tasks.length+' '+(tasks.length===1?word('taak','task','Aufgabe'):word('taken','tasks','Aufgaben'));
      const state=i.blocked&&!closed(i)?'<span class="chain-pill chain-rejected">'+word('Geblokkeerd','Blocked','Gesperrt')+'</span>':
        [...categories(i)].map(pill).join('');
      html.push('<li><button type="button" class="chain-tree-row" data-chain-party="'+esc(i.id)+'" data-action="party">'+
        '<span class="chain-tree-party"><b>'+esc(party(i))+'</b>'+(parent?'<small>'+esc(via(parent))+'</small>':'')+'</span>'+
        '<span class="chain-tree-work">'+count+(start&&end?' · '+span(start,end):'')+'</span>'+
        '<span class="chain-tree-status">'+state+'</span></button>');
      const next=children.get(i);
      if(next){html.push('<ul>');stack.push(null);for(let n=next.length-1;n>=0;n--)stack.push(next[n]);}
      else html.push('</li>');
    }
    html.push('</ul>');return html.join('');
  }
  function treeStrip(f,invites){
    const {bar,doc,data}=f;
    // The phone's default read view deliberately hides editing toolbars.
    // Keep an independent read-only entry point beside its project selector.
    let mobile=doc.getElementById('mobileChainOverview');
    const head=doc.querySelector('.mobile-gantt-head');
    if(!invites.length){mobile?.remove();}
    else if(head&&(!mobile||f.treeData!==data)){
      if(!mobile){
        mobile=doc.createElement('button');mobile.id='mobileChainOverview';mobile.type='button';
        mobile.setAttribute('aria-haspopup','dialog');
        mobile.onclick=()=>{if(live(f))open(f.id,{readOnly:true});};
        head.append(mobile);
      }
      mobile.innerHTML=icon('tree')+invites.length;
      mobile.title=treeTitle()+' · '+partnerTotal(invites.length);
      mobile.setAttribute('aria-label',mobile.title);
    }
    let strip=bar.querySelector('.chain-strip'),panel=bar.querySelector('#chainProjectTree');
    if(!invites.length){strip?.remove();panel?.remove();return;}
    if(!strip||!panel){
      strip?.remove();panel?.remove();
      strip=doc.createElement('div');strip.className='chain-strip';
      panel=doc.createElement('div');panel.className='chain-tree';panel.id='chainProjectTree';panel.hidden=true;
      bar.append(strip,panel);
      strip.onclick=e=>{
        const toggle=e.target.closest('.chain-tree-toggle');
        if(toggle){
          panel.hidden=!panel.hidden;
          toggle.setAttribute('aria-expanded',String(!panel.hidden));
          if(!panel.hidden)panel.innerHTML=tree(f.data);
          return;
        }
        const target=e.target.closest('[data-chain-filter]');
        if(target&&live(f))open(f.id,{filter:target.dataset.chainFilter});
      };
      panel.onclick=e=>{
        const target=e.target.closest('[data-chain-party]');
        if(target&&live(f))open(f.id,{inviteId:target.dataset.chainParty});
      };
    }else if(f.treeData===data)return;
    f.treeData=data;
    strip.innerHTML='<button class="chain-tree-toggle" type="button" aria-controls="chainProjectTree" aria-expanded="'+!panel.hidden+'">'+
      icon('tree')+treeTitle()+' · '+partnerTotal(invites.length)+'</button>'+counts(invites).map(([k,n])=>
      '<button type="button" class="chain-pill chain-'+k+'" data-chain-filter="'+k+'">'+t(k)+' <b>'+n+'</b></button>').join('');
    if(!panel.hidden)panel.innerHTML=tree(data);
    else panel.replaceChildren();
  }
  function mark(f){
    if(!live(f)||!f.data)return;
    const {doc,bar,data}=f;
    const revision=doc.defaultView.CWS_GanttFrameAPI?.getUi?.()?.revisionId;
    const rows=doc.querySelector('#tableRows')?.firstElementChild,cards=doc.querySelector('#mobileGanttList')?.firstElementChild;
    const actions=bar.querySelector('.pa-actions');
    // Scale changes can reuse the task table while replacing every chart lane.
    const lane=doc.querySelector('#lanes .lane[data-id]');
    if(f.marked===data&&f.lane===lane&&f.rows===rows&&f.cards===cards&&f.revision===revision&&f.actions===actions)return;
    Object.assign(f,{marked:data,lane,rows,cards,revision,actions});
    window.CWSChainGantt?.render?.({doc,bar,data,id:f.id,revision,open});
    const invites=revision?[]:data.invites.filter(i=>!closed(i));
    treeStrip(f,invites);
    if(!invites.length){
      doc.querySelectorAll('[data-chain-mark]').forEach(n=>n.remove());
      return;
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
      const full=valid(active)&&active.id===f.id;
      const data=await api({projectId:f.id,...(full?{}:{markers:'1'})});
      if(live(f)&&f.tick===tick){
        // Opening a dialog invalidates the in-flight marker request above.
        if(!f.data||JSON.stringify(f.data)!==JSON.stringify(data))f.data=data;
        mark(f);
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
  // A toolbar can survive a project switch. Discard its identity, badges and
  // open views before fetching the next project, including during pending requests.
  function detach(){
    const prior=binding;
    frame=null;binding=null;
    active?.dialog.close();
    if(!prior)return;
    const {doc,bar}=prior;
    doc.getElementById('mobileChainOverview')?.remove();
    bar.querySelectorAll('.chain-strip,#chainProjectTree,[data-chain-invite],[data-chain-open]').forEach(n=>n.remove());
    doc.querySelectorAll('[data-chain-mark]').forEach(n=>n.remove());
    window.CWSChainGantt?.clear?.(doc);
  }
  document.addEventListener('load',e=>{
    if(binding&&e.target.id==='appFrame'&&e.target.contentDocument!==binding.doc)detach();
  },true);
  function attach({doc,app,bar,id,manage}){
    if(!(supported()&&window.CWS?.isStateReady?.()&&owner()?.companyId&&['gantt','projecten'].includes(app))){
      detach();return;
    }
    const identity=signature(),sender=!!(manage&&canSend(id));
    const next={doc,app,bar,id,sender,identity};
    if(binding&&Object.keys(next).some(key=>binding[key]!==next[key]))detach();
    // The import result may belong to a different project than the toolbar
    // behind it. The invitation always checks its own project and identity.
    if(active&&(!valid(active)||(!active.importSelection&&(!sender||id!==active.id))))active.dialog.close();
    binding=next;
    let button=bar.querySelector('[data-chain-open]');
    const label=sender?t('heading'):t('inbox');
    if(!button||button.dataset.chainOpen!==label){
      button?.remove();
      button=doc.createElement('button');button.type='button';button.className='pa-button';
      button.dataset.chainOpen=label;button.textContent=label;
      bar.querySelector('.pa-actions')?.append(button);
    }
    button.onclick=()=>sender?open(id):window.open(href(),'_blank','noopener,noreferrer');
    let partner=bar.querySelector('[data-chain-invite]');
    if(!sender||app!=='gantt'){partner?.remove();return;}
    if(!partner){
      partner=doc.createElement('button');partner.type='button';partner.className='pa-button pa-primary';
      partner.dataset.chainInvite='';partner.textContent=partnerLabel();
      bar.querySelector('.pa-actions')?.append(partner);
    }
    partner.onclick=()=>open(id,{view:'invite'});
    if(!frame){
      frame={doc,bar,id,identity,tick:0,time:0};
      if(!doc.getElementById('chainStyle')){
        const css=doc.createElement('link');css.rel='stylesheet';css.id='chainStyle';css.href='/css/chain-planning.css?v=chain-tree';doc.head.append(css);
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
    if(options.importSelection && (options.view!=='invite'||options.importSelection.companyId!==owner()?.companyId||
        !options.importSelection.current()))return;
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
        submitInvite(s,e.target);
      }else if(e.target.matches('[data-owner-comment]')){
        const note=e.target.elements.note.value.trim();
        if(!note){e.target.elements.note.value='';e.target.reportValidity();return;}
        void update(s,{action:'comment',inviteId:s.item.id,revision:s.item.revision,taskId:s.row.id,note});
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
        if(s.importSelection){
          const current=await api({projectId:s.id});
          if(!valid(s))return;
          if(!matchesImport(s,current,body))throw new Error(t('stale'));
        }
        const result=await api({},{...body,projectId:s.id});
        if(!valid(s))return;
        if(result.stateChanged){
          if(window.CWS.hasPendingChanges()){notice(s,t('saveFirst'),true);return;}
          const url=new URL(location.href);url.searchParams.set('app','gantt');url.searchParams.set('projectId',s.id);
          url.searchParams.set('chain',body.inviteId);
          try{sessionStorage.setItem('cws.load-server-once.r02','1');}catch{}
          location.assign(url.href);return;
        }
        s.importSelection=null;
        s.view='list';s.filter='';s.task='';s.inviteId=result.invite?.id||body.inviteId||'';
        s.delivery=body.action==='invite'||body.action==='remind'?result:null;
        notice(s,word('Opgeslagen.','Saved.','Gespeichert.'));
        s.body.replaceChildren();
      }
      const data=await api({projectId:s.id});
      if(!valid(s))return;
      if(s.importSelection && !matchesImport(s,data)){
        s.body.replaceChildren();notice(s,t('stale'),true);return;
      }
      s.data=data;s.dirty=false;
      if(frame?.id===s.id&&live(frame)){frame.tick++;frame.data=data;frame.time=Date.now();mark(frame);}
      if(!body&&s.view==='review'){
        s.item=data.invites.find(i=>i.id===s.inviteId);
        s.row=s.item?.tasks?.find(r=>String(r.id)===String(s.task));
        if(!s.row||s.row.status!=='counter'||closed(s.item)||s.item.blocked)s.view='list';
      }
      render(s);
    }catch(error){if(valid(s))notice(s,error.message||t('error'),true);}
    finally{s.busy=false;s.body.inert=false;s.dialog.setAttribute('aria-busy','false');}
  }
  function dispatch(s,control){
    const action=control.dataset.action;
    if(s.readOnly&&!['close','refresh','filter','party','clear'].includes(action))return;
    if(action==='close'||(action==='back'&&s.importSelection)){s.dialog.close();return;}
    if(action==='preview-mail'||action==='preview-guest'){preview(s,action==='preview-mail');return;}
    if(action==='resume'){s.body.querySelector('.ch-sample')?.remove();s.body.querySelector('form').hidden=false;s.body.scrollTop=0;return;}
    if(action==='refresh'){
      if(s.dirty&&!window.confirm(word('Je invoer wissen en vernieuwen?','Discard your changes and refresh?','Eingaben verwerfen und aktualisieren?')))return;
      s.view=s.importSelection?'invite':'list';s.delivery=null;void update(s);return;
    }
    if(!s.data)return;
    const invitation=control.closest('[data-idx]'),row=control.closest('[data-rix]');
    if(invitation)s.item=s.data.invites[+invitation.dataset.idx];
    if(row)s.row=s.item.tasks[+row.dataset.rix];
    if(action==='permissions'&&s.item?.parentId)return;
    if(action==='confirm-revoke'||action==='confirm-remind'){
      void update(s,{action:action.slice(8),inviteId:s.item.id,revision:s.item.revision});return;
    }
    s.view=['invite','review','revoke','remind','comment','permissions','scenario'].includes(action)?action:'list';
    if(action==='filter'){s.filter=control.dataset.filter;s.task='';s.inviteId='';}
    if(action==='party'){s.filter='';s.task='';s.inviteId=control.dataset.chainParty;}
    if(action==='clear'){s.filter='';s.task='';s.inviteId='';}
    s.dirty=false;s.delivery=null;notice(s,'');render(s);
  }
  const roleOptions=()=>[
    ['comment','message',word('Opmerkingen plaatsen','Post comments','Kommentare schreiben')],
    ['respond','ok',word('Accepteren en afwijzen','Accept and reject','Annehmen und ablehnen')],
    ['counter','counter',word('Andere datums voorstellen','Suggest alternative dates','Andere Termine vorschlagen')],
    ['print','print',word('Planning afdrukken','Print schedule','Plan drucken')],
    ['reshare','tree',word('Taken verder delen','Share tasks onwards','Aufgaben weitergeben')]
  ];
  const asLocal=v=>{
    if(!v)return '';
    const d=new Date(v);
    return Number.isNaN(+d)?'':new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  };
  const shortDay=(v,withYear=false)=>new Date(v).toLocaleDateString(locale(),{timeZone:'UTC',day:'numeric',month:'short',...(withYear?{year:'numeric'}:{})});
  function taskChart(tasks){
    let a=Infinity,b=-Infinity;
    for(const r of tasks){a=Math.min(a,Date.parse(r.start));b=Math.max(b,Date.parse(r.end));}
    if(!Number.isFinite(a+b))return {head:'',bar:()=>''};
    const day=86400000;
    a-=(new Date(a).getUTCDay()+6)%7*day;
    const weeks=Math.ceil(((b-a)/day+1)/7),width=weeks*7;
    const date=v=>new Date(a+v*day);
    const week=idx=>{
      const d=date(idx*7+3);
      return Math.ceil(((d-Date.UTC(d.getUTCFullYear(),0,1))/day+1)/7);
    };
    const head=weeks<=8?Array.from({length:weeks},(_,j)=>'<span>'+word('W','W','KW')+week(j)+'</span>').join(''):
      '<span>'+shortDay(a,true)+' – '+shortDay(b,true)+'</span>';
    return {head,bar:r=>{
      const x=(Date.parse(r.start)-a)/day/width*100,w=((Date.parse(r.end)-Date.parse(r.start))/day+1)/width*100;
      return '<div class="ch-chart'+(r.milestone?' ch-milestone':'')+'" style="--ch-week:'+100/weeks+'%;--ch-x:'+x+'%;--ch-w:'+w+'%"><i></i></div>';
    }};
  }
  const checkSwitch=(name,text,checked,shape='',locked=false)=>'<label class="ch-switch">'+(shape?icon(shape):'')+'<span>'+text+'</span>'+
    '<input type="checkbox" name="'+name+'" role="switch"'+(checked?' checked':'')+(locked?' disabled':'')+'></label>';
  const scopeText=(r,c)=>r?icon('message')+word('Geselecteerd','Selected','Ausgewählt'):c?icon('eye')+word('Ter inzage','View only','Nur ansehen'):icon('lock')+word('Privé','Private','Privat');
  function selection(form,editing){
    const fd=new FormData(form);
    const field=key=>String(fd.get(key)||'').trim();
    const settings={
      permissions:Object.fromEntries(roleOptions().map(([name])=>[name,fd.has(name)])),
      contextTaskIds:fd.getAll('context'),
      message:field('message'),respondBy:field('respondBy'),mailActions:fd.has('mailActions'),
      expiresAt:field('expires')?new Date(field('expires')).toISOString():null
    };
    if(editing)return settings;
    return {...settings,email:field('email'),externalCompany:field('externalCompany'),displayName:field('displayName'),taskIds:fd.getAll('tasks'),lang:field('lang')};
  }
  function submitInvite(s,form){
    const editing=s.view==='permissions',input=selection(form,editing);
    // Keep an unchanged timestamp at full precision. Rounding off seconds
    // would otherwise shorten access and revoke the entire delegated branch.
    if(editing&&asLocal(s.item.expiresAt)===form.elements.expires.value)input.expiresAt=s.item.expiresAt||null;
    if(!editing&&!input.taskIds.length){notice(s,word('Kies minstens één taak.','Select at least one task.','Mindestens eine Aufgabe auswählen.'),true);return;}
    if(input.expiresAt&&input.respondBy&&input.respondBy>asLocal(input.expiresAt).slice(0,10)){
      notice(s,word('De reactiedatum valt na het einde van de toegang.','The response date is after access expires.','Die Antwortfrist liegt nach dem Zugriffsende.'),true);return;
    }
    const body=editing?{action:'permissions',inviteId:s.item.id,revision:s.item.revision,...input}:{action:'invite',...input};
    void update(s,body);
  }
  // The Gantt hierarchy can include collapsed phases or older non-contiguous
  // children. Expand locally, intersecting with the server's dated task list.
  // Never send a phase ID or introduce an open-ended grant to future tasks.
  function phaseChoices(projectId,tasks){
    const model=window.CWS?.getState?.()?.ganttV2?.byProject?.[projectId];
    const tree=model&&window.CWS_GanttHierarchy?.tree(model);
    if(!tree||tree.errors.length)return [];
    const phases=new Map();
    for(const node of tree.byId.values())if(['summary','phase'].includes(node.row.type))
      phases.set(node.id,{id:node.id,title:node.row.name||node.id,children:new Set()});
    for(const task of tasks){
      const id=String(task.id);
      for(let node=tree.byId.get(id)?.parent;node;node=node.parent)phases.get(node.id)?.children.add(id);
    }
    return [...phases.values()].filter(p=>p.children.size);
  }
  function matchesImport(s,data,body){
    const scope=s.importSelection;
    if(scope.companyId!==owner()?.companyId||!scope.current()||data?.project?.id!==s.id||!scope.tasks.size)return false;
    const live=new Map((data.tasks||[]).map(r=>[String(r.id),r]));
    for(const [id,task] of scope.tasks){
      const row=live.get(id);
      if(!row||row.unavailable||row.title!==task.title||row.start!==task.start||row.end!==task.end)return false;
    }
    return !body||body.action==='invite'&&[...body.taskIds,...body.contextTaskIds].every(id=>scope.tasks.has(id));
  }
  function compose(s){
    const scope=s.importSelection?.tasks;
    const tasks=(s.data.tasks||[]).filter(r=>!scope||scope.has(String(r.id))),editing=s.view==='permissions',item=editing?s.item:{};
    const picked=new Set(editing?item.tasks.map(r=>String(r.id)):scope?scope.keys():selected(s.id));
    const phases=editing?[]:phaseChoices(s.id,tasks);
    for(const phase of phases)if(picked.has(phase.id))for(const id of phase.children)picked.add(id);
    const phaseSelect=phases.length?'<label>'+word('Taken uit een fase toevoegen','Add tasks from a phase','Aufgaben einer Phase hinzufügen')+
      '<select name="choosePhase"><option value="">'+word('Kies een fase','Select a phase','Phase wählen')+'</option>'+
      phases.map((p,n)=>'<option value="'+n+'">'+esc(p.title)+' ('+p.children.size+')</option>').join('')+'</select></label>':'';
    const context=new Set((item.contextTasks||[]).map(r=>String(r.id)));
    const chart=taskChart(tasks);
    const props={comment:true,respond:true,counter:true,print:false,reshare:!editing,...item.permissions};
    const head=(shape,label,side='')=>'<div class="ch-head">'+icon(shape)+'<h3>'+label+'</h3>'+side+'</div>';
    const field=(title,name,attrs='',value='')=>'<label>'+title+'<input '+attrs+' name="'+name+'" value="'+esc(value)+'"></label>';
    const send=editing?word('Rechten opslaan','Save access','Rechte speichern'):word('Uitnodiging versturen','Send invitation','Einladung senden');
    const contacts=Array.from(new Map([...s.data.invites].reverse().map(i=>[i.email,i])).values()).reverse();
    const recipient=editing?'<div class="chain-line"><strong>'+esc(party(item))+'</strong><span>'+esc(item.email)+'</span></div>':
      ((contacts.length?'<label class="ch-contacts">'+word('Eerder uitgenodigd','Previously invited','Früher eingeladen')+'<select name="contact"><option value="">'+word('Nieuwe contactpersoon','New contact','Neuer Kontakt')+'</option>'+
        contacts.map((i,n)=>'<option value="'+n+'">'+esc(party(i)+' · '+i.email)+'</option>').join('')+'</select></label>':'')+
      '<div class="ch-three">'+field(word('Bedrijf','Company','Unternehmen'),'externalCompany','maxlength="140" autocomplete="organization"')+
      field(word('Contactpersoon','Contact name','Kontaktperson'),'displayName','maxlength="100" autocomplete="off"')+
      field(word('E-mailadres','Email','E-Mail'),'email','required type="email" autocomplete="off" maxlength="254"')+'</div>');
    const roles=roleOptions().map(([name,shape,title])=>checkSwitch(name,title,props[name],shape)).join('');
    const taskRows=tasks.map((r,n)=>{
      const isPicked=picked.has(String(r.id));
      return '<div class="ch-task" data-task-idx="'+n+'"><label><input type="checkbox" name="tasks" value="'+esc(r.id)+'"'+(isPicked?' checked':'')+(editing?' disabled':'')+'><span>'+esc(r.title)+'</span></label>'+
        '<span class="ch-day" title="'+esc(range(r))+'">'+(r.start===r.end?shortDay(r.start):shortDay(r.start)+' – '+shortDay(r.end))+'</span>'+chart.bar(r)+
        '<label class="ch-scope"><input type="checkbox" name="context" value="'+esc(r.id)+'" aria-label="'+esc(word('Ter inzage delen','Share read-only','Zur Ansicht teilen')+' · '+r.title)+'"'+(context.has(String(r.id))?' checked':'')+'><span></span></label></div>';
    }).join('');
    const language=editing?'':'<label>'+word('Taal uitnodiging','Email language','Einladungssprache')+'<select name="lang">'+
      ['nl','en','de'].map((l,n)=>'<option value="'+l+'"'+(lang()===l?' selected':'')+'>'+['Nederlands','English','Deutsch'][n]+'</option>').join('')+'</select></label>';
    const hints=[
      ['date',word('Gewijzigde planning','Changed schedule','Terminänderung'),word('Oude en nieuwe datums per taak','Previous and new dates per task','Alte und neue Termine je Aufgabe')],
      ['counter',t('counter'),word('Voorgestelde datums en toelichting','Proposed dates and explanation','Terminwunsch und Begründung')],
      ['ok',word('Acceptatie of afwijzing','Acceptance or rejection','Annahme oder Ablehnung'),word('Besluit en toelichting per taak','Decision and explanation by task','Entscheidung und Begründung je Aufgabe')]
    ];
    s.body.innerHTML='<form class="chain-form ch-editor" data-invite-form>'+
      '<div class="ch-tools">'+btn(t('cancel'),'back')+
      actionButton('mail',word('E-mail bekijken','Email preview','E-Mail-Vorschau'),'preview-mail')+
      (tasks.length||editing?'<button type="submit" class="chain-btn chain-primary">'+icon(editing?'shield':'send')+send+'</button>':'')+'</div>'+
      '<div class="ch-col"><section class="ch-card">'+head('user',word('Ontvanger','Recipient','Empfänger'),'<span class="ch-tag">'+word('Gratis gasttoegang','Free guest access','Kostenloser Gastzugang')+'</span>')+recipient+
      '<div class="ch-three">'+language+field(word('Reageren uiterlijk op','Respond by','Antwort bis'),'respondBy','type="date"',item.respondBy)+
      field(t('expires')+' ('+word('optioneel','optional','optional')+')','expires','type="datetime-local"',asLocal(item.expiresAt))+'</div></section>'+
      '<section class="ch-card ch-work">'+head('tasks',word('Werkzaamheden selecteren','Select tasks','Aufgaben auswählen'),'<output class="ch-tag" aria-live="polite"></output>')+
      '<p>'+(editing?word('De selectie blijft behouden. Je kunt overige taken ter inzage delen.','Assigned tasks are fixed. You can share other tasks for viewing.','Zugewiesene Aufgaben bleiben erhalten. Weitere Aufgaben können zur Ansicht freigegeben werden.'):
      word('Vink de taken aan waarop de partner mag reageren. Geef andere taken eventueel ter inzage.','Tick tasks the partner may respond to. You can share other tasks for viewing.','Aufgaben für eine Antwort auswählen. Andere Aufgaben können zur Ansicht freigegeben werden.'))+'</p>'+
      phaseSelect+(tasks.length?'<div class="ch-scroll"><div class="ch-task ch-labels"><label><input type="checkbox" name="all"'+(editing?' disabled':'')+'>'+word('Werkzaamheid','Task','Aufgabe')+'</label><span>'+word('Gewenste periode','Planned dates','Plantermine')+'</span><div class="ch-weeks">'+chart.head+'</div><span>'+word('Toegang','Access','Zugriff')+'</span></div>'+taskRows+'</div>':'<div class="chain-empty">'+t('empty')+'</div>')+
      '<div class="ch-foot">'+checkSwitch('remaining',word('Overige taken ter inzage delen','Show remaining tasks read-only','Übrige Aufgaben zur Ansicht freigeben'),false)+
      actionButton('eye',word('Gastweergave bekijken','Preview as guest','Gastansicht'),'preview-guest')+'</div></section>'+
      '<section class="ch-card">'+head('message',word('Bericht bij de uitnodiging','Invitation message','Einladungstext'))+
      '<textarea aria-label="'+t('reason')+'" name="message" rows="3" maxlength="1000" placeholder="'+word('Vraag de partner om een reactie…','Ask your partner to respond…','Bitte um Rückmeldung…')+'">'+esc(item.message)+'</textarea>'+
      '<label class="chain-check"><input type="checkbox" name="mailActions"'+(item.mailActions===false?'':' checked')+'>'+word('Gewenste datums en reactieknoppen in de e-mail tonen','Include dates and response buttons in the email','Termine und Antwortschaltflächen in der E-Mail anzeigen')+'</label></section></div>'+
      '<div class="ch-col"><section class="ch-card">'+head('shield',word('Rechten van de gast','Guest permissions','Gastrechte'))+
      '<p>'+word('Voor de geselecteerde werkzaamheden','For the selected tasks','Für die ausgewählten Aufgaben')+'</p>'+
      '<div class="ch-access">'+icon('eye')+word('Planning bekijken','View schedule','Plan ansehen')+'<small>'+icon('lock')+word('Altijd','Always','Immer')+'</small></div>'+roles+
      '<small class="ch-reshare-help">'+word(
        'De gast kan eigen partners uitnodigen voor geselecteerde taken en dit recht doorgeven. Taken ter inzage blijven afgeschermd.',
        'The guest can invite partners for selected tasks and pass this permission on. View-only tasks stay private.',
        'Der Gast darf eigene Partner für ausgewählte Aufgaben einladen und dieses Recht weitergeben. Aufgaben zur Ansicht bleiben geschützt.')+'</small>'+
      (editing&&item.permissions?.reshare?'<div class="chain-notice chain-error" data-cascade>'+word(
        'Als je rechten beperkt, datums en reactieknoppen in de e-mail uitzet of de toegang verkort, verliezen alle partners die via deze gast zijn uitgenodigd hun toegang.',
        'Restricting permissions, hiding dates and response buttons in emails or shortening access revokes all invitations made through this guest.',
        'Wenn Sie Rechte einschränken, Termine und Antwortschaltflächen in E-Mails ausblenden oder den Zugriff verkürzen, verlieren alle über diesen Gast eingeladenen Partner ihren Zugang.')+'</div>':'')+
      checkSwitch('directEdit',word('Planning direct wijzigen','Change dates directly','Plan direkt ändern'),false,'change',true)+
      '<div class="ch-safe">'+icon('lock')+word('Wijzigingen vragen eerst akkoord. Interne uren, capaciteit en andere projecten blijven afgeschermd.','Changes require approval. Internal hours, capacity and other projects remain private.','Änderungen erfordern eine Freigabe. Interne Stunden, Kapazitäten und andere Projekte bleiben privat.')+'</div></section>'+
      '<section class="ch-card ch-emails">'+head('mail',word('E-mailmeldingen','Email notifications','E-Mail-Benachrichtigungen'),'<span class="ch-tag ch-yes">'+word('Aan','On','Aktiv')+'</span>')+
      '<p>'+word('Beide partijen krijgen bericht bij reacties en wijzigingen.','Both parties are notified of responses and changes.','Beide Seiten erhalten bei Antworten und Änderungen eine Nachricht.')+'</p>'+
      hints.map(([svg,title,copy])=>'<div class="ch-note">'+icon(svg)+'<div><b>'+title+'</b><small>'+copy+'</small></div></div>').join('')+
      '</section></div></form>';
    const form=s.body.querySelector('form'),controls=form.elements;
    if(controls.contact)controls.contact.onchange=()=>{
      const contact=controls.contact.value?contacts[+controls.contact.value]:null;
      for(const field of ['email','externalCompany','displayName'])controls[field].value=contact?.[field]||'';
    };
    const rows=[...form.querySelectorAll('[data-task-idx]')].map(el=>({el,box:el.querySelector('[name=tasks]'),view:el.querySelector('[name=context]'),badge:el.querySelector('.ch-scope span')}));
    const tally=()=>{
      let n=0,v=0;
      for(const {el,box,view,badge} of rows){
        const enabled=box.checked;
        if(enabled)n++;
        if(enabled)view.checked=false;
        view.disabled=view.hidden=enabled;
        if(view.checked)v++;
        const key=enabled?'active':view.checked?'view':'hidden';
        if(el.dataset.scope!==key){el.dataset.scope=key;badge.innerHTML=scopeText(enabled,view.checked);}
      }
      if(controls.all){controls.all.checked=n===rows.length;controls.all.indeterminate=n>0&&n<rows.length;}
      controls.remaining.disabled=n===rows.length;controls.remaining.checked=!!v&&v===rows.length-n;controls.remaining.indeterminate=v>0&&v<rows.length-n;
      form.querySelector('output').textContent=word(n+' van '+rows.length+' geselecteerd',n+' of '+rows.length+' selected',n+' von '+rows.length+' ausgewählt');
    };
    form.addEventListener('change',e=>{
      if(e.target===controls.choosePhase&&e.target.value!==''){
        const phase=phases[Number(e.target.value)];
        for(const row of rows)if(phase.children.has(row.box.value))row.box.checked=true;
        e.target.value='';tally();
      }
      if(e.target===controls.all)for(const r of rows)r.box.checked=e.target.checked;
      if(e.target===controls.remaining)for(const r of rows)r.view.checked=!r.box.checked&&e.target.checked;
      if(['all','remaining','tasks','context'].includes(e.target.name))tally();
    });tally();
  }
  function preview(s,mail){
    const form=s.body.querySelector('form'),edit=s.view==='permissions',v=selection(form,edit);
    const chosen=new Set(edit?s.item.tasks.map(r=>String(r.id)):v.taskIds),extra=new Set(v.contextTaskIds);
    const tasks=s.data.tasks.filter(r=>chosen.has(String(r.id)));
    if(!tasks.length){notice(s,word('Kies minstens één taak.','Select at least one task.','Mindestens eine Aufgabe auswählen.'),true);return;}
    notice(s,'');
    const others=s.data.tasks.filter(r=>extra.has(String(r.id)));
    form.hidden=true;
    const pane=document.createElement('section');pane.className='ch-sample';s.body.append(pane);s.body.scrollTop=0;
    const language=edit?s.item.lang||lang():v.lang;
    const x=(nl,en,de)=>({nl,en,de}[language]||nl);
    const date=d=>new Date(d).toLocaleDateString(language||lang(),{dateStyle:'medium',timeZone:'UTC'});
    const title=mail?word('Voorbeeld van de e-mail','Email preview','E-Mail-Vorschau'):word('Voorbeeld voor de gast','Guest preview','Gastansicht');
    const dates=r=>date(r.start)+(r.end!==r.start?' – '+date(r.end):'');
    pane.innerHTML='<div class="chain-line"><h3>'+title+'</h3>'+btn(word('Terug naar uitnodiging','Back to invitation','Zur Einladung'),'resume')+'</div>'+
      '<div class="ch-sample-body"><div class="ch-sample-head">CWS Planning · '+esc(s.data.project.name)+'</div><div class="ch-preview-info">'+
      '<strong>'+esc(edit?s.item.email:v.email)+'</strong><p>'+esc(v.message)+'</p>'+
      (v.respondBy?'<p>'+x('Graag uiterlijk reageren op','Please respond by','Antwort bitte bis')+' '+date(v.respondBy)+'</p>':'')+
      (!mail?'<div data-preview-chart></div>':'')+
      ((!mail||v.mailActions)?tasks.map(r=>'<div class="chain-row"><b>'+esc(r.title)+'</b>'+dates(r)+'<div class="chain-actions">'+
        (v.permissions.respond?'<span class="chain-pill chain-accepted">'+x('Accepteren','Accept','Annehmen')+'</span>':'')+
        (v.permissions.counter?'<span class="chain-pill chain-partial">'+x('Wijzigen','Change dates','Ändern')+'</span>':'')+
        (v.permissions.respond?'<span class="chain-pill chain-rejected">'+x('Afwijzen','Reject','Ablehnen')+'</span>':'')+'</div></div>').join(''):'')+
      (!mail?others.map(r=>'<div class="chain-row">'+scopeText(false,true)+' · '+esc(r.title)+' · '+dates(r)+'</div>').join(''):'')+
      (!mail&&v.permissions.comment?'<p>'+x('Opmerking plaatsen','Post a comment','Kommentar schreiben')+'</p>':'')+
      (!mail&&v.permissions.reshare?'<p>'+x('Taken verder delen','Share tasks onwards','Aufgaben weitergeben')+'</p>':'')+
      (mail?'<p class="ch-safe">'+x('Als gast bekijken en reageren','View and respond as a guest','Als Gast ansehen und antworten')+'</p>':'')+'</div></div>';
    if(!mail)window.CWSChainTimeline?.render?.(pane.querySelector('[data-preview-chart]'),{tasks,contextTasks:others,changes:[],impacts:[],lang:lang()});
    pane.querySelector('button').focus();
  }
  function comments(i,r){
    const notes=(i.history||[]).filter(e=>e.action==='comment'&&e.taskId===r.id);
    return notes.length?'<div class="ch-notes">'+notes.map(e=>'<div><small>'+esc(actorLine(e))+'</small><p class="chain-quote">'+esc(e.note||e.reason)+'</p></div>').join('')+'</div>':'';
  }
  function addComment(s){
    s.body.innerHTML='<form class="chain-form ch-card" data-owner-comment><h3>'+esc(party(s.item))+' · '+esc(s.row.title)+'</h3>'+comments(s.item,s.row)+
      '<label>'+t('comment')+'<textarea name="note" required rows="4" maxlength="1000"></textarea></label>'+
      '<small>'+word('Je opmerking wijzigt de afspraak niet.','A comment does not change the agreement.','Ein Kommentar ändert den Termin nicht.')+'</small>'+
      '<div class="chain-actions">'+btn(t('cancel'),'back')+'<button type="submit" class="chain-btn chain-primary">'+t('postComment')+'</button></div></form>';
    s.body.querySelector('textarea').focus();
  }
  function review(s){
    const r=s.row,i=s.item;
    s.body.innerHTML='<form class="chain-form" data-review><div data-review-chart></div><div class="ch-decision"><h3>'+esc(party(i))+' · '+esc(r.title)+'</h3>'+detail(r)+comments(i,r)+
      '<label>'+t('counter')+'<select name="decision" required><option value="">'+word('Kies je reactie','Choose a response','Antwort wählen')+'</option><option value="accepted">'+
      word('Accepteren en planning bijwerken','Accept and update schedule','Annehmen und Plan aktualisieren')+'</option><option value="rejected">'+t('reject')+'</option></select></label>'+
      '<label>'+t('reason')+'<textarea name="reason" maxlength="1000" rows="3"></textarea></label><div class="chain-actions">'+btn(t('cancel'),'back')+
      '<button class="chain-btn chain-primary" type="submit">'+word('Besluit bevestigen','Confirm decision','Entscheidung bestätigen')+'</button></div></div></form>';
    const impacts=r.impacts||[],ids=new Set([r.id,...impacts.map(v=>v.id)]);
    const related=s.data.tasks.filter(v=>ids.has(v.id)).map(v=>v.id===r.id?{...v,partner:party(i)}:v);
    if(related.length)window.CWSChainTimeline?.render?.(s.body.querySelector('[data-review-chart]'),{tasks:related,changes:[{id:r.id,start:r.proposedStart,end:r.proposedEnd}],impacts,selectedId:r.id,lang:lang()});
    const controls=s.body.querySelector('form').elements;
    if(r.conflict)controls.decision.querySelector('[value=accepted]').disabled=true;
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
  // Scenarios never review or write dates. A decision is taken separately per invitation.
  const simulateLabel=()=>word('Voorstellen doorrekenen','Simulate proposals','Vorschläge prüfen');
  function scenario(s){
    const offers=s.data.invites.filter(i=>!closed(i)&&!i.blocked).flatMap(i=>scopedTasks(i)
      .filter(r=>r.status==='counter').map(r=>({i,r})));
    const chosen=new Set();
    s.body.innerHTML='<section class="ch-card"><div class="chain-line"><h3>'+simulateLabel()+'</h3>'+btn(word('Terug','Back','Zurück'),'back')+'</div>'+
      '<p>'+word('Combineer één voorstel per taak. De planning blijft ongewijzigd.','Combine one proposal per task. The schedule remains unchanged.','Je Aufgabe einen Vorschlag kombinieren. Der Plan bleibt unverändert.')+'</p>'+
      '<div data-offers>'+offers.map(({i,r},j)=>{
        const first=!chosen.has(r.id);chosen.add(r.id);
        return '<label class="chain-check"><input type="checkbox" name="offer" value="'+j+'"'+(first?' checked':'')+'><span>'+esc(r.title)+' · '+esc(party(i))+'</span><small>'+span(r.proposedStart,r.proposedEnd)+' · '+shift(r)+'</small></label>';
      }).join('')+'</div><button type="button" class="chain-btn chain-primary" data-calculate>'+simulateLabel()+'</button>'+
      '<div data-status role="status"></div><div data-review-chart></div><div data-results></div></section>';
    const pick=s.body.querySelector('[data-offers]'),go=s.body.querySelector('[data-calculate]'),out=s.body.querySelector('[data-status]');
    const chart=s.body.querySelector('[data-review-chart]'),results=s.body.querySelector('[data-results]');
    const clear=()=>{chart.replaceChildren();out.textContent='';results.replaceChildren();};
    pick.onchange=e=>{
      clear();
      const {r}=offers[e.target.value];
      if(e.target.checked)for(const input of pick.querySelectorAll('input:checked')){
        if(input!==e.target&&offers[input.value].r.id===r.id)input.checked=false;
      }
    };
    go.onclick=async()=>{
      if(!valid(s)||s.busy||go.disabled)return;
      clear();
      const selectedRows=[...pick.querySelectorAll('input:checked')].map(e=>offers[e.value].r);
      if(!selectedRows.length){out.textContent=word('Kies minstens één voorstel.','Select at least one proposal.','Mindestens einen Vorschlag wählen.');return;}
      if(window.CWS?.hasPendingChanges?.()){out.textContent=t('saveFirst');return;}
      go.disabled=pick.inert=true;out.textContent=t('loading');
      try{
        const changes=selectedRows.map(r=>({id:r.id,start:r.proposedStart,end:r.proposedEnd}));
        const data=await api({},{action:'simulate',projectId:s.id,changes,expectedVersion:s.data.version});
        if(!go.isConnected||!valid(s))return;
        const impacts=data.impacts||[],moves=data.changes||changes;
        const tasks=s.data.tasks;
        const endById=new Map([...impacts,...moves].map(r=>[r.id,r.end]));
        const finalEnd=tasks.reduce((end,r)=>{const proposed=endById.get(r.id)||r.end;return proposed>end?proposed:end;},'');
        const currentEnd=tasks.reduce((end,r)=>r.end>end?r.end:end,'');
        out.textContent=t('impact')+' · '+impacts.length+'   /   '+word('Laatste einddatum','Latest finish','Letzter Endtermin')+' · '+fmt(currentEnd)+' → '+fmt(finalEnd);
        if(data.capacity){
          const c=data.capacity,num=n=>Number(n).toLocaleString(locale(),{maximumFractionDigits:2});
          const cap=document.createElement('div');cap.className='ch-simulation-load';
          cap.textContent=[word('Overbelaste afdelingsdagen','Overloaded department-days','Überlastete Abteilungstage')+' · '+num(c.conflictCount),
            word('Urentekort','Hours short','Fehlstunden')+' · '+num(c.shortageHours),
            word('Niet toegewezen uren','Unassigned hours','Nicht zugeordnete Stunden')+' · '+num(c.unassignedHours)].join('   /   ');
          out.append(cap);
        }
        const names=new Map(tasks.map(r=>[r.id,r.title]));
        results.innerHTML=impacts.map(r=>'<div class="chain-line"><strong>'+esc(names.get(r.id)||r.title)+'</strong><span>'+span(r.oldStart,r.oldEnd)+' → '+range(r)+'</span></div>').join('');
        window.CWSChainTimeline?.render?.(chart,{tasks,changes:moves,impacts,lang:lang()});
      }catch(e){out.textContent=e.message||t('error');}
      finally{go.disabled=pick.inert=false;}
    };
  }
  function dashboard(s){
    const invites=s.data.invites||[];
    const byId=new Map(invites.map(i=>[i.id,i]));
    const overdue=i=>i.respondBy&&!closed(i)&&i.respondBy<asLocal(new Date()).slice(0,10)&&scopedTasks(i).some(r=>['pending','review'].includes(r.status));
    const filter=(key,label,count)=>'<button type="button" class="chain-pill chain-'+(key||'all')+'" data-action="filter" data-filter="'+key+'" aria-pressed="'+(s.filter===key&&!s.task)+'">'+label+' <b>'+count+'</b></button>';
    const task=s.task&&s.data.tasks.find(r=>String(r.id)===s.task);
    let list='';
    for(const [index,i] of invites.entries()){
      if(s.filter&&(s.filter==='overdue'?!overdue(i):!categories(i).has(s.filter)))continue;
      if(s.task&&(!i.tasks.some(r=>String(r.id)===s.task)||closed(i)))continue;
      const expand=s.task||s.inviteId===i.id||s.filter||invites.length===1;
      const parent=byId.get(i.parentId);
      const who=[...new Set([i.displayName,i.email].filter(n=>n&&n!==party(i)))].join(' · ');
      const writable=!s.readOnly&&!i.blocked&&!closed(i);
      const taskRows=i.tasks.map((r,n)=>{
        if(s.task&&String(r.id)!==s.task)return '';
        return '<article class="chain-row" data-rix="'+n+'"><div class="chain-line"><strong>'+esc(r.title)+'</strong>'+pill(r.status)+'</div>'+detail(r)+comments(i,r)+
          (writable&&!r.unavailable&&i.permissions?.comment!==false?actionButton('message',t('postComment'),'comment'):'')+
          (r.unavailable?'<strong>'+word('Taak niet meer beschikbaar','Task no longer available','Aufgabe nicht mehr verfügbar')+'</strong>':
          r.status==='counter'&&writable?btn(word('Tegenvoorstel beoordelen','Review counterproposal','Gegenvorschlag prüfen'),'review','chain-primary'):'')+'</article>';
      }).join('');
      const blocked=i.blocked?'<p class="chain-notice chain-error">'+word('De toegang is geblokkeerd. Controleer de rechten of trek de uitnodiging in.','Access suspended. Check permissions or revoke the invitation.','Zugang gesperrt. Rechte prüfen oder Einladung widerrufen.')+'</p>':'';
      list+='<details class="chain-invite"  data-idx="'+index+'"'+(expand?' open':'')+'><summary><span>'+esc(party(i))+
        (parent?'<small>'+esc(via(parent))+'</small>':'')+(who?'<small>'+esc(who)+'</small>':'')+'</span>'+(overdue(i)?'<span class="chain-pill chain-rejected">'+word('Te laat','Overdue','Überfällig')+'</span>':'')+[...categories(i)].map(pill).join('')+'</summary>'+
        '<div class="chain-content"><div class="chain-line"><small>'+(i.expiresAt?t('expires')+' · '+fmt(i.expiresAt,true):t('noExpiry'))+'</small><small>'+esc(syncLabel(i))+'</small></div>'+blocked+
        (i.respondBy?'<small>'+word('Reactiedatum','Response due','Antwort bis')+' · '+fmt(i.respondBy)+'</small>':'')+
        (writable&&!i.parentId?actionButton('shield',t('permissions'),'permissions'):'')+
        (i.deliveryStatus?delivery({deliveryStatus:i.deliveryStatus}):'')+taskRows+history(i)+
        (s.readOnly||closed(i)?'':'<div class="chain-actions">'+(!i.blocked&&scopedTasks(i).some(r=>['pending','review'].includes(r.status))?btn(actionLabel('remind'),'remind'):'')+btn(actionLabel('revoke'),'revoke','chain-danger')+'</div>')+'</div></details>';
    }
    s.body.innerHTML=(invites.length?'<details class="chain-tree-wrap" open><summary>'+treeTitle()+' · '+partnerTotal(invites.filter(i=>!closed(i)).length)+'</summary>'+
      '<div class="chain-tree">'+tree(s.data)+'</div></details>':'')+
      (s.readOnly?'':'<div class="chain-line">'+actionButton('user',t('share'),'invite','chain-primary')+
      (invites.some(i=>!closed(i)&&!i.blocked&&scopedTasks(i).some(r=>r.status==='counter'))?actionButton('counter',simulateLabel(),'scenario'):'')+inboxLink()+'</div>')+delivery(s.delivery)+
      (invites.length?'<div class="chain-filters">'+filter('',t('all'),invites.length)+counts(invites).map(([k,n])=>filter(k,t(k),n)).join('')+
        (invites.some(overdue)?filter('overdue',word('Te laat','Overdue','Überfällig'),invites.filter(overdue).length):'')+'</div>':'')+
      (task?'<div class="chain-line"><strong>'+esc(task.title)+'</strong>'+btn(word('Alle taken','All tasks','Alle Aufgaben'),'clear')+'</div>':'')+
      (list||'<p class="chain-empty">'+t('empty')+'</p>');
    if(s.inviteId){
      const index=invites.findIndex(i=>i.id===s.inviteId);
      const detail=s.body.querySelector('.chain-invite[data-idx="'+index+'"]');
      detail?.querySelector('summary')?.focus({preventScroll:true});
      detail?.scrollIntoView({block:'start'});
    }
    s.body.querySelectorAll('[readonly]').forEach(n=>n.onclick=()=>n.select());
  }
  function render(s){
    s.body.onchange=null;s.body.scrollTop=0;
    s.dialog.querySelector('#chainTitle').textContent=s.data.project?.name||s.id;
    s.dialog.dataset.mode=s.view;
    s.dialog.classList.toggle('chain-readonly',!!s.readOnly);
    s.dialog.querySelector('.chain-top small').textContent=s.view==='invite'?partnerLabel():s.view==='permissions'?t('permissions'):s.view==='review'?t('counter'):t('heading');
    if(s.view==='invite'||s.view==='permissions')return compose(s);
    if(s.view==='comment')return addComment(s);
    if(s.view==='scenario')return scenario(s);
    if(s.view==='review')return review(s);
    if(['revoke','remind'].includes(s.view)){
      s.body.innerHTML='<h3>'+actionLabel(s.view)+'?</h3><p>'+esc(party(s.item))+' · '+esc(s.item.email)+'</p>'+
        (s.view==='revoke'&&(s.item.permissions?.reshare||s.data.invites.some(i=>i.parentId===s.item.id&&!closed(i)))?
          '<p class="chain-notice chain-error" data-cascade>'+cascade()+'</p>':'')+'<div class="chain-actions">'+
        btn(t('cancel'),'back')+btn(actionLabel(s.view),'confirm-'+s.view,s.view==='revoke'?'chain-danger':'chain-primary')+'</div>';return;
    }
    dashboard(s);
  }
  Object.assign(shared,{attach,detach,open,supported});
})();
