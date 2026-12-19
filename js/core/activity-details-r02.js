/* Nine activity panels reuse the existing canonical editor and save path. */
(() => {
  'use strict';
  const L=window.CWSLocale||{},t=s=>L.t?.(s)||s;
  L.register?.({
    'Algemeen':{en:'General',de:'Allgemein'},'Resources':{en:'Resources',de:'Ressourcen'},
    'Documenten':{en:'Documents',de:'Dokumente'},'Checklist':{en:'Checklist',de:'Checkliste'},
    'Afhankelijkheden':{en:'Dependencies',de:'Abhängigkeiten'},'Uren en kosten':{en:'Hours and costs',de:'Stunden und Kosten'},
    'Reacties':{en:'Comments',de:'Kommentare'},'Historie':{en:'History',de:'Verlauf'},'Alles':{en:'All',de:'Alles'},
    'Activiteitonderdelen':{en:'Activity sections',de:'Aktivitätsbereiche'},'Document toevoegen':{en:'Add document',de:'Dokument hinzufügen'},
    'Controlepunt toevoegen':{en:'Add checklist item',de:'Prüfpunkt hinzufügen'},'Omschrijving':{en:'Description',de:'Beschreibung'},
    'Voltooid':{en:'Completed',de:'Erledigt'},'Voorgangers':{en:'Predecessors',de:'Vorgänger'},
    'Plan na de voorgangers; vrijgave is mogelijk wanneer ze gereed zijn.':{en:'Schedule after predecessors; release is possible when they are completed.',de:'Nach Vorgängern planen; Freigabe ist möglich, wenn sie erledigt sind.'},
    'Uurtarief (€)':{en:'Hourly rate (€)',de:'Stundensatz (€)'},'Materiaalbegroting (€)':{en:'Material budget (€)',de:'Materialbudget (€)'},
    'Begrote arbeid':{en:'Planned labour',de:'Geplante Arbeit'},'Gewerkte arbeid':{en:'Actual labour',de:'Geleistete Arbeit'},
    'Begroting totaal':{en:'Total budget',de:'Gesamtbudget'},'Niet ingevuld':{en:'Not entered',de:'Nicht eingetragen'},
    'Bedragen gebruiken de mensuren van dit werkpakket.':{en:'Amounts use this work package’s person-hours.',de:'Beträge verwenden die Personenstunden dieses Arbeitspakets.'},
    'Breedtegraad':{en:'Latitude',de:'Breitengrad'},'Lengtegraad':{en:'Longitude',de:'Längengrad'},
    'Werkstroommeldingen':{en:'Workflow notifications',de:'Workflow-Meldungen'},
    'Meld wanneer voorwaarden compleet zijn':{en:'Notify when conditions are complete',de:'Melden, wenn Voraussetzungen erfüllt sind'},
    'Meld een verstreken deadline':{en:'Notify an overdue deadline',de:'Überschrittene Frist melden'},
    'Meld ontbrekende mensen of benodigdheden':{en:'Notify missing people or requirements',de:'Fehlende Personen oder Bedarf melden'},
    'Volgende afdeling bij gereed':{en:'Next department on completion',de:'Nächste Abteilung bei Fertigstellung'},
    'Meldingen verschijnen automatisch op de werkplaatsmonitor. Vrijgave blijft een bewuste actie.':{en:'Notifications appear automatically on the workshop monitor. Release remains an explicit action.',de:'Meldungen erscheinen automatisch auf dem Werkstattmonitor. Die Freigabe bleibt eine bewusste Aktion.'},
    'Herhalende reeks maken':{en:'Create recurring series',de:'Wiederholungsserie erstellen'},
    'Sla het werkpakket eerst op.':{en:'Save the work package first.',de:'Speichern Sie zuerst das Arbeitspaket.'},
    'Reactie plaatsen':{en:'Post comment',de:'Kommentar hinzufügen'},'Nog geen reacties.':{en:'No comments yet.',de:'Noch keine Kommentare.'},
    'Nog geen wijzigingen gevonden.':{en:'No changes found yet.',de:'Noch keine Änderungen gefunden.'},
    'Wijzigingshistorie is beschikbaar voor bedrijfsbeheerders en planners.':{en:'Change history is available to company administrators and planners.',de:'Der Änderungsverlauf steht Firmenadministratoren und Planern zur Verfügung.'},
    'Vernieuwen':{en:'Refresh',de:'Aktualisieren'},'Versie':{en:'Version',de:'Version'},
    'Aanvullende interne details zijn beschikbaar in de bedrijfsomgeving.':{en:'Additional internal details are available in the company workspace.',de:'Zusätzliche interne Details sind in der Firmenumgebung verfügbar.'},
    'Controleer de gemarkeerde invoervelden.':{en:'Check the highlighted input fields.',de:'Prüfen Sie die markierten Eingabefelder.'},
    'De bedrijfsomgeving is gewijzigd. Open het werkpakket opnieuw.':{en:'The company workspace has changed. Reopen the work package.',de:'Die Firmenumgebung wurde geändert. Öffnen Sie das Arbeitspaket erneut.'},
    'Deze historie kan begrensd zijn; het volledige logboek blijft beschikbaar in Beheer.':{en:'This history can be limited; the complete log remains available in Administration.',de:'Dieser Verlauf kann begrenzt sein; das vollständige Protokoll bleibt in der Verwaltung verfügbar.'}
  });
  const $=(s,r)=>r.querySelector(s),all=(s,r)=>[...r.querySelectorAll(s)];
  function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
  function button(label,run){const el=node('button',t(label),'dp-button');el.type='button';el.onclick=run;return el;}
  function field(label,name,type,value,readonly,props={}){const wrap=node('label',undefined,'dp-field'),input=node('input');wrap.append(node('span',t(label)),input);Object.assign(input,{name,type,value:value??'',disabled:readonly,...props});return wrap;}
  function attach({dialog,form,getOriginal,state,readonly,departments,onChange,onSeries}){
    const original=getOriginal(),C=window.CWS||window.parent?.CWS,model=window.CWS_ActivityDetailsModel;
    const internal=C.getCurrentUser?.()?.accessScope!=='projects',locked=readonly||!internal;
    const details=original.details||{},panels=new Map(),tabs=new Map();let selected='all';
    dialog.el.classList.add('dp-activity-drawer');
    const nav=node('div',undefined,'dp-activity-tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label',t('Activiteitonderdelen'));
    const labels=[['general','Algemeen'],['resources','Resources'],['materials','Materialen'],['documents','Documenten'],['checklist','Checklist'],['dependencies','Afhankelijkheden'],['costs','Uren en kosten'],['comments','Reacties'],['history','Historie']];
    const existing=[...form.children];
    for(const [key,label] of labels){
      const section=node('section',undefined,'dp-activity-panel');section.dataset.activityPanel=key;section.id='activity-panel-'+key;
      section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby','activity-tab-'+key);section.append(node('h3',t(label)));
      panels.set(key,section);
    }
    function select(key){
      selected=key;
      for(const [id,panel] of panels)panel.hidden=key!=='all'&&id!==key;
      for(const [id,tab] of tabs){tab.setAttribute('aria-selected',String(id===key));tab.tabIndex=id===key?0:-1;}
      allButton.setAttribute('aria-pressed',String(key==='all'));
      $('.dp-dialog-content',dialog.el).scrollTop=0;
      if(['history','comments'].includes(key))void loadLog();
    }
    const allButton=button('Alles',()=>select('all'));allButton.dataset.activityAll='';allButton.setAttribute('aria-pressed','true');nav.append(allButton);
    for(const [key,label] of labels){const tab=button(label,()=>select(key));tab.id='activity-tab-'+key;tab.dataset.activityTab=key;tab.setAttribute('role','tab');tab.setAttribute('aria-controls','activity-panel-'+key);tab.setAttribute('aria-selected','false');tab.tabIndex=key==='general'?0:-1;tabs.set(key,tab);nav.append(tab);}
    nav.onkeydown=event=>{const values=[...tabs.keys()],index=values.indexOf(event.target.dataset.activityTab);if(index<0)return;let next;if(event.key==='ArrowRight')next=(index+1)%values.length;else if(event.key==='ArrowLeft')next=(index+values.length-1)%values.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=values.length-1;else return;event.preventDefault();select(values[next]);tabs.get(values[next]).focus();};
    $('.dp-dialog-head',dialog.el).after(nav);
    for(const child of existing){
      const target=child.querySelector('[data-picker]')||child.matches('[data-staff-plan]')?'resources':child.querySelector('[data-requirements]')?'materials':child.querySelector('[name="actualHours"]')?'costs':'general';
      panels.get(target).append(child);
    }
    const moveField=(name,to)=>{const input=form.elements.namedItem(name)||panels.get('costs').querySelector('[name="'+name+'"]');const label=input?.closest('label');if(label)panels.get(to).append(label);};
    form.append(...panels.values());
    for(const name of ['status','releaseStatus','location'])moveField(name,'general');
    moveField('notes','comments');
    function grid(panel){const g=node('div',undefined,'dp-form-grid');panels.get(panel).append(g);return g;}
    const locationGrid=grid('general');
    locationGrid.append(field('Deadline','detailDeadline','date',details.deadline,locked),field('Breedtegraad','detailLatitude','number',details.latitude,locked,{min:'-90',max:'90',step:'any'}),field('Lengtegraad','detailLongitude','number',details.longitude,locked,{min:'-180',max:'180',step:'any'}));
    const records={documents:[],checklist:[]};
    function addRow(type,data={}){
      const list=records[type];if(list.length>=100){dialog.error(t('Maximaal 100 regels per onderdeel.'));return;}
      const row=node('div',undefined,'dp-activity-detail-row');row.dataset.detailRow=type;row.dataset.id=data.id||crypto.randomUUID();
      const title=field('Omschrijving','', 'text',data.label,locked,{maxLength:1000,required:true});title.querySelector('input').dataset.detailLabel='';row.append(title);
      if(type==='documents'){
        const url=field('URL','','url',data.url,locked,{maxLength:2000,required:true});url.querySelector('input').dataset.detailUrl='';
        const link=node('a',t('Openen'),'dp-link');link.target='_blank';link.rel='noopener noreferrer';
        const update=()=>{const value=url.querySelector('input').value;link.hidden=!model.safeUrl(value);if(!link.hidden)link.href=value;else link.removeAttribute('href');};
        url.addEventListener('input',update);update();row.append(url,link);
      }else{
        const check=field('Voltooid','','checkbox','',locked,{checked:data.done===true});check.querySelector('input').dataset.detailDone='';row.append(check);
      }
      if(!locked)row.append(button('Verwijderen',()=>{row.remove();list.splice(list.indexOf(row),1);onChange();}));
      const anchor=panels.get(type).querySelector('[data-add-detail]');panels.get(type).insertBefore(row,anchor);list.push(row);
    }
    for(const type of ['documents','checklist']){
      const add=button(type==='documents'?'Document toevoegen':'Controlepunt toevoegen',()=>addRow(type));add.dataset.addDetail=type;add.disabled=locked;panels.get(type).append(add);
      for(const row of details[type]||[])addRow(type,row);
    }
    const dependencyBox=node('div',undefined,'dp-activity-dependencies');panels.get('dependencies').append(node('p',t('Plan na de voorgangers; vrijgave is mogelijk wanneer ze gereed zijn.'),'dp-muted'),dependencyBox);
    function dependencyOptions(){
      const checked=new Set(all('[data-dependency-id]:checked',dependencyBox).map(input=>input.dataset.dependencyId));
      if(!dependencyBox.children.length)for(const id of details.dependencyIds||[])checked.add(id);
      dependencyBox.replaceChildren();
      const projectId=form.elements.projectId?.value||getOriginal().projectId;
      for(const item of state().planningAssignments||[]){
        if(item.id===getOriginal().id||item.projectId!==projectId||item.status==='geannuleerd')continue;
        const label=node('label'),input=node('input');input.type='checkbox';input.disabled=locked;input.dataset.dependencyId=item.id;input.checked=checked.has(item.id);
        label.append(input,node('span',[item.title||item.id,item.date,item.startTime,item.endTime].filter(Boolean).join(' · ')));dependencyBox.append(label);
      }
    }
    dependencyOptions();form.elements.projectId?.addEventListener('change',dependencyOptions);
    const costGrid=grid('costs');costGrid.append(field('Uurtarief (€)','detailHourlyRate','number',details.hourlyRate,locked,{min:'0',max:'1000000000',step:'0.01'}),field('Materiaalbegroting (€)','detailMaterialCost','number',details.materialCost,locked,{min:'0',max:'1000000000',step:'0.01'}));
    const total=node('dl',undefined,'dp-activity-costs');total.dataset.detailCosts='';panels.get('costs').append(node('p',t('Bedragen gebruiken de mensuren van dit werkpakket.'),'dp-muted'),total);
    const workflow=node('fieldset',undefined,'dp-activity-workflow');workflow.append(node('legend',t('Werkstroommeldingen')));
    const w=details.workflow||{};
    for(const [key,label] of [['notifyReady','Meld wanneer voorwaarden compleet zijn'],['notifyDeadline','Meld een verstreken deadline'],['notifyShortage','Meld ontbrekende mensen of benodigdheden']])workflow.append(field(label,'detail_'+key,'checkbox','',locked,{checked:w[key]===true}));
    const next=node('select');next.name='detail_nextDepartmentId';next.disabled=locked;next.append(new Option('—',''));for(const d of departments())next.append(new Option(d.name||d.id,d.id));next.value=w.nextDepartmentId||'';
    const nextLabel=node('label',undefined,'dp-field');nextLabel.append(node('span',t('Volgende afdeling bij gereed')),next);workflow.append(nextLabel,node('p',t('Meldingen verschijnen automatisch op de werkplaatsmonitor. Vrijgave blijft een bewuste actie.'),'dp-muted'));panels.get('general').append(workflow);
    if(!readonly){const repeat=button('Herhalende reeks maken',()=>{if(!(state().planningAssignments||[]).some(row=>row.id===getOriginal().id))return dialog.error(t('Sla het werkpakket eerst op.'));dialog.close();onSeries(getOriginal().id);});repeat.dataset.activityRepeat='';panels.get('general').append(repeat);}
    if(!internal)panels.get('documents').append(node('p',t('Aanvullende interne details zijn beschikbaar in de bedrijfsomgeving.'),'dp-muted'));
    const commentList=node('div'),historyList=node('div'),logStatus=node('p',undefined,'dp-muted');commentList.dataset.activityComments='';historyList.dataset.activityHistory='';
    panels.get('comments').append(logStatus,commentList);panels.get('history').append(button('Vernieuwen',()=>loadLog()),historyList,node('p',t('Deze historie kan begrensd zijn; het volledige logboek blijft beschikbaar in Beheer.'),'dp-muted'));
    const company=window.parent?.CWSCompany||window.CWSCompany,owner={...company?.get?.()};
    const active=()=>dialog.el.open&&company?.get?.()?.companyId===owner.companyId&&company?.get?.()?.email===owner.email;
    let loading=false,reloadAfter=false,commentId=null,mentionEmails=[];
    const notifications=window.CWS_ActivityNotifications||window.parent?.CWS_ActivityNotifications;
    if((state().planningAssignments||[]).some(row=>row.id===getOriginal().id))void notifications?.attach?.({comments:panels.get('comments'),assignmentId:getOriginal().id,readonly,onMentions:values=>{mentionEmails=values;commentId=null;}});
    const dateTime=value=>new Date(value.includes('T')?value:value.replace(' ','T')+'Z').toLocaleString(L.locale?.()||'nl-NL');
    async function request(options){
      if(!active()||!company?.fetch)throw Error(t('De bedrijfsomgeving is gewijzigd. Open het werkpakket opnieuw.'));
      const result=await company.fetch('/api/planning/activity-log'+(options?'':'?id='+encodeURIComponent(getOriginal().id)),{cache:'no-store',...options});const data=await result.json();
      if(!active())throw Error(t('De bedrijfsomgeving is gewijzigd. Open het werkpakket opnieuw.'));
      if(!result.ok)throw Error(t(data.error||'De aanvraag is niet gelukt.'));return data;
    }
    async function loadLog(){
      if(loading){reloadAfter=true;return;}const saved=(state().planningAssignments||[]).some(row=>row.id===getOriginal().id);
      if(!saved){logStatus.textContent=t('Sla het werkpakket eerst op.');historyList.textContent=logStatus.textContent;return;}
      loading=true;
      try{
        const data=await request();logStatus.textContent='';commentList.replaceChildren();historyList.replaceChildren();
        if(!data.comments.length)commentList.textContent=t('Nog geen reacties.');
        for(const row of data.comments){const article=node('article',undefined,'dp-activity-event');article.append(node('strong',row.actor+' · '+dateTime(row.at)),node('p',row.text));if(row.mentions?.length)article.append(node('p',row.mentions.map(email=>'@'+email).join(', '),'dp-muted'));commentList.append(article);}
        if(!data.historyAllowed)historyList.textContent=t('Wijzigingshistorie is beschikbaar voor bedrijfsbeheerders en planners.');
        else if(!data.history.length)historyList.textContent=t('Nog geen wijzigingen gevonden.');
        for(const row of data.history){const article=node('article',undefined,'dp-activity-event');article.append(node('strong',row.actor+' · '+dateTime(row.at)+' · '+t('Versie')+' '+row.version));
          for(const change of row.changes){const show=value=>value===undefined||value===null?'—':typeof value==='object'?JSON.stringify(value):String(value);article.append(node('p',change.field+': '+show(change.oldValue)+' → '+show(change.newValue)));}historyList.append(article);}
      }catch(error){if(active()){logStatus.textContent=error.message;historyList.textContent=error.message;}}
      finally{loading=false;if(reloadAfter&&active()){reloadAfter=false;void loadLog();}}
    }
    if(!readonly){
      const input=node('textarea');input.maxLength=4000;input.rows=3;input.dataset.activityCommentInput='';input.setAttribute('aria-label',t('Reactie'));
      input.oninput=()=>{commentId=null;};
      const post=button('Reactie plaatsen',async()=>{
        if(!input.value.trim())return input.focus();post.disabled=true;commentId ||= crypto.randomUUID();
        try{await request({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:getOriginal().id,text:input.value,requestId:commentId,mentions:mentionEmails})});
          input.value='';commentId=null;mentionEmails=[];
          const mentions=panels.get('comments').querySelector('[data-activity-mentions]');
          if(mentions)mentions.selectedIndex=-1;
          await loadLog();}
        catch(error){if(active())logStatus.textContent=error.message;}finally{post.disabled=false;}
      });post.dataset.activityCommentPost='';panels.get('comments').append(input,post);
    }
    function collect(){
      if(!internal)return original.details;
      const value=name=>form.elements.namedItem(name)?.value??'',number=name=>value(name)===''?null:Number(value(name));
      const result={documents:records.documents.map(row=>({id:row.dataset.id,label:$('[data-detail-label]',row).value.trim(),url:$('[data-detail-url]',row).value.trim()})),checklist:records.checklist.map(row=>({id:row.dataset.id,label:$('[data-detail-label]',row).value.trim(),done:$('[data-detail-done]',row).checked})),dependencyIds:all('[data-dependency-id]:checked',dependencyBox).map(input=>input.dataset.dependencyId),deadline:value('detailDeadline'),latitude:number('detailLatitude'),longitude:number('detailLongitude'),hourlyRate:number('detailHourlyRate'),materialCost:number('detailMaterialCost'),workflow:{notifyReady:form.elements.detail_notifyReady.checked,notifyDeadline:form.elements.detail_notifyDeadline.checked,notifyShortage:form.elements.detail_notifyShortage.checked,nextDepartmentId:value('detail_nextDepartmentId')}};
      const empty=!result.documents.length&&!result.checklist.length&&!result.dependencyIds.length&&!result.deadline&&result.latitude===null&&result.longitude===null&&result.hourlyRate===null&&result.materialCost===null&&!Object.values(result.workflow).some(Boolean);
      return empty&&original.details===undefined?undefined:result;
    }
    function updateCosts(){
      const number=name=>{const value=form.elements.namedItem(name)?.value;return value===''||value==null?null:Number(value.replace(',','.'));};
      const values=model.costs({hours:number('hours'),actualHours:number('actualHours'),details:collect()||{}});total.replaceChildren();
      for(const [key,label] of [['plannedLabor','Begrote arbeid'],['actualLabor','Gewerkte arbeid'],['plannedTotal','Begroting totaal']])total.append(node('dt',t(label)),node('dd',values[key]===null?t('Niet ingevuld'):new Intl.NumberFormat(L.locale?.()||'nl-NL',{style:'currency',currency:'EUR'}).format(values[key])));
    }
    form.addEventListener('input',updateCosts);form.addEventListener('change',updateCosts);updateCosts();
    form.addEventListener('invalid',()=>{select('all');dialog.error(t('Controleer de gemarkeerde invoervelden.'));},true);
    if(getOriginal().id&&company?.fetch)void loadLog();
    return {collect,show:select,get selected(){return selected;}};
  }
  window.CWS_ActivityDetails={attach};
})();
