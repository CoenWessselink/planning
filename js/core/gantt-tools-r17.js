/* R17. All edits use the same project transaction as the native Gantt.
   Dialogs own detached models. Preview, cancellation and comparing never write. */
(function(root){
  'use strict';
  const engine=()=>root.CWS_GanttR02;
  const asText=v=>String(v??'');
  const clone=v=>JSON.parse(JSON.stringify(v));
  const finish=m=>m.rows.reduce((d,r)=>r.type!=='summary'&&!r.unscheduled&&m.sched[r.id]?.end>d?m.sched[r.id].end:d,'');
  function daysDiff(a,b,working){
    if(!a||!b||a===b)return 0;
    const g=engine();
    return a<b ? g.dates(g.add(a,1),b,working).length : -g.dates(g.add(b,1),a,working).length;
  }
  function applyPlan(model,plan){
    if(!plan.ok||!plan.moved.size)return model;
    const sched={...model.sched};
    const rows=model.rows.map(row=>{
      const sc=plan.moved.get(String(row.id));
      if(!sc)return row;
      sched[row.id]={...sched[row.id],...sc};return {...row,duration:sc.workdays};
    });
    return {...model,rows,sched};
  }
  function shift(model,ids,delta,working){
    const sched={...model.sched},g=engine();
    for(const id of ids){
      const sc=sched[id];if(!sc?.start||!sc?.end)continue;
      const start=g.shift(sc.start,delta,working);
      const n=sc.workdays??g.dates(sc.start,sc.end,working).length;
      sched[id]={...sc,start,end:g.shift(start,Math.max(0,n-1),working),workdays:n,explicitRange:true};
    }
    return {...model,sched};
  }
  function changes(a,b){
    const old=new Map(a.rows.map(r=>[String(r.id),r])),rows=[];
    const fields=['name','type','parent','department','resourceId','predecessor','progress','status','locked','datesLocked','milestone','hoursMode','manualHours','hours','notes','feedback','dailyHoursOverrides'];
    for(const row of b.rows){
      const before=old.get(String(row.id)),from=a.sched[row.id]||{},to=b.sched[row.id]||{};
      old.delete(String(row.id));
      const keys=before?fields.filter(k=>JSON.stringify(before[k]??'')!==JSON.stringify(row[k]??'')):[];
      if(!before||from.start!==to.start||from.end!==to.end||keys.length)rows.push({before,row,from,to,keys});
    }
    for(const before of old.values())rows.push({before,from:a.sched[before.id]||{},to:{},keys:[]});
    return rows;
  }
  const names={
    tools:'Planhulp|Planning tools|Planungshilfe',check:'Controleer planning|Check schedule|Planung prüfen',
    people:'Beschikbare medewerkers|Available employees|Verfügbare Mitarbeiter',personal:'Planning per medewerker|Schedule by employee|Mitarbeiterplanung',
    schedule:'Vooruit- of terugplannen|Schedule forwards or backwards|Vorwärts oder rückwärts planen',
    saveTemplate:'Opslaan als sjabloon|Save as template|Als Vorlage speichern',insertTemplate:'Sjabloon invoegen|Insert template|Vorlage einfügen',
    compare:'Vergelijk met revisie|Compare with revision|Mit Revision vergleichen',scenario:'Alternatieve planning|Alternative schedule|Alternative Planung',
    views:'Favoriete weergaven|Favourite views|Favoritenansichten',
    batch:'Selectie bewerken en vergrendelen|Edit and lock selection|Auswahl bearbeiten und sperren',
    split:'Taak splitsen|Split task|Aufgabe teilen',buffer:'Bufferdagen instellen|Set buffer days|Puffertage festlegen',
    copy:'Kopiëren|Copy|Kopieren',paste:'Plakken|Paste|Einfügen'
  };
  function install(host){
    const {CWS,UI,t,esc,toast,render,currentProjectId,isProjectGuest,canEditPlanning,state}=host;
    const text=raw=>t(...raw.split('|')), label=key=>text(names[key]), $=s=>document.querySelector(s);
    const cancel=()=>`<button type="button" data-close>${t('Annuleren','Cancel','Abbrechen')}</button>`;
    const format=d=>engine().isoDate(d)?new Intl.DateTimeFormat(root.CWSLocale?.locale?.()||'nl-NL',{timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')):'—';
    const period=sc=>!sc?.start?'—':format(sc.start)+(sc.end&&sc.start!==sc.end?' – '+format(sc.end):'');
    let active=null;
    function close(){
      const dlg=active;active=null;
      if(dlg){dlg.close();dlg.remove();}
    }
    function dialog(title,bodyHtml,footerHtml=''){
      close();
      const dlg=document.createElement('dialog');active=dlg;
      dlg.className='r17-dialog';dlg.id='r17-dialog';dlg.setAttribute('aria-labelledby','r17-title');dlg.setAttribute('role','dialog');
      dlg.innerHTML=`<header><h2 id="r17-title">${esc(title)}</h2><button type="button" data-close aria-label="${t('Sluiten','Close','Schließen')}">×</button></header><div class="r17-body">${bodyHtml}</div><footer class="r17-footer">${footerHtml}</footer>`;
      dlg.addEventListener('click',e=>{if(e.target.closest('[data-close]')&&active===dlg)close();});
      dlg.addEventListener('keydown',e=>e.stopPropagation());
      dlg.addEventListener('close',()=>{if(active===dlg)active=null;dlg.remove();},{once:true});
      document.body.append(dlg);dlg.showModal();return dlg;
    }
    function owner(){
      const company=root.parent.CWSCompany?.get?.()||{},user=CWS.getCurrentUser?.()||{},s=CWS.storageStatus||{};
      const email=asText(company.email||user.email||user.id).toLowerCase(), cid=company.companyId||s.companyId;
      if(!cid||!email||company.supportSession||user.supportReadOnly||user.supportSessionId||user.active===false||user.active===0||
        s.accessMissing||s.projectAccessChanged||root.parent.document.body?.dataset.companyBlocked==='true'||
        (s.companyId&&s.companyId!==cid)||(user.email&&email!==user.email.toLowerCase()))return '';
      return JSON.stringify([cid,email,company.demoSector||'',company.demoSession?.id||company.demoSession||'']);
    }
    function context(){
      const pid=currentProjectId(),st=state(),identity=owner(),guest=isProjectGuest();
      const base=st.ganttV2?.byProject?.[pid],model=host.modelForRender(pid,st);
      const editable=!!(identity&&pid&&!UI.revisionId&&canEditPlanning()&&!guest);
      const fingerprint=JSON.stringify(base);
      const valid=()=>editable&&owner()===identity&&currentProjectId()===pid&&!UI.revisionId&&canEditPlanning()&&!isProjectGuest()&&
        JSON.stringify(state().ganttV2?.byProject?.[pid])===fingerprint;
      function commit(next,message,ids=[],meta={}){
        if(!valid()){
          const msg=t('De planning of toegang is gewijzigd. Open de bewerking opnieuw.','The schedule or access changed. Reopen this action.','Planung oder Zugriff geändert. Aktion erneut öffnen.');
          return fail(msg);
        }
        const result=host.saveModel(pid,clone(next),message,{...meta,rowIds:ids.length?ids:meta.rowIds||[]});
        if(result?.ok===false)return fail(result.errors?.[0]||t('Opslaan mislukt','Save failed','Speichern fehlgeschlagen'));
        close();render();sync();toast(message);return result||{ok:true};
      }
      const ctx={pid,state:st,CWS,model,ids:host.selectedRowIds(),editable,guest,working:iso=>host.isWorkingIso(st,iso),
        t,esc,toast,render,dialog,close,valid,commit,focus:id=>{if(currentProjectId()===pid)host.focus(id);},
        key:suffix=>identity&&owner()===identity?'cws.gantt.r17.'+identity+'.'+suffix:'',
        generateTemplate:id=>host.generateModel(pid,id),
        save(next,message,ids=[]){
          if(!ids.length)return commit(next,message);
          if(!valid())return fail(t('Open de bewerking opnieuw.','Reopen the action.','Aktion erneut öffnen.'));
          return review(pid,next,ids,message);
        }};
      return ctx;
    }
    function fail(msg){
      if(active){
        let el=active.querySelector('[data-r17-failure]');
        if(!el){el=document.createElement('div');el.dataset.r17Failure='';el.className='r17-error';el.setAttribute('role','alert');active.querySelector('header').after(el);}
        el.textContent=msg;
      }else toast(msg,'warn');
      return {ok:false,errors:[msg]};
    }
    const readonly=new Set(['views','personal','check','compare','tools']);
    function open(mode){
      const c=context();
      if(c.guest||UI.revisionId||!c.pid||!owner()||(!c.editable&&!readonly.has(mode)))return;
      document.querySelectorAll('details.r02-menu[open]').forEach(x=>x.open=false);
      close();
      if(mode==='tools'){
        const sections=[
          [t('Planning','Schedule','Planung'),['check','schedule','scenario','compare']],
          [t('Taken en fasen','Tasks and phases','Aufgaben und Phasen'),['batch','split','buffer','copy','paste']],
          [t('Bezetting','Staffing','Besetzung'),['people','personal']],
          [t('Herbruikbaar','Reuse','Wiederverwenden'),['saveTemplate','insertTemplate','views']]];
        const d=dialog(label(mode),`<div class="r17-intro"><strong>${esc(c.state.projects?.byId?.[c.pid]?.name||c.pid)}</strong><span>${c.ids.length} ${t('geselecteerd','selected','ausgewählt')}</span></div><div class="r17-sections">${sections.map(([title,modes])=>{
          const access=root.CWSAssistant17.access(c);
          const visible=modes.filter(k=>(c.editable||readonly.has(k))&&(k!=="people"||access.edit)&&(k!=="personal"||access.resources));
          return visible.length?`<section><h3>${title}</h3>${visible.map(k=>`<button type="button" data-tool="${k}">${label(k)}<span aria-hidden="true">›</span></button>`).join('')}</section>`:'';
        }).join('')}</div>`);
        d.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>open(b.dataset.tool));
      }else if(['schedule','saveTemplate','insertTemplate'].includes(mode))return root.CWSTemplates17.open(c,mode);
      else if(['check','people','personal'].includes(mode))return root.CWSAssistant17.open(c,mode);
      else if(mode==='views')views(c);
      else if(mode==='scenario')scenario(c);
      else if(mode==='compare')compare(c);
      else root.CWSEdit17.open(c,mode);
    }
    function sync(){
      const el=$('#r17-sync');if(!el||document.hidden)return;
      const s=CWS.storageStatus||{},pending=CWS.hasPendingChanges?.()||s.unsynced||s.remoteSaveInFlight||s.remoteSaveQueued;
      const bad=s.conflictActionRequired||s.accessMissing||s.projectAccessChanged||s.lastLocalSnapshotError&&s.mode!=='api'||s.lastError&&s.unsynced;
      const msg=bad?t('Controleer opslag','Check save','Speichern prüfen'):s.remoteSaveRetryScheduled?t('Opnieuw proberen…','Retrying…','Neuer Versuch…'):
        pending?t('Opslaan…','Saving…','Speichern…'):s.mode==='api'?t('Opgeslagen','Saved','Gespeichert'):t('Lokale sessie','Local session','Lokale Sitzung');
      if(el.textContent!==msg){el.textContent=msg;el.dataset.status=bad?'error':pending?'pending':s.mode==='api'?'ok':'local';}
      el.title=bad?asText(s.lastError||s.lastLocalSnapshotError||msg):msg;
    }
    function refresh(pid){
      const hidden=!pid||isProjectGuest()||!!UI.revisionId||!owner();
      $('.r17-tools').hidden=hidden;
      document.querySelectorAll('[data-r17]').forEach(b=>{
        b.hidden=hidden||(!readonly.has(b.dataset.r17)&&!canEditPlanning());
        if(!hidden)b.textContent=label(b.dataset.r17);
      });
      if(active&&(hidden||pid!==lastProject||lastIdentity!==owner()))close();
      lastProject=pid;lastIdentity=owner();sync();
    }
    let lastProject,lastIdentity;
    document.querySelectorAll('[data-r17]').forEach(b=>b.onclick=()=>open(b.dataset.r17));
    const timer=setInterval(sync,900);
    root.addEventListener('pagehide',()=>{clearInterval(timer);close();});
    root.CWSEdit17.init(context);
    function diffHtml(c,a,b){
      const diff=changes(a,b),old=finish(a),next=finish(b);
      const delta=(x,y)=>{
        const n=daysDiff(x,y,c.working);
        return (n>0?'+':'')+n+' '+t('wd','wd','AT');
      };
      const captions={
        name:t('Naam','Name','Name'),type:t('Type','Type','Typ'),parent:t('Fase','Phase','Phase'),department:t('Afdeling','Department','Abteilung'),
        resourceId:t('Inzet','Resource','Ressource'),predecessor:t('Voorganger','Predecessor','Vorgänger'),progress:t('Voortgang','Progress','Fortschritt'),
        status:'Status',locked:t('Vergrendeling','Lock','Sperre'),datesLocked:t('Vaste datums','Date lock','Feste Termine'),milestone:t('Mijlpaal','Milestone','Meilenstein'),
        hoursMode:t('Urenbasis','Hours basis','Stundenbasis'),manualHours:t('Handmatige uren','Manual hours','Manuelle Stunden'),hours:t('Uren','Hours','Stunden'),
        notes:t('Notitie','Note','Notiz'),feedback:t('Terugmelding','Feedback','Rückmeldung'),dailyHoursOverrides:t('Daguren','Daily hours','Tagesstunden')
      };
      const value=(k,v)=>k==='resourceId'?c.state.resources?.byId?.[v]?.name||v||'—':typeof v==='boolean'?(v?t('Ja','Yes','Ja'):t('Nee','No','Nein')):asText(v)||(v===0?'0':'—');
      return `<div class="r17-intro"><strong>${t('Gepland einde','Planned finish','Geplantes Ende')}</strong><span>${format(old)} → ${format(next)} ${old&&next?'('+delta(old,next)+')':''}</span></div>
        ${diff.length?`<div class="r17-diff" role="list">${diff.map(({before,row,from,to,keys})=>{
          const dates=from.start!==to.start||from.end!==to.end;
          const what=!before?t('Nieuw','New','Neu'):!row?t('Verwijderd','Removed','Entfernt'):dates?delta(from.start===to.start?from.end:from.start,from.start===to.start?to.end:to.start):'';
          return `<article role="listitem"><b>${esc((row||before).name||(row||before).id)}</b><span>${dates||!before||!row?period(from)+' → '+period(to):''}</span><strong>${esc(what)}</strong>${keys.length?`<small>${keys.map(k=>esc(captions[k]+(['notes','feedback','dailyHoursOverrides'].includes(k)?'':' · '+value(k,before[k])+' → '+value(k,row[k])))).join(' / ')}</small>`:''}</article>`;
        }).join('')}</div>`:`<p>${t('Geen wijzigingen.','No changes.','Keine Änderungen.')}</p>`}`;
    }
    function issuesHtml(issues){
      return issues.map(x=>`<div class="r17-issue" data-severity="${esc(x.severity)}"><strong>${esc(x.title)}</strong> ${esc(x.detail)}<small>${esc(x.suggestion)}</small></div>`).join('');
    }
    function assess(c,model,ids){
      const plan=host.planDateEdit(model,ids),linked=applyPlan(model,plan);
      const all=[...new Set([...ids,...(plan.moved?.keys()||[])])];
      const check=(m,keys)=>{
        const error=root.CWSEdit17.validate(c.model,m,c)||root.CWSConstruction?.blockedEdit(c.model,m,c.working);
        const issues=root.CWSAssistant17.analyze(c,m,keys);
        return {model:m,ids:keys,error,issues};
      };
      const primary=check(model,ids);
      const full=plan.ok?(linked===model?primary:check(linked,all)):{...primary,error:plan.errors?.[0]||t('Controleer de koppelingen.','Review dependencies.','Verknüpfungen prüfen.')};
      return {plan,primary,full};
    }
    function review(pid,model,ids,message,meta={}){
      const c=context();
      if(c.pid!==pid||!c.valid())return fail(t('Open de planning opnieuw.','Reopen the schedule.','Planung erneut öffnen.'));
      const original=clone(model);
      function show(proposal,alternative=false){
        const {plan,primary,full}=assess(c,proposal,ids);
        const only=ids.length===1?t('Alleen deze taak verplaatsen','Move only this task','Nur diese Aufgabe verschieben'):t('Alleen selectie wijzigen','Change selection only','Nur Auswahl ändern');
        const together=t('Alle opvolgende taken meenemen','Include all successors','Alle Nachfolger einbeziehen');
        const alternate=t('Alternatieve datum zoeken','Find another date','Alternativtermin suchen');
        const d=dialog(t('Gevolgen van de wijziging','Impact of the change','Folgen der Änderung'),
          `${alternative?`<p class="r17-highlight">${t('Alternatieve datum gevonden. Controleer het voorstel.','Another date found. Review the proposal.','Alternativtermin gefunden. Vorschlag prüfen.')}</p>`:''}
          <div class="r17-switch"><button data-preview="full" aria-pressed="true">${t('Met opvolgers','With successors','Mit Nachfolgern')} (${plan.moved?.size||0})</button>
          <button data-preview="primary" aria-pressed="false">${t('Alleen selectie','Selection only','Nur Auswahl')}</button></div>
          <div data-impact></div><p data-find role="status" class="r17-muted"></p>`,
          `${cancel()}<button data-next>${alternate}</button><button data-apply="primary">${only}</button><button class="r17-primary" data-apply="full">${together}</button>`);
        d.dataset.mode='review';
        function view(key){
          const item=key==='full'?full:primary;
          d.querySelectorAll('[data-preview]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preview===key)));
          d.querySelector('[data-impact]').innerHTML=diffHtml(c,c.model,item.model)+
            (item.error?`<p class="r17-error">${esc(item.error)}</p>`:'')+
            (key==='primary'&&(plan.moved?.size||!plan.ok)?`<p class="r17-warn">${t('Opvolgers blijven staan. Controleer de afhankelijkheden.','Successors stay in place. Check dependencies.','Nachfolger bleiben unverändert. Verknüpfungen prüfen.')}</p>`:'')+
            issuesHtml(item.issues);
        }
        view('full');
        d.querySelectorAll('[data-preview]').forEach(b=>b.onclick=()=>view(b.dataset.preview));
        for(const [key,item] of Object.entries({primary,full})){
          const b=d.querySelector('[data-apply="'+key+'"]');
          b.disabled=!!item.error||(!plan.ok&&!!plan.errors?.some(x=>/circula|cycle|zykl/i.test(x)));
          b.onclick=()=>{
            if(d.querySelector('[aria-pressed=true]')?.dataset.preview!==key&&item.model!== (key==='full'?primary:full).model){
              view(key);
              d.querySelector('[data-find]').textContent=t('Controleer deze keuze en klik nogmaals om op te slaan.','Review this choice and click again to save.','Auswahl prüfen und zum Speichern erneut klicken.');
              return;
            }
            const saved=c.commit(item.model,message,item.ids,meta);
            if(saved.ok&&plan.warnings?.length)toast(host.predecessorWarning(plan.warnings),'warn',6500);
          };
        }
        const next=d.querySelector('[data-next]');
        next.disabled=!ids.some(id=>proposal.sched[id]?.start);
        next.onclick=async()=>{
          next.disabled=true;
          const status=d.querySelector('[data-find]');
          status.textContent=t('Werkdagen controleren…','Checking working days…','Arbeitstage prüfen…');
          try{
            for(let step=1;step<=60;step++){
              if(step%3===1)await new Promise(r=>setTimeout(r,0));
              if(!d.isConnected)return;
              const option=shift(proposal,ids,step,c.working);
              if(ids.every(id=>option.sched[id]?.start===c.model.sched[id]?.start))continue;
              const result=assess(c,option,ids);
              if(!result.full.error&&!result.plan.warnings?.length&&!result.full.issues.some(x=>x.severity!=='info')){
                show(option,true);return;
              }
            }
            status.textContent=t('Geen vrij alternatief binnen 60 volgende werkdagen.','No suitable date in the next 60 working days.','Kein freier Termin in den nächsten 60 Arbeitstagen.');
          }catch(e){fail(e.message);}
          finally{next.disabled=false;}
        };
      }
      show(original);return {ok:true,pending:true};
    }
    function compare(c){
      const history=(c.model.revisions||[]).filter(r=>r.snapshot?.rows&&r.snapshot.sched).reverse();
      const d=dialog(label('compare'),history.length?`<div class="r17-fields"><label>${t('Revisie','Revision','Revision')}<select data-history>${history.map((r,i)=>`<option value="${i}">${esc([r.revNo||r.id,r.revisionDate,r.description].filter(Boolean).join(' · '))}</option>`).join('')}</select></label></div><div data-compare></div>`:
        `<p>${t('Sla eerst een revisie van dit project op.','Save a project revision first.','Zuerst eine Projektrevision speichern.')}</p>`);
      if(!history.length)return;
      const picker=d.querySelector('[data-history]');
      (picker.onchange=()=>{d.querySelector('[data-compare]').innerHTML=diffHtml(c,history[Number(picker.value)].snapshot,c.model);})();
    }
    // A personal alternative stores just the proposed dates and original ranges.
    // Never replace a project with an old full copy, including its access or history.
    function shelf(c,section){
      const key=c.key(section+'.'+c.pid), read=()=>{
        if(!key||key!==c.key(section+'.'+c.pid))throw Error(t('Sessie gewijzigd.','Session changed.','Sitzung geändert.'));
        const rows=JSON.parse(localStorage.getItem(key)||'[]');
        if(!Array.isArray(rows))throw Error(t('Opslag onleesbaar.','Storage unreadable.','Speicher nicht lesbar.'));
        return rows;
      };
      return {read,save(items){
        try{read();localStorage.setItem(key,JSON.stringify(items));return true;}
        catch(e){fail(t('Opslaan in deze browser mislukt.','Unable to save in this browser.','Speichern in diesem Browser fehlgeschlagen.'));return false;}
      }};
    }
    function collection(c,section,content,load,getValue){
      const shelfApi=shelf(c,section),items=shelfApi.read(),scenario=section==='scenario';
      const d=dialog(label(section),`<p class="r17-muted">${t('Voor dit project en je eigen account in deze browser.','For this project and your own account in this browser.','Für dieses Projekt und Ihr Konto in diesem Browser.')}</p>
        <div class="r17-fields"><label>${t('Naam','Name','Name')}<input data-title maxlength="75" autocomplete="off"></label>
        <label>${t('Opgeslagen','Saved','Gespeichert')}<select data-list></select></label></div>
        <div class="r17-actions"><button data-load>${t('Openen','Open','Öffnen')}</button><button data-remove>${t('Verwijderen','Delete','Löschen')}</button></div>${content}`,
        `${cancel()}<button data-store class="r17-primary">${scenario?t('Alternatief bewaren','Save alternative','Alternative speichern'):t('Huidige weergave opslaan','Save current view','Aktuelle Ansicht speichern')}</button>`);
      const field=d.querySelector('[data-title]'),list=d.querySelector('[data-list]'),loadBtn=d.querySelector('[data-load]'),remove=d.querySelector('[data-remove]');
      const refresh=()=>{
        list.innerHTML=items.map((it,i)=>`<option value="${i}">${esc(it.name)}</option>`).join('')||'<option>—</option>';
        list.disabled=remove.disabled=loadBtn.disabled=!items.length;
      };
      refresh();
      loadBtn.onclick=()=>{const it=items[Number(list.value)];if(it){field.value=it.name;load(it.value);}};
      remove.onclick=()=>{
        const i=Number(list.value);if(!items[i])return;
        if(!remove.dataset.confirm){remove.dataset.confirm='1';remove.textContent=t('Definitief verwijderen','Confirm deletion','Löschen bestätigen');return;}
        const keep=items.filter((_,j)=>j!==i);
        if(shelfApi.save(keep)){items.splice(i,1);refresh();list.onchange();}
      };
      list.onchange=()=>{delete remove.dataset.confirm;remove.textContent=t('Verwijderen','Delete','Löschen');};
      d.querySelector('[data-store]').onclick=()=>{
        const name=field.value.trim();
        if(!name){field.focus();return fail(t('Vul een naam in.','Enter a name.','Namen eingeben.'));}
        if(items.some(it=>it.name.toLowerCase()===name.toLowerCase()))return fail(t('Kies een nieuwe naam.','Choose a new name.','Neuen Namen wählen.'));
        const value=getValue();if(!value)return;
        if(shelfApi.save([{name,value},...items])){close();toast(t('Bewaard in deze browser','Saved in this browser','Im Browser gespeichert'));}
      };
      return d;
    }
    function views(c){
      collection(c,'views','',p=>{if(c.pid!==currentProjectId())return;close();host.applyView(p);},host.readView);
    }
    function scenario(c){
      const options=c.model.rows.filter(r=>r.type!=='summary'&&!r.locked&&!r.datesLocked&&c.model.sched[r.id]?.start);
      if(!options.length)return fail(t('Geen verplaatsbare taken.','No movable tasks.','Keine verschiebbaren Aufgaben.'));
      let draft=clone(c.model);
      const d=collection(c,'scenario',
        `<p class="r17-highlight">${t('Probeer meerdere datums uit. De actieve planning blijft gelijk tot je de wijzigingen overneemt.','Try multiple dates. Your schedule only changes when you apply the proposal.','Termine ausprobieren. Erst beim Übernehmen ändert sich die Planung.')}</p>
        <div class="r17-fields"><label>${t('Taak','Task','Aufgabe')}<select data-task>${options.map(r=>`<option value="${esc(r.id)}" ${c.ids.includes(r.id)?'selected':''}>${esc(r.name||r.id)}</option>`).join('')}</select></label>
        <label>${t('Nieuwe start','New start','Neuer Beginn')}<input type="date" data-date></label></div>
        <div class="r17-actions"><button data-try>${t('Doorrekenen','Calculate','Berechnen')}</button><button data-clear>${t('Herstellen','Reset','Zurücksetzen')}</button></div>
        <div data-result></div><button data-adopt disabled>${t('Wijzigingen overnemen','Apply changes','Änderungen übernehmen')}</button>`,
        changes=>{
          const m=clone(c.model);
          for(const [id,a,b,start,end,duration] of changes){
            const r=m.rows.find(r=>r.id===id),sc=m.sched[id];
            if(!r||r.locked||r.datesLocked||!sc||sc.start!==a||sc.end!==b||!engine().isoDate(start)||!engine().isoDate(end)||end<start||!Number.isInteger(duration))
              return fail(t('Het project is gewijzigd. Maak een nieuw alternatief.','The project changed. Create a new alternative.','Projekt geändert. Neue Alternative erstellen.'));
            m.sched[id]={...sc,start,end,workdays:duration,explicitRange:true};r.duration=duration;
          }
          draft=m;display();
        },()=>{
          const entries=changes(c.model,draft).map(({row,from,to})=>[row.id,from.start,from.end,to.start,to.end,to.workdays]);
          if(!entries.length){fail(t('Bereken eerst een wijziging.','Calculate a change first.','Zuerst eine Änderung berechnen.'));return;}
          return entries;
        });
      const task=d.querySelector('[data-task]'),date=d.querySelector('[data-date]'),adopt=d.querySelector('[data-adopt]');
      const dates=()=>{date.value=draft.sched[task.value].start;};task.onchange=dates;
      function display(){
        const ids=changes(c.model,draft).map(x=>x.row.id);
        const warnings=ids.length?root.CWSAssistant17.analyze(c,draft,ids):[];
        d.querySelector('[data-result]').innerHTML=diffHtml(c,c.model,draft)+issuesHtml(warnings);
        adopt.disabled=!ids.length;dates();
      }
      display();
      d.querySelector('[data-clear]').onclick=()=>{draft=clone(c.model);display();};
      d.querySelector('[data-try]').onclick=()=>{
        if(!engine().isoDate(date.value)||!c.working(date.value))return fail(t('Kies een werkdag.','Choose a working day.','Arbeitstag wählen.'));
        const id=task.value,delta=daysDiff(draft.sched[id].start,date.value,c.working);
        const proposal=shift(draft,[id],delta,c.working),result=assess(c,proposal,[id]);
        if(result.full.error)return fail(result.full.error);
        draft=result.full.model;d.querySelector('[data-r17-failure]')?.remove();display();
      };
      adopt.onclick=()=>c.save(draft,t('Alternatief overgenomen','Alternative applied','Alternative übernommen'),changes(c.model,draft).map(x=>x.row.id));
    }
    function stop(drag){
      clearTimeout(drag.r17Timer);cancelAnimationFrame(drag.r17Frame);
      document.body.removeAttribute('data-r17-drop');
      $('#r17-guide')?.remove();
    }
    function track(drag,event){
      drag.xy=[event.clientX,event.clientY];
      if(drag.r17Frame)return;
      const tick=()=>{
        drag.r17Frame=0;
        if(UI.drag!==drag)return;
        const box=$('#boardWrap'),bounds=box.getBoundingClientRect();
        const left=Math.max(bounds.left,$('#board .table-pane')?.getBoundingClientRect().right||0);
        const [x,y]=drag.xy;
        if(y<bounds.top-35||y>bounds.bottom+35)return;
        const offset=x>bounds.right-36?Math.min(16,(x-bounds.right+36)/2):x<left+36?-Math.min(16,(left+36-x)/2):0;
        if(!offset)return;
        const a=box.scrollLeft;box.scrollLeft+=offset;
        if(box.scrollLeft===a)return;
        const move=new PointerEvent('pointermove',{pointerId:drag.pointerId,clientX:x,clientY:y,cancelable:true});
        move.r17Scroll=true;root.dispatchEvent(move);drag.r17Frame=requestAnimationFrame(tick);
      };
      drag.r17Frame=requestAnimationFrame(tick);
    }
    function guide(drag,info,prepare){
      const bar=drag.previewBar,box=bar.getBoundingClientRect();
      const bounds=$('#boardWrap').getBoundingClientRect(),edge=drag.handle==='right'?box.right:box.left;
      const line=$('#r17-guide')||document.body.appendChild(document.createElement('div'));
      line.id='r17-guide';line.style.left=Math.round(edge)+'px';line.style.top=bounds.top+'px';line.style.height=bounds.height+'px';
      const sc=drag.previewSchedule;
      const caption=[drag.rowSnapshot.name||drag.rowId,format(sc.start)+' → '+format(sc.end),sc.workdays+' '+t('wd','wd','AT')].join(' · ');
      info.textContent=caption;
      document.body.dataset.r17Drop='waiting';
      clearTimeout(drag.r17Timer);
      drag.r17Timer=setTimeout(()=>{
        if(UI.drag!==drag||drag.previewSchedule!==sc)return;
        const draft=prepare(drag);
        let reason=draft?.error;
        if(!draft)reason=t('Niet beschikbaar','Unavailable','Nicht verfügbar');
        if(!reason){
          const c=drag.r17Context||(drag.r17Context=context());
          const {plan,full}=assess(c,draft.model,draft.editedIds);
          reason=full.error||full.issues[0]?.title||(plan.warnings?.length?t('Controleer voorganger','Check predecessor','Vorgänger prüfen'):'');
        }
        document.body.dataset.r17Drop=reason?'blocked':'ok';
        info.textContent=caption+' · '+(reason?'! '+reason:'✓ '+t('Loslaten voor controle','Release to review','Zur Prüfung loslassen'));
      },65);
    }
    let source,marker,frame,vertical=0,horizontal=0;
    function clearMarker(){
      if(marker)delete marker.dataset.r17Marker;marker=null;
      cancelAnimationFrame(frame);frame=0;
    }
    function stopTable(){clearMarker();source=null;}
    document.addEventListener('dragstart',e=>{
      const cell=e.target.closest?.('#tableRows tr[data-id],#ganttHead th[data-col]');
      if(cell)source=cell;
    },true);
    function dropHint(event,target,inspect){
      if(!source||source.tagName!==target.tagName){event.dataTransfer.dropEffect='none';return;}
      const col=source.tagName==='TH';
      if(marker!==target){
        clearMarker();marker=target;
        const status=inspect(col?source.dataset.col:source.dataset.id);
        const ok=status?.enabled&&(col||canEditPlanning()&&!UI.revisionId);
        marker.dataset.r17Marker=(ok?'ok':'bad')+(col?(status?.after?'-right':'-left'):'-top');
      }
      event.dataTransfer.dropEffect=marker.dataset.r17Marker.startsWith('ok')?'move':'none';
      const pane=$('#board .table-pane'),box=$('#boardWrap'),r=box.getBoundingClientRect(),b=pane.getBoundingClientRect();
      vertical=col?0:event.clientY<r.top+76?-7:event.clientY>r.bottom-30?7:0;
      horizontal=!col?0:event.clientX<b.left+32?-8:event.clientX>b.right-32?8:0;
      const scroll=()=>{
        frame=0;if(!marker||(!vertical&&!horizontal))return;
        if(vertical)box.scrollTop+=vertical;
        if(horizontal)pane.scrollLeft+=horizontal;
        frame=requestAnimationFrame(scroll);
      };
      if(!frame&&(vertical||horizontal))frame=requestAnimationFrame(scroll);
    }
    document.addEventListener('dragover',e=>{if(marker&&!marker.contains(e.target))clearMarker();},true);
    document.addEventListener('dragleave',e=>{if(marker&&!e.relatedTarget)clearMarker();});
    for(const ev of ['drop','dragend'])document.addEventListener(ev,stopTable,true);
    return {refresh,review,guide,track,stop,dropHint};
  }
  root.CWSTools17=Object.freeze({install,changes,daysDiff,shift,applyPlan,finish});
})(typeof window==='undefined'?globalThis:window);
