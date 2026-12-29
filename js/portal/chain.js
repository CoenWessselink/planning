// Recipient view. Company membership is not required for any response.
// Import is a separate, explicit action against a server-authorized destination.
(() => {
  'use strict';
  const {lang,word,esc,t,pill,party,href,fmt,range,detail,history,btn,api}=window.CWSChain;
  const root=document.getElementById('chainGuest'),language=document.getElementById('chainLanguage');
  const inviteId=new URL(location.href).searchParams.get('inviteId')||'';
  // A signed-in user can have opened the invitation under a different address.
  // Choosing a provider explicitly prevents the chooser from auto-resuming the
  // same wrong account. The return destination stays in the URL fragment.
  const login=method=>'https://www.cws-planning.com/inloggen/#cws-open?'+new URLSearchParams({next:replyTarget(),method});
  const trial='https://www.cws-planning.com/inloggen/?'+new URLSearchParams({next:'/beheer/?trial=1&guided=1&lang='+lang()});
  const purchase='https://www.cws-planning.com/betalen/?lang='+lang();
  let current=null,busy=false,dirty=false,stale=false;
  const heading=inviteId?t('heading'):t('inbox');
  language.value=lang();document.documentElement.lang=lang();document.title=heading+' · CWS Planning';
  const targetText=word('Overnemen in eigen planning','Import into my schedule','In eigenen Plan übernehmen');
  const retry=btn(t('refresh'),'refresh');
  const account=word('Inloggen met het uitgenodigde e-mailadres','Sign in with the invited email address','Mit der eingeladenen E-Mail-Adresse anmelden');
  const label={
    accepted:t('accept'),counter:t('counter'),rejected:t('rejected'),declined:word('Ik doe niet mee','I will not participate','Ich nehme nicht teil')
  };
  const msg=word('Kies voor minstens één taak een reactie.','Choose a response for at least one task.','Für mindestens eine Aufgabe eine Antwort wählen.');
  const changed=word('Je hebt nog niet verstuurde reacties. Wil je die wissen?','Discard your unsent responses?','Nicht gesendete Antworten verwerfen?');
  const submit=word('Reactie versturen','Send response','Antwort senden');
  const optional=word('Niet wijzigen','Leave unchanged','Unverändert lassen');
  const link=(url,text,primary=false)=>'<a class="chain-btn'+(primary?' chain-primary':'')+'" rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+text+' ↗</a>';
  const actions='<div class="chain-line"><a class="chain-link" href="'+esc(href())+'">← '+t('inbox')+'</a>'+retry+'</div>';
  function errorPage(error){
    const denied=[401,403,404].includes(error.status)||!error.status;
    const methods=[
      ['code',word('CWS-code','CWS code','CWS-Code')],
      ['mail',word('CWS-wachtwoord','CWS password','CWS-Passwort')],
      ['google','Google'],['passkey','Passkey']
    ];
    root.innerHTML='<section class="chain-card"><h1>'+heading+'</h1><p role="alert">'+esc(error.status?error.message:t('error'))+'</p>'+
      (denied?'<p>'+account+'</p><div class="chain-actions">'+methods.map(([key,title])=>
        '<a class="chain-btn" data-chain-login="'+key+'" href="'+esc(login(key))+'">'+title+'</a>').join('')+'</div>':'')+retry+'</section>';
  }
  function inbox(data){
    root.innerHTML='<section class="chain-card"><div class="chain-line"><h1>'+heading+'</h1>'+retry+'</div><p>'+t('free')+'</p>'+
      (data.invites.map(i=>'<a class="chain-row chain-line" href="'+esc(href(i.id))+'"><span><strong>'+esc(i.projectName)+'</strong><small>'+
        esc(i.companyName)+(i.taskCount!=null?' · '+esc(i.taskCount)+' '+word('taken','tasks','Aufgaben'):'')+'</small></span>'+pill(i.status)+'</a>').join('')||'<p class="chain-empty">'+t('empty')+'</p>')+'</section>';
  }
  const guestName=word('Gast','Guest','Gast');
  document.getElementById('guestHeader').textContent=word('Gedeelde planning','Shared schedule','Geteilter Plan');
  const commentTitle=word('Opmerking','Comment','Kommentar');
  const commentPost=word('Opmerking plaatsen','Post comment','Kommentar senden');
  const counterSend=word('Tegenvoorstel versturen','Send counterproposal','Gegenvorschlag senden');
  const calcLabel=word('Voorstel doorrekenen','Preview impact','Auswirkungen prüfen');
  const answerLabel=word('Mijn reactie','My response','Meine Antwort');
  const initial=new URL(location.href).searchParams;
  let mailAction=initial.has('choice'),focusId='',drafts=new Map(),seq=0,preview=null;
  const rights=i=>({respond:true,comment:true,counter:true,print:false,reshare:false,...i.permissions});
  const options=i=>Object.entries(label).filter(([v])=>v==='counter'?rights(i).counter:rights(i).respond);
  function replyTarget(){
    const url=new URL(href(inviteId),location.origin);
    if(mailAction)for(const key of ['task','revision','choice']){
      const value=initial.get(key);
      if(value&&value.length<=160)url.searchParams.set(key,value);
    }
    return url.pathname+url.search;
  }
  const shareLabel=word('Verder delen','Share onwards','Weiterteilen');
  const revokeLabel=word('Toegang intrekken','Revoke access','Zugriff widerrufen');
  const childName=child=>party(child)||word('Partner','Partner','Partner');
  // The API returns just this branch. Traverse it from the invited party so
  // an orphaned entry can never accidentally appear as a direct invitation.
  function branch(i,open=false){
    const children=new Map(),seen=new Set([i.id]),rows=[];
    for(const child of i.children||[]){
      if(!children.has(child.parentId))children.set(child.parentId,[]);
      children.get(child.parentId).push(child);
    }
    const stack=[{node:i,depth:0}];
    while(stack.length){
      const {node,depth,parent}=stack.pop();
      if(depth){
        if(seen.has(node.id))continue;
        seen.add(node.id);
        const tasks=node.tasks||[];
        const title=childName(node),count=node.taskCount??tasks.length;
        rows.push('<details data-child-id="'+esc(node.id)+'" class="guest-level-'+Math.min(3,depth)+'">'+
          '<summary><span><b>'+esc(title)+'</b><small>'+esc(count)+' '+(count===1?word('taak','task','Aufgabe'):word('taken','tasks','Aufgaben'))+
          (depth>1?' · '+word('via ','via ','über ')+esc(childName(parent)):'')+'</small></span>'+pill(node.status)+'</summary>'+
          '<div class="guest-child-tasks">'+tasks.map(task=>'<div class="chain-line"><span>'+esc(task.title)+'</span>'+pill(task.status)+'</div>').join('')+
          (depth===1?btn(revokeLabel,'undelegate','chain-danger'):'')+'</div></details>');
      }
      const list=children.get(node.id)||[];
      for(let j=list.length-1;j>=0;j--)stack.push({node:list[j],depth:depth+1,parent:node});
    }
    return '<details id="guestTree"'+(open?' open':'')+'><summary>'+word('Mijn keten','My partners','Meine Partner')+
      ' <span>('+rows.length+')</span></summary><div class="guest-branch"><strong>'+esc(party(i))+' · '+word('Jij','You','Sie')+'</strong>'+
      (rows.join('')||'<small>'+word('Je hebt nog geen partner uitgenodigd.','You have not invited any partners yet.','Sie haben noch keine Partner eingeladen.')+'</small>')+
      '</div></details>';
  }
  function delegation(i){
    const tasks=i.tasks.filter(task=>!task.unavailable);
    const canShare=rights(i).reshare&&tasks.length;
    if(!canShare&&!i.children?.length)return '';
    return '<section class="guest-delegation">'+branch(i)+
      (canShare?btn(shareLabel,'delegate','chain-primary'):'')+'</section>';
  }
  function openDelegate(i){
    if(!rights(i).reshare||root.querySelector('#guestDelegate'))return;
    const dialog=document.createElement('dialog');
    dialog.className='guest-delegate-dialog';
    dialog.setAttribute('aria-labelledby','guestDelegateTitle');
    const tasks=i.tasks.filter(task=>!task.unavailable);
    dialog.innerHTML='<form class="chain-form" id="guestDelegate" autocomplete="off">'+
      '<h2 id="guestDelegateTitle">'+shareLabel+' · '+esc(i.projectName)+'</h2>'+
      '<p>'+word('Kies welke taken je partner krijgt. De projectbeheerder ziet wie je uitnodigt en hoe je partner reageert.',
        'Select tasks for your partner. The project manager sees who you invite and how they respond.',
        'Wählen Sie Aufgaben für Ihren Partner. Die Projektleitung sieht, wen Sie einladen und wie Ihr Partner antwortet.')+'</p>'+
      '<div class="chain-grid"><label>'+word('Bedrijf','Company','Unternehmen')+'<input name="externalCompany" maxlength="140" placeholder="'+
      word('Aanbevolen voor het overzicht','Recommended for the overview','Für die Übersicht empfohlen')+'"></label>'+
      '<label>'+word('Contactpersoon','Contact name','Kontaktperson')+'<input name="displayName" maxlength="100"></label>'+
      '<label>'+word('E-mailadres','Email','E-Mail')+' *<input name="email" type="email" required maxlength="254"></label>'+
      '<label>'+word('Taal uitnodiging','Email language','Einladungssprache')+'<select name="lang">'+
      ['nl','en','de'].map((l,n)=>'<option value="'+l+'"'+(lang()===l?' selected':'')+'>'+['Nederlands','English','Deutsch'][n]+'</option>').join('')+'</select></label></div>'+
      '<fieldset><legend>'+word('Taken delen','Tasks to share','Aufgaben teilen')+'</legend>'+
      (tasks.length>1?'<label class="chain-check"><input type="checkbox" name="all">'+word('Alle taken','All tasks','Alle Aufgaben')+'</label>':'')+
      '<div class="guest-share-tasks">'+tasks.map(task=>'<label class="chain-check"><input type="checkbox" name="taskIds" value="'+esc(task.id)+'"><span>'+
      esc(task.title)+'</span><small>'+esc(range(task))+'</small></label>').join('')+'</div></fieldset>'+
      '<label class="chain-check guest-reshare"><input type="checkbox" name="reshare" checked>'+
      word('Deze partner mag de gekozen taken ook verder delen','Allow this partner to share the selected tasks onwards','Dieser Partner darf die ausgewählten Aufgaben weiterteilen')+'</label>'+
      (i.expiresAt?'<small>'+t('expires')+' '+fmt(i.expiresAt,true)+'</small>':'')+
      '<div role="alert" class="chain-notice chain-error" hidden></div>'+
      '<div class="chain-line">'+btn(t('cancel'),'cancel-delegate')+'<button type="submit" class="chain-btn chain-primary">'+
      word('Uitnodiging versturen','Send invitation','Einladung senden')+'</button></div></form>';
    dialog.onclose=()=>{dialog.remove();if(stale&&!busy)notice(t('stale'));};
    root.append(dialog);
    dialog.showModal();
  }
  function revokeChild(i,button){
    const id=button.closest('[data-child-id]')?.dataset.childId;
    const child=i.children?.find(c=>c.id===id&&c.parentId===i.id);
    if(!child)return;
    const name=childName(child);
    if(!window.confirm(word('Toegang intrekken voor '+name+' en alle partners daaronder?',
      'Revoke access for '+name+' and all partners below them?',
      'Zugriff für '+name+' und alle nachgeordneten Partner widerrufen?')))return;
    void load({body:{action:'undelegate',inviteId,revision:i.revision,childId:id,childRevision:child.revision}});
  }
  function taskRow(r,index){
    const choices=options(current.invite);
    return '<article class="chain-row guest-task" data-rix="'+index+'"><div class="chain-line"><h3>'+esc(r.title)+'</h3>'+pill(r.status)+'</div>'+detail(r)+
      (r.unavailable?'<strong>'+word('Taak niet meer beschikbaar','Task no longer available','Aufgabe nicht mehr verfügbar')+'</strong>':!choices.length?'':
       '<label>'+word('Reageren op deze taak','Respond to this task','Auf diese Aufgabe antworten')+'<select data-reply aria-label="'+esc(t('respond')+' · '+r.title)+'"><option value="">'+optional+
       '</option>'+choices.map(([v,text])=>'<option value="'+v+'">'+text+'</option>').join('')+'</select></label>'+
       '<div class="chain-grid" data-dates hidden><label>'+t('start')+'<input type="date" data-start disabled value="'+esc(r.proposedStart||r.start)+'"></label>'+
       '<label>'+t('end')+'<input type="date" data-end disabled value="'+esc(r.proposedEnd||r.end)+'"></label></div>'+
       '<label data-comment hidden>'+t('reason')+'<textarea data-reason rows="2" maxlength="1000"></textarea></label>')+'</article>';
  }
  function form(i) {
    const canRespond=i.tasks.some(r=>!r.unavailable)&&options(i).length;
    return '<section id="guestPanel"><div class="guest-head"><h2>'+answerLabel+'</h2>'+
      '<label>'+t('task')+'<select id="guestTask">'+i.tasks.map((r,j)=>'<option value="'+j+'"'+(r.unavailable?' disabled':'')+'>'+esc(r.title)+'</option>').join('')+'</select></label>'+
      '<small id="chosenDates"></small></div>'+
      (rights(i).comment&&i.tasks.some(r=>!r.unavailable)?'<form id="guestComment"><label><span>'+commentTitle+' · '+esc(i.companyName)+'</span>'+
        '<textarea id="standaloneNote" rows="2" required maxlength="1000"></textarea></label>'+
        '<button type="submit" class="chain-btn">'+commentPost+'</button><output id="guestCommentStatus" aria-live="polite"></output></form>':'')+
      '<form id="chainResponses" class="chain-form"><div class="guest-list">'+i.tasks.map(taskRow).join('')+'</div>'+
      (canRespond?'<div class="guest-buttons">'+(rights(i).respond?'<div class="chain-actions">'+btn(word('Alles akkoord','Agree to all','Allem zustimmen'),'all')+btn(label.declined,'decline','chain-danger')+'</div>':'')+
      '<div data-preview hidden>'+btn(calcLabel,'simulate')+'<output id="simulateResult" aria-live="polite"></output></div>'+
      '<div class="guest-submit"><output id="chainCount" aria-live="polite"></output>'+
      '<button class="chain-btn chain-primary" type="submit">'+submit+'</button></div></div>':'')+'</form></section>';
  }
  function rowOf(id){
    const n=current.invite.tasks.findIndex(r=>r.id===id);
    return root.querySelector('[data-rix="'+n+'"]');
  }
  const dirtyChoices=()=>[...root.querySelectorAll('[data-reply]')].filter(s=>s.value);
  const recalcDirty=()=>{dirty=!!dirtyChoices().length||[...drafts.values()].some(Boolean);};
  function focusTask(id,fromChart=false){
    const i=current.invite,k=i.tasks.findIndex(r=>r.id===id&&!r.unavailable);
    if(k<0)return;
    const r=i.tasks[k];
    focusId=id;
    root.querySelector('#guestTask').value=String(k);
    root.querySelector('#chosenDates').textContent=t('original')+' · '+range(r);
    const input=root.querySelector('#standaloneNote');
    if(input){
      input.value=drafts.get(id)||'';
      input.setCustomValidity('');
      root.querySelector('#guestCommentStatus').textContent='';
    }
    for(const row of root.querySelectorAll('[data-rix]'))row.classList.toggle('guest-current',+row.dataset.rix===k);
    root.querySelector('.guest-list').scrollTop=0;
    if(fromChart)root.querySelector('#guestPanel').scrollIntoView({block:'nearest'});
  }
  function proposed(){
    return dirtyChoices().filter(s=>s.value==='counter').map(s=>{
      const row=s.closest('[data-rix]');
      return {id:current.invite.tasks[+row.dataset.rix].id,start:row.querySelector('[data-start]').value,end:row.querySelector('[data-end]').value};
    }).filter(x=>x.start&&x.end&&x.start<=x.end);
  }
  function chart(){
    const el=root.querySelector('#guestTimeline');
    if(!el||!window.CWSChainTimeline||!current?.invite)return;
    const i=current.invite,changes=proposed();
    window.CWSChainTimeline.render(el,{tasks:i.tasks.map(r=>({...r,partner:word('Mijn taak','My task','Meine Aufgabe')+' · '+party(i)})),contextTasks:(i.contextTasks||[]).map(r=>({...r,partner:word('Ter inzage','View only','Nur Ansicht')})),lang:lang(),selectedId:focusId,
      ...(changes.length?{changes:preview?.changes||changes,impacts:preview?.impacts||[]}:{}),
      onSelect:id=>{if(i.tasks.some(r=>r.id===id&&!r.unavailable)){focusTask(id,true);chart();}},
      onMove:rights(i).counter?(id,start,end)=>{
        const row=rowOf(id),input=row?.querySelector('[data-reply]');
        if(!input||busy||stale)return;
        focusTask(id,true);
        input.value='counter';
        row.querySelector('[data-start]').value=start;
        row.querySelector('[data-end]').value=end;
        updateRow(input);
      }:undefined
    });
  }
  async function simulate(){
    if(stale||busy){if(stale)notice(t('stale'));return;}
    const changes=proposed(),box=root.querySelector('#simulateResult');
    if(!changes.length||!root.querySelector('#chainResponses').reportValidity())return;
    const generation=++seq;
    box.classList.remove('has-overlap');
    box.textContent=t('busy');
    try{
      const data=await api({},{action:'simulate',inviteId,revision:current.invite.revision,changes});
      if(generation!==seq||!box.isConnected)return;
      preview=data;
      const lines=(data.impacts||[]).map(r=>r.title+' · '+range({start:r.oldStart,end:r.oldEnd})+' → '+range(r));
      const overlaps=(data.impacts||[]).filter(r=>changes.some(c=>c.id!==r.id&&c.start<=r.oldEnd&&c.end>=r.oldStart));
      box.classList.toggle('has-overlap',overlaps.length>0);
      const warning=overlaps.length?word('Overlap met ','Overlap with ','Überschneidung mit ')+overlaps.map(r=>r.title).join(', ')+'\n':'';
      box.textContent=warning+[word('Gedeelde vervolgtaken','Shared follow-up tasks','Geteilte Folgeaufgaben')+' ('+lines.length+')',...lines].join('\n');
      chart();
    }catch(error){
      if(generation!==seq||!box.isConnected)return;
      if(['CHAIN_CHANGED','STATE_VERSION_CONFLICT'].includes(error.code)){stale=true;notice(t('stale'));}
      if([401,403,404,410].includes(error.status)){void load();return;}
      box.textContent=error.message||t('error');
    }
  }
  function importForm(data){
    const i=data.invite,targets=data.targets||[];
    const accepted=i.tasks.filter(r=>!r.unavailable&&r.status==='accepted');
    const sync=i.syncStatus==='paused'?'<p class="chain-notice chain-error">'+word('Synchronisatie gepauzeerd. Controleer je eigen planning voordat je opnieuw overneemt.','Sync paused. Check your own schedule before importing again.','Synchronisierung pausiert. Prüfen Sie vor der erneuten Übernahme Ihren Plan.')+'</p>':
      i.syncStatus==='synced'?'<p class="chain-notice">'+word('Gesynchroniseerd','Synced','Synchronisiert')+'</p>':'';
    const target=targets.find(c=>c.companyId===i.targetCompanyId);
    const full=i.imported&&i.syncStatus!=='paused'&&accepted.every(r=>i.importedTaskIds?.includes(r.id));
    const action=targets.length?'<p>'+word('Alleen taken met akkoord worden gekoppeld. Controleer het doelproject.','Only agreed tasks are linked. Check the destination project.','Nur bestätigte Aufgaben werden verknüpft. Bitte Zielprojekt prüfen.')+'</p>'+
      (accepted.length?'<details><summary>'+t('accepted')+' ('+accepted.length+')</summary>'+accepted.map(r=>'<p>'+esc(r.title)+' · '+range(r)+'</p>').join('')+'</details>':'')+
      '<form class="chain-form" id="chainImport"><div class="chain-grid"><label>'+word('Eigen bedrijf','My company','Eigenes Unternehmen')+
      '<select name="company" required '+(target?'disabled':'')+'>'+(!target&&targets.length>1?'<option value="">—</option>':'')+
      targets.map(c=>'<option value="'+esc(c.companyId)+'"'+(target===c?' selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select></label>'+
      '<label>'+word('Doelproject','Destination project','Zielprojekt')+'<select name="project"></select></label></div>'+
      (accepted.length?(full?'<p>'+t('import')+' · '+esc((i.importedTaskIds||[]).length)+'</p>':'<button type="submit" class="chain-btn chain-primary">'+targetText+'</button>'):
        '<p>'+word('Geef eerst akkoord op een taak.','Agree to a task first.','Zuerst einer Aufgabe zustimmen.')+'</p>')+'</form>':
      '<p>'+word('Om taken over te nemen moet je beheerder of planner zijn bij een ander bedrijf met een actief abonnement.','To import tasks, you need to be an administrator or planner at another company with an active subscription.','Für die Übernahme ist eine Rolle als Administrator oder Planer in einer anderen Firma mit aktivem Abo erforderlich.')+'</p>'+
      '<div class="chain-actions">'+link(purchase,word('Abonnement afsluiten','Subscribe','Abo abschließen'),true)+
      link(trial,word('14 dagen gratis proberen','Try free for 14 days','14 Tage kostenlos testen'))+'</div>'+
      '<small>'+word('De proefperiode is om de app te verkennen. Na aankoop kun je deze uitnodiging vernieuwen.','The trial lets you explore the app. Refresh this invitation after subscribing.','Im Testzeitraum lernen Sie die App kennen. Nach dem Kauf diese Einladung aktualisieren.')+'</small>';
    return '<details class="chain-card chain-import"'+(i.imported||sync?' open':'')+'><summary>'+targetText+'</summary>'+sync+action+'</details>';
  }
  function targetProjects(){
    const form=root.querySelector('#chainImport');
    if(!form)return;
    const i=current.invite,select=form.elements.project;
    const target=current.targets.find(c=>c.companyId===form.elements.company.value);
    const fixed=!!(target&&i.targetCompanyId===target.companyId&&i.targetProjectId);
    select.replaceChildren(new Option(word('Nieuw project','New project','Neues Projekt'),''));
    for(const p of target?.projects||[])select.add(new Option(p.name,p.id));
    if(fixed){
      if(![...select.options].some(o=>o.value===i.targetProjectId))select.add(new Option(i.targetProjectId,i.targetProjectId));
      select.value=i.targetProjectId;
    }
    select.disabled=!target||fixed;
    const submit=form.querySelector('button');
    if(submit)submit.disabled=!target;
  }
  function show(data,message=''){
    const i=data.invite;current=data;dirty=false;stale=false;seq++;preview=null;
    if(!inviteId){inbox(data);return;}
    const first=i.tasks.find(r=>!r.unavailable),was=focusId;
    const mailTask=mailAction&&i.tasks.find(r=>!r.unavailable&&r.id===initial.get('task'));
    const mailChoice=initial.get('choice');
    const validMail=i.mailActions!==false&&mailTask&&String(i.revision)===initial.get('revision')&&options(i).some(([v])=>v===mailChoice&&v!=='declined');
    if(mailAction){
      message=validMail?word('Controleer je keuze en bevestig je reactie.','Check your selection and confirm your response.','Bitte prüfen und bestätigen Sie Ihre Antwort.'):
        word('Deze e-mail is verouderd. Bekijk de actuele planning en kies opnieuw.','This email is out of date. Review the current schedule and choose again.','Diese E-Mail ist veraltet. Prüfen Sie die aktuelle Planung und wählen Sie erneut.');
      mailAction=false;
      window.history.replaceState(null,'',href(inviteId));
    }
    document.getElementById('guestIdentity').textContent=[...new Set([i.displayName||i.email,i.externalCompany,guestName].filter(Boolean))].join(' · ');
    root.classList.add('guest-open');document.body.classList.toggle('guest-print',!!rights(i).print);
    root.innerHTML='<div class="chain-line guest-project"><div class="chain-actions"><h1>'+esc(i.projectName)+'</h1><span>'+
      word('Gedeeld door','Shared by','Geteilt von')+' <b>'+esc(i.companyName)+'</b>'+(i.invitedBy?' · '+word('via ','via ','über ')+esc(i.invitedBy):'')+'</span>'+pill(i.status)+'</div>'+
      '<div class="chain-actions">'+actions+(rights(i).print?btn(word('Afdrukken','Print','Drucken'),'print'):'')+'</div></div>'+
      '<div role="status" id="chainNotice" class="chain-notice" '+(message?'':'hidden')+'>'+esc(message)+'</div>'+
      delegation(i)+'<div class="guest-layout"><div class="guest-left">'+
      (i.message||i.respondBy||i.expiresAt?'<div class="guest-message">'+
       (i.message?'<p>'+esc(i.message)+'</p>':'')+
       (i.respondBy?'<strong>'+word('Reageren uiterlijk op','Respond by','Antwort bis')+' '+fmt(i.respondBy)+'</strong>':'')+
       (i.expiresAt?'<small>'+t('expires')+' '+fmt(i.expiresAt,true)+'</small>':'')+'</div>':'')+
      '<div id="guestTimeline"></div>'+
      '<p class="guest-policy">'+word('Alleen jij ziet je concept. De planning wijzigt pas na akkoord.','Only you can see your draft. Dates change only after approval.','Nur Sie sehen Ihren Entwurf. Termine ändern sich erst nach Zustimmung.')+'</p>'+
      '</div>'+form(i)+'</div>'+
      (i.history?.length?'<section class="chain-card">'+history(i)+'</section>':'')+
      '<p class="guest-policy">'+t('free')+'</p>'+importForm(data);
    targetProjects();
    const count=root.querySelector('#chainCount');
    if(count)count.textContent='0 / '+i.tasks.filter(r=>!r.unavailable).length;
    focusTask(mailTask?.id||i.tasks.find(r=>r.id===was&&!r.unavailable)?.id||first?.id);
    if(validMail){
      const pick=rowOf(mailTask.id).querySelector('[data-reply]');
      pick.value=mailChoice;updateRow(pick);
      pick.focus({preventScroll:true});
      if(matchMedia('(max-width:950px)').matches)root.querySelector('#guestPanel').scrollIntoView({block:'start'});
    }else chart();
  }
  function notice(message){
    const box=root.querySelector('#guestDelegate [role=alert]')||root.querySelector('#chainNotice');
    if(!box)return;
    box.textContent=message||t('error');box.className='chain-notice chain-error';box.hidden=false;
    box.scrollIntoView({block:'nearest'});
  }
  function updateRow(select,redraw=true){
    const row=select.closest('[data-rix]'),r=current.invite.tasks[+row.dataset.rix];
    const start=row.querySelector('[data-start]'),end=row.querySelector('[data-end]'),counter=select.value==='counter';
    row.querySelector('[data-dates]').hidden=!counter;
    row.querySelector('[data-comment]').hidden=!select.value;
    const reason=row.querySelector('[data-reason]');
    reason.required=select.value==='rejected';
    reason.setCustomValidity(reason.required&&!reason.value.trim()?word('Vul een toelichting in.','Please explain.','Bitte begründen.'): '');
    start.required=end.required=counter;
    if(r.milestone){end.value=start.value;end.readOnly=true;}
    end.min=counter?start.value:'';
    start.disabled=end.disabled=!counter;
    const unchanged=counter&&start.value===r.start&&end.value===r.end;
    start.setCustomValidity(unchanged?word('Kies een andere datum voor je voorstel.','Propose a different date.','Bitte ein anderes Datum vorschlagen.'):'');
    recalcDirty();
    if(!redraw)return;
    const count=root.querySelector('#chainCount'),picks=dirtyChoices();
    if(count)count.textContent=picks.length+' / '+current.invite.tasks.filter(x=>!x.unavailable).length;
    const previewBox=root.querySelector('[data-preview]');
    if(previewBox){
      previewBox.hidden=!picks.some(s=>s.value==='counter');
      root.querySelector('#simulateResult').textContent='';
    }
    const send=root.querySelector('#chainResponses button[type=submit]');
    if(send)send.textContent=picks.length===1&&picks[0].value==='counter'?counterSend:submit;
    preview=null;seq++;
    chart();
  }
  function saveSelections(){
    return dirtyChoices().map(select=>{
      const row=select.closest('[data-rix]');
      return {id:current.invite.tasks[+row.dataset.rix].id,choice:select.value,start:row.querySelector('[data-start]').value,
        end:row.querySelector('[data-end]').value,reason:row.querySelector('[data-reason]').value};
    });
  }
  function restoreSelections(list){
    let last;
    for(const entry of list){
      const row=rowOf(entry.id),pick=row?.querySelector('[data-reply]');
      if(!pick)continue;
      pick.value=entry.choice;
      if(pick.value!==entry.choice)continue;
      row.querySelector('[data-start]').value=entry.start;
      row.querySelector('[data-end]').value=entry.end;
      row.querySelector('[data-reason]').value=entry.reason;
      updateRow(pick,false);last=pick;
    }
    if(last)updateRow(last);else recalcDirty();
  }
  async function load({automatic=false,body=null}={}){
    if(busy||document.hidden&&automatic)return;
    busy=true;
    if(!automatic){
      root.setAttribute('aria-busy','true');root.inert=true;language.disabled=true;
      if(!current)root.textContent=t('loading');
    }
    const delegationAction=['delegate','undelegate'].includes(body?.action);
    try{
      let message='',result=null;
      const selection=body?.action==='comment'||delegationAction?saveSelections():[];
      if(body){
        result=await api({},body);
        if(body.action==='delegate'){
          message=word('Partner uitgenodigd.','Partner invited.','Partner eingeladen.');
          root.querySelector('.guest-delegate-dialog')?.close();
        }else if(body.action==='undelegate'){
          message=word('Toegang voor deze tak ingetrokken.','Access revoked for this branch.','Zugriff für diesen Zweig widerrufen.');
        }else if(body.action==='comment'){
          drafts.delete(body.taskId);
          message=word('Opmerking geplaatst.','Comment posted.','Kommentar gesendet.');
        }else message=body.action==='import'?t('import'):word('Je reactie is opgeslagen.','Your response has been saved.','Ihre Antwort wurde gespeichert.');
        if(result.syncStatus==='paused')message+=' '+word('Synchronisatie gepauzeerd.','Sync paused.','Synchronisierung pausiert.');
        if(result.deliveryStatus&&result.deliveryStatus!=='sent')message+=' '+word('E-mailverzending is niet bevestigd.','Email dispatch was not confirmed.','E-Mail-Versand nicht bestätigt.');
        stale=true;
      }
      const data=await api(inviteId?{inviteId}:{inbox:1});
      if(automatic&&current&&inviteId){
        if(data.invite.revision!==current.invite.revision){
          if(dirty||root.querySelector('#guestDelegate')){stale=true;notice(t('stale'));return;}
        }else{
          if(JSON.stringify(data.invite.children)!==JSON.stringify(current.invite.children)){
            current.invite.children=data.invite.children;
            const tree=root.querySelector('#guestTree');
            if(tree){
              const open=new Set([...tree.querySelectorAll('[data-child-id][open]')].map(el=>el.dataset.childId));
              tree.outerHTML=branch(current.invite,tree.open);
              for(const el of root.querySelectorAll('#guestTree [data-child-id]'))el.open=open.has(el.dataset.childId);
            }
          }
          if(JSON.stringify(data.invite.contextTasks)!==JSON.stringify(current.invite.contextTasks)){
            current.invite.contextTasks=data.invite.contextTasks;preview=null;seq++;
            const output=root.querySelector('#simulateResult');
            if(output)output.textContent='';
            chart();
          }
          if(JSON.stringify(data.targets)!==JSON.stringify(current.targets)){
            current.targets=data.targets;const panel=root.querySelector('.chain-import');const wasOpen=panel?.open;
            if(panel)panel.outerHTML=importForm(current);
            if(wasOpen)root.querySelector('.chain-import').open=true;
            targetProjects();
          }
          return;
        }
      }
      const expected=result?.revision??(delegationAction?body.revision:null);
      const concurrent=body&&expected!=null&&expected!==data.invite?.revision;
      if(concurrent)message+=' '+t('stale');
      show(data,message);
      if(body){
        restoreSelections(concurrent?[]:selection);
        const tree=root.querySelector('#guestTree');
        if(tree&&delegationAction)tree.open=true;
        root.querySelector('#chainNotice')?.scrollIntoView({block:'nearest'});
      }
    }catch(error){
      if(['CHAIN_CHANGED','STATE_VERSION_CONFLICT'].includes(error.code))stale=true;
      if(delegationAction&&error.code==='CHAIN_FORBIDDEN'){
        notice(word('Controleer de ontvanger en of je deze taken nog mag delen.',
          'Check the recipient and whether you can still share these tasks.',
          'Prüfen Sie den Empfänger und ob Sie diese Aufgaben noch teilen dürfen.'));
      }else if(current&&inviteId&&error.code==='CHAIN_SUBSCRIPTION_REQUIRED'){
        current.targets=[];const panel=root.querySelector('.chain-import');if(panel)panel.outerHTML=importForm(current);
        root.querySelector('.chain-import').open=true;notice(error.message);
      }else if(current&&inviteId&&![401,403,404,410].includes(error.status))notice(error.message);
      else{current=null;dirty=false;drafts.clear();document.getElementById('guestIdentity').textContent='';errorPage(error);}
    }finally{busy=false;root.inert=false;language.disabled=false;root.setAttribute('aria-busy','false');}
  }
  language.onchange=()=>{
    if(dirty&&!window.confirm(changed)){language.value=lang();return;}
    const url=new URL(location.href);url.searchParams.set('lang',language.value);location.assign(url);
  };
  root.addEventListener('click',e=>{
    const action=e.target.closest('[data-action]')?.dataset.action;
    if(!action)return;
    if(action==='cancel-delegate'){root.querySelector('.guest-delegate-dialog')?.close();return;}
    if(action==='delegate'||action==='undelegate'){
      if(!current?.invite||busy)return;
      if(stale){notice(t('stale'));return;}
      if(action==='delegate')openDelegate(current.invite);
      else revokeChild(current.invite,e.target.closest('button'));
      return;
    }
    if(action==='refresh'){if(!dirty||window.confirm(changed)){drafts.clear();void load();}return;}
    if(action==='simulate'){void simulate();return;}
    if(action==='print'&&current?.invite&&rights(current.invite).print){window.print();return;}
    if(!['all','decline'].includes(action))return;
    if(dirtyChoices().length&&!window.confirm(changed))return;
    let last;
    for(const input of root.querySelectorAll('[data-reply]')){
      input.value=action==='all'?'accepted':'declined';
      input.closest('[data-rix]').querySelector('[data-reason]').value='';
      updateRow(input,false);last=input;
    }
    if(last)updateRow(last);
    root.querySelector('#chainCount')?.scrollIntoView({block:'nearest'});
  });
  root.addEventListener('input',e=>{
    if(e.target.form?.id==='guestDelegate'){
      const form=e.target.form,all=form.elements.all;
      if(all){
        const tasks=[...form.querySelectorAll('[name=taskIds]')];
        if(e.target===all)for(const task of tasks)task.checked=all.checked;
        all.checked=tasks.every(task=>task.checked);
        all.indeterminate=!all.checked&&tasks.some(task=>task.checked);
      }
      form.querySelector('[role=alert]').hidden=true;
      return;
    }
    if(e.target.id==='standaloneNote'){
      e.target.setCustomValidity('');
      drafts.set(focusId,e.target.value);recalcDirty();return;
    }
    if(e.target.id==='guestTask'){
      const id=current.invite.tasks[+e.target.value]?.id;focusTask(id);chart();return;
    }
    const row=e.target.closest('[data-rix]');
    if(row){
      const r=current.invite.tasks[+row.dataset.rix];
      const orderChanged=r.id!==focusId;
      if(orderChanged)focusTask(r.id);
      updateRow(row.querySelector('[data-reply]'),!e.target.hasAttribute('data-reason')||orderChanged);
    }
    if(e.target.name==='company')targetProjects();
  });
  root.addEventListener('submit',e=>{
    e.preventDefault();
    if(!current||busy)return;
    if(stale){notice(t('stale'));return;}
    const revision=current.invite.revision;
    if(e.target.id==='guestDelegate'){
      const fd=new FormData(e.target),taskIds=fd.getAll('taskIds');
      if(!rights(current.invite).reshare)return;
      if(!taskIds.length){
        notice(word('Kies minstens één taak.','Select at least one task.','Mindestens eine Aufgabe auswählen.'));
        e.target.querySelector('[name=taskIds]')?.focus();return;
      }
      void load({body:{action:'delegate',inviteId,revision,taskIds,email:fd.get('email').trim(),
        externalCompany:fd.get('externalCompany').trim(),displayName:fd.get('displayName').trim(),
        lang:fd.get('lang'),permissions:{reshare:fd.has('reshare')}}});return;
    }
    if(e.target.id==='guestComment'){
      if(!rights(current.invite).comment||!current.invite.tasks.some(r=>r.id===focusId&&!r.unavailable))return;
      const input=root.querySelector('#standaloneNote'),note=input.value.trim();
      if(!note){
        input.setCustomValidity(word('Vul een opmerking in.','Enter a comment.','Kommentar eingeben.'));
        input.reportValidity();return;
      }
      void load({body:{action:'comment',inviteId,revision,taskId:focusId,note}});return;
    }
    if(e.target.id==='chainImport'){
      if(dirty){notice(word('Verstuur eerst je reactie.','Send your response first.','Zuerst die Antwort senden.'));return;}
      const {company,project}=e.target.elements;
      if(company.value)void load({body:{action:'import',inviteId,revision,targetCompanyId:company.value,targetProjectId:project.value}});
      return;
    }
    const responses=[];
    for(const input of dirtyChoices()){
      const row=input.closest('[data-rix]'),r=current.invite.tasks[+row.dataset.rix];
      const dates=input.value==='counter'?{start:row.querySelector('[data-start]').value,end:row.querySelector('[data-end]').value}:{};
      responses.push({taskId:r.id,status:input.value,reason:row.querySelector('[data-reason]').value.trim(),...dates});
    }
    if(!responses.length){notice(msg);return;}
    void load({body:{action:'respond',inviteId,revision,responses}});
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load({automatic:true});});
  setInterval(()=>{if(current)void load({automatic:true});},45000);
  void load();
})();
