/* R20: company subscription view inside the existing Settings frame.
   The server owns entitlements, the charge, the renewal date and trial usage.
   Never add trial rights to the planning state or to local storage. */
(() => {
  'use strict';
  const shell=window.parent, company=shell.CWSCompany;
  const t=(nl,en,de)=>({en,de}[window.CWSLocale.get()] || nl);
  const title=t('Abonnement en modules','Subscription and modules','Abonnement und Module');
  const labels={
    capaciteit:t('Capaciteit','Capacity','Kapazität'),
    planbord:t('Planbord','Planning board','Plantafel'),
    complete:t('Compleet','Complete','Komplett')
  };
  const names={
    'gantt-month':'Gantt','gantt-year':'Gantt',
    'gantt-trial':t('Gantt · proefperiode','Gantt · trial','Gantt · Testphase'),
    'gantt-capacity-month':'Gantt + '+labels.capaciteit,
    'gantt-planboard-month':'Gantt + '+labels.planbord,
    'complete-month':labels.complete,'complete-year':labels.complete
  };
  const price=(cents)=>new Intl.NumberFormat(window.CWSLocale.locale(),{
    style:'currency',currency:'EUR',minimumFractionDigits:cents%100?2:0
  }).format(cents/100);
  const term=p=>p.interval==='year'?t('jaar','year','Jahr'):t('maand','month','Monat');
  const fmt=(p,vat=false)=>price(vat?p.totalCents:p.amountCents)+' / '+term(p);
  const date=(iso,withTime=false)=>!Number.isFinite(Date.parse(iso))?'—':
    new Intl.DateTimeFormat(window.CWSLocale.locale(),{dateStyle:'medium',timeZone:'Europe/Amsterdam',
      ...(withTime?{timeStyle:'short'}:{})}).format(Date.parse(iso));
  const owner=()=>company?.get?.();
  const available=()=>{
    const ctx=owner(),user=shell.CWS?.getCurrentUser?.();
    const url=new URL(shell.location.href),expected=url.searchParams.get('settings')==='modules'&&url.searchParams.get('expectedCompany');
    return !!((!expected||expected===ctx?.companyId)&&ctx?.companyId&&ctx.companyId!=='internal'&&ctx.email&&!ctx.supportSession&&!ctx.demoSession&&
      !ctx.company?.demo&&!shell.CWSDemo&&!company.planningOnly()&&!window.frameElement?.cwsSettingsPopupKey&&
      user?.role==='admin'&&user.email?.toLowerCase()===ctx.email.toLowerCase()&&!user.supportReadOnly&&
      user.accessScope!=='projects'&&shell.CWS.hasPermission('admin_settings')&&
      shell.document.body.dataset.companyBlocked!=='true');
  };
  function add(host,tag,cls='',text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    host.append(node);return node;
  }
  const action=(host,label,run,primary=false)=>{
    const b=add(host,'button','btn'+(primary?' primary':''),label);
    b.type='button';b.onclick=run;return b;
  };
  const settings=()=>document.getElementById('subscriptionModules');
  const changed=t('Vernieuw het overzicht om de actuele status te controleren.','Refresh the overview to check the latest status.','Aktualisieren Sie die Übersicht, um den aktuellen Status zu prüfen.');
  const failed=t('De abonnementsgegevens konden niet worden geladen.','The subscription could not be loaded.','Das Abonnement konnte nicht geladen werden.');
  const refresh=t('Vernieuwen','Refresh','Aktualisieren');
  const exc=t('excl. btw','excl. VAT','zzgl. MwSt.');
  const inc=t('incl. btw','incl. VAT','inkl. MwSt.');
  const route=()=>'/beheer/?'+new URLSearchParams({tab:'abonnement',expectedCompany:owner().companyId,lang:window.CWSLocale.get()});
  let busy=false,version=0;
  async function request(companyId,body){
    if(!available()||owner().companyId!==companyId)throw Error(changed);
    const response=await company.fetch('/api/billing/modules',{
      method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{})
    });
    const data=await response.json();
    if(!response.ok||!data?.ok||data.companyId!==companyId||!available()||owner().companyId!==companyId)
      throw Error(body?changed:failed);
    return data;
  }
  // An explicit choice opens a second confirmation with the actual recurring
  // price (including tax). A trial never submits a plan change or a checkout.
  function review(data,heading,summary,consent,body){
    if(busy||!available()||owner().companyId!==data.companyId)return;
    const modal=add(document.body,'dialog','sm-confirm');
    modal.setAttribute('aria-labelledby','smReviewTitle');
    add(modal,'h2','',heading).id='smReviewTitle';
    add(modal,'strong','',company.companyName());
    for(const text of summary)add(modal,'p','',text);
    const alert=add(modal,'p','sm-error');alert.role='alert';
    const footer=add(modal,'footer','sm-actions');
    const cancel=action(footer,t('Annuleren','Cancel','Abbrechen'),()=>modal.close());
    const submit=action(footer,consent,async()=>{
      if(busy||shell.CWSMobileView?.state().viewer)return;
      if(shell.CWSFormDrafts?.pending()||shell.CWS.hasPendingChanges?.()){
        alert.textContent=t('Sla de openstaande wijzigingen in je planning eerst op.','Save pending changes to your schedule first.','Speichern Sie zuerst die ausstehenden Planungsänderungen.');return;
      }
      busy=submit.disabled=cancel.disabled=true;
      alert.textContent=t('Bezig met verwerken…','Processing…','Wird verarbeitet…');
      try{
        const result=await request(data.companyId,body);
        modal.close();
        if(body.action==='change'){
          render(result,result.pendingChange?null:t('Je keuze is opgeslagen.','Your selection was saved.','Ihre Auswahl wurde gespeichert.'));
        }else{
          // Refresh the membership AND the server-filtered state before the
          // application exposes a newly activated or deactivated workspace.
          const url=new URL('/app/',shell.location.origin);
          url.search=new URLSearchParams({app:'instellingen',settings:'modules',expectedCompany:data.companyId,lang:window.CWSLocale.get()});
          if(!shell.CWS.hasPendingChanges?.()&&!shell.CWSFormDrafts?.pending())shell.location.assign(url.href);
          else render(result,t('Heropen de planning na het opslaan om je toegang te vernieuwen.','Save your work, then reopen the schedule to refresh access.','Speichern Sie Ihre Arbeit und öffnen Sie die Planung erneut.'));
        }
      }catch{
        // Provider delays can leave the outcome unknown. Refresh first and
        // never replay a write automatically.
        modal.close();await show(changed,true);
      }finally{busy=false;}
    },true);
    submit.dataset.moduleConfirm=body.action;
    modal.oncancel=e=>{if(busy)e.preventDefault();};
    modal.onclose=()=>modal.remove();
    modal.showModal();cancel.focus();
  }
  function trial(data,id,end=false){
    review(data,labels[id],end?[
      t('De proefperiode stopt direct. De gegevens blijven bewaard. Je kunt deze proefperiode niet opnieuw starten.',
        'The trial ends immediately. Your data is retained. You cannot restart this trial.',
        'Die Testphase endet sofort. Ihre Daten bleiben erhalten. Sie können diese Testphase nicht erneut starten.')
    ]:[
      t('Probeer deze module eenmalig 14 dagen met je bedrijf. Er volgt geen automatische betaling.',
        'Try this module once for 14 days with your company. No automatic charge follows.',
        'Testen Sie dieses Modul einmalig 14 Tage für Ihr Unternehmen. Es erfolgt keine automatische Abbuchung.'),
      t('Toegang tot de module vereist ook een actieve bedrijfsomgeving.','Access also requires an active company workspace.','Für den Zugriff benötigen Sie auch ein aktives Unternehmenskonto.')
    ],end?t('Proef stoppen','End trial','Test beenden'):t('Proef starten','Start trial','Test starten'),
    {action:end?'endTrial':'trial',moduleId:id});
  }
  function change(data,plan){
    const undo=plan.id===data.planId;
    review(data,undo?t('Wijziging intrekken','Undo scheduled change','Änderung zurücknehmen'):
      t('Pakket wijzigen','Change plan','Paket ändern'),[
      names[plan.id]+' · '+fmt(plan)+' '+exc,
      t('Automatische verlenging vanaf ','Automatic renewal from ','Automatische Verlängerung ab ')+date(data.changeDate)+' · '+fmt(plan,true)+' '+inc,
      t('Je huidige toegang loopt door tot de verlenging. Bij uitschakelen blijven je gegevens bewaard.',
        'Your current access continues until renewal. Data from disabled modules is retained.',
        'Ihr aktueller Zugang gilt bis zur Verlängerung. Daten deaktivierter Module bleiben erhalten.')
    ],t('Verlenging bevestigen','Confirm renewal','Verlängerung bestätigen'),
    {action:'change',planId:plan.id,expectedPlanId:data.scheduledPlanId||data.planId,
      expectedTotalCents:plan.totalCents,expectedDate:data.changeDate,confirm:true});
  }
  function sample(host,id){
    const detail=add(host,'details','sm-example');
    add(detail,'summary','',t('Voorbeeld bekijken','View example','Beispiel ansehen'));
    const example=add(detail,'div','sm-figure');
    if(id==='capaciteit'){
      add(example,'strong','',t('Montage · week 12','Assembly · week 12','Montage · Woche 12'));
      for(const [text,hours] of [[t('Beschikbaar','Available','Verfügbar'),80],[t('Benodigd','Required','Benötigt'),88]]){
        const row=add(example,'div','sm-row');
        add(row,'span','',text);add(row,'b','',hours+' h');
        const meter=add(row,'meter');meter.max=88;meter.value=hours;meter.setAttribute('aria-label',text);
      }
      add(example,'span','sm-shortage',t('Tekort van 8 uur','8 hours short','8 Stunden fehlen'));
    }else{
      const names=[t('Ma','Mon','Mo'),t('Di','Tue','Di'),t('Wo','Wed','Mi'),t('Do','Thu','Do'),t('Vr','Fri','Fr')];
      const board=add(example,'div','sm-board');
      for(const day of names)add(board,'span','',day);
      add(board,'b','',t('Ploeg A · hal','Team A · hall','Team A · Halle')).style.gridColumn='1/4';
      add(board,'b','',t('Kraan','Crane','Kran')).style.gridColumn='4/6';
      add(board,'b','',t('Ploeg B · dak','Team B · roof','Team B · Dach')).style.gridColumn='2/6';
    }
  }
  function render(data,message=''){
    const host=settings();
    host.replaceChildren();
    const plans=(data.plans||[]).filter(p=>Object.hasOwn(names,p.id)&&p.enabled&&
      Number.isSafeInteger(p.amountCents)&&p.amountCents>0&&Number.isSafeInteger(p.totalCents)&&p.totalCents>=p.amountCents);
    const find=id=>plans.find(p=>p.id===id);
    const current=find(data.planId);
    const year=data.planId?.endsWith('-year');
    const renewal=data.scheduledPlanId||data.planId;
    const top=add(host,'header','sm-heading');
    const head=add(top,'div');
    add(head,'h2','',title);
    add(head,'p','',company.companyName()+' · '+(data.modular?names[data.planId]:t('Huidig contract','Existing contract','Bestehender Vertrag'))+(current?' · '+fmt(current)+' '+exc:''));
    const links=add(top,'div','sm-actions');
    action(links,refresh,()=>show()).dataset.moduleRefresh='';
    const manage=add(links,'a','btn',t('Facturen en betalingen','Invoices and payments','Rechnungen und Zahlungen'));
    manage.href=route();manage.target='_top';
    const notice=(text)=>{
      const p=add(host,'p','sm-notice',text);p.role='status';return p;
    };
    if(message)notice(message);
    if(data.mode==='test')notice(t('Testomgeving · geen echte betalingen','Test environment · no real payments','Testumgebung · keine echten Zahlungen'));
    if(!data.modular){
      notice(t('Je bestaande tarieven en toegangsrechten blijven gelden. Je vindt de afspraken bij je facturen en betalingen.',
        'Your existing prices and access remain unchanged. Review your agreement under invoices and payments.',
        'Ihre bisherigen Preise und Zugriffsrechte bleiben unverändert. Details finden Sie unter Rechnungen und Zahlungen.'));
      return;
    }
    if(data.pendingChange){
      const pending=notice(t('De wijziging wordt gecontroleerd. Je kunt de status opnieuw opvragen.',
        'The change is being checked. You can check its status again.','Die Änderung wird geprüft. Sie können den Status erneut abrufen.'));
      const check=action(pending,t('Status controleren','Check status','Status prüfen'),async()=>{
        if(busy||shell.CWSMobileView?.state().viewer)return;
        check.disabled=busy=true;
        try{render(await request(data.companyId,{action:'reconcile'}));}
        catch{await show(changed,true);}
        finally{busy=false;}
      });
      check.dataset.moduleReconcile='';
    }
    const editable=!data.pendingChange&&data.paid&&data.canChange&&Number.isFinite(Date.parse(data.changeDate));
    if(data.scheduledPlanId){
      const next=find(renewal);
      const note=notice(t('Vanaf ','From ','Ab ')+date(data.changeDate)+' · '+(names[renewal]||t('Nieuw pakket','New plan','Neues Paket'))+(next?' · '+fmt(next)+' '+exc:''));
      if(editable&&current)action(note,t('Wijziging intrekken','Undo change','Änderung zurücknehmen'),()=>change(data,current)).dataset.moduleUndo='';
    }
    const base=add(host,'section','sm-base');
    add(base,'h3','','Gantt');
    add(base,'p','',t('Projecten, taken en afhankelijkheden. Deel werk met partners en beoordeel hun reacties. Gasten reageren gratis.',
      'Projects, tasks and dependencies. Share work with partners and review responses. Guests respond for free.',
      'Projekte, Aufgaben und Abhängigkeiten. Teilen Sie Arbeiten mit Partnern und prüfen Sie Antworten. Gäste antworten kostenlos.'));
    add(base,'strong','',t('5 gebruikers per bedrijf','5 users per company','5 Benutzer pro Unternehmen'));
    const area=add(host,'div','sm-cards');
    for(const id of ['capaciteit','planbord']){
      const mod=data.modules[id],card=add(area,'article','sm-card');
      card.dataset.module=id;
      const row=add(card,'div','sm-heading');
      add(row,'h3','',labels[id]);
      const status=mod.included?t('Inbegrepen','Included','Enthalten'):
       mod.active?t('Proef tot ','Trial until ','Test bis ')+date(mod.trialUntil,true):t('Inactief','Inactive','Inaktiv');
      add(row,'span','sm-badge'+(mod.active?' sm-on':''),status);
      add(card,'p','',id==='capaciteit'?t('Vergelijk benodigde en beschikbare uren per afdeling. Zie direct waar je mensen of machines tekortkomt.',
        'Compare required and available hours per department. Spot staff and equipment shortages.',
        'Vergleichen Sie benötigte und verfügbare Stunden je Abteilung. Erkennen Sie Personal- und Maschinenengpässe.'):
        t('Verdeel projecten over mensen en machines. Sleep werk naar een dag, week of maand. Werkt ook zonder Capaciteit.',
        'Assign projects to people and machines. Drag work into a day, week or month. Works without Capacity.',
        'Verteilen Sie Projekte auf Personen und Maschinen. Planen Sie per Drag-and-drop nach Tag, Woche oder Monat. Funktioniert auch ohne Kapazität.'));
      sample(card,id);
      const month=find(id==='capaciteit'?'gantt-capacity-month':'gantt-planboard-month'),basic=find('gantt-month');
      if(!year&&!mod.included&&month&&basic){
        const delta=data.planId?.startsWith('gantt-')&&current&&current.id!=='gantt-month'&&find('complete-month')
          ? find('complete-month').amountCents-current.amountCents
          : month.amountCents-basic.amountCents;
        add(card,'strong','sm-price','+ '+price(delta)+' / '+term(month)+' '+exc+(delta<month.amountCents-basic.amountCents?' · '+labels.complete:''));
      }
      const controls=add(card,'div','sm-actions');
      if(!data.pendingChange&&!mod.included){
        if(mod.active)action(controls,t('Proef stoppen','End trial','Test beenden'),()=>trial(data,id,true)).dataset.moduleEnd=id;
        else if(mod.canTrial)action(controls,t('14 dagen gratis proberen','Try free for 14 days','14 Tage kostenlos testen'),()=>trial(data,id)).dataset.moduleTrial=id;
      }
    }
    const bundle=add(area,'article','sm-card sm-bundle');
    add(bundle,'h3','',labels.complete);
    add(bundle,'p','','Gantt + '+labels.capaciteit+' + '+labels.planbord);
    const full=find(year?'complete-year':'complete-month');
    if(full)add(bundle,'strong','sm-price',fmt(full)+' '+exc);
    if(year)add(bundle,'p','',t('Bij jaarbetaling zijn de uitbreidingen samen verkrijgbaar via Compleet.','Annual subscribers can add both modules together with Complete.','Bei jährlicher Zahlung erhalten Sie beide Module zusammen mit Komplett.'));
    else {
      const both=[find('gantt-capacity-month'),find('gantt-planboard-month')],basic=find('gantt-month');
      if(full&&basic&&both.every(Boolean)){
        const discount=both[0].amountCents+both[1].amountCents-basic.amountCents-full.amountCents;
        if(discount>0)add(bundle,'span','sm-badge sm-on',price(discount)+' '+t('voordeel per maand','saved per month','Ersparnis pro Monat'));
      }
    }
    if(!data.paid&&plans.length){
      const options=add(host,'section','sm-base');
      add(options,'h3','','Gantt');
      add(options,'p','',[find('gantt-month'),find('gantt-year')].filter(Boolean).map(p=>fmt(p)+' '+exc).join(' · '));
      const link=add(options,'a','btn primary',t('Alle abonnementen bekijken','View all subscriptions','Alle Abonnements ansehen'));
      link.href=route();link.target='_top';
    }else if(editable){
      const choices=add(host,'section','sm-renew');
      add(choices,'h3','',t('Kies je pakket vanaf ','Choose your plan from ','Paket auswählen ab ')+date(data.changeDate));
      add(choices,'p','',t('De wijziging gaat in bij de volgende verlenging. Je controleert het bedrag voordat je bevestigt.',
        'Changes take effect on renewal. Review the price before confirming.',
        'Änderungen werden bei der nächsten Verlängerung wirksam. Prüfen Sie den Betrag vor der Bestätigung.'));
      const all=add(choices,'div','sm-choices');
      for(const p of plans.filter(p=>p.interval===(year?'year':'month')).sort((a,b)=>a.amountCents-b.amountCents)){
        const selected=p.id===renewal;
        const b=action(all,names[p.id],()=>change(data,p));
        b.dataset.modulePlan=p.id;
        b.disabled=selected;
        add(b,'strong','',fmt(p)+' '+exc);
        add(b,'span','',selected?t('Gekozen','Selected','Ausgewählt'):t('Bekijken →','Review →','Prüfen →'));
      }
    }else if(data.paid&&!data.pendingChange)notice(t('Voor dit abonnement kun je nu geen automatische verlenging aanpassen. Controleer je betaalafspraken in het factuuroverzicht.',
      'This subscription cannot be changed online now. Check your agreement under invoices and payments.',
      'Dieses Abonnement kann derzeit nicht online geändert werden. Prüfen Sie Ihre Vereinbarung unter Rechnungen und Zahlungen.'));
  }
  async function show(message='',afterPost=false){
    if(!available()||(busy&&!afterPost))return;
    const host=settings(),id=++version;
    host.replaceChildren();
    add(host,'p','',t('Abonnement laden…','Loading subscription…','Abonnement wird geladen…')).role='status';
    try{
      const data=await request(owner().companyId);
      if(id===version)render(data,message);
    }catch{
      if(id!==version)return;
      host.replaceChildren();
      add(host,'p','sm-error',failed+' '+changed).role='alert';
      action(host,refresh,()=>show());
    }
  }
  window.CWSSubscription=Object.freeze({available,show,title});
})();
