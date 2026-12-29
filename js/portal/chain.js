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
  const login=method=>'https://www.cws-planning.com/inloggen/#cws-open?'+new URLSearchParams({next:href(inviteId),method});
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
  function taskRow(r,index){
    const name=esc(r.title);
    return '<article class="chain-row" data-rix="'+index+'"><div class="chain-line"><h3>'+name+'</h3>'+pill(r.status)+'</div>'+detail(r)+
      (r.unavailable?'<strong>'+word('Taak niet meer beschikbaar','Task no longer available','Aufgabe nicht mehr verfügbar')+'</strong>':
       '<label>'+word('Jouw reactie','Your response','Ihre Antwort')+'<select data-reply aria-label="'+esc(t('respond')+' · '+r.title)+'"><option value="">'+optional+
       '</option>'+Object.entries(label).map(([v,text])=>'<option value="'+v+'">'+text+'</option>').join('')+'</select></label>'+
       '<div class="chain-grid" data-dates hidden><label>'+t('start')+'<input type="date" data-start value="'+esc(r.proposedStart||r.start)+'"></label>'+
       '<label>'+t('end')+'<input type="date" data-end value="'+esc(r.proposedEnd||r.end)+'"></label></div>'+
       '<label data-comment hidden>'+t('reason')+'<textarea data-reason rows="2" maxlength="1000"></textarea></label>')+'</article>';
  }
  function form(i) {
    const canRespond=i.tasks.some(r=>!r.unavailable);
    return '<form id="chainResponses" class="chain-card chain-form"><div class="chain-line"><h2>'+word('Werkzaamheden','Tasks','Aufgaben')+'</h2>'+
      (canRespond?'<div class="chain-actions">'+btn(word('Alles akkoord','Agree to all','Allem zustimmen'),'all')+btn(label.declined,'decline','chain-danger')+'</div>':'')+'</div>'+
      '<p>'+word('Kies per taak een reactie. Taken zonder nieuwe keuze blijven ongewijzigd.','Respond by task. Tasks without a new response stay unchanged.','Pro Aufgabe antworten. Aufgaben ohne neue Antwort bleiben unverändert.')+'</p>'+
      i.tasks.map(taskRow).join('')+(canRespond?'<div class="chain-actions chain-sticky"><output id="chainCount" aria-live="polite"></output>'+
      '<button class="chain-btn chain-primary" type="submit">'+submit+'</button></div>':'')+'</form>';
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
    const i=data.invite;current=data;dirty=false;stale=false;
    if(!inviteId){inbox(data);return;}
    root.innerHTML=actions+'<div role="status" id="chainNotice" class="chain-notice" '+(message?'':'hidden')+'>'+esc(message)+'</div>'+
      '<section class="chain-card"><small>'+esc(i.companyName)+' · '+t('heading')+'</small><div class="chain-line"><h1>'+esc(i.projectName)+'</h1>'+pill(i.status)+'</div>'+
      '<p>'+esc(party(i))+(i.expiresAt?' · '+t('expires')+' '+fmt(i.expiresAt,true):'')+'</p><p>'+t('free')+'</p></section>'+
      form(i)+importForm(data)+(i.history?.length?'<section class="chain-card">'+history(i)+'</section>':'');
    targetProjects();
    const count=root.querySelector('#chainCount');
    if(count)count.textContent='0 / '+i.tasks.filter(r=>!r.unavailable).length;
  }
  function notice(message){
    const box=root.querySelector('#chainNotice');
    if(!box)return;
    box.textContent=message||t('error');box.className='chain-notice chain-error';box.hidden=false;
    box.scrollIntoView({block:'nearest'});
  }
  function updateRow(select){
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
    dirty=!!root.querySelector('[data-reply] option:checked:not([value=""])');
    const count=root.querySelector('#chainCount');
    if(count)count.textContent=[...root.querySelectorAll('[data-reply]')].filter(s=>s.value).length+' / '+current.invite.tasks.filter(x=>!x.unavailable).length;
  }
  async function load({automatic=false,body=null}={}){
    if(busy||document.hidden&&automatic)return;
    busy=true;
    if(!automatic){
      root.setAttribute('aria-busy','true');root.inert=true;language.disabled=true;
      if(!current)root.textContent=t('loading');
    }
    try{
      let message='';
      if(body){
        const result=await api({},body);
        message=body.action==='import'?t('import'):word('Je reactie is opgeslagen.','Your response has been saved.','Ihre Antwort wurde gespeichert.');
        if(result.syncStatus==='paused')message+=' '+word('Synchronisatie gepauzeerd.','Sync paused.','Synchronisierung pausiert.');
        dirty=false;stale=false;
      }
      const data=await api(inviteId?{inviteId}:{inbox:1});
      if(automatic&&current&&inviteId){
        if(data.invite.revision!==current.invite.revision){
          if(dirty){stale=true;notice(t('stale'));return;}
        }else{
          if(JSON.stringify(data.targets)!==JSON.stringify(current.targets)){
            current.targets=data.targets;const panel=root.querySelector('.chain-import');const wasOpen=panel?.open;
            if(panel)panel.outerHTML=importForm(current);
            if(wasOpen)root.querySelector('.chain-import').open=true;
            targetProjects();
          }
          return;
        }
      }
      show(data,message);
      if(body)root.scrollIntoView({block:'start'});
    }catch(error){
      if(['CHAIN_CHANGED','STATE_VERSION_CONFLICT'].includes(error.code))stale=true;
      if(current&&inviteId&&error.code==='CHAIN_SUBSCRIPTION_REQUIRED'){
        current.targets=[];const panel=root.querySelector('.chain-import');if(panel)panel.outerHTML=importForm(current);
        root.querySelector('.chain-import').open=true;notice(error.message);
      }else if(current&&inviteId&&![401,403,404,410].includes(error.status))notice(error.message);
      else{current=null;dirty=false;errorPage(error);}
    }finally{busy=false;root.inert=false;language.disabled=false;root.setAttribute('aria-busy','false');}
  }
  language.onchange=()=>{
    if(dirty&&!window.confirm(changed)){language.value=lang();return;}
    const url=new URL(location.href);url.searchParams.set('lang',language.value);location.assign(url);
  };
  root.addEventListener('click',e=>{
    const action=e.target.closest('[data-action]')?.dataset.action;
    if(!action)return;
    if(action==='refresh'){if(!dirty||window.confirm(changed))void load();return;}
    if(!['all','decline'].includes(action))return;
    if(dirty&&!window.confirm(changed))return;
    for(const input of root.querySelectorAll('[data-reply]')){
      input.value=action==='all'?'accepted':'declined';updateRow(input);
    }
    root.querySelector('#chainCount')?.scrollIntoView({block:'nearest'});
  });
  root.addEventListener('input',e=>{
    const row=e.target.closest('[data-rix]');
    if(row)updateRow(row.querySelector('[data-reply]'));
    if(e.target.name==='company')targetProjects();
  });
  root.addEventListener('submit',e=>{
    e.preventDefault();
    if(!current||busy)return;
    if(stale){notice(t('stale'));return;}
    const revision=current.invite.revision;
    if(e.target.id==='chainImport'){
      if(dirty){notice(word('Verstuur eerst je reactie.','Send your response first.','Zuerst die Antwort senden.'));return;}
      const {company,project}=e.target.elements;
      if(company.value)void load({body:{action:'import',inviteId,revision,targetCompanyId:company.value,targetProjectId:project.value}});
      return;
    }
    const responses=[];
    for(const input of root.querySelectorAll('[data-reply]')){
      if(!input.value)continue;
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
