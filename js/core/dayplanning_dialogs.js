/* Day planning editors. All writes use the shared store and its tenant/CAS/undo path. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s,locale:()=> 'nl-NL'},t=(s,v)=>L.t(s,v);
  const C=()=>window.CWS||window.parent?.CWS, M=()=>window.CWS_DayPlanningModel, B=()=>window.CWS_DayPlanningBoard;
  const state=()=>C().getState(), clone=v=>JSON.parse(JSON.stringify(v)), $=(q,r=document)=>r.querySelector(q), $$=(q,r=document)=>[...r.querySelectorAll(q)];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>n===null?t('Uren niet ingesteld'):Number(n||0).toLocaleString(L.locale(),{maximumFractionDigits:2});
  const uid=prefix=>`${prefix}_${crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)}`;
  const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const departments=()=>C().departments?.list?.(state())||[];
  const deptLabel=id=>C().departments?.label?.(id,state())||id||t('Zonder afdeling');
  const projectLabel=id=>{const p=state().projects?.byId?.[id]||{};return [p.nr,p.name||id].filter(Boolean).join(' · ');};
  const types={machine:'Machine',equipment:'Materieel',tool:'Gereedschap',vehicle:'Voertuig',workspace:'Werkplek',space:'Ruimte',material:'Materiaal',consumable:'Verbruiksmiddel',document:'Document',service:'Dienst',external:'Extern',employee:'Medewerker',team:'Ploeg'};
  const typeLabel=r=>r.customType||types[r.type]&&t(types[r.type])||r.type||t('Middel');
  const modeLabel=mode=>t(({unique:'Uniek middel',pool:'Aantal per tijdvak',consumable:'Voorraad / verbruik',requirement:'Voorwaarde / document'})[mode]||'Uniek middel');
  const deliveryLabel=status=>t(({not_requested:'Alleen deel-link',not_configured:'Maildienst niet beschikbaar',sent:'Uitnodiging verstuurd.',failed:'E-mailverzending niet bevestigd',sending:'E-mailverzending nog onzeker'})[status]||'E-mailverzending niet bevestigd');
  const field=(label,content,wide=false)=>`<label class="dp-field${wide?' dp-field-wide':''}"><span>${esc(t(label))}</span>${content}</label>`;
  const input=(name,value='',type='text',extra='')=>`<input name="${esc(name)}" type="${type}" value="${esc(value)}" ${extra}>`;
  const displayEnd = value => value === '24:00' ? '00:00' : value;
  const dayEnd = (start,end) => start && start !== '00:00' && end === '00:00' ? '24:00' : end;
  const hourInput=(name,value,extra='')=>input(name,typeof value==='number'?value.toLocaleString(L.locale(),{useGrouping:false,maximumFractionDigits:20}):value,'text',`inputmode="decimal" pattern="([0-9]+([.,][0-9]+)?|[.,][0-9]+)" ${extra}`);
  const decimal=value=>value===''?null:Number(value.replace(',','.'));
  const options=(rows,value)=>rows.map(r=>{const v=Array.isArray(r)?r[0]:r,txt=Array.isArray(r)?r[1]:r;return `<option value="${esc(v)}"${String(v)===String(value)?' selected':''}>${esc(txt)}</option>`;}).join('');
  const select=(name,rows,value='',extra='')=>`<select name="${esc(name)}" ${extra}>${options(rows,value)}</select>`;
  const {canEdit,canManageEmployees,canManage,persist,persistItems,saveItems,canRequestStaff,canSimulateMove,copyWork,canShare}=window.CWS_DayPlanningCommands;
  const toast=message=>window.UI?.toast?.(message);
  function dialog(title,body,{testid='dp-dialog',wide=true}={}){
    const previous=document.activeElement,el=document.createElement('dialog');
    el.className='dp-dialog'+(wide?' dp-dialog-wide':'');el.dataset.testid=testid;
    const heading=uid('dp-dialog-title');el.setAttribute('aria-labelledby',heading);
    el.innerHTML=`<header class="dp-dialog-head"><h2 id="${heading}">${esc(t(title))}</h2><button type="button" class="dp-dialog-close" aria-label="${esc(t('Venster sluiten'))}">×</button></header><div class="dp-dialog-content">${body}</div><div class="dp-dialog-errors" data-testid="dp-dialog-errors" role="alert" hidden></div><footer class="dp-dialog-foot"></footer>`;
    document.body.append(el);el.showModal();
    const close=()=>{el.close();el.remove();previous?.isConnected&&previous.focus({preventScroll:true});};
    $('.dp-dialog-close',el).onclick=close;el.addEventListener('cancel',e=>{e.preventDefault();close();});
    const error=value=>{const box=$('.dp-dialog-errors',el);box.textContent=Array.isArray(value)?value.map(x=>typeof x==='string'?x:x.message).join('\n'):String(value||'');box.hidden=!value||Array.isArray(value)&&!value.length;};
    const action=(label,run,{primary=false,testid='',disabled=false}={})=>{const b=document.createElement('button');b.type='button';b.textContent=t(label);b.className=primary?'dp-button dp-primary':'dp-button';b.disabled=disabled;if(testid)b.dataset.testid=testid;$('.dp-dialog-foot',el).append(b);b.onclick=async()=>{error('');b.disabled=true;try{await run({close,el,error});}catch(e){error(e.message||e);}finally{if(b.isConnected)b.disabled=disabled;}};return b;};
    let drag=null;const header=$('.dp-dialog-head',el);
    header.addEventListener('pointerdown',e=>{if(el.classList.contains('dp-activity-drawer')||e.button!==0||e.target.closest('button'))return;const r=el.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top};header.setPointerCapture(e.pointerId);e.preventDefault();});
    header.addEventListener('pointermove',e=>{if(!drag)return;const x=Math.max(0,Math.min(innerWidth-el.offsetWidth,drag.left+e.clientX-drag.x)),y=Math.max(0,Math.min(innerHeight-48,drag.top+e.clientY-drag.y));Object.assign(el.style,{margin:'0',left:`${x}px`,top:`${y}px`});});
    const finish=()=>{drag=null;};header.addEventListener('pointerup',finish);header.addEventListener('pointercancel',finish);
    return{el,close,error,action};
  }
  function validateMasterChange(update){
    const candidate=clone(state());update(candidate);
    const fields=['dayPlanningVersion','requiredPeople','resourceBookings','requirements','actualHours','remainingHours','releaseStatus'];
    const ids=new Set((candidate.planningAssignments||[]).filter(row=>fields.some(key=>Object.hasOwn(row,key))).map(row=>row.id));
    const items=M().list(candidate).filter(row=>ids.has(row.id));
    if(!items.length)return;
    const before=new Map(M().list(state()).map(row=>[String(row.id),row]));
    const preserveInactiveBookings=items.filter(row=>before.has(String(row.id))&&M().PLAN_FIELDS.every(key=>JSON.stringify(before.get(String(row.id))[key])===JSON.stringify(row[key]))).map(row=>String(row.id));
    const check=M().validate(candidate,items,{replacingIds:items.map(row=>row.id),preserveInactiveBookings});
    if(!check.ok)throw new Error([...new Set(check.errors.map(e=>t(e.message)))].join('\n'));
  }
  const getAssignment=id=>M().list(state()).find(a=>String(a.id)===String(id));
  function resolveAssignment(value={},suppliedState=null){
    if(typeof value==='string')value={assignmentId:value};
    const st=suppliedState||state(),lookup=id=>M().list(st).find(a=>String(a.id)===String(id)),ctx=B()?.getState?.()||{},existing=value.assignmentId?lookup(value.assignmentId):value.id?lookup(value.id):null;
    let item=existing?clone(existing):clone(value);
    const source=value.sourceAssignmentId||value.sourceId;
    if(!existing&&source){const row=lookup(source);if(row)item=clone(row);}
    if(!existing&&!source&&value.projectId&&(value.ganttTaskId||value.taskId)){
      const sourceItem=M().list(st).find(a=>a.projectId===value.projectId&&String(a.ganttTaskId)===String(value.ganttTaskId||value.taskId)&&a.date===(value.date||ctx.date));
      if(sourceItem)item=clone(sourceItem);
    }
    if(value.date)item.date=value.date;if(value.startTime||value.start)item.startTime=value.startTime||value.start;if(value.endTime||value.end)item.endTime=value.endTime||value.end;
    const saved=existing&&st.planningAssignments?.some(a=>a.id===existing.id);
    const untimed=Object.hasOwn(value,'startTime')&&value.startTime===''&&Object.hasOwn(value,'endTime')&&value.endTime==='';
    const start=untimed?'':item.startTime||value.startTime||value.start||(saved?'':'08:00');
    item={...item,id:item.id||uid('work'),dayPlanningVersion:1,projectId:item.projectId||ctx.projectId||'',ganttTaskId:item.ganttTaskId||value.taskId||'',departmentId:item.departmentId??ctx.departmentId??'',date:item.date||ctx.date||today(),startTime:start,endTime:untimed?'':item.endTime||value.endTime||value.end||(start?M().timeString(Math.min(1440,(M().timeMinutes(start)??480)+60)):''),requiredPeople:item.requiredPeople??Math.max(1,item.employeeIds?.length||0),employeeIds:item.employeeIds||[],resourceBookings:item.resourceBookings||[],requirements:item.requirements||[],releaseStatus:item.releaseStatus||'concept'};
    if(value.workItemId){item.workItemId=value.workItemId;if(!existing){for(const key of ['employeeIds','resourceBookings'])if(Object.hasOwn(value,key))item[key]=clone(value[key]);}}
    if(value.resourceId){const resource=M().resources(st).find(r=>r.id===value.resourceId);if(resource?.type==='employee')item.employeeIds=[...new Set([...item.employeeIds,value.resourceId])];else if(resource&&!item.resourceBookings.some(r=>r.resourceId===resource.id))item.resourceBookings.push({resourceId:resource.id,quantity:1});}
    return item;
  }
  function openStaffRequests(selected='') {
    if (!canRequestStaff()) return;
    const company=window.parent.CWSCompany, identity={...company.get()};
    const baseVersion=C().getRemoteVersion();
    let query='';
    const d=dialog('Personeelsaanvragen','<div data-requests aria-live="polite"></div>',{testid:'dp-staff-requests'});
    const output=$('[data-requests]',d.el);
    const labels={draft:'Concept',submitted:'Ingediend',approved:'Goedgekeurd',rejected:'Afgewezen',withdrawn:'Ingetrokken',changed:'Opnieuw indienen'};
    const actions={submit:'Aanvraag indienen',approve:'Aanvraag goedkeuren',reject:'Aanvraag afwijzen',withdraw:'Aanvraag intrekken'};
    const status=id=>t(labels[id]||'Concept');
    const slots=new Map(M().list(state()).map(item=>[String(item.id),item]));
    const sameCompany=()=>canRequestStaff() && company.get().companyId===identity.companyId &&
      company.get().email===identity.email;
    const editable=()=>sameCompany() && C().getRemoteVersion()===baseVersion && !C().hasPendingChanges?.();
    const stale=()=>new Error(t('De planning of de aanvraag is gewijzigd. Vernieuw de gegevens.'));
    const escapedLabel=(label,value)=>'<div><strong>'+esc(t(label))+'</strong> '+esc(value)+'</div>';
    let busy=false;
    const back=d.action('Alle aanvragen',()=>refresh('list'));
    const update=d.action('Vernieuwen',()=>refresh(selected?'read':'list'));
    const reload=d.action('Planning opnieuw laden',async()=>{
      if(!sameCompany()||C().hasPendingChanges?.()||!await C().loadServerVersion())throw stale();
    });
    reload.hidden=true;
    d.action('Sluiten',()=>d.close());

    function showList(requests) {
      selected='';
      back.hidden=true;
      const rows=requests.filter(r=>slots.has(r.assignmentId)).sort((a,b)=>
        Number(b.status==='submitted')-Number(a.status==='submitted')||
        slots.get(a.assignmentId).date.localeCompare(slots.get(b.assignmentId).date));
      if(!rows.length){
        output.textContent=t('Kies in een werkpakket een personeelsaanvraag en sla het werkpakket op.');
        return;
      }
      output.innerHTML=field('Aanvragen doorzoeken',input('staffQuery',query,'search','data-staff-query'),true)+
        '<table class="dp-detail-table"><thead><tr>'+
        ['Datum','Project','Werk','Functie','Status'].map(key=>'<th>'+esc(t(key))+'</th>').join('')+
        '</tr></thead><tbody>'+rows.map(({assignmentId:id,status:code})=>{
          const row=slots.get(id);
          return '<tr><td>'+esc(row.date)+'</td><td>'+esc(projectLabel(row.projectId))+
            '</td><td><button type="button" class="dp-link" data-staff-item="'+esc(id)+'">'+
            esc(row.title||id)+'</button></td><td>'+esc(row.staffPlan?.jobRole||'—')+'</td><td>'+
            esc(status(code))+'</td></tr>';
        }).join('')+'</tbody></table>';
      const search=$('[data-staff-query]',output);
      search.oninput=()=>{
        query=search.value;
        const needle=query.trim().toLocaleLowerCase();
        for(const row of $$('tbody tr',output))row.hidden=!row.textContent.toLocaleLowerCase().includes(needle);
      };
      search.oninput();
      $$('[data-staff-item]',output).forEach(button=>button.onclick=()=>{
        selected=button.dataset.staffItem;
        refresh('read');
      });
    }

    function showRequest(result) {
      const row=slots.get(selected);
      if(!row||!row.staffPlan)throw stale();
      const plan=row.staffPlan;
      const source={open:'Open aanvraag',internal:'Eigen personeel',hire:'Inhuur'};
      const preferred=M().resources(state()).find(person=>person.id===plan.preferred);
      back.hidden=false;
      output.innerHTML='<h3>'+esc(row.title)+' · '+esc(status(result.status))+'</h3>'+
        '<div class="dp-form-grid">'+
        escapedLabel('Project',projectLabel(row.projectId))+
        escapedLabel('Afdeling',deptLabel(row.departmentId))+
        escapedLabel('Datum',[row.date,row.startTime,row.endTime].filter(Boolean).join(' · '))+
        escapedLabel('Functie',[t(source[plan.staffSource]),plan.jobRole].filter(Boolean).join(' · '))+
        escapedLabel('Benodigde mensen',row.requiredPeople)+escapedLabel('Benodigde mensuren',fmt(row.hours))+
        escapedLabel('Inzetpercentage',plan.percent==null?'—':fmt(plan.percent)+'%')+
        escapedLabel('Voorkeursmedewerker',preferred?.name||plan.preferred||'—')+
        escapedLabel('Benodigde competenties',(row.requiredSkills||[]).join(', ')||'—')+
        escapedLabel('Transportafspraak',plan.transportNote||'—')+
        escapedLabel('Reistijd (uur)',fmt(plan.travelHours))+
        escapedLabel('Overwerk (uur)',fmt(plan.overtimeHours))+'</div>'+
        '<p>'+esc(t('Een andere beheerder beoordeelt de aanvraag. Goedkeuring boekt geen uren of medewerkers.'))+'</p>'+
        (result.actions.length?field('Toelichting bij aanvraag of besluit',
          '<textarea maxlength="500" rows="2" data-staff-note></textarea>',true)+
          '<div class="dp-form-grid" style="margin:8px 0 12px">'+result.actions.map(action=>
            '<button type="button" class="dp-button" data-staff-action="'+action+'">'+esc(t(actions[action]))+'</button>'
          ).join('')+'</div>':'')+
        (result.history.length?'<h3>'+esc(t('Aanvraaghistorie'))+'</h3><ol>'+result.history.map(event=>
          '<li style="overflow-wrap:anywhere">'+esc([new Date(event.at).toLocaleString(L.locale()),event.actor,status(event.status),event.note]
            .filter(Boolean).join(' · '))+'</li>').join('')+'</ol>':'');
      $$('[data-staff-action]',output).forEach(button=>button.onclick=()=>{
        const action=button.dataset.staffAction, note=$('[data-staff-note]',output).value.trim();
        if(action==='reject'&&!note)return d.error(t('Vul bij afwijzen de reden in. Gebruik maximaal 500 tekens.'));
        refresh(action,{revision:result.revision,note});
      });
    }

    async function refresh(action,extra={}) {
      if(busy)return;
      busy=true;
      d.error('');
      back.disabled=update.disabled=true;
      $$('button',output).forEach(button=>button.disabled=true);
      try {
        if(C().hasPendingChanges?.())throw new Error(t('Sla de openstaande wijzigingen op en herlaad de planning.'));
        if(!editable())throw stale();
        const response=await company.fetch('/api/staff-requests',{
          method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action,baseVersion,assignmentId:selected,...extra})
        });
        const result=await response.json();
        if(!d.el.isConnected)return;
        if(result.code==='STAFF_VERSION'){
          const editing=!!document.querySelector('[data-testid="dp-assignment-dialog"]');
          back.hidden=update.hidden=true;
          reload.hidden=editing;
          throw new Error(t(editing?'Sla de openstaande wijzigingen op en herlaad de planning.':'De planning is gewijzigd. Laad de planning opnieuw en open de aanvraag.'));
        }
        if(!editable()||response.status===409)throw stale();
        if(!response.ok)throw new Error(t(result.error||'De aanvraag is niet gelukt.'));
        if(action==='list')showList(result.requests);else showRequest(result);
        $('.dp-dialog-content',d.el).scrollTop=0;
      } catch(error) {
        output.replaceChildren();
        d.error(error.message);
      } finally {
        back.disabled=update.disabled=false;
        busy=false;
      }
    }
    back.hidden=!selected;
    refresh(selected?'read':'list');
  }
  // Read only an aggregate of the work records for this saved assignment. Import replaces
  // the field after explicit confirmation. The existing editor still controls save and undo.
  function workSummary(form,job){
    const company=window.parent.CWSCompany, owner={...company?.get?.()}, user=C().getCurrentUser?.();
    if(!company?.moduleAllowed?.('mijnwerk')||owner.supportSession||!owner.companyId||!owner.email||
       user?.accessScope!=='company'||!['admin','planner'].includes(user.role)||state().meta?.fictitious)return;
    const words=({
      en:['Check work orders','Hours','Faults','Scans','Earlier versions','Use total','Review hours for earlier versions separately.','Reopen the saved job to check the work orders.','Replace the hours with the work order total?'],
      de:['Aufträge prüfen','Stunden','Störungen','Scans','Frühere Versionen','Summe verwenden','Frühere Stunden separat prüfen.','Gespeicherten Auftrag erneut öffnen.','Stunden durch die Summe der Arbeitsaufträge ersetzen?']
    })[L.get?.()]||['Werkbonnen controleren','Uren','Storingen','Scans','Eerdere versies','Totaal overnemen','Beoordeel uren uit eerdere versies afzonderlijk.','Heropen het opgeslagen werkpakket om de werkbonnen te controleren.','Gewerkte uren vervangen door het totaal van de werkbonnen?'];
    const field=form.elements.actualHours, group=document.createElement('div'),load=document.createElement('button'),use=document.createElement('button'),label=document.createElement('p');
    [load,use].forEach(b=>{b.type='button';b.className='dp-button';});
    load.textContent=words[0];use.textContent=words[5];use.hidden=true;
    label.setAttribute('role','status');group.append(load,label,use);field.closest('section').append(group);
    const valid=()=>form.isConnected&&company.get()?.companyId===owner.companyId&&company.get()?.email===owner.email&&!company.get()?.supportSession;
    function context(){return JSON.stringify([...new FormData(form)].filter(([k])=>!['actualHours','remainingHours'].includes(k)));}
    const initial=context();
    async function read(){
      if(!valid()||context()!==initial)throw Error();
      const p=new URLSearchParams({assignmentId:job.id,review:'summary'});
      const res=await company.fetch('/api/personal-work?'+p,{cache:'no-store'});
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!valid()||data.id!==job.id||data.projectId!==job.projectId||data.date!==job.date||context()!==initial||!Number.isSafeInteger(data.minutes))throw Error();
      return data;
    }
    async function check(apply){
      load.disabled=use.disabled=true;
      try{
        const data=await read();
        const value=(data.minutes/60).toLocaleString(L.locale(),{maximumFractionDigits:6});
        const key=JSON.stringify(data);
        const same=key===use.dataset.preview;
        use.dataset.preview=key;
        label.textContent=[value,data.issues,data.scans,data.outdated].map((n,i)=>words[i+1]+' '+n).join(' / ')+(data.outdated?' - '+words[6]:'');
        use.hidden=!data.minutes||!!data.outdated||decimal(field.value)===decimal(value);
        if(apply&&same&&!use.hidden&&window.confirm(words[8])){
          field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));use.hidden=true;
        }
      }catch{use.hidden=true;label.textContent=words[7];}
      finally{load.disabled=use.disabled=false;}
    }
    load.onclick=()=>check(false);use.onclick=()=>check(true);
  }
  function openNightShift(id){
    const model=M(),parts=model.nightParts(state(),id);
    if(!parts.length||parts.some(row=>!canEdit(row.departmentId)||row.locked))throw Error(t('Je hebt geen bewerkrechten voor deze afdeling.'));
    const shift=parts[0].nightShift;
    const d=dialog('Hele nachtdienst',`<form>
      <p><strong>${esc(parts[0].title)}</strong> · ${esc(t('Lokale klokuren per kalenderdag'))}</p>
      <div class="dp-form-grid">
        ${field('Begindatum',input('startDate',shift.startDate,'date','required'))}
        ${field('Van',input('startTime',shift.startTime,'time','required step="60"'))}
        ${field('Einddatum',input('endDate',shift.endDate,'date','required'))}
        ${field('Tot',input('endTime',shift.endTime,'time','required step="60"'))}
      </div>
      <p>${esc(t('De totale werkbehoefte blijft behouden. Controleer de uren per dag voor het opslaan.'))}</p>
      <div data-night-preview aria-live="polite"></div></form>`,{testid:'dp-night-shift'});
    const form=$('form',d.el),box=$('[data-night-preview]',form);
    const proposal=()=>{
      if(JSON.stringify(parts)!==JSON.stringify(model.nightParts(state(),id)))throw Error(t('Het werkpakket is intussen gewijzigd. Probeer opnieuw.'));
      const rows=model.changeNightShift(state(),id,Object.fromEntries(new FormData(form)));
      const removeIds=parts.filter(old=>!rows.some(row=>row.id===old.id)).map(old=>old.id);
      return {rows,removeIds};
    };
    const preview=()=>{
      try{
        const {rows,removeIds}=proposal(),check=model.validate(state(),rows,{removeIds}),names=new Map(model.resources(state()).map(resource=>[resource.id,resource.name]));
        const totals=model.metrics(state(),rows);
        const describe=row=>[row.date,row.startTime+'–'+row.endTime,row.employeeIds.map(id=>names.get(id)||id).join(', '),
          row.resourceBookings.map(booking=>names.get(booking.resourceId)||booking.resourceId).join(', '),
          fmt(row.hours)+' '+t('benodigde mensuren'),fmt(model.assignedHours(state(),row))+' '+t('ingeplande mensuren')].filter(Boolean).join(' · ');
        const notice=removeIds.length ? '<p class="dp-warning-text" data-night-removed>'+esc(t('Deze boeking na middernacht vervalt bij opslaan.'))+' '+
          esc([parts[1].title,describe(parts[1]),parts[1].notes!==parts[0].notes&&parts[1].notes].filter(Boolean).join(' · '))+'</p>' : '';
        box.innerHTML=notice+rows.map(row=>'<p>'+esc(describe(row))+'</p>').join('')+'<strong>'+esc(t('Totaal'))+' · '+fmt(totals.requiredHours)+' '+esc(t('benodigde mensuren'))+'</strong>'+
          [...check.errors,...check.warnings].map(issue=>'<p class="dp-warning-text">'+esc(t(issue.message))+'</p>').join('');
      }catch(error){box.textContent=error.message;}
    };
    form.onsubmit=e=>e.preventDefault();
    form.oninput=event=>{
      if(event.target.name==='startDate')form.elements.endDate.value=model.addDays(event.target.value,1);
      preview();
    };
    preview();d.action('Annuleren',()=>d.close());
    d.action('Opslaan',async()=>{
      if(!form.reportValidity())return;
      const {rows,removeIds}=proposal();
      await saveItems(rows,{reason:'dayplanning_night_shift_updated',removeIds});
      d.close();B().setState({date:(rows.find(row=>row.id===id)||rows[0]).date});toast(t('Werkpakket opgeslagen.'));
    },{primary:true,testid:'dp-save'});
    return d;
  }
  function openAssignment(value={}){
    const snapshot=value.forceReadonly===true&&value.snapshot?clone(value.snapshot):null;
    const state=()=>snapshot||C().getState();
    let original=resolveAssignment(value,state()),sourceRef=clone(original);
    let detailEditor=null,acknowledgmentButton=null,acknowledgmentAttempt=null;
    const st=state(),sources=M().sourceTasks(st),projects=Object.entries(st.projects?.byId||{}).map(([id,p])=>({id,...p}));
    const Teams=window.CWSPlanboardTeams||window.parent?.CWSPlanboardTeams;
    const employeeSet=new Set(original.employeeIds||[]),bookingMap=new Map((M().normalize(original).resourceBookings||[]).map(b=>[b.resourceId,Number(b.quantity)||1]));
    const departmentScoped=!!window.CWS_InteractivePlanning?.isDepartmentPlanner?.();
    const existing=getAssignment(original.id);
    const editable=(original.departmentId||existing)?canEdit(original.departmentId):!!window.CWS_InteractivePlanning?.canEdit?.();
    const readonly=value.forceReadonly===true||!!original.locked||!editable;
    const fixedSource=Boolean(existing || original.ganttTaskId);
    let unlinkedDraft;
    const projectRows=[['',t('Kies een project')],...projects.map(p=>[p.id,[p.nr,p.name||p.id].filter(Boolean).join(' · ')])];
    const departmentChoice=value=>C().departments?.resolve?.(value,st)||value||'';
    const deptRows=[['',t(departmentScoped&&!readonly?'Kies een afdeling':'Zonder afdeling')],...departments()
      .filter(d=>readonly||!departmentScoped||canEdit(d.id)).map(d=>[d.id,d.name||d.id])];
    const initialBreak=M().bookingBreak(original);
    const initialMode=original.startTime||original.endTime?'fixed-times':original.bookingMode||'';
    const hourModes=[['fixed-times',t('Vaste tijden')],['daily-hours',t('Uren per dag')],['total-hours',t('Totaaluren')]];
    if(!initialMode)hourModes.unshift(['',t('Uren niet ingesteld')]);
    const body=`<form class="dp-assignment-form" novalidate><div class="dp-dialog-intro">${esc(t(readonly?'Gegevens van het geplande werk.':'Plan het werk en koppel mensen, middelen en benodigdheden aan hetzelfde tijdvak.'))}</div><div class="dp-form-grid">
      ${field('Project',select('projectId',projectRows,original.projectId,readonly||fixedSource?'disabled':''))}
      ${field('Fase',select('planningPhase',[],'',readonly||fixedSource?'disabled':''))}
      ${field('Activiteit',select('ganttTaskId',[],original.ganttTaskId,readonly||fixedSource?'disabled':''))}
      ${field('Werk',input('title',original.title||'', 'text',`maxlength="240" ${readonly?'readonly':'placeholder="'+esc(t('Optioneel'))+'"'}`))}
      ${field('Afdeling',select('departmentId',deptRows,departmentChoice(original.departmentId),readonly?'disabled':departmentScoped?'required':''))}
      ${field('Datum',input('date',original.date,'date',`required ${readonly?'readonly':''}`))}
      ${field('Urenregeling',select('bookingMode',hourModes,initialMode,readonly||original.nightShift?'disabled':''))}
      <div class="dp-form-inline">${field('Van',input('startTime',original.startTime,'time',`step="60" ${readonly?'readonly':''}`))}${field('Tot',input('endTime',displayEnd(original.endTime),'time',`step="60" ${readonly?'readonly':''}`))}</div>
      <div class="dp-form-inline">${field('Pauze van',input('breakStart',initialBreak?M().timeString(initialBreak.start):'','time',readonly?'readonly':''))}${field('Pauze tot',input('breakEnd',initialBreak?displayEnd(M().timeString(initialBreak.end)):'','time',readonly?'readonly':''))}</div>
      ${!readonly&&!original.seriesId&&!original.nightShift ? field('Nachtdienst tot de volgende dag', '<input type="checkbox" name="overnight">')+
        '<div data-night-end hidden>'+field('Einddatum',input('endDate',M().addDays(original.date,1),'date','disabled'))+'</div>' : ''}
      ${field('Benodigde mensen',input('requiredPeople',original.requiredPeople,'number',`min="0" max="1000" step="1" ${readonly?'readonly':''}`))}
      ${field('Benodigde mensuren',hourInput('hours',Object.hasOwn(original,'hours')?(original.hours??''):Math.max(0,(M().timeMinutes(original.endTime)-M().timeMinutes(original.startTime))/60*original.requiredPeople),(readonly?'readonly ':'')+'placeholder="'+esc(t('Uren niet ingesteld'))+'"'))}
    </div><p data-hours-description class="dp-muted"></p><div class="dp-hours-actions"><button type="button" class="dp-link" data-action="calculate-hours" ${readonly?'disabled':''}>${esc(t('Bereken uit tijd × benodigde mensen'))}</button><span>${esc(t('Projectbudget en roosteruren blijven afzonderlijke bronnen.'))} ${esc(t('Planning rekent met lokale klokuren. Werkelijk gewerkte uren vult u apart in.'))}</span></div>
    <div class="dp-assignment-preview" data-testid="dp-assignment-preview" aria-live="polite"></div>
    <section class="dp-form-section"><h3>${esc(t('Mensen'))}</h3>${!readonly && M().crews(st).length ? field('Ploeg',select('crew',[['',t('Ploeg kiezen')],...M().crews(st).map(team=>[team.id,team.name])],'')) : ''}<div data-team-bindings></div><input class="dp-picker-search" type="search" placeholder="${esc(t('Medewerkers zoeken'))}" aria-label="${esc(t('Medewerkers zoeken'))}" data-search="people"><div class="dp-resource-picker" data-picker="people"></div></section>
    <section class="dp-form-section"><div class="dp-section-head"><h3>${esc(t('Middelen'))}</h3><button type="button" class="dp-button" data-action="new-resource" ${!canManage()?'disabled':''}>${esc(t('+ Middel'))}</button></div><div class="dp-picker-tools"><input type="search" placeholder="${esc(t('Middelen zoeken'))}" aria-label="${esc(t('Middelen zoeken'))}" data-search="resources"><select aria-label="${esc(t('Soort middel'))}" data-resource-filter><option value="">${esc(t('Alle soorten'))}</option></select></div><div class="dp-resource-picker" data-picker="resources"></div></section>
    <section class="dp-form-section"><div class="dp-section-head"><h3>${esc(t('Benodigdheden en voorwaarden'))}</h3><button type="button" class="dp-button" data-action="add-requirement" ${readonly?'disabled':''}>${esc(t('+ Benodigdheid'))}</button></div><p class="dp-muted">${esc(t('Leg materiaal, tekeningen, voorbereiding en overige voorwaarden vast. Deze status wordt door de planner ingevuld.'))}</p><div data-requirements></div></section>
    <section class="dp-form-section"><h3>${esc(t('Uitvoering en vrijgave'))}</h3><div class="dp-form-grid">${field('Gewerkte mensuren',hourInput('actualHours',original.actualHours??'',readonly?'readonly':''))}${field('Resterende mensuren',hourInput('remainingHours',original.remainingHours??'',readonly?'readonly':''))}${field('Status',select('status',[['gepland',t('Gepland')],['bezig',t('In uitvoering')],['gereed',t('Gereed')],['geannuleerd',t('Geannuleerd')]],original.status||'gepland',readonly?'disabled':''))}${field('Vrijgave',select('releaseStatus',[['concept',t('Concept')],['released',t('Vrijgegeven')]],original.releaseStatus,readonly?'disabled':''))}${field('Locatie',input('location',original.location||'','text',`maxlength="240" ${readonly?'readonly':''}`))}${field('Opmerking',`<textarea name="notes" maxlength="10000" rows="2" ${readonly?'readonly':''}>${esc(original.notes||'')}</textarea>`)}</div></section>
    </form>`;
    const d=dialog(readonly?'Werkpakket bekijken':original.source==='manual'||st.planningAssignments?.some(a=>a.id===original.id)?'Werkpakket wijzigen':'Werkpakket plannen',body,{testid:'dp-assignment-dialog'}),form=$('form',d.el);
    const hoursOnly=()=>['daily-hours','total-hours'].includes(form.elements.bookingMode.value);
    function reflectMode(){
      const untimed=hoursOnly();
      for(const field of ['startTime','endTime','breakStart','breakEnd','overnight']){
        const input=form.elements[field];
        if(!input)continue;
        input.disabled=untimed;
        (input.closest('.dp-form-inline')||input.closest('label')).style.display=untimed?'none':'';
      }
      if(untimed&&form.elements.overnight?.checked){
        form.elements.overnight.checked=false;
        form.elements.overnight.dispatchEvent(new Event('input'));
      }
      const calculate=$('[data-action="calculate-hours"]',form);
      if(calculate)calculate.hidden=untimed;
      $('[data-hours-description]',form).textContent=t(untimed
        ?'Opslaan zonder tijdvak of pauze. De mensuren worden verdeeld over de gekoppelde medewerkers.'
        :'Pauzes uit het rooster tellen mee. Een overlappende pauze telt één keer. Middelen blijven gereserveerd.');
    }
    form.elements.bookingMode.addEventListener('input',reflectMode);
    form.elements.bookingMode.addEventListener('change',reflectMode);
    reflectMode();
    if(form.elements.overnight){
      const updateEnd=()=>{
        const on=form.elements.overnight.checked,end=form.elements.endDate;
        $('[data-night-end]',form).hidden=!on;end.disabled=!on;end.required=on;
        end.value=M().addDays(form.elements.date.value,1);
      };
      form.elements.overnight.addEventListener('input',updateEnd);
      form.elements.date.addEventListener('input',updateEnd);
    }
    if(original.nightShift){
      const parts=M().nightParts(st,original.id),shift=original.nightShift;
      for(const field of ['date','startTime','endTime'])form.elements[field].readOnly=true;
      const summary=document.createElement('p');summary.dataset.nightShift=shift.id;
      summary.textContent=[t('Hele nachtdienst'),shift.startDate+' '+shift.startTime+' – '+shift.endDate+' '+shift.endTime,
        parts.length?fmt(M().metrics(st,parts).requiredHours)+' '+t('benodigde mensuren'):'',
        t('Dagdeel')+' '+original.date].filter(Boolean).join(' · ');
      form.prepend(summary);
      if(!readonly&&parts.length&&parts.every(row=>canEdit(row.departmentId)&&!row.locked&&!(row.actualHours>0)&&!['bezig','gereed','geannuleerd'].includes(row.status))){
        d.action('Hele nachtdienst',()=>{checkSavedInput();d.close();openNightShift(original.id);},{testid:'dp-edit-night'});
      }
    }
    const overload=document.createElement('section');overload.className='dp-form-section';overload.dataset.overbookingConfirmation='';overload.hidden=true;
    overload.innerHTML='<h3>'+esc(t('Bewuste overboeking'))+'</h3><p>'+esc(t('Controleer de conflicten en leg vast waarom deze inzet toch wordt gepland. Roosterblokkades en ontbrekende rechten blijven blokkeren.'))+'</p>'+field('Reden voor overboeking','<textarea name="overbookingReason" maxlength="500" rows="2"></textarea>');
    if(!readonly)form.append(overload);
    const acknowledgement=original.overbooking;
    const notice=acknowledgement ? document.createElement('p') : null;
    if(notice)form.prepend(notice);
    function showAcknowledgement(check){
      if(!notice)return;
      const active=check.warnings.some(issue=>issue.itemId===original.id && issue.overridden &&
        issue.acknowledgedBy===acknowledgement.actor && issue.acknowledgedAt===acknowledgement.at);
      notice.className=active?'dp-warning-text':'dp-muted';
      notice.toggleAttribute('data-overbooking-warning',active);
      notice.toggleAttribute('data-overbooking-history',!active);
      notice.textContent=[active?t('Bewuste overboeking'):t('Eerdere overboeking'),acknowledgement.actor,
        new Date(acknowledgement.at).toLocaleString(L.locale()),acknowledgement.reason].join(' · ');
    }
    const needs=document.createElement('section');needs.className='dp-form-section';needs.dataset.resourceNeeds='';needs.innerHTML='<h3>'+esc(t('Benodigde middelen'))+'</h3><p class="dp-muted">'+esc(t('Een behoefte reserveert geen middel. Zonder apart tijdvak geldt het tijdvak van dit werkpakket.'))+'</p><div data-resource-needs-list></div>'+(!readonly?'<button type="button" class="dp-button" data-add-resource-need>'+esc(t('Middelbehoefte toevoegen'))+'</button>':'');$('[data-picker="people"]',form).closest('section').before(needs);
    function addResourceNeed(value={}){const host=$('[data-resource-needs-list]',needs),line=document.createElement('div');line.className='dp-form-grid';line.dataset.resourceNeed=value.id||uid('need');const catalogue=M().resources(state()).filter(row=>row.type!=='employee'&&(row.active!==false||row.id===value.resourceId)),types=[...new Set(['machine','equipment','tool','vehicle','workspace',...catalogue.map(row=>row.customType?'custom:'+row.customType:row.type)])];
      line.innerHTML=field('Soort middel',select('needType',types.map(type=>[type,type.startsWith('custom:')?type.slice(7):typeLabel({type})]),value.type||'machine',readonly?'disabled':''))+field('Gevraagd middel',select('needResource',[['',t('Elk passend middel')],...catalogue.map(row=>[row.id,row.name])],value.resourceId||'',readonly?'disabled':''))+field('Benodigd aantal',input('needQuantity',value.quantity??1,'number','min="0.01" max="1000000000" step="any" '+(readonly?'readonly':'')))+field('Eenheid',input('needUnit',value.unit||'','text','maxlength="40" '+(readonly?'readonly':'')))+field('Van',input('needFrom',value.startTime||'','time',readonly?'readonly':''))+field('Tot',input('needTo',value.endTime||'','time',readonly?'readonly':''))+(!readonly?'<button type="button" class="dp-button" data-remove-resource-need>'+esc(t('Verwijderen'))+'</button>':'');
      const type=$('[name=needType]',line),resource=$('[name=needResource]',line),unit=$('[name=needUnit]',line);function filter(){for(const option of [...resource.options].slice(1)){const row=catalogue.find(row=>row.id===option.value);option.hidden=(row.customType?'custom:'+row.customType:row.type)!==type.value;}if(resource.selectedOptions[0]?.hidden)resource.value='';}
      type.onchange=()=>{filter();preview();};resource.onchange=()=>{const row=catalogue.find(row=>row.id===resource.value);if(row)unit.value=row.unit||'';preview();};line.querySelector('[data-remove-resource-need]')?.addEventListener('click',()=>{line.remove();preview();});host.append(line);filter();}
    (original.resourceRequirements||[]).forEach(addResourceNeed);$('[data-add-resource-need]',needs)?.addEventListener('click',()=>{addResourceNeed();preview();});
    if(original.seriesId){
      const section=document.createElement('section');section.className='dp-form-grid';section.dataset.seriesEditor='';section.innerHTML=field('Wijzigingsomvang',select('seriesScope',[['this',t('Alleen deze inzet')],['future',t('Deze en volgende inzetten')]],'this'))+field('Reeksactie',select('seriesAction',[['edit',t('Bewerken')],['remove',t('Verwijderen')]],'edit'))+'<div data-series-scope-preview role="status"></div>';form.prepend(section);
    }
    if(value.workItemId){if(value.hours===null&&!existing&&!original.sourceAssignmentId&&!['gantt','ganttV2'].includes(original.source))form.elements.hours.value='';}
    if(!readonly&&existing)queueMicrotask(()=>{if(form.isConnected)workSummary(form,original);});
    const phaseOf=s=>String(s?.row?.parentId||s?.row?.parent||"");
    function taskOptions(reset=true){
      const p=form.elements.projectId.value, phase=form.elements.planningPhase;
      const tasks=sources.filter(s=>s.projectId===p&&s.ganttTaskId&&(!s.row?.locked||s.ganttTaskId===original.ganttTaskId));
      if(reset){
        const ids=new Set(tasks.map(phaseOf));
        const rows=(st.ganttV2?.byProject?.[p]?.rows||[]).filter(row=>ids.has(String(row.id)));
        phase.innerHTML=options([['',t('Alle fasen')],...rows.map(row=>[row.id,row.name||row.title||row.id])],phaseOf(tasks.find(s=>s.ganttTaskId===original.ganttTaskId)));
        phase.disabled=readonly||fixedSource||!rows.length;
      }
      const filtered=tasks.filter(s=>!phase.value||phaseOf(s)===phase.value);
      form.elements.ganttTaskId.innerHTML=options([['',t('Los werkpakket')],...filtered.map(s=>[s.ganttTaskId,s.title||s.name||s.id])],original.ganttTaskId);
    }
    const assignmentPlan=original.staffPlan||{};
    const staff=document.createElement('details');
    staff.className='dp-form-section';staff.dataset.staffPlan='';
    const disabled=readonly?'disabled':'';
    const optional=(key,type='text',extra='maxlength="120"')=>input(key,assignmentPlan[key]??'',type,extra+' '+disabled);
    const personOptions=M().resources(state()).filter(r=>r.type==='employee'&&r.active!==false).map(r=>[r.id,r.name||r.id]);
    if(assignmentPlan.preferred&&!personOptions.some(([id])=>id===assignmentPlan.preferred))personOptions.push([assignmentPlan.preferred,assignmentPlan.preferred]);
    staff.innerHTML='<summary>'+esc(t('Personeelsaanvraag en productie'))+'</summary><p class="dp-muted">'+esc(t('Deze specificatie valt binnen de benodigde uren. Een voorkeur reserveert geen medewerker.'))+'</p><div class="dp-form-grid">'+
      field('Functie',optional('jobRole'))+
      field('Benodigde competenties',input('skillList',(original.requiredSkills||[]).join?.(', ')||'','text','maxlength="500" '+disabled))+
      field('Personeelsaanvraag en productie',select('staffSource',[['','—'],['open',t('Open aanvraag')],['internal',t('Eigen personeel')],['hire',t('Inhuur')]],assignmentPlan.staffSource||'',disabled))+
      field('Voorkeursmedewerker',select('preferred',[['','—'],...personOptions],assignmentPlan.preferred||'',disabled))+
      field('Inzetpercentage',optional('percent','number','min="0" max="100" step="0.1"'))+
      field('Productievolgorde',optional('sequence','number','min="1" max="999999" step="1"'))+
      field('Reistijd (uur)',hourInput('travelHours',assignmentPlan.travelHours??'',disabled))+
      field('Omsteltijd (uur)',hourInput('setupHours',assignmentPlan.setupHours??'',disabled))+
      field('Overwerk (uur)',hourInput('overtimeHours',assignmentPlan.overtimeHours??'',disabled))+
      field('Transportafspraak',optional('transportNote'))+'</div>';
    $('[data-requirements]',form).closest('section').before(staff);
    if(!readonly&&canRequestStaff()){
      const review=document.createElement('button');
      review.type='button';
      review.className='dp-button';
      review.dataset.staffReview='';
      review.textContent=t('Opgeslagen aanvraag bekijken');
      review.onclick=()=>{
        if(!assignmentPlan.staffSource||!getAssignment(original.id)?.staffPlan?.staffSource){
          return d.error(t('Kies in een werkpakket een personeelsaanvraag en sla het werkpakket op.'));
        }
        openStaffRequests(original.id);
      };
      staff.append(review);
    }
    function collect(){
      const val=name=>form.elements.namedItem(name)?.value??'',number=name=>decimal(val(name));
      const requirements=$$('[data-requirement-index]',form).map(row=>{
        const v=n=>row.querySelector('[name="'+n+'"]').value;
        const previous=(original.requirements||[]).find(r=>r.id===row.dataset.id);
        const requirement={...previous,id:row.dataset.id,label:v('r-label').trim(),type:v('r-type'),quantity:v('r-quantity')===''?null:Number(v('r-quantity')),unit:v('r-unit').trim(),status:v('r-status'),critical:$('[name="r-critical"]',row).checked,expectedAt:v('r-expectedAt')};
        delete requirement.materialReservation;
        delete requirement.weldRevision;
        if(row.materialReservation)requirement.materialReservation=row.materialReservation;
        if(requirement.type==='weld-inspection'){
          if(row.weldRevision)requirement.weldRevision=row.weldRevision;
          const entered=v('r-weld-url').trim();
          requirement.url=M().weldInspectionUrl(entered,location.origin)||entered;
        }else if(previous?.type==='weld-inspection')delete requirement.url;
        return requirement;
      }).filter(r=>r.label);
      const staffPlan={};
      for(const key of ['jobRole','staffSource','preferred','transportNote'])if(val(key).trim())staffPlan[key]=val(key).trim();
      for(const key of ['percent','sequence','travelHours','setupHours','overtimeHours'])if(val(key)!=='')staffPlan[key]=number(key);
      const extras={},untimed=hoursOnly(),startTime=untimed?'':val('startTime');
      const endTime=untimed?'':form.elements.overnight?.checked?val('endTime'):dayEnd(startTime,val('endTime'));
      const mode=val('bookingMode');
      if(mode&&(mode!==initialMode||original.bookingMode||!existing||val('breakStart')||val('breakEnd')))extras.bookingMode=mode;
      if(!mode&&original.bookingMode)extras.bookingMode=undefined;
      if(!untimed&&(val('breakStart')||val('breakEnd'))){
        const start=M().timeMinutes(startTime);
        const relative=value=>{
          const minute=M().timeMinutes(value);
          if(minute===null||start===null)return null;
          return minute<start&&(form.elements.overnight?.checked||endTime==='24:00')?minute+1440-start:minute-start;
        };
        const left=relative(val('breakStart')),right=relative(val('breakEnd'));
        extras.breakOffsetMinutes=left??-1;
        extras.breakDurationMinutes=left!==null&&right!==null&&right>left?right-left:-1;
      }else if(original.breakDurationMinutes){
        extras.breakOffsetMinutes=0;extras.breakDurationMinutes=0;
      }
      extras.resourceRequirements=$$('[data-resource-need]',form).map(row=>{const v=name=>row.querySelector('[name='+name+']').value;return {id:row.dataset.resourceNeed,type:v('needType'),quantity:Number(v('needQuantity')),...(v('needResource')?{resourceId:v('needResource')} : {}),...(v('needUnit').trim()?{unit:v('needUnit').trim()}:{}),...(v('needFrom')||v('needTo')?{startTime:v('needFrom'),endTime:v('needTo')}:{} )};});
      // An explicitly cleared value must not reappear via an older alias in
      // normalize() or the hours allocated to departments.
      if(Object.hasOwn(original,'dept'))extras.dept=val('departmentId');
      if(Object.hasOwn(original,'name'))extras.name=val('title').trim();
      const detailValues=detailEditor?.collect();
      if(detailValues!==undefined)extras.details=detailValues;
      if(Object.keys(staffPlan).length||original.staffPlan)extras.staffPlan=staffPlan;
      if(val('skillList').trim()||original.requiredSkills)extras.requiredSkills=[...new Set(val('skillList').split(',').map(v=>v.trim()).filter(Boolean))];
      const teamIds=(original.teamIds||[]).filter(id=>{const team=(original.teamSnapshots||[]).find(team=>team.teamId===id);return !team||team.employeeIds.every(id=>employeeSet.has(id))&&team.resourceBookings.every(row=>(bookingMap.get(row.resourceId)||0)>=row.quantity);});
      return M().normalize({...original,...extras,teamIds,dayPlanningVersion:1,projectId:val('projectId'),ganttTaskId:val('ganttTaskId'),title:val('title').trim(),departmentId:val('departmentId'),date:val('date'),startTime,endTime,hours:number('hours'),requiredPeople:number('requiredPeople'),employeeIds:[...employeeSet],equipmentIds:[],toolIds:[],vehicleIds:[],workspaceIds:[],resourceBookings:[...bookingMap].map(([resourceId,quantity])=>({resourceId,quantity})),requirements,actualHours:number('actualHours'),remainingHours:number('remainingHours'),status:val('status'),releaseStatus:val('releaseStatus'),location:val('location').trim(),notes:val('notes').trim()});
    }
    const handoff=document.createElement('div');
    if(form.elements.crew){
      handoff.hidden=true;
      handoff.innerHTML=field('Ploeg na middernacht',select('reliefCrew',[['',t('Zelfde medewerkers')],...M().crews(st).map(team=>[team.id,team.name])],''));
      form.elements.crew.closest('label').after(handoff);
    }
    function shiftRows(item,unassigned=false) {
      const overnight=form.elements.overnight?.checked;
      const afterMidnight=overnight&&M().timeMinutes(item.endTime)>0;
      handoff.hidden=!afterMidnight;
      if(!overnight)return [item];
      const id=!unassigned&&afterMidnight&&form.elements.reliefCrew?.value;
      const team=id&&M().crews(state()).find(team=>team.id===id);
      if(id&&!team)throw new Error(t('Kies de ploeg na middernacht opnieuw.'));
      return M().splitNightShift(state(),item,team?.employeeIds,{reliefTeamId:team?.id,endDate:form.elements.endDate.value});
    }
    function seriesChange(item){
      if(!original.seriesId)return null;
      const allowed=['title','notes','departmentId','startTime','endTime','hours','requiredPeople','employeeIds','resourceBookings','requirements','requiredSkills','location','bookingMode','breakOffsetMinutes','breakDurationMinutes','resourceRequirements'];
      const patch=Object.fromEntries(allowed.filter(key=>item[key]!==undefined).map(key=>[key,clone(item[key])]));
      return M().editSeries(state(),original.id,{scope:form.elements.seriesScope.value,patch,days:Math.round((Date.parse(item.date+'T00:00:00Z')-Date.parse(original.date+'T00:00:00Z'))/86400000),remove:form.elements.seriesAction.value==='remove',today:today()});
    }
    function preview(){
      const box=$('[data-testid="dp-assignment-preview"]',form);
      try {
        const current=collect(),series=seriesChange(current),rows=series?series.items:shiftRows(current), metrics=M().metrics(state(),rows);
        if(series){const selected=series.removeIds.length?series.removeIds.map(getAssignment):series.items;const list=$('[data-series-scope-preview]',form);list.textContent=selected.map(row=>[row.title,row.date,row.startTime+'–'+row.endTime].join(' · ')).join('\n')+(series.skipped.length?'\n'+t('Behouden inzetten')+': '+series.skipped.map(row=>row.id+' ('+t(({history:'Historie',protected:'Beschermd werk',exception:'Uitzondering'})[row.reason]||row.reason)+')').join(', '):'');}
        const check=M().validate(state(),rows,{replacingIds:[original.id]});
        showAcknowledgement(check);
        const soft=check.errors.length>0&&check.errors.every(issue=>M().SOFT_OVERBOOKING_CODES?.includes(issue.code))&&!series?.removeIds?.length;
        overload.hidden=readonly||!soft;if(acknowledgmentButton)acknowledgmentButton.hidden=readonly||!soft;
        const release=M().validate(state(),rows.map(row=>({...row,releaseStatus:'released'})),{replacingIds:[original.id]});
        const problems=[...new Set(release.errors.map(issue=>t(issue.message)))];
        const split=rows.length===2 ? rows.map(row=>
          `<p>${esc(row.date)} · ${esc(row.startTime)}–${esc(row.endTime)} · ${fmt(row.hours)} ${esc(t('benodigde mensuren'))}</p>`).join('') : '';
        const issues=[...check.errors,...check.warnings].slice(0,5).map(issue=>
          `<p class="${check.errors.includes(issue)?'dp-error-text':'dp-warning-text'}">${esc(t(issue.message))}</p>`).join('');
        box.innerHTML=`<div class="dp-preview-totals"><span><strong>${fmt(metrics.requiredHours)}</strong> ${esc(t('benodigde mensuren'))}</span><span><strong>${fmt(metrics.assignedHours)}</strong> ${esc(t('ingeplande mensuren'))}</span><span><strong>${fmt(metrics.unassignedHours)}</strong> ${esc(t('mensuren toe te wijzen'))}</span></div>${split}${issues}`;
        if(rows.length===2){
          const reliefId=!series&&form.elements.reliefCrew?.value;
          if(reliefId&&!rows[1].teamIds?.includes(reliefId)){
            const warning=document.createElement('p');
            warning.className='dp-warning-text';warning.dataset.reliefTeamWarning='';
            warning.textContent=t('Na middernacht worden de medewerkers los ingepland. De ploeggegevens of middelen wijken af.');
            box.append(warning);
          }
          const names=new Map(M().resources(state()).map(resource=>[resource.id,resource.name]));
          const labels=[['travelHours','Reistijd (uur)'],['setupHours','Omsteltijd (uur)'],['overtimeHours','Overwerk (uur)']];
          for(const row of rows){
            const details=document.createElement('p');
            details.dataset.shiftDay=row.date;
            const parts=labels.filter(([key])=>row.staffPlan?.[key]!=null).map(([key,label])=>t(label)+' '+fmt(row.staffPlan[key]));
            details.textContent=[row.date,row.employeeIds.map(id=>names.get(id)||'—').join(', '),...parts].filter(Boolean).join(' · ');
            box.append(details);
          }
        }
        const checks=document.createElement('details');
        checks.dataset.releaseReview='';
        const title=document.createElement('summary');
        title.textContent=t('Vrijgave controleren')+' · '+(problems.length||t('Geen blokkades gevonden'));
        checks.append(title);
        for(const problem of problems){
          const line=document.createElement('p');line.className='dp-error-text';line.textContent=problem;checks.append(line);
        }
        box.append(checks);
        const Staffing=window.CWSPlanboardStaffing||window.parent?.CWSPlanboardStaffing;
        if(Staffing&&current.demandMode!=='reservation'){const coverage=Staffing.gaps(state(),current,{all:M().list(state()).filter(row=>!rows.some(next=>next.id===row.id)).concat(rows)}),summary=document.createElement('div');summary.dataset.staffingCoverage='';
          const count=value=>value===null?t('Onbekend'):fmt(value),line=(label,value)=>'<section><strong>'+esc(label)+'</strong><p>'+esc(t('Gevraagd / toegewezen / open'))+': '+count(value.required)+' / '+count(value.assigned)+' / '+count(value.open)+'</p>'+value.windows.map(window=>'<p data-staffing-window>'+esc(window.start+'–'+window.end)+' · '+count(window.required)+' / '+count(window.assigned)+' / '+count(window.open)+'</p>').join('')+'</section>';
          summary.innerHTML='<h3>'+esc(t('Bezetting per tijdvak'))+'</h3>'+line(t('Mensen'),coverage.people)+coverage.resources.map(value=>line(value.resourceId?M().resources(state()).find(row=>row.id===value.resourceId)?.name||value.resourceId:typeLabel({type:value.type}),value)).join('');box.append(summary);}
      } catch(error) {
        box.textContent=error.message||t('Vul de werkgegevens in om de inzet te controleren.');
      }
    }
    function renderTeamBindings(){const host=$('[data-team-bindings]',form);if(!host)return;const current=collect();host.innerHTML=(original.teamSnapshots||[]).map(team=>'<p data-team-snapshot="'+esc(team.teamId)+'"><strong>'+esc(team.name)+'</strong> · '+esc(team.employeeIds.map(id=>M().resources(state()).find(row=>row.id===id)?.name||id).join(', '))+' · '+esc(t(current.teamIds.includes(team.teamId)?'Vastgelegde ploeg':'Historische ploeg, losse inzet'))+(!readonly&&current.teamIds.includes(team.teamId)?' <button type="button" class="dp-link" data-detach-team="'+esc(team.teamId)+'">'+esc(t('Ploegverband losmaken'))+'</button>':'')+'</p>').join('');
      $$('[data-detach-team]',host).forEach(button=>button.onclick=()=>{original=Teams.detach(state(),original,button.dataset.detachTeam);renderTeamBindings();preview();});}
    function renderPickers(){
      renderTeamBindings();
      const peopleSearch=$('[data-search="people"]',form).value.toLowerCase(),resourceSearch=$('[data-search="resources"]',form).value.toLowerCase(),type=$('[data-resource-filter]',form).value;
      const all=M().resources(state()).filter(r=>r.active!==false||employeeSet.has(r.id)||bookingMap.has(r.id));
      for(const id of employeeSet)if(!all.some(r=>r.id===id&&r.type==='employee'))all.push({id,name:id,type:'employee',active:false});
      for(const id of bookingMap.keys())if(!all.some(r=>r.id===id&&r.type!=='employee'))all.push({id,name:id,type:'equipment',active:false});
      const day=form.elements.date.value, planning=state(), bookings=M().list(planning), context=M().calculationContext(planning,all);
      const slotLabel=r=>{
        if(r.active===false)return t('Inactief');
        const result=M().resourceOpenings(planning,r,day,bookings,{excludeId:original.id,context});
        if(!result.known)return t('Rooster onbekend');
        if(!result.slots.length)return t('Niet beschikbaar');
        return t('Vrij')+' '+result.slots.map(slot=>slot.start+'–'+slot.end).join(', ')+' · '+fmt(result.free)+' '+t('uur');
      };
      const people=all.filter(r=>r.type==='employee'&&(!peopleSearch||[r.name,r.dept,(r.skills||[]).join?.(' ')||r.skills].join(' ').toLowerCase().includes(peopleSearch)));
      const means=all.filter(r=>r.type!=='employee'&&(!type||(r.customType||r.type)===type)&&(!resourceSearch||[r.name,r.customType,r.type,r.unit].join(' ').toLowerCase().includes(resourceSearch)));
      $('[data-picker="people"]',form).innerHTML=people.map(r=>`<label class="dp-picker-row${employeeSet.has(r.id)?' selected':''}"><input type="checkbox" data-employee-id="${esc(r.id)}" value="${esc(r.id)}" ${employeeSet.has(r.id)?'checked':''} ${readonly?'disabled':''}><span><strong>${esc(r.name||r.id)}</strong><small>${esc(deptLabel(r.dept||r.department))}${r.skills?.length?' · '+esc(Array.isArray(r.skills)?r.skills.join(', '):r.skills):''}</small></span><span class="dp-resource-note">${esc(slotLabel(r))}</span></label>`).join('')||`<p class="dp-empty">${esc(t('Geen medewerkers gevonden. Voeg medewerkers toe via Instellingen.'))}</p>`;
      $('[data-picker="resources"]',form).innerHTML=means.map(r=>`<div class="dp-picker-row${bookingMap.has(r.id)?' selected':''}"><label><input type="checkbox" data-resource-id="${esc(r.id)}" value="${esc(r.id)}" ${bookingMap.has(r.id)?'checked':''} ${readonly?'disabled':''}><span><strong>${esc(r.name||r.id)}</strong><small>${esc(typeLabel(r))} · ${esc(r.active===false?t('Inactief'):modeLabel(r.planningMode))}</small></span></label><div class="dp-picker-quantity">${['pool','consumable'].includes(r.planningMode)?`<label>${esc(t('Aantal'))}<input type="number" min="0.01" step="any" name="resourceQty:${esc(r.id)}" value="${esc(bookingMap.get(r.id)||1)}" aria-label="${esc(t('Aantal')+' '+(r.name||r.id))}" ${readonly?'readonly':''}></label><span>${esc(r.unit||t('stuks'))} / ${fmt(r.quantity)}</span>`:''}</div></div>`).join('')||`<p class="dp-empty">${esc(t('Geen middelen gevonden. Voeg een eigen middel toe.'))}</p>`;
      $$('[data-employee-id]',form).forEach(n=>n.onchange=()=>{n.checked?employeeSet.add(n.value):employeeSet.delete(n.value);n.closest('.dp-picker-row').classList.toggle('selected',n.checked);renderTeamBindings();preview();});
      $$('[data-resource-id]',form).forEach(n=>n.onchange=()=>{const q=form.elements.namedItem('resourceQty:'+n.value)?.value||1;n.checked?bookingMap.set(n.value,Number(q)):bookingMap.delete(n.value);n.closest('.dp-picker-row').classList.toggle('selected',n.checked);renderTeamBindings();preview();});
      $$('[name^="resourceQty:"]',form).forEach(n=>n.onchange=()=>{const id=n.name.slice(12);if(bookingMap.has(id))bookingMap.set(id,Number(n.value));preview();});
    }
    function addRequirement(r={}){const row=document.createElement('div');row.className='dp-requirement-row';row.dataset.requirementIndex=String($$('[data-requirement-index]',form).length);row.dataset.id=r.id||uid('requirement');row.innerHTML=`${field('Benodigdheid',input('r-label',r.label||'','text',`maxlength="240" ${readonly?'readonly':''}`))}${field('Soort',select('r-type',[['material',t('Materiaal')],['drawing',t('Tekening')],['preparation',t('Voorbereiding')],['certificate',t('Medewerkerscertificaat')],['machine',t('Machine')],['tool',t('Gereedschap')],['transport',t('Transport')],['inspection',t('Keuring')],['weld-inspection',t('Lasinspectie (WeldInspectPro)')],['workspace',t('Werkplek')],['other',t('Overig')]],r.type||'material',readonly?'disabled':''))}${field('Aantal',input('r-quantity',r.quantity??'','number',`min="0" step="any" ${readonly?'readonly':''}`))}${field('Eenheid',input('r-unit',r.unit||'','text',`maxlength="40" ${readonly?'readonly':''}`))}${field('Status',select('r-status',[['pending',t('Nog niet bevestigd')],['ready',t('Gereed / aanwezig')],['blocked',t('Geblokkeerd')]],r.status||'pending',readonly?'disabled':''))}${field('Kritiek voor vrijgave',`<input type="checkbox" name="r-critical" ${r.critical!==false?'checked':''} ${readonly?'disabled':''}>`)}${field('Verwacht op',input('r-expectedAt',(r.expectedAt||'').slice(0,16),'datetime-local',readonly?'readonly':''))}<button type="button" class="dp-icon-button" data-remove-requirement aria-label="${esc(t('Benodigdheid verwijderen'))}" ${readonly?'disabled':''}>×</button>`;$('[data-requirements]',form).append(row);
      const type=$('[name="r-type"]',row),statusField=$('[name="r-status"]',row).closest('label');
      const updateStatusField=()=>{statusField.hidden=type.value==='certificate';statusField.style.display=statusField.hidden?'none':'';};
      const source=document.createElement('div');
      source.innerHTML=field('Link naar lasinspectie',input('r-weld-url',r.type==='weld-inspection'?r.url:'','url',readonly?'readonly':'maxlength="1000"'));
      const open=document.createElement('a');
      open.textContent=t('Open in WeldInspectPro');open.target='_blank';open.rel='noopener noreferrer';
      source.append(open);row.append(source);
      const sourceInput=$('input',source);
      row.materialReservation=r.materialReservation;
      row.weldRevision=r.weldRevision;
      const panel=document.createElement('div');
      panel.style.gridColumn='1 / -1';
      panel.setAttribute('data-source-controls','');
      panel.innerHTML='<div class="dp-actions"><button type="button" class="dp-button" data-reservations></button> '+
        '<select data-reservation hidden></select> <button type="button" class="dp-button" data-verify></button></div>'+
        '<div class="dp-muted" data-linked-source></div><div role="status" data-source-result></div>';
      const list=$('[data-reservation]',panel), load=$('[data-reservations]',panel), check=$('[data-verify]',panel);
      const note=$('[data-source-result]',panel), linked=$('[data-linked-source]',panel);
      const status=$('[name="r-status"]',row);
      const company=window.parent?.CWSCompany, identity={...company?.get?.()};
      // The returned indication never alters a requirement, evidence or a release.
      const indicator=document.createElement('div');
      indicator.dataset.weldFeedback='';
      indicator.setAttribute('role','status');
      indicator.className='dp-muted';
      source.append(indicator);
      const site=({
        'https://planning-cop.pages.dev':'cop', 'https://r05-staging.planning-cop.pages.dev':'stage',
        'https://app.cws-planning.nl':'nl', 'https://app.cws-planning.com':'com'
      })[location.origin];
      let receive, expiry, generation=0;
      const resetFeedback=()=>{
        ++generation;
        clearTimeout(expiry);
        receive?.close();
        receive=undefined;
        indicator.textContent=t('Controleer de bron voor vrijgave.');
      };
      d.el.addEventListener('close',resetFeedback,{once:true});
      form.elements.projectId.addEventListener('change',resetFeedback);
      open.addEventListener('click',event=>{
        const url=M().weldInspectionTarget(sourceInput.value,location.origin);
        resetFeedback();
        if(!url){event.preventDefault();return;}
        open.href=url;
        if(!site || identity.supportSession || company?.get?.()?.supportSession || !identity?.companyId || !identity.email || !window.BroadcastChannel || !crypto.subtle || !crypto.randomUUID ||
          company.get()?.companyId!==identity.companyId || company.get()?.email!==identity.email)return;
        const ticket=crypto.randomUUID(), parts=new URL(url).pathname.split('/');
        const project=form.elements.projectId.value, ref=generation, until=Date.now()+900000;
        const active=()=>generation===ref && !company.get()?.supportSession && row.isConnected && d.el.open && type.value==='weld-inspection' &&
          url===M().weldInspectionTarget(sourceInput.value,location.origin) && form.elements.projectId.value===project &&
          company.get()?.companyId===identity.companyId && company.get()?.email===identity.email && Date.now()<until;
        open.href=url+'#cws-planning='+site+'.'+ticket;
        setTimeout(()=>{if(generation===ref)open.href=url;},0);
        indicator.textContent=t('Wacht op terugmelding uit WeldInspectPro.');
        expiry=setTimeout(()=>{resetFeedback();indicator.textContent=t('Terugmelding verlopen. Open de inspectie opnieuw.');},900000);
        const challenge=[ticket,parts[2].toLowerCase(),parts[4].toLowerCase()].join('/');
        crypto.subtle.digest('SHA-256',new TextEncoder().encode(challenge)).then(digest=>{
          if(!active())return;
          const name=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
          receive=new BroadcastChannel('cws-weld-'+name);
          receive.onmessage=e=>{
            const values={conform:'Conform',defect:'Afwijking',review:'Controle nodig',repaired:'Gerepareerd met nacontrole',pending:'Nog niet beoordeeld'};
            if(e.origin!==location.origin || !active() || typeof e.data!=='string' || !Object.hasOwn(values,e.data))return;
            receive.postMessage('displayed');
            resetFeedback();
            indicator.textContent=[t(values[e.data]),new Date().toLocaleTimeString(L.locale()),t('Controleer de bron voor vrijgave.')].join(' · ');
          };
        }).catch(()=>{if(generation===ref)resetFeedback();});
      });
      const available=()=>!readonly && canSimulateMove() && company.get().companyId===identity?.companyId && company.get().email===identity?.email;
      const isMaterial=()=>['material','machine','tool'].includes(type.value);
      let options=[], sequence=0;
      row.append(panel);
      load.textContent=t('Kies reservering');
      list.setAttribute('aria-label',t('Reservering in CWS Materiaal'));
      check.textContent=t('Bron controleren');
      function refreshControls(){
        panel.hidden=!isMaterial() && type.value!=='weld-inspection';
        load.hidden=!isMaterial() || !available();
        check.hidden=!available() || (isMaterial() ? !row.materialReservation : !M().weldInspectionTarget(sourceInput.value,location.origin));
        const ref=row.materialReservation;
        linked.textContent=ref ? [t('Reservering in CWS Materiaal'),ref.id,'v'+ref.version].join(' · ') :
          row.weldRevision ? [t('Inspectierevisie'),row.weldRevision.slice(0,12)].join(' · ') : '';
      }
      async function perform(button,action){
        const id=++sequence, projectId=form.elements.projectId.value;
        const valid=()=>available() && row.isConnected && id===sequence && projectId===form.elements.projectId.value;
        button.disabled=true;note.textContent='';
        try{
          if(!valid())throw new Error(t('De bedrijfsomgeving is gewijzigd. Open de dagplanning opnieuw.'));
          await action(valid,projectId);
        }catch(error){if(id===sequence)note.textContent=error.message||t('De aanvraag is niet gelukt.');}
        finally{button.disabled=false;}
      }
      load.onclick=()=>perform(load,async(valid,projectId)=>{
        list.hidden=true;
        const response=await company.fetch('/api/material-planning',{credentials:'same-origin'});
        const data=await response.json();
        if(!valid())return;
        if(!response.ok)throw new Error(t(data.error||'De aanvraag is niet gelukt.'));
        options=(data.reservations||[]).filter(r=>data.link?.id && r.planningProjectId===projectId &&
          r.planningResourceId && ['material','asset'].includes(r.resourceType) && ['active','requested'].includes(r.status));
        if(!options.length)throw new Error(t('Geen gekoppelde reserveringen voor dit project.'));
        list.replaceChildren(new Option(t('Kies reservering'),''),...options.map((r,i)=>
          new Option([r.name,r.startDate.slice(0,10),r.quantity+' '+r.unit,'v'+r.version].join(' · '),String(i))));
        list.hidden=false;list.focus();
        list.onchange=()=>{
          if(!valid() || list.value==='')return;
          const selected=options[Number(list.value)];
          row.materialReservation={id:selected.id,version:selected.version,linkId:data.link.id,planningResourceId:selected.planningResourceId};
          const label=$('[name="r-label"]',row);
          if(!label.value.trim())label.value=selected.name;
          $('[name="r-quantity"]',row).value=selected.quantity;
          $('[name="r-unit"]',row).value=selected.unit;
          status.value='pending';list.hidden=true;note.textContent='';
          refreshControls();preview();
        };
      });
      check.onclick=()=>perform(check,async(valid,projectId)=>{
        const {date,startTime,endTime,ganttTaskId,requirements}=collect();
        const requirement=requirements.find(r=>r.id===row.dataset.id);
        if(!requirement)throw new Error(t('Vul de naam van de benodigdheid in.'));
        const response=await company.fetch('/api/planning/readiness',{method:'POST',credentials:'same-origin',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,date,startTime,endTime,ganttTaskId,requirement})});
        const data=await response.json();
        if(!valid())return;
        if(!response.ok)throw new Error(t(data.error||'De aanvraag is niet gelukt.'));
        if(data.status==='manual'){
          note.textContent=t('Geen automatische koppeling. Controleer de inspectie handmatig.');
          return;
        }
        if(data.status!=='verified')throw new Error(t('De aanvraag is niet gelukt.'));
        if(data.revision && row.weldRevision!==data.revision){
          row.weldRevision=data.revision;
          status.value='pending';preview();
        }
        refreshControls();
        if(data.source==='cws-material'){
          note.textContent=data.executionStatus==='ready'
            ? t('CWS Materiaal heeft de reservering en de uitvoering gecontroleerd. Bevestig zelf de voorwaarde en de vrijgave.')
            : t('CWS Materiaal bevestigt alleen de reservering. Controleer de uitvoering handmatig.');
        }else note.textContent=t('Bron gecontroleerd. Bevestig zelf de voorwaarde en de vrijgave.');
      });
      row.addEventListener('input',event=>{
        if(event.target===list)return;
        sequence++;note.textContent='';list.hidden=true;
      });
      const refreshSource=()=>{
        resetFeedback();
        source.hidden=type.value!=='weld-inspection';
        sourceInput.disabled=source.hidden;
        $('[name="r-label"]',row).required=!source.hidden;
        const url=M().weldInspectionTarget(sourceInput.value,location.origin);
        if(url)open.href=url;else open.removeAttribute('href');
        open.hidden=!url;refreshControls();
      };
      sourceInput.addEventListener('input',()=>{
        row.weldRevision=undefined;
        $('[name="r-status"]',row).value='pending';
        refreshSource();
      });
      type.addEventListener('change',()=>{
        if(type.value==='weld-inspection'||row.weldRevision||row.materialReservation)status.value='pending';
        row.materialReservation=undefined;row.weldRevision=undefined;list.hidden=true;
        updateStatusField();refreshSource();
      });
      updateStatusField();refreshSource();
      $('[data-remove-requirement]',row).onclick=()=>{resetFeedback();row.remove();preview();};}
    // A new booking belongs to the selected activity AND day. Re-read its
    // generated defaults on date changes, keeping explicit planner input.
    const edited=new Set();
    function trackEdit({target}){
      if(target.matches('[data-employee-id],[name="crew"]'))edited.add('employeeIds');
      else if(target.matches('[data-resource-id],[name^="resourceQty:"]'))edited.add('resourceBookings');
      else if(target.name)edited.add(target.name);
    }
    function chooseSource(dateChanged=false){
      const projectId=form.elements.projectId.value, taskId=form.elements.ganttTaskId.value;
      const task=taskId && sources.find(s=>s.projectId===projectId && s.ganttTaskId===taskId);
      // The form's new, unlinked draft is the return target when the planner
      // changes activity. A manually scheduled package is only edited from its own row.
      if (!task && !unlinkedDraft) return preview();
      if (!unlinkedDraft) unlinkedDraft={...collect(),ganttTaskId:''};
      const day=task && M().list(state()).find(a=>a.projectId===projectId && a.ganttTaskId===taskId && a.date===form.elements.date.value && ['gantt','ganttV2'].includes(a.source));
      if(day?.locked){d.close();return openAssignment({assignmentId:day.id});}
      original = day ? {...clone(day),dayPlanningVersion:1} : {...clone(unlinkedDraft),projectId,ganttTaskId:taskId};
      sourceRef=clone(original);
      if(!dateChanged)edited.clear();
      function setDefault(name,value){if(!edited.has(name))form.elements[name].value=value;}
      setDefault('title',task?.title||original.title||'');
      setDefault('departmentId',departmentChoice(task?.departmentId||original.departmentId));
      setDefault('hours',day?.hours??(task && !task.sourceAssignmentIds?.length ? task.hours : original.hours)??'');
      setDefault('requiredPeople',original.requiredPeople??unlinkedDraft.requiredPeople);
      setDefault('startTime',day?.startTime||unlinkedDraft.startTime);
      setDefault('endTime',displayEnd(day?.endTime||unlinkedDraft.endTime));
      if(!edited.has('employeeIds')){
        employeeSet.clear();(original.employeeIds||[]).forEach(id=>employeeSet.add(id));
      }
      if(!edited.has('resourceBookings')){
        bookingMap.clear();M().normalize(original).resourceBookings.forEach(b=>bookingMap.set(b.resourceId,b.quantity));
      }
      if(!dateChanged){
        $('[data-requirements]',form).replaceChildren();
        (original.requirements||[]).forEach(addRequirement);
      }
      renderPickers();preview();
      if (!task) unlinkedDraft=null;
    }
    function setupChecks(){
      const container=$('[data-requirements]',form);
      const templates={
        'Bouw':['drawing','material','transport','workspace','inspection'],
        'Staalbouw':['drawing','material','machine','tool','inspection','transport','workspace'],
        'Montage':['drawing','tool','machine','transport','workspace','inspection'],
        'Installatie':['drawing','material','tool','workspace','inspection'],
        'Productie':['drawing','material','machine','tool','inspection','workspace'],
        'Service':['material','tool','transport','workspace']
      };
      const labels={drawing:'Tekening',material:'Materiaal',machine:'Machine',tool:'Gereedschap',inspection:'Keuring',transport:'Transport',workspace:'Werkplek'};
      const panel=document.createElement('div');
      panel.className='dp-section-head';
      const profile=document.createElement('select');
      profile.setAttribute('aria-label',t('Controlelijst'));
      profile.dataset.checkProfile='';
      const add=document.createElement('button');
      add.type='button';add.className='dp-button';add.dataset.addChecks='';
      add.textContent=t('Voorwaarden toevoegen');
      let choices;
      function rebuild(){
        choices=new Map(Object.entries(templates).map(([name,types])=>[name,types.map(type=>({type,label:t(labels[type]),critical:true}))]));
        profile.replaceChildren(...Object.keys(templates).map(name=>new Option(t(name),name)));
        const project=form.elements.projectId.value;
        for(const row of state().planningAssignments||[]){
          if(!project||row.projectId!==project||row.id===original.id||row.deleted||row.deletedAt||!row.requirements?.length)continue;
          const id='task:'+row.id;
          choices.set(id,row.requirements);
          profile.add(new Option(t('Project')+' · '+(row.title||row.id)+' · '+row.date,id));
        }
      }
      add.onclick=()=>{
        const existing=collect().requirements;
        for(const req of choices.get(profile.value)||[]){
          if(!req.label||existing.some(r=>r.type===req.type&&r.label.trim().toLowerCase()===req.label.trim().toLowerCase()))continue;
          // Only copy criteria. Approvals, URLs, dates and quantities belong to the original activity.
          addRequirement({type:req.type,label:req.label,status:'pending',critical:req.critical!==false});
          existing.push(req);
        }
        preview();
      };
      rebuild();
      form.elements.projectId.addEventListener('change',rebuild);
      panel.append(profile,add);
      container.before(panel);
    }
    if(!readonly)setupChecks();
    taskOptions();(original.requirements||[]).forEach(addRequirement);renderPickers();preview();
    if (form.elements.crew) form.elements.crew.onchange = () => {
      const team = M().crews(state()).find(team => team.id === form.elements.crew.value);
      if(team){const next=Teams.attach(state(),collect(),team.id);original.teamIds=next.teamIds;original.teamSnapshots=next.teamSnapshots;next.employeeIds.forEach(id=>employeeSet.add(id));for(const row of next.resourceBookings)bookingMap.set(row.resourceId,row.quantity);}
      form.elements.crew.value = ''; renderPickers(); preview();
    };
    form.elements.projectId.onchange=()=>{original.ganttTaskId='';taskOptions();chooseSource();};
    form.elements.planningPhase.onchange=()=>{original.ganttTaskId='';taskOptions(false);chooseSource();};
    form.elements.ganttTaskId.onchange=()=>{
      const task=sources.find(s=>s.projectId===form.elements.projectId.value&&s.ganttTaskId===form.elements.ganttTaskId.value);
      if(task)form.elements.planningPhase.value=phaseOf(task);
      chooseSource();
    };
    form.elements.date.addEventListener('change',()=>renderPickers());
    if(!readonly&&!fixedSource){
      form.addEventListener('input',trackEdit);
      form.addEventListener('change',trackEdit);
      form.elements.date.onchange=()=>{if(form.elements.ganttTaskId.value)chooseSource(true);};
    }
    form.addEventListener('input',e=>{if(e.target.matches('[data-search]'))renderPickers();else preview();});form.addEventListener('change',()=>preview());
    $('[data-resource-filter]',form).onchange=renderPickers;
    if(!readonly&&canSimulateMove()){
      const group=document.createElement('div');
      group.className='dp-actions';group.style.flexWrap='wrap';
      const sourceNames=({en:['Link reservation','Link inspection'],de:['Reservierung verknüpfen','Prüfung verknüpfen']})[L.get?.()]||['Reservering koppelen','Inspectie koppelen'];
      for(const [kind,caption] of [['material','CWS Material · '+sourceNames[0]],['weld-inspection','WeldInspectPro · '+sourceNames[1]]]){
        const button=document.createElement('button');
        button.type='button';button.className='dp-button';button.dataset.r15Source=kind;button.textContent=caption;
        button.onclick=()=>{
          if(!canSimulateMove()||!form.isConnected)return;
          const rows=$('[data-requirements]',form);
          const empty=$$('[data-requirement-index]',rows).find(row=>
            $('[name="r-type"]',row).value===kind&&!$('[name="r-label"]',row).value.trim()&&
            !$('[name="r-weld-url"]',row).value&&!row.materialReservation);
          if(!empty)addRequirement({type:kind,status:'pending'});
          const row=empty||rows.lastElementChild;
          const pick=kind==='material'?$('[data-reservations]',row):$('[name="r-label"]',row);
          if(!pick.hidden)pick.focus();
          else $('[name="r-label"]',row).focus();
        };
        group.append(button);
      }
      $('[data-requirements]',form).before(group);
    }
    $('[data-action="add-requirement"]',form).onclick=()=>{addRequirement();$('[data-requirement-index]:last-child input',form)?.focus();};
    const departmentSelect=form.elements.departmentId;
    if(!readonly && deptRows.length===1 && canManageEmployees() && window.CWSPlanningSettingsDialog){
      const button=document.createElement('button');
      button.type='button';button.className='dp-button';button.dataset.setupDepartments='';
      button.textContent=t('Afdelingen beheren');
      button.onclick=()=>window.CWSPlanningSettingsDialog.open('afdelingen',{onClose:()=>{
        if(!form.isConnected)return;
        const rows=departments();
        if(!rows.length){button.focus();return;}
        for(const row of rows)departmentSelect.add(new Option(row.name||row.id,row.id));
        if(rows.length===1)departmentSelect.value=rows[0].id;
        button.remove();d.error('');preview();departmentSelect.focus();
      }});
      $('.dp-dialog-intro',form).after(button);
    }
    const resourceFilter=$('[data-resource-filter]',form);
    function refreshResourceTypes(){
      const kinds=new Set(M().resources(state()).filter(r=>r.type!=='employee').map(r=>r.customType||r.type));
      resourceFilter.innerHTML=options([['',t('Alle soorten')],...[...kinds].map(k=>[k,types[k]?t(types[k]):k])],'');
    }
    refreshResourceTypes();
    $('[data-action="new-resource"]',form).onclick=()=>openResource({
      departmentId:departmentSelect.value,
      onSaved:()=>{
        $('[data-search="resources"]',form).value='';
        refreshResourceTypes();renderPickers();
      }
    });
    if(!readonly && canManageEmployees()){
      const heading=$('[data-picker="people"]',form).closest('section').querySelector('h3');
      const section=document.createElement('div'),button=document.createElement('button');
      section.className='dp-section-head';
      button.type='button';button.className='dp-button';button.dataset.addEmployee='';
      button.textContent=t('+ Werknemer');
      heading.before(section);section.append(heading,button);
      button.onclick=()=>openEmployee({departmentId:departmentSelect.value,onSaved:row=>{
        $('[data-search="people"]',form).value='';
        if(row.active!==false)form.elements.preferred.add(new Option(row.name,row.id));
        renderPickers();
      }});
    }
    $('[data-action="calculate-hours"]',form).onclick=()=>{
      if(hoursOnly())return;
      try{
        const st=state(),ctx=M().calculationContext(st),rows=shiftRows(collect());
        let total=0;
        for(const row of rows){
          const from=M().timeMinutes(row.startTime),to=M().timeMinutes(row.endTime);
          if(from===null||to===null||to<=from||!M().validBookingBreak(row))return preview();
          const people=row.employeeIds.slice(0,row.requiredPeople);
          const generic=(!st.settings?.dayPlanning?.breaks&&!st.settings?.dayPlanning?.workIntervals&&ctx.byId.get(people[0]))||{id:'',type:'employee'};
          total+=M().assignedHours(st,{...row,employeeIds:people},ctx)+
            (row.requiredPeople-people.length)*M().productiveHours(st,row,generic,ctx);
        }
        form.elements.hours.value=Math.round(total*100)/100;
        edited.add('hours');
      }catch(error){d.error(error.message);}
      preview();
    };
    if(readonly) $$('[data-action="calculate-hours"],[data-action="new-resource"],[data-action="add-requirement"],[data-remove-requirement]',form).forEach(n=>n.remove());
    else if(!canManage()) $('[data-action="new-resource"]',form)?.remove();
    form.onsubmit=e=>e.preventDefault();d.action('Sluiten',()=>d.close());
    if(value.forceReadonly!==true&&original.id&&canShare([original]))d.action('Delen / uitnodigen',()=>openShare([original.id]));
    if(!readonly&&canManage()&&Number(original.remainingHours)>0)d.action('Restwerk opnieuw plannen',()=>{
      checkSavedInput();d.close();openRemaining(original.id);
    });
    if(value.forceReadonly!==true&&original.locked&&canEdit(original.departmentId))d.action('Ontgrendelen',async()=>{await saveItems([{...original,locked:false}]);d.close();openAssignment({assignmentId:original.id});});
    if(!readonly){
      const localCreations=new Set();
      const isNew=()=>localCreations.has(original.id)||!state().planningAssignments?.some(a=>a.id===original.id);
      let unassignedButton, lastUnassigned=false, saving=false, stagedNightRows=null,stagedRemoveIds=[];
      const compareButton=d.action('Opnieuw vergelijken',()=>saveAssignment(lastUnassigned,true),{testid:'dp-compare'});
      compareButton.hidden=true;
      async function saveAssignment(unassigned,compare=false){
        if(saving)return;
        if (stagedNightRows) {
          saving=true;
          try {
            // The complete shift is already staged. Retry persistence without replacing either day's current booking.
            await persistItems(stagedNightRows,'dayplanning_assignment_updated',stagedRemoveIds,compare);
            d.close(); toast(t('Werkpakket opgeslagen.'));
          } catch(error) {
            compareButton.hidden=!C().storageStatus?.conflictActionRequired;
            d.error(t(error.message));
          } finally { saving=false; }
          return;
        }
        if(!form.reportValidity()||unassigned&&!isNew())return;
        let item=collect();
        const meta=item.staffPlan;
        if(meta&&((meta.travelHours||0)+(meta.setupHours||0)>item.hours+1e-6||(meta.overtimeHours||0)>item.hours+1e-6)){
          staff.open=true;throw new Error(t('Controleer de uren voor reis, omstellen en overwerk.'));
        }
        if(sourceRef.source==='gantt'||sourceRef.source==='ganttV2'||sourceRef.sourceAssignmentId)item=M().materialize(state(),sourceRef,item);
        else item={...item,source:'manual',hoursSource:item.hoursSource||'manual-assignment'};
        const options={replacingIds:[original.id]};
        const draft={...item,releaseStatus:'concept',employeeIds:[],resourceBookings:[],equipmentIds:[],toolIds:[],vehicleIds:[],workspaceIds:[],teamIds:[]};
        const series=seriesChange(item),rows=series?series.items:shiftRows(unassigned?draft:item,unassigned),removeIds=series?.removeIds||[];
        if(series&&!rows.length&&!removeIds.length)throw Error(t('Er zijn geen bewerkbare inzetten binnen deze omvang.'));
        const check=M().validate(state(),rows,{...options,removeIds});
        if(!check.ok){
          d.error(check.errors);
          if(unassignedButton)unassignedButton.hidden=!isNew()||!(item.employeeIds.length||item.resourceBookings.length)||!M().validate(state(),shiftRows(draft,true),options).ok;
          return;
        }
        if(removeIds.length){
          const name=removeIds.map(id=>getAssignment(id)).filter(Boolean).map(row=>[row.title,row.date,row.startTime].filter(Boolean).join(' · ')).join('\n');
          if(!await window.CWS_UI.confirmDelete({title:t('Uit dagplanning halen'),name,message:t('Deze dagboekingen en hun inzet worden verwijderd. De projectactiviteiten blijven behouden.')}))return;
        }
        if(isNew())localCreations.add(original.id);
        saving=true;lastUnassigned=unassigned;form.inert=true;
        try{
          await saveItems(rows,{compare,removeIds,onStaged:()=>{if(series||rows.length>1){stagedNightRows=rows;stagedRemoveIds=removeIds;}}});d.close();toast(t('Werkpakket opgeslagen.'));
        }catch(error){
          if(C().storageStatus?.lastErrorCode==='MATERIAL_LINK_CANONICAL_REQUIRED'&&!C().hasPendingChanges())stagedNightRows=null;
          compareButton.hidden=!C().storageStatus?.conflictActionRequired;
          d.error(!compareButton.hidden&&!compare ? t('De planning is intussen gewijzigd. Je invoer staat nog in dit venster. Kies Opnieuw vergelijken om verder te gaan.') : t(error.message));
        }finally{saving=false;form.inert=!!stagedNightRows;}
      }
      if(isNew()){
        unassignedButton=d.action('Als concept zonder inzet opslaan',()=>saveAssignment(true),{testid:'dp-save-unassigned'});
        unassignedButton.hidden=true;
        form.addEventListener('input',()=>{unassignedButton.hidden=true;});
        form.addEventListener('change',()=>{unassignedButton.hidden=true;});
      }
      d.action('Opslaan',()=>saveAssignment(false),{primary:true,testid:'dp-save'});
      acknowledgmentButton=d.action('Overboeking bevestigen',async()=>{
        if(saving||stagedNightRows||!form.reportValidity())return;
        const reason=form.elements.overbookingReason.value.trim();if(!reason)throw Error(t('Vul de reden voor de overboeking in.'));
        let item=collect();if(sourceRef.source==='gantt'||sourceRef.source==='ganttV2'||sourceRef.sourceAssignmentId)item=M().materialize(state(),sourceRef,item);else item={...item,source:'manual',hoursSource:item.hoursSource||'manual-assignment'};
        const series=seriesChange(item),items=series?series.items:shiftRows(item),check=M().validate(state(),items,{replacingIds:[original.id]});
        if(series?.removeIds?.length||!check.errors.length||check.errors.some(issue=>!M().SOFT_OVERBOOKING_CODES?.includes(issue.code)))throw Error(t('Controleer de inzet opnieuw. Alleen personeels- en middelconflicten of daguren kunnen bewust worden overboekt.'));
        const company=window.parent.CWSCompany,identity={...company.get()},key=JSON.stringify({items,reason});
        saving=true;form.inert=true;
        try{
          await persist('dayplanning_overbooking_prepare');
          if(company.get()?.companyId!==identity.companyId||company.get()?.email!==identity.email||company.get()?.supportSession)throw Error(t('De bedrijfsomgeving is gewijzigd. Open de dagplanning opnieuw.'));
          if(!acknowledgmentAttempt||acknowledgmentAttempt.key!==key)acknowledgmentAttempt={key,body:{type:'acknowledge-overbooking',operationId:crypto.randomUUID(),baseVersion:C().getRemoteVersion(),items,reason}};
          const response=await company.fetch('/api/dayplanning-command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(acknowledgmentAttempt.body)}),result=await response.json();
          if(!response.ok)throw Error(result.error||t('Opslaan is niet gelukt.'));
          B()?.rememberSelection?.(result.changedIds);await C().reconnect();d.close();
        }finally{saving=false;form.inert=false;}
      },{testid:'dp-acknowledge-overbooking'});
      acknowledgmentButton.hidden=true;preview();

    }
    detailEditor=window.CWS_ActivityDetails?.attach({dialog:d,form,getOriginal:()=>original,state,readonly,departments,onChange:preview,onSeries:id=>openSeries([id])})||null;
    // These actions reopen the saved work package. Preserve pending edits,
    // including unparsed values and selections outside the visible pickers.
    const inputState=()=>JSON.stringify([[...new FormData(form)],[...employeeSet],[...bookingMap]]);
    const initialInput=!readonly&&(original.nightShift||Number(original.remainingHours)>0)?inputState():null;
    function checkSavedInput(){
      if(form.inert||initialInput!==inputState())throw Error(t('Sla de wijzigingen aan dit werkpakket eerst op.'));
    }
    return d;
  }

  function openDetails(id,options={}){return openAssignment({assignmentId:id,forceReadonly:options.readOnly===true,snapshot:options.readOnly===true?options.snapshot:null});}
  function openTeam(id){const current=M().crews(state()).find(team=>team.id===id),bookings=M().list(state()).filter(row=>(row.teamIds||[]).includes(id)),snapshot=bookings.flatMap(row=>row.teamSnapshots||[]).find(team=>team.teamId===id),names=new Map(M().resources(state()).map(row=>[row.id,row.name||row.id]));if(!current&&!snapshot)return;
    const chosen=snapshot||{name:current.name,employeeIds:current.employeeIds,resourceBookings:current.resourceBookings||[]},d=dialog('Ploeg','<h3>'+esc(chosen.name)+'</h3><p>'+esc(t('Vastgelegde ploeg'))+': '+esc(chosen.employeeIds.map(id=>names.get(id)||id).join(', '))+'</p><p>'+esc(chosen.resourceBookings.map(row=>(names.get(row.resourceId)||row.resourceId)+' × '+row.quantity).join(', '))+'</p><p>'+esc(t('Bestaande boekingen behouden hun vastgelegde ploeg. Wijzigingen aan de ploeg gelden voor nieuwe boekingen.'))+'</p>',{testid:'dp-team-properties'});d.action('Sluiten',()=>d.close());return d;
  }
  async function confirmInactive(previous,active){
    if(!previous||previous.active===false||active)return true;
    const lang=L.get?.()||'nl';
    const [title,message,confirmLabel]={
      nl:['Inactief maken?','Dit onderdeel verdwijnt uit de actieve lijst. Bestaande boekingen blijven behouden.','Inactief maken'],
      en:['Deactivate?','This item will disappear from the active list. Existing bookings will be kept.','Deactivate'],
      de:['Deaktivieren?','Dieser Eintrag verschwindet aus der aktiven Liste. Bestehende Buchungen bleiben erhalten.','Deaktivieren']
    }[lang];
    return window.CWS_UI.confirmDelete({title,name:previous.name,message,confirmLabel});
  }
  function openEmployee(value={}){
    if(typeof value==='string')value={id:value};const current=value.id?M().resources(state()).find(r=>r.id===value.id):null,employee=clone(current||value),readonly=!canManageEmployees();
    employee.id ||= uid('EMP');
    const days=['ma','di','wo','do','vr','za','zo'],labels=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'],week=C().calendar?.workweek?.(state())||{1:true,2:true,3:true,4:true,5:true};
    const d=dialog(current?'Medewerker openen':'Werknemer toevoegen',`<form class="dp-employee-form"><div class="dp-form-grid">${field('Naam',input('name',employee.name||'','text','required maxlength="160"'))}${field('E-mail',input('email',employee.email||'','email','maxlength="254"'))}${field('Afdeling',select('dept',[['',t('Zonder afdeling')],...departments().map(r=>[r.id,r.name||r.id])],employee.dept||employee.departmentId||'',`aria-label="${esc(t('Afdeling'))}"`))}${field('Vaardigheden',input('skills',Array.isArray(employee.skills)?employee.skills.join(', '):employee.skills||'','text','maxlength="500"'))}${field('Telefoon',input('phone',employee.phone||'','tel','maxlength="40"'))}${field('Actief',select('active',[['true',t('Ja')],['false',t('Nee')]],String(employee.active!==false)))}</div><section class="dp-form-section"><h3>${esc(t('Uren per werkdag'))}</h3><div class="dp-employee-week">${days.map((key,i)=>field(labels[i],input(key,employee[key]??(current?(employee.daily??0):week[i+1]?8:0),'number','min="0" max="24" step="0.25" required'))).join('')}</div><p data-week-total></p><p class="dp-muted">${esc(t('Exacte werktijden, pauzes en afwezigheid stel je in bij Beschikbaarheid / onderhoud.'))}</p></section>${field('Opmerking',`<textarea name="notes" rows="3" maxlength="10000">${esc(employee.notes||'')}</textarea>`)}</form>`,{testid:'dp-employee-dialog'}),form=$('form',d.el);
    const certs=document.createElement('fieldset'),legend=document.createElement('legend'),list=document.createElement('div');
    legend.textContent=t('Medewerkerscertificaten');certs.append(legend,list);form.append(certs);
    function certificateRow(value={}){
      const line=document.createElement('div');line.className='dp-form-grid';line.dataset.certificate='';
      line.innerHTML=field('Certificaatnaam',input('certificateName',value.name||'','text','required maxlength="160"'))+
        field('Geldig tot en met',input('certificateUntil',value.validUntil||'','date','required'));
      if(!readonly){const remove=document.createElement('button');remove.type='button';remove.textContent=t('Verwijderen');remove.onclick=()=>line.remove();line.append(remove);}
      list.append(line);
    }
    for(const cert of Array.isArray(employee.planningCertificates)?employee.planningCertificates:[])certificateRow(cert);
    if(!readonly){const add=document.createElement('button');add.type='button';add.textContent=t('Certificaat toevoegen');add.onclick=()=>certificateRow();certs.append(add);}
    const update=()=>{$('[data-week-total]',form).textContent=t('Totaal per week')+': '+fmt(days.reduce((n,key)=>n+Number(form.elements[key].value||0),0))+' '+t('uur');};form.oninput=update;update();form.onsubmit=e=>e.preventDefault();if(readonly)$$('input,select,textarea',form).forEach(n=>n.disabled=true);d.action('Sluiten',()=>d.close());if(current){d.action('Beschikbaarheid / onderhoud',()=>openAvailability(current.id));if(window.parent?.CWSCompany?.moduleAllowed?.('capaciteit')!==false)d.action('Kalender',()=>(window.CWSPlanningCalendars||window.parent?.CWSPlanningCalendars)?.open({kind:'resource',id:current.id}));}
    if(!readonly)d.action('Opslaan',async()=>{if(!form.reportValidity())return;const v=n=>form.elements[n].value;
      if(!v('name').trim()){form.elements.namedItem('name').focus();throw new Error(t('Vul de naam van de medewerker in.'));}
      if(!await confirmInactive(current,v('active')==='true'))return;
      const values=Object.fromEntries(days.map(key=>[key,Number(v(key))]));if(Object.values(values).some(n=>!Number.isFinite(n)||n<0||n>24))throw new Error(t('Vul per dag een aantal uren tussen 0 en 24 in.'));const row={...(M().resources(state()).find(r=>r.id===employee.id)||employee),id:employee.id,type:'employee',name:v('name').trim(),email:v('email').trim(),dept:v('dept'),departmentId:v('dept'),department:v('dept'),phone:v('phone').trim(),planningCertificates:[...list.querySelectorAll('[data-certificate]')].map(line=>({name:line.querySelector('[name=certificateName]').value.trim(),validUntil:line.querySelector('[name=certificateUntil]').value})),skills:v('skills').split(',').map(s=>s.trim()).filter(Boolean),active:v('active')==='true',notes:v('notes').trim(),...values,totalWeek:Object.values(values).reduce((a,b)=>a+b,0),workweek:Object.fromEntries(days.map((key,i)=>[i+1,values[key]>0])),workdays:days.filter(key=>values[key]>0).map(key=>key[0].toUpperCase()+key.slice(1)).join(',')};delete row.onSaved;const update=s=>{s.settings||={};s.settings.tables||={};const rows=s.settings.tables.employees||=[];const at=rows.findIndex(e=>String(e.id||e.email||e.name)===row.id);if(at>=0)rows[at]={...rows[at],...row};else rows.push(row);s.resources||={order:[],byId:{}};s.resources.byId[row.id]={...s.resources.byId[row.id],...row};if(!s.resources.order.includes(row.id))s.resources.order.push(row.id);};validateMasterChange(update);const result=C().mutate('dayplanning_employee_saved',{employeeId:row.id},update);if(result?.ok===false)throw new Error(result.errors.join('\n'));await persist('dayplanning_employee_saved');d.close();B()?.refresh?.();value.onSaved?.(row);toast(t('Werknemer opgeslagen'));},{primary:true,testid:'dp-save'});return d;
  }
  function openResource(value={}){
    if(typeof value==='string')value={id:value};const existing=value.id?M().resources(state()).find(r=>r.id===value.id):null,resource=clone(existing||value),onSaved=value.onSaved;
    const readonly=!canManage();if(resource.type==='employee')return openEmployee(resource.id);
    resource.id ||= uid('resource');
    const known=Object.keys(types).filter(k=>!['employee','team'].includes(k)),isCustom=resource.customType||resource.type&&!known.includes(resource.type);
    const attrs=resource.customProperties&&typeof resource.customProperties==='object'?Object.entries(resource.customProperties).map(([k,v])=>`${k}: ${v}`).join('\n'):'';
    const d=dialog(readonly?'Middel bekijken':existing?'Middel wijzigen':'Middel toevoegen',`<form class="dp-resource-form"><div class="dp-dialog-intro">${esc(t('Een middel kan alles zijn wat je voor het werk nodig hebt. Kies hoe de beschikbaarheid moet worden bijgehouden.'))}</div><div class="dp-form-grid">${field('Naam',input('name',resource.name||'','text','required maxlength="240"'))}${field('Soort middel',select('type',[...known.map(k=>[k,t(types[k])]),['custom',t('Eigen soort')]],isCustom?'custom':resource.type||'equipment'))}${field('Eigen soort',input('customType',resource.customType||isCustom&&resource.type||'','text','maxlength="100"'))}${field('Afdeling',select('dept',[['',t('Alle afdelingen')],...departments().map(d=>[d.id,d.name||d.id])],resource.dept||resource.departmentId||resource.department||'',`aria-label="${esc(t('Afdeling'))}"`))}${field('Plannen als',select('planningMode',[['unique',t('Uniek middel')],['pool',t('Aantal per tijdvak')],['consumable',t('Voorraad / verbruik')],['requirement',t('Voorwaarde / document')]],resource.planningMode||'unique'))}${field('Beschikbaar aantal / voorraad',input('quantity',resource.quantity??1,'number','min="0" step="any" required'))}${field('Eenheid',input('unit',resource.unit||'stuks','text','maxlength="40"'))}${field('Locatie',input('location',resource.location||'','text','maxlength="240"'))}${field('Vaardigheden / eisen',input('skills',Array.isArray(resource.skills)?resource.skills.join(', '):resource.skills||'','text','maxlength="500"'))}${field('Actief',select('active',[['true',t('Ja')],['false',t('Nee')]],String(resource.active!==false)))}${field('Eigen eigenschappen',`<textarea name="customProperties" rows="4" placeholder="${esc(t('Eén eigenschap per regel, bijvoorbeeld Kenteken: AB-123-C'))}">${esc(attrs)}</textarea>`,true)}${field('Opmerking',`<textarea name="notes" rows="2" maxlength="10000">${esc(resource.notes||'')}</textarea>`,true)}</div><p class="dp-muted" data-mode-explanation></p></form>`,{testid:'dp-resource-dialog'});
    const form=$('form',d.el);if(readonly)$$('input,select,textarea',form).forEach(n=>n.disabled=true);
    function explain(){const mode=form.elements.planningMode.value;form.elements.quantity.disabled=readonly||mode==='unique'||mode==='requirement';if(mode==='unique')form.elements.quantity.value=1;if(mode==='requirement')form.elements.quantity.value=1;form.elements.customType.closest('label').hidden=form.elements.type.value!=='custom';$('[data-mode-explanation]',form).textContent=t(({unique:'Dit specifieke middel kan maar één reservering tegelijk hebben.',pool:'De som van gelijktijdige reserveringen mag het beschikbare aantal niet overschrijden.',consumable:'Reserveringen tellen op over de planning en verminderen de beschikbare voorraad.',requirement:'Leg vast of de voorwaarde of het document beschikbaar is; er wordt geen tijdcapaciteit verbruikt.'})[mode]);}
    form.elements.planningMode.onchange=explain;form.elements.type.onchange=explain;explain();form.onsubmit=e=>e.preventDefault();d.action('Sluiten',()=>d.close());
    if(existing){d.action('Beschikbaarheid / onderhoud',()=>openAvailability(existing.id));if(window.parent?.CWSCompany?.moduleAllowed?.('capaciteit')!==false)d.action('Kalender',()=>(window.CWSPlanningCalendars||window.parent?.CWSPlanningCalendars)?.open({kind:'resource',id:existing.id}));}
    if(!readonly)d.action('Opslaan',async()=>{
      if(!form.reportValidity())return;const v=n=>form.elements[n].value,customProperties={};for(const line of v('customProperties').split('\n')){if(!line.trim())continue;const at=line.indexOf(':');if(at<=0)throw new Error(t('Gebruik voor iedere eigenschap de vorm Naam: waarde.'));const key=line.slice(0,at).trim();if(['__proto__','constructor','prototype'].includes(key))throw new Error(t('Deze eigenschapsnaam is niet toegestaan.'));customProperties[key]=line.slice(at+1).trim();}
      if(v('type')==='custom'&&!v('customType').trim())throw new Error(t('Vul de eigen soort middel in.'));
      const item={...(M().resources(state()).find(r=>r.id===resource.id)||resource),id:resource.id,name:v('name').trim(),type:v('type')==='custom'?'equipment':v('type'),customType:v('type')==='custom'?v('customType').trim():'',dept:v('dept'),departmentId:v('dept'),department:v('dept'),planningMode:v('planningMode'),quantity:Number(v('quantity')),unit:v('unit').trim(),location:v('location').trim(),skills:v('skills').split(',').map(s=>s.trim()).filter(Boolean),active:v('active')==='true',notes:v('notes').trim(),customProperties};delete item.onSaved;
      if(!item.name||!Number.isFinite(item.quantity)||item.quantity<0)throw new Error(t('Vul een geldige naam en hoeveelheid in.'));
      if(!await confirmInactive(existing,item.active))return;
      const update=s=>{s.resources||={order:[],byId:{}};s.resources.byId[item.id]=item;if(!s.resources.order.includes(item.id))s.resources.order.push(item.id);for(const key of ['equipment','tools']){const rows=s.settings?.tables?.[key],at=rows?.findIndex(row=>String(row.id||row.name)===item.id)??-1;if(at>=0)rows[at]={...rows[at],...item};}};
      validateMasterChange(update);
      const result=C().mutate('dayplanning_resource_saved',{resourceId:item.id},update);if(result?.ok===false)throw new Error(result.errors.join('\n'));
      await persist('dayplanning_resource_saved');d.close();B()?.refresh?.();onSaved?.(item);toast(t('Middel opgeslagen.'));
    },{primary:true,testid:'dp-save'});return d;
  }

  function openAvailability(resourceId){
    const r=M().resources(state()).find(x=>x.id===resourceId);if(!r)return;
    const readonly=r.type==='employee'?!canManageEmployees():!canManage();
    const dayKeys=['ma','di','wo','do','vr','za','zo'],dayLabels=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'];
    const dayOptions=[['',t('Alle werkdagen')],...dayKeys.map((key,i)=>[key,t(dayLabels[i])])];
    const d=dialog('Beschikbaarheid / onderhoud',`<form class="dp-availability-form"><h3>${esc(r.name||r.id)}</h3><p class="dp-muted">${esc(t('Vul alleen bekende werktijden in. Uren uit een werkweek zijn geen automatisch bewijs van exacte begintijden.'))}</p><h4>${esc(t('Vaste tijdvakken'))}</h4><div data-intervals></div><button type="button" class="dp-button" data-add-interval ${readonly?'disabled':''}>${esc(t('+ Tijdvak'))}</button><h4>${esc(t('Pauzes'))}</h4><div data-breaks></div><button type="button" class="dp-button" data-add-break ${readonly?'disabled':''}>${esc(t('+ Pauze'))}</button><h4>${esc(t('Onderhoud / niet beschikbaar'))}</h4><div data-blocks></div><button type="button" class="dp-button" data-add-block ${readonly?'disabled':''}>${esc(t('+ Blokkade'))}</button></form>`,{testid:'dp-availability-dialog'});
    const form=$('form',d.el);
    function interval(parent,v={},day=''){
      const row=document.createElement('div');row.className='dp-availability-row';
      row.innerHTML=`${parent==='[data-intervals]'?field('Dag',select('intervalDay',dayOptions,day)):''}${field('Van',input('intervalStart',v.start||'','time','required'))}${field('Tot',input('intervalEnd',displayEnd(v.end)||'','time','required'))}<button type="button" class="dp-icon-button" aria-label="${esc(t('Tijdvak verwijderen'))}">×</button>`;
      $(parent,form).append(row);$('button',row).onclick=()=>row.remove();
    }
    function block(v={}){
      const row=document.createElement('div');row.className='dp-availability-row dp-block-row';
      row.innerHTML=`${field('Van datum',input('blockStartDate',v.date||v.startDate||B()?.getState?.().date||today(),'date','required'))}${field('Tot datum',input('blockEndDate',v.date||v.endDate||v.startDate||B()?.getState?.().date||today(),'date','required'))}${field('Van',input('blockStart',v.startTime||'','time'))}${field('Tot',input('blockEnd',v.endTime||'','time'))}${field('Omschrijving',input('blockLabel',v.label||'','text','maxlength="240"'))}<button type="button" class="dp-icon-button" aria-label="${esc(t('Blokkade verwijderen'))}">×</button>`;
      $('[data-blocks]',form).append(row);$('button',row).onclick=()=>row.remove();
    }
    if(Array.isArray(r.workIntervals))r.workIntervals.forEach(v=>interval('[data-intervals]',v));
    else if(r.workIntervals&&typeof r.workIntervals==='object')dayKeys.forEach((key,i)=>(r.workIntervals[key]||r.workIntervals[i+1]||[]).forEach(v=>interval('[data-intervals]',v,key)));
    (r.breaks||[]).forEach(v=>interval('[data-breaks]',v));
    (r.type==='employee'?r.absences||[]:r.maintenance||[]).forEach(block);
    $('[data-add-interval]',form).onclick=()=>interval('[data-intervals]');
    $('[data-add-break]',form).onclick=()=>interval('[data-breaks]');
    $('[data-add-block]',form).onclick=()=>block();form.onsubmit=e=>e.preventDefault();
    if(readonly)$$('input,select,button',form).forEach(n=>n.disabled=true);d.action('Sluiten',()=>d.close());
    if(!readonly)d.action('Opslaan',async()=>{
      if(!form.reportValidity())return;
      const readIntervals=selector=>$$(`${selector} .dp-availability-row`,form).map(row=>{
        const start=$('[name="intervalStart"]',row).value,end=dayEnd(start,$('[name="intervalEnd"]',row).value);
        if(M().timeMinutes(start)===null||M().timeMinutes(end)<=M().timeMinutes(start))throw new Error(t('De eindtijd moet na de begintijd liggen.'));
        return{start,end,day:$('[name="intervalDay"]',row)?.value||''};
      });
      const rows=readIntervals('[data-intervals]'),plain=row=>({start:row.start,end:row.end}),common=rows.filter(row=>!row.day);
      let workIntervals;
      if(rows.length){
        if(rows.some(row=>row.day)){
          const originalMap=!Array.isArray(r.workIntervals)&&r.workIntervals||{};
          workIntervals=Object.fromEntries(dayKeys.filter((key,i)=>common.length||rows.some(row=>row.day===key)||Array.isArray(originalMap[key]??originalMap[i+1])&&!(originalMap[key]??originalMap[i+1]).length).map(key=>[key,[...common,...rows.filter(row=>row.day===key)].map(plain)]));
        }else workIntervals=rows.map(plain);
      }
      const blocks=$$('[data-blocks] .dp-availability-row',form).map(row=>{
        const val=n=>$(`[name="${n}"]`,row).value,startDate=val('blockStartDate'),endDate=val('blockEndDate'),startTime=val('blockStart'),endTime=val('blockEnd');
        if(endDate<startDate)throw new Error(t('De einddatum moet op of na de begindatum liggen.'));
        if(!!startTime!==!!endTime||startTime&&M().timeMinutes(endTime)<=M().timeMinutes(startTime))throw new Error(t('Vul beide tijden in of laat beide leeg voor de hele dag.'));
        return{startDate,endDate,...(startDate===endDate?{date:startDate}:{}),startTime,endTime,label:val('blockLabel')};
      });
      const patch={...r,breaks:readIntervals('[data-breaks]').map(plain),[r.type==='employee'?'absences':'maintenance']:blocks};
      if(workIntervals)patch.workIntervals=workIntervals;else delete patch.workIntervals;
      const update=s=>{
        s.resources||={byId:{},order:[]};s.resources.byId[r.id]=patch;if(!s.resources.order.includes(r.id))s.resources.order.push(r.id);
        if(r.type==='employee'){
          const employees=s.settings?.tables?.employees||[],at=employees.findIndex(e=>String(e.id||e.email||e.name)===r.id);
          if(at>=0){employees[at]={...employees[at],breaks:patch.breaks,absences:patch.absences};if(workIntervals)employees[at].workIntervals=workIntervals;else delete employees[at].workIntervals;}
        }
      };
      validateMasterChange(update);
      const result=C().mutate('dayplanning_availability_saved',{resourceId:r.id},update);
      if(result?.ok===false)throw new Error(result.errors.join('\n'));
      await persist('dayplanning_availability_saved');d.close();B()?.refresh?.();toast(t('Beschikbaarheid opgeslagen.'));
    },{primary:true,testid:'dp-save'});return d;
  }

  function openResourceManager({type='',departmentId=''}={}){
    const people=type==='employee', title=people?'Werknemers':type==='machine'?'Machines beheren':'Middelen beheren';
    const canWrite=people?canManageEmployees():canManage(), openEditor=people?openEmployee:openResource;
    const searchLabel=t(people?'Medewerkers zoeken':'Middelen zoeken');
    const headers=people?['Naam','Afdeling','E-mail','Telefoon','Status']:['Naam','Afdeling','Soort middel','Locatie','Plannen als','Beschikbaar aantal / voorraad','Status'];
    const d=dialog(title,`<div class="dp-picker-tools"><input type="search" data-manager-search aria-label="${esc(searchLabel)}" placeholder="${esc(searchLabel)}"></div>
      <div class="dp-manager-scroll"><table class="dp-detail-table dp-manager-table" aria-label="${esc(t(title))}"><thead><tr>${headers.map(h=>`<th scope="col">${esc(t(h))}</th>`).join('')}</tr></thead><tbody data-manager-list></tbody></table></div>`,{testid:people?'dp-employee-manager':'dp-resource-manager'});
    const search=$('[data-manager-search]',d.el), body=$('[data-manager-list]',d.el);
    function cells(row){
      const department=deptLabel(row.departmentId), status=t(row.active===false?'Inactief':'Actief');
      if(people)return [row.name,department,row.email,row.phone,status];
      const stock=['pool','consumable'].includes(row.planningMode)?[fmt(row.quantity),row.unit].filter(Boolean).join(' '):'';
      return [row.name,department,typeLabel(row),row.location,modeLabel(row.planningMode),stock,status];
    }
    function render(saved){
      const rows=M().resources(state()).filter(r=>{
        const isEmployee=['employee','person','medewerker'].includes(r.type);
        return people?isEmployee:!isEmployee&&(!type||r.type===type);
      }).map(row=>({row,values:cells(row)}));
      const match=values=>values.join(' ').toLocaleLowerCase(L.locale()).includes(search.value.trim().toLocaleLowerCase(L.locale()));
      if(saved&&rows.some(r=>r.row.id===saved.id&&!match(r.values)))search.value='';
      body.innerHTML=rows.filter(r=>match(r.values)).map(({row,values})=>{
        const name=row.name||row.id, action=t(canWrite?'Wijzigen':'Bekijken');
        return `<tr data-open-resource="${esc(row.id)}"><th scope="row"><button type="button" class="dp-link" aria-label="${esc(action+' '+name)}">${esc(name)}</button></th>${values.slice(1).map(v=>`<td>${esc(v||'—')}</td>`).join('')}</tr>`;
      }).join('')||`<tr><td colspan="${headers.length}">${esc(t('Geen resultaten binnen deze selectie.'))}</td></tr>`;
      if(saved)$$('[data-open-resource]',body).find(row=>row.dataset.openResource===saved.id)?.querySelector('button')?.focus({preventScroll:true});
    }
    body.onclick=event=>{
      const row=event.target.closest('tr[data-open-resource]');
      if(row)openEditor({id:row.dataset.openResource,onSaved:render});
    };
    search.oninput=()=>render();render();
    d.action('Sluiten',()=>d.close());
    if(canWrite)d.action(people?'+ Werknemer':type==='machine'?'+ Machine':'+ Middel',()=>openEditor({departmentId,...(people?{}:{type:type||'equipment'}),onSaved:render}),{primary:true});
    return d;
  }

  function openColumns(){
    const ctx=B().getState(),classic=ctx.layout==='classic';
    const columns=B().getColumns(),selected=new Set(ctx.columns||[]),headers={...ctx.classicHeaders};
    const ordered=columns.slice().sort((a,b)=>{
      const ia=ctx.columns.indexOf(a.key),ib=ctx.columns.indexOf(b.key);
      return (ia<0?100:ia)-(ib<0?100:ib);
    });
    const extra=classic?'<button type="button" class="dp-button" data-montage>'+esc(t('Montageweek'))+'</button>':'';
    const d=dialog('Kolommen kiezen','<p class="dp-muted">'+esc(t('Kies de zichtbare kolommen. Sleep de kolommen in de tabel of gebruik de pijlen voor de volgorde.'))+'</p>'+extra+'<div data-column-list></div>',{testid:'dp-columns-dialog',wide:false});
    function render(){
      const list=$('[data-column-list]',d.el);
      list.innerHTML=ordered.map((c,i)=>{
        const title=classic?'<input class="dp-input" maxlength="80" data-heading="'+esc(c.key)+'" aria-label="'+esc(t('Kolomkop')+' '+c.label)+'" value="'+esc(headers[c.key]??c.label)+'">':'';
        return '<div class="dp-column-choice" draggable="true" data-column-key="'+esc(c.key)+'">'+
          '<label><input type="checkbox" value="'+esc(c.key)+'" '+(selected.has(c.key)?'checked':'')+'>'+esc(c.label)+'</label>'+title+
          '<div><button type="button" data-column-up="'+i+'" aria-label="'+esc(t('Omhoog'))+'" '+(!i?'disabled':'')+'>↑</button>'+
          '<button type="button" data-column-down="'+i+'" aria-label="'+esc(t('Omlaag'))+'" '+(i===ordered.length-1?'disabled':'')+'>↓</button></div></div>';
      }).join('');
      $$('input[type="checkbox"]',list).forEach(n=>n.onchange=()=>n.checked?selected.add(n.value):selected.delete(n.value));
      $$('[data-heading]',list).forEach(n=>n.oninput=()=>headers[n.dataset.heading]=n.value);
      $$('[data-column-up],[data-column-down]',list).forEach(n=>n.onclick=()=>{
        const i=Number(n.dataset.columnUp??n.dataset.columnDown),j=i+(n.dataset.columnUp!==undefined?-1:1);
        [ordered[i],ordered[j]]=[ordered[j],ordered[i]];render();
      });
      $$('[data-column-key]',list).forEach(n=>{
        n.ondragstart=e=>e.dataTransfer.setData('text/x-cws-column',n.dataset.columnKey);
        n.ondragover=e=>e.preventDefault();
        n.ondrop=e=>{
          e.preventDefault();
          const key=e.dataTransfer.getData('text/x-cws-column'),from=ordered.findIndex(c=>c.key===key),to=ordered.findIndex(c=>c.key===n.dataset.columnKey);
          if(from<0||to<0)return;
          ordered.splice(to,0,ordered.splice(from,1)[0]);render();
        };
      });
    }
    if(classic)$('[data-montage]',d.el).onclick=()=>{
      const keys=['notes','people','vehicles','time','activity','supplies','project'];
      Object.assign(headers,{notes:'',people:t('Monteurs'),vehicles:t('Bus'),time:t('Tijdstip'),activity:t('Werkzaamheden'),supplies:t('Benodigdheden'),project:t('Project')});
      selected.clear();keys.forEach(key=>selected.add(key));
      const rank=column=>selected.has(column.key)?keys.indexOf(column.key):100;
      ordered.sort((a,b)=>rank(a)-rank(b));render();
    };
    render();d.action('Annuleren',()=>d.close());
    d.action('Toepassen',()=>{
      if(!selected.size)throw new Error(t('Kies minimaal één kolom.'));
      B().setState({columns:ordered.filter(c=>selected.has(c.key)).map(c=>c.key),...(classic?{classicHeaders:headers}:window.matchMedia('(max-width: 700px)').matches?{layout:'table'}:{})});
      d.close();
    },{primary:true});
    return d;
  }

  function openMoveScenario(ids) {
    if (!canSimulateMove() || !ids.length) return;
    if (ids.length > 100) {
      const info=dialog('Verplaatsing simuleren','<p>'+esc(t('Selecteer maximaal 100 werkpakketten voor één simulatie.'))+'</p>',{wide:false});
      info.action('Sluiten',()=>info.close());
      return;
    }
    const company = window.parent.CWSCompany, identity = company.get();
    const sameCompany = () => canSimulateMove() && company.get().companyId === identity.companyId && company.get().email === identity.email;
    const items = new Map(M().list(state()).map(item => [item.id, item]));
    const d = dialog('Verplaatsing simuleren', `<form><fieldset class="dp-form-grid">
      ${field('Verschuiving in dagen',input('days',1,'number','required step="1"'))}
      ${field('Verschuiving in minuten',input('minutes',0,'number','required step="1"'))}</fieldset></form>
      <div data-scenario-result aria-live="polite"></div>`, {testid:'dp-move-scenario'});
    const form = $('form',d.el), controls = $('fieldset',form), output = $('[data-scenario-result]',d.el);
    let preview = null;
    const reset = () => { preview = null; confirm.hidden = true; output.replaceChildren(); d.error(''); };
    const reload = async () => {
      if (!sameCompany() || C().hasPendingChanges() || !await C().loadServerVersion()) {
        throw new Error(t('Sla de openstaande wijzigingen op en herlaad de planning.'));
      }
    };
    async function send(body) {
      if (!sameCompany()) throw new Error(t('De bedrijfsomgeving is gewijzigd. Open de dagplanning opnieuw.'));
      const response = await company.fetch('/api/planning/scenarios', {
        method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.code === 'STATE_VERSION_CONFLICT') {
          reset();
          reloadButton.hidden = false;
          throw new Error(t('De planning is gewijzigd. Herlaad en bekijk de verplaatsing opnieuw.'));
        }
        throw new Error(t(result.error || 'De aanvraag is niet gelukt.'));
      }
      return result;
    }
    const displaySlot = row => [row.date, [row.startTime,row.endTime].filter(Boolean).join('–')].filter(Boolean).join(' ');
    const previewButton = d.action('Voorbeeld bekijken', async () => {
      reset();
      if (!form.reportValidity()) return;
      const days = form.elements.days.valueAsNumber, minutes = form.elements.minutes.valueAsNumber;
      controls.disabled = true;
      try {
        if (C().hasPendingChanges()) await persist('before-planning-scenario');
        const result = await send({action:'preview',baseVersion:C().getRemoteVersion(),assignmentIds:ids,days,minutes});
        if (!d.el.isConnected || !sameCompany()) return;
        preview = result;
        output.innerHTML = `<table class="dp-detail-table"><thead><tr>${['Werkpakket','Huidig','Voorstel'].map(key=>`<th>${esc(t(key))}</th>`).join('')}</tr></thead><tbody>${result.changes.map(change=>
          `<tr><th>${esc(items.get(change.before.id)?.title || change.before.id)}</th><td>${esc(displaySlot(change.before))}</td><td>${esc(displaySlot(change.after))}</td></tr>`).join('')}</tbody></table>
          ${result.warnings.length ? '<ul>'+result.warnings.map(issue=>'<li>'+esc((items.get(issue.itemId)?.title ? items.get(issue.itemId).title+' · ' : '')+t(issue.message))+'</li>').join('')+'</ul>' : ''}`;
        confirm.hidden = false;
      } finally { controls.disabled = false; }
    }, {testid:'dp-preview-move'});
    const confirm = d.action('Verplaatsing bevestigen', async () => {
      if (!preview) return;
      if (C().hasPendingChanges() || C().getRemoteVersion() !== preview.baseVersion) {
        reset();
        throw new Error(t('Bekijk eerst een nieuw voorbeeld van de verplaatsing.'));
      }
      controls.disabled = true;
      previewButton.disabled = true;
      try {
        await send({action:'confirm',id:preview.id,confirmed:true});
        reset();
        output.textContent = t('De verplaatsing is opgeslagen.');
        reloadButton.hidden = false;
        await reload();
      } finally { controls.disabled = false; previewButton.disabled = false; }
    }, {primary:true,testid:'dp-confirm-move'});
    const reloadButton = d.action('Planning herladen', reload, {testid:'dp-reload-scenario'});
    confirm.hidden = reloadButton.hidden = true;
    form.addEventListener('input', reset);
    form.onsubmit = event => { event.preventDefault(); previewButton.click(); };
    d.action('Sluiten', () => d.close());
    return d;
  }
  async function openTransfer(ids=[],targetProjectId=""){
    const company=window.parent.CWSCompany,identity={...company.get()};
    const active=()=>company.get()?.companyId===identity.companyId&&company.get()?.email===identity.email;
    try{
      // A preview alone must not create another version of the company state.
      const store=C();
      const ready=!store.storageStatus?.projectAccessChanged &&
        (!store.hasPendingChanges() || await store.persistNow("dayplanning_transfer_prepare"));
      if(!ready || store.storageStatus?.projectAccessChanged || store.hasPendingChanges())
        throw Error(t("Sla de bestaande wijzigingen eerst centraal op."));
      if(!active())return;
      const assignmentIds=[...new Set(ids.map(String))],items=assignmentIds.map(getAssignment);
      if(!items.length||items.some(item=>!item||!canEdit(item.departmentId)))throw Error(t("Selecteer een bewerkbaar werkpakket met een tijdvak."));
      const choices=Object.entries(state().projects?.byId||{}).filter(([id])=>items.some(item=>item.projectId!==id)).map(([id,project])=>[id,[project.nr,project.name||id].filter(Boolean).join(" · ")]);
      const operationId=crypto.randomUUID(),baseVersion=C().getRemoteVersion();
      const d=dialog('Naar ander project','<p>'+esc(t('Alleen de gekozen inzetten gaan naar het doelproject. De oorspronkelijke behoefte blijft behouden; een gekoppelde activiteit wordt losgemaakt.'))+'</p><form class="dp-form-grid">'+field('Project',select('targetProjectId',choices,targetProjectId||choices[0]?.[0]))+'</form><div data-transfer-preview role="status"></div>',{testid:'dp-transfer'}),form=$('form',d.el),preview=$('[data-transfer-preview]',d.el);
      let proposed;
      const confirm=d.action('Verplaatsen',async()=>{
        if(!active()||!proposed||C().storageStatus?.projectAccessChanged||C().getRemoteVersion()!==baseVersion||C().hasPendingChanges?.())throw Error(t('De planning is gewijzigd. Open de verplaatsing opnieuw.'));
        const body={type:'transfer',operationId,baseVersion,assignmentIds,targetProjectId:form.elements.targetProjectId.value,detachTask:true};
        const response=await company.fetch('/api/dayplanning-command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),result=await response.json();
        if(!response.ok)throw Error(result.error||t('De aanvraag is niet gelukt.'));
        if(!active())return;
        B().rememberSelection?.(result.transferredIds);
        if(!(await C().reconnect()).ok)throw Error(t('De wijziging is opgeslagen. Laad de actuele planning opnieuw.'));
        d.close();B().setState({projectId:body.targetProjectId});B().setSelectedIds(result.transferredIds);
      },{primary:true,testid:'dp-transfer-save'});
      function update(){
        confirm.disabled=true;proposed=null;d.error('');
        try{proposed=M().transfer(state(),assignmentIds,form.elements.targetProjectId.value,{operationId});const moved=proposed.items.filter(item=>proposed.transferredIds.includes(item.id));preview.textContent=moved.map(item=>[item.title,projectLabel(item.projectId),item.date,item.startTime+'–'+item.endTime,fmt(item.hours)+' '+t('mensuren')].join(' · ')).join('\n');confirm.disabled=false;}catch(error){d.error(error.message);}
      }
      form.onsubmit=event=>event.preventDefault();form.onchange=update;update();d.action('Annuleren',()=>d.close());return d;
    }catch(error){toast(error.message);}
  }
  function openSeries(ids=[],order=false,initialCount=2){
    const lookup=()=>new Map(M().list(state()).map(a=>[String(a.id),a]));
    const all=lookup();
    const source=[...new Set(ids.map(String))].map(id=>all.get(id));
    if(!source.length||source.some(a=>!a||a.locked||!canEdit(a.departmentId)))return;
    const identity={...window.parent.CWSCompany.get()},operationId=crypto.randomUUID();
    const original=source.map(a=>JSON.stringify(a));
    const unchanged=()=>{
      const now=window.parent.CWSCompany.get(),current=lookup();
      return now.companyId===identity.companyId&&now.email===identity.email&&source.every((a,i)=>
        canEdit(a.departmentId)&&!current.get(String(a.id))?.locked&&JSON.stringify(current.get(String(a.id)))===original[i]);
    };
    const mode=order?'Productievolgorde toepassen':'Herhalen';
    const sorted=source.slice().sort((a,b)=>(a.staffPlan?.sequence??Infinity)-(b.staffPlan?.sequence??Infinity)||String(a.startTime).localeCompare(String(b.startTime)));
    const controls=order?
      field('Starttijd',input('start',sorted[0].startTime||'08:00','time','required'))+
      field('Tussenruimte in minuten',input('gap',0,'number','min="0" max="1440" step="1" required')):
      field('Interval',select('interval',[['1',t('Dagelijks')],['7',t('Wekelijks')],['14',t('Elke twee weken')],['month',t('Maandelijks')]],'7'))+
      field('Nieuwe boekingen',input('count',initialCount,'number','min="1" max="52" step="1" required'));
    const d=dialog(mode,'<p>'+esc(t(order?'Sorteer de selectie op productievolgorde. Kies een starttijd en controleer de geplande tijden.':'Controleer eerst de nieuwe datums. De kopieën beginnen als concept zonder gewerkte uren of vrijgaven.'))+'</p><form class="dp-form-grid">'+controls+'</form><div data-series-preview aria-live="polite"></div>',{testid:'dp-series'});
    const form=$('form',d.el),out=$('[data-series-preview]',d.el);
    form.onsubmit=e=>e.preventDefault();
    let pending=[],staged=false;
    const confirm=d.action(order?'Volgorde opslaan':'Reeks opslaan',async()=>{
      if(!pending.length||!form.reportValidity())return;
      if(staged){const now=window.parent.CWSCompany.get();if(identity.companyId!==now.companyId||identity.email!==now.email||!pending.every(a=>canEdit(a.departmentId)))throw new Error(t('De selectie is gewijzigd. Open de reeks opnieuw.'));await persistItems(pending,'dayplanning_series',[],true);d.close();return;}
      if(!unchanged())throw new Error(t('De selectie is gewijzigd. Open de reeks opnieuw.'));
      await saveItems(pending,{reason:'dayplanning_series',compare:true,onStaged:()=>{staged=true;for(const field of form.elements)field.disabled=true;}});
      d.close();toast(t('Reeks opgeslagen.'));
    },{primary:true,testid:'dp-series-save'});
    function update(){
      confirm.disabled=true;pending=[];out.replaceChildren();d.error('');
      try{
        if(!form.checkValidity())throw new Error(t('Voer een geldige waarde in.'));
        let rows=[];
        if(order){
          let cursor=M().timeMinutes(form.elements.start.value);
          for(const [index,a] of sorted.entries()){
            const duration=M().timeMinutes(a.endTime)-M().timeMinutes(a.startTime);
            if(!a.startTime||!a.endTime||duration<=0||a.date!==sorted[0].date)throw new Error(t('Kies activiteiten met een tijdvak op één dag.'));
            if(cursor+duration>1440)throw new Error(t('De volgorde past niet binnen één dag.'));
            rows.push(M().materialize(state(),a,{startTime:M().timeString(cursor),endTime:M().timeString(cursor+duration),staffPlan:{...a.staffPlan,sequence:index+1}}));
            cursor+=duration+form.elements.gap.valueAsNumber;
          }
        }else{
          const key=a=>JSON.stringify([a.projectId,a.departmentId,a.title,a.date,a.startTime,a.endTime]);
          const seen=new Set(M().list(state()).map(key));
          rows=M().createSeries(state(),source.map(item=>item.id),{operationId,interval:form.elements.interval.value,count:form.elements.count.valueAsNumber}).items;
          for(const row of rows){if(seen.has(key(row)))throw Error(t('Deze activiteit staat al op de gekozen datum.'));seen.add(key(row));}
        }
        const check=M().validate(state(),rows,{replacingIds:order?source.map(a=>a.id):[]});
        out.innerHTML='<table class="dp-detail-table"><thead><tr>'+['Werk','Datum','Van','Naar','Uren'].map(key=>'<th>'+esc(t(key))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(a=>'<tr>'+[a.title,a.date,a.startTime,a.endTime,fmt(a.hours)].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
        const shown=new Set();
        for(const issue of [...check.errors,...check.warnings]){
          if(shown.has(issue.message))continue;
          shown.add(issue.message);
          const line=document.createElement('p');line.className=check.errors.includes(issue)?'dp-error-text':'dp-warning-text';line.textContent=t(issue.message);out.append(line);
        }
        if(check.ok){pending=rows;confirm.disabled=false;}
      }catch(error){d.error(error.message);}
    }
    form.oninput=update;form.onchange=update;update();
  }
  function openBatch(ids=[]){
    const items=[...new Set(ids)].map(getAssignment).filter(Boolean);if(!items.length)return toast(t('Selecteer eerst één of meer werkpakketten.'));
    const d=dialog('Selectie verplaatsen',`<form><p>${esc(t('Alle gekoppelde medewerkers, middelen en werkplekken schuiven mee.'))}</p><div class="dp-form-grid">${field('Dagen verschuiven',input('days',0,'number','step="1" min="-3650" max="3650"'))}${field('Minuten verschuiven',input('minutes',30,'number','step="15" min="-1440" max="1440"'))}</div><div data-batch-preview aria-live="polite"></div></form>`,{testid:'dp-batch-dialog'});const form=$('form',d.el);form.onsubmit=e=>e.preventDefault();
    const proposed=()=>items.map(a=>M().shift(a,{days:Number(form.elements.days.value),minutes:Number(form.elements.minutes.value)}));
    const update=()=>{try{const next=proposed(),check=M().validate(state(),next,{replacingIds:items.map(a=>a.id)}),people=items.reduce((s,a)=>s+(a.employeeIds||[]).length,0),bookings=items.reduce((s,a)=>s+(a.resourceBookings||[]).length,0);$('[data-batch-preview]',form).innerHTML=`<p><strong>${items.length}</strong> ${esc(t('werkpakketten'))} · <strong>${people}</strong> ${esc(t('personeelstoewijzingen'))} · <strong>${bookings}</strong> ${esc(t('middelreserveringen inclusief werkplekken'))}</p><table class="dp-detail-table"><thead><tr><th>${esc(t('Werk'))}</th><th>${esc(t('Van'))}</th><th>${esc(t('Naar'))}</th></tr></thead><tbody>${next.map((a,i)=>`<tr><td>${esc(a.title)}</td><td>${esc(items[i].date+' '+items[i].startTime+'–'+items[i].endTime)}</td><td>${esc(a.date+' '+a.startTime+'–'+a.endTime)}</td></tr>`).join('')}</tbody></table>${[...check.errors,...check.warnings].map(e=>`<p class="${check.errors.includes(e)?'dp-error-text':'dp-warning-text'}">${esc(t(e.message))}</p>`).join('')}`;}catch(e){$('[data-batch-preview]',form).textContent=e.message;}};form.oninput=update;update();d.action('Annuleren',()=>d.close());d.action('Verplaatsen',async()=>{if(!form.reportValidity())return;await saveItems(proposed(),{reason:'dayplanning_batch_moved'});d.close();},{primary:true,testid:'dp-save'});return d;
  }

  function openSplit(source, destination = {}) {
    if (!source || source.locked || !canEdit(source.departmentId)) return;
    const id = uid('work'), existed = !!getAssignment(source.id);
    const half = Math.round(source.hours * 50) / 100;
    const initialHours = half > 0 && half < source.hours ? half : source.hours / 2;
    const person = destination.employeeId && M().resources(state()).find(resource => resource.id === destination.employeeId);
    const startTime = destination.startTime || '08:00';
    const duration = (M().timeMinutes(source.endTime) - M().timeMinutes(source.startTime)) || 60;
    const endTime = M().timeString(Math.min(1439, M().timeMinutes(startTime) + duration));
    const explanation = person ? t('Nieuw deel voor {0}. De bestaande inzet blijft op het oorspronkelijke deel.', [person.name]) : t('Het nieuwe deel komt in de werkvoorraad. De bestaande inzet blijft op het oorspronkelijke deel.');
    const d = dialog('Werkpakket splitsen', `<form><p><strong>${esc(source.title)}</strong></p><p>${esc(explanation)}</p><div class="dp-form-grid">
      ${field('Mensuren nieuw deel', hourInput('partHours', initialHours, 'required'))}
      ${field('Datum', input('date', destination.date || source.date, 'date', 'required'))}
      ${person ? field('Van', input('startTime', startTime, 'time', 'required')) + field('Tot', input('endTime', endTime, 'time', 'required')) : ''}
      </div><p data-split-summary aria-live="polite"></p></form>`, {testid:'dp-split-dialog', wide:false});
    const form = $('form', d.el);
    form.onsubmit = event => event.preventDefault();
    const update = () => {
      const hours = decimal(form.elements.partHours.value);
      $('[data-split-summary]', form).textContent = Number.isFinite(hours) && hours > 0 && hours < source.hours ?
        t('Oorspronkelijk deel: {0} mensuren. Nieuw deel: {1} mensuren.', [fmt(source.hours - hours), fmt(hours)]) : '';
    };
    form.oninput = update;
    update();
    d.action('Annuleren', () => d.close());
    if (person) {
      const currentTime = new Date(source.date + 'T12:00:00Z').toLocaleDateString(L.locale()) + ' ' + source.startTime + '–' + source.endTime;
      const add = d.action('Aan bestaande inzet toevoegen', async () => {
        const current = getAssignment(source.id) || getAssignment('dp_' + source.id);
        if (!current) throw new Error(t('De bronregel bestaat niet meer. Vernieuw de planning.'));
        if (!current.employeeIds.includes(person.id)) {
          await saveItems([{ ...current, employeeIds: [...current.employeeIds, person.id] }], {reason:'dayplanning_resource_assigned'});
        }
        d.close();
      });
      add.textContent = t('Toevoegen aan bestaande inzet · {0}', [currentTime]);
    }
    d.action('Splitsen', async () => {
      if (!form.reportValidity()) return;
      if (getAssignment(id)) { await persist('dayplanning_work_split'); d.close(); return; }
      const current = getAssignment(source.id) || getAssignment('dp_' + source.id);
      if (existed && !current) throw new Error(t('De bronregel bestaat niet meer. Vernieuw de planning.'));
      if (!existed && !current && M().list(state()).some(row => row.projectId === source.projectId && row.ganttTaskId === source.ganttTaskId)) throw new Error(t('De uren zijn intussen gewijzigd. Open het werkpakket opnieuw.'));
      if (current && current.hours !== source.hours) throw new Error(t('De uren zijn intussen gewijzigd. Open het werkpakket opnieuw.'));
      const items = M().splitWork(state(), current || source, { id, hours: decimal(form.elements.partHours.value),
        date: form.elements.date.value, startTime: form.elements.startTime?.value, endTime: form.elements.endTime?.value,
        employeeIds: person ? [person.id] : [] });
      await saveItems(items, {reason:'dayplanning_work_split'});
      d.close();
      toast(t('Werkpakket opgesplitst.'));
    }, {primary:true, testid:'dp-save'});
    return d;
  }
  function openDayWindow(){
    const view=B().getState();
    const hours=Array.from({length:25},(_,hour)=>[hour,M().timeString(60*hour)]);
    const d=dialog('Daggrenzen en tijdstap',`<form><div class="dp-form-grid">
      ${field('Begin van de dag',select('dayStart',hours.slice(0,-1),view.dayStart))}
      ${field('Einde van de dag',select('dayEnd',hours.slice(1),view.dayEnd))}
      ${field('Tijdstap in minuten',select('timeStep',[5,10,15,30,60],view.timeStep))}
      </div><p>${esc(t('Deze persoonlijke weergave wijzigt geen roosters. Boekingen buiten de daggrenzen blijven zichtbaar.'))}</p></form>`,{testid:'dp-day-window',wide:false});
    const form=$('form',d.el);form.onsubmit=e=>e.preventDefault();
    d.action('Annuleren',()=>d.close());
    d.action('Opslaan',()=>{
      const values=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,Number(value)]));
      if(values.dayStart>=values.dayEnd)throw Error(t('Kies een einde na het begin van de dag.'));
      d.close();B().setState(values);
    },{primary:true,testid:'dp-save'});
    return d;
  }
  function openRemaining(id){
    const item=getAssignment(id);if(!item||!canManage())return;
    let nextDate=M().addDays(item.date,1);for(let n=0;n<14&&M().globalNonWorking(state(),nextDate);n++)nextDate=M().addDays(nextDate,1);
    const planned=M().effortKnown(state(),item)?M().assignedHours(state(),item):null;
    const d=dialog('Restwerk opnieuw plannen',`<form><p><strong>${esc(item.title)}</strong></p>
      <p data-remaining-original>${esc(t('Oorspronkelijke werkbehoefte'))} · ${fmt(item.hours)} / ${esc(t('Ingeplande mensuren'))} · ${fmt(planned)} / ${esc(t('Gewerkte mensuren'))} · ${fmt(item.actualHours)}</p>
      <p>${esc(t('Alleen de opgegeven resterende uitvoering gaat naar het nieuwe werkpakket. Gewerkte uren blijven bij het origineel.'))}</p>
      <div class="dp-form-grid">${field('Resterende mensuren',input('remainingHours',item.remainingHours,'number','readonly'))}
      ${field('Datum',input('date',nextDate,'date','required'))}${field('Van',input('startTime',item.startTime||'08:00','time','required step="60"'))}
      ${field('Tot',input('endTime',displayEnd(item.endTime)||'09:00','time','required step="60"'))}</div>
      <p class="dp-muted">${esc(t('Mensen en tijdgebonden middelen gaan mee. Verbruiksmiddelen controleer je opnieuw in het nieuwe werkpakket.'))}</p>
      <div data-remaining-preview aria-live="polite"></div></form>`,{testid:'dp-remaining-dialog'}),form=$('form',d.el);form.onsubmit=e=>e.preventDefault();
    const proposal=()=>{
      if(JSON.stringify(getAssignment(id))!==JSON.stringify(item))throw Error(t('Het werkpakket is intussen gewijzigd. Probeer opnieuw.'));
      const startTime=form.elements.startTime.value;
      return M().splitRemaining(state(),item,{date:form.elements.date.value,startTime,endTime:dayEnd(startTime,form.elements.endTime.value)});
    };
    const preview=()=>{
      const box=$('[data-remaining-preview]',form);
      try{
        const result=proposal(),check=M().validate(state(),[result.completed,result.newItem],{replacingIds:[item.id]});
        const warning=result.overrunHours>0?`<p class="dp-warning-text" data-remaining-overrun>${esc(t('Boven de oorspronkelijke werkbehoefte'))} · +${fmt(result.overrunHours)} ${esc(t('mensuren'))}</p>`:'';
        // The same shortage may concern both bookings. Name each one even on the same day.
        const issueRow=(issue,severity)=>{
          const original=issue.itemId===result.completed.id;
          const part=original?result.completed:issue.itemId===result.newItem.id?result.newItem:null;
          const label=original?t('Oorspronkelijk werkpakket'):t('Nieuw werkpakket');
          const when=part&&M().validDate(part.date)?new Date(part.date+'T00:00:00Z').toLocaleDateString(L.locale(),{day:'numeric',month:'short',timeZone:'UTC'}):'';
          const prefix=part?`<strong>${esc(label)}${when?' · '+esc(when):''}</strong> — `:'';
          return `<p class="dp-${severity}-text" data-remaining-package="${part?(original?'original':'new'):'general'}">${prefix}${esc(t(issue.message))}</p>`;
        };
        box.innerHTML=`<p>${esc(t('Behoud op origineel + restwerk'))} · <strong>${fmt(result.completed.hours)} + ${fmt(result.newItem.hours)} = ${fmt(result.revisedHours)}</strong> ${esc(t('benodigde mensuren'))}</p>
          ${warning}${check.errors.map(e=>issueRow(e,'error')).join('')}${check.warnings.map(e=>issueRow(e,'warning')).join('')}`;
      }catch(e){box.textContent=t(e.message);}
    };
    form.oninput=preview;preview();
    d.action('Annuleren',()=>d.close());
    d.action('Restwerk overzetten',async()=>{
      if(!form.reportValidity())return;
      const result=proposal();await saveItems([result.completed,result.newItem],{reason:'dayplanning_remaining_replanned'});
      d.close();openAssignment({assignmentId:result.newItem.id});
    },{primary:true,testid:'dp-save'});return d;
  }

  function print(ids=null){
    // Only the explicit "Print selection" action passes IDs. A row selected
    // while editing must not silently narrow the main print action.
    const snapshot=clone(state()),ctx=clone(B()?.getState?.()||{}),range=clone(B()?.getRange?.()||{});
    const availableIds=ctx.freeOnly?new Set(B()?.getAvailableResourceIds?.()||[]):null;
    const visible=B()?.getFilteredAssignments?.()||[],selected=ids==null?null:new Set(ids.map(String));
    const visibleIds=new Set(visible.map(a=>a.id));
    const items=clone(selected?visible.filter(a=>selected.has(String(a.id))):(B()?.getPeriodAssignments?.()||visible));
    const resources=new Map(M().resources(snapshot).map(r=>[r.id,r]));
    const validation=M().validate(snapshot,items,{replacingIds:items.map(a=>a.id)}),issues=[...validation.errors,...validation.warnings];
    const anchor=M().validDate(ctx.date)?ctx.date:today(),currentRange={start:range.start||anchor,end:range.end||anchor};
    const monday=date=>{const week=M().isoWeekMeta(date);return M().isoWeekStart(week.year,week.week);};
    const dateLabel=date=>new Date(date+'T00:00:00Z').toLocaleDateString(L.locale(),{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
    // The vertical week shortcut from hourly detail must not inherit the
    // one-day viewport. An explicitly chosen day or custom range stays exact.
    const weekRequest=v=>v.period==='week'||(!selected&&v.period==='current'&&v.layout==='week'&&ctx.scale==='detail'&&currentRange.start===currentRange.end);
    const boardWeek=v=>v.period==='current'&&ctx.layout==='classic'&&ctx.datedPeriod==='week';
    const weekLength=range.weekend===false?5:7;
    const calendarOrder=range.weekdays?.map(day=>Number(day)-1);
    function printRange(chosen){
      if(boardWeek(chosen))return {start:currentRange.start,end:M().addDays(currentRange.start,weekLength-1)};
      if(chosen.period==='current'&&!weekRequest(chosen))return currentRange;
      const date=String(chosen.anchor||'');if(!M().validDate(date))throw new Error(t('Kies een geldige planningsdatum.'));
      if(chosen.period==='custom'){
        if(!M().validDate(chosen.end)||chosen.end<date)throw new Error(t('Kies een geldige einddatum.'));
        if((Date.parse(chosen.end)-Date.parse(date))/86400000>=1100)throw new Error(t("Kies een geldige periode van maximaal 1.100 dagen."));
        return {start:date,end:chosen.end};
      }
      if(chosen.period==='day')return{start:date,end:date};
      if(weekRequest(chosen)){const start=monday(date);return{start,end:M().addDays(start,weekLength-1)};}
      return{start:date.slice(0,7)+'-01',end:new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),0)).toISOString().slice(0,10)};
    }
    const dateRange=chosen=>{const value=printRange(chosen);return dateLabel(value.start)+' '+t('t/m')+' '+dateLabel(value.end);};
    const requirementText=r=>[r.label,r.quantity!=null?'× '+fmt(r.quantity)+(r.unit?' '+r.unit:''):'',t(r.status==='ready'?'Gereed / aanwezig':r.status==='blocked'?'Geblokkeerd':'Nog niet bevestigd'),r.expectedAt?t('Verwacht op')+': '+r.expectedAt:'',r.notes||'',r.url||''].filter(Boolean).join(' · ');
    const pendingWork=new Set(['TIME_REQUIRED','MISSING_PEOPLE','UNASSIGNED_HOURS','CREW_REQUIRED']);
    const rows=items.map(a=>{
      const unplanned=['gantt','ganttV2'].includes(a.source)&&!a.startTime&&!a.endTime;
      const pause=M().bookingBreak(a),breakText=pause?' · '+t('Pauze')+' '+M().timeString(pause.start)+'–'+M().timeString(pause.end):'';
      const project=snapshot.projects?.byId?.[a.projectId]||{},warnings=issues.filter(e=>(e.itemId===a.id||e.itemId==='dp_'+a.id)&&!(unplanned&&pendingWork.has(e.code))).map(e=>t(e.message));
      return{id:a.id,date:a.date,hours:a.hours,departmentId:a.departmentId||'',item:a,values:{
        project:[project.nr,project.name||a.projectId,a.title||t('Los werkpakket')].filter(Boolean).join('\n'),
        dateTime:a.date+'\n'+(a.startTime||'—')+'–'+(a.endTime||'—')+breakText,department:window.CWS_InteractivePlanning.departmentLabel(a.departmentId,snapshot),
        people:(a.employeeIds||[]).map(id=>resources.get(id)?.name||id).join('\n')||'—',
        teams:(a.teamSnapshots||[]).filter(team=>(a.teamIds||[]).includes(team.teamId)).map(team=>team.name).join('\n')||'—',
        resources:(a.resourceBookings||[]).map(b=>{const r=resources.get(b.resourceId);return(r?.name||b.resourceId)+' × '+fmt(b.quantity)+(r?.unit?' '+r.unit:'');}).join('\n')||'—',
        requirements:[...(a.requirements||[]).map(requirementText),...(a.resourceRequirements||[]).map(need=>t('Benodigd')+': '+(need.resourceId?resources.get(need.resourceId)?.name||t('Middel'):typeLabel({type:need.type}))+' × '+fmt(need.quantity)+(need.unit?' '+need.unit:'')+(need.startTime?' · '+need.startTime+'–'+need.endTime:''))].join('\n')||'—',
        hours:fmt(a.hours)+(a.actualHours!=null?'\n'+t('Gewerkte mensuren')+': '+fmt(a.actualHours):'')+(a.remainingHours!=null?'\n'+t('Resterende mensuren')+': '+fmt(a.remainingHours):''),
        release:t(unplanned?'In te plannen':a.releaseStatus==='released'?'Vrijgegeven':'Concept'),warnings:warnings.join('\n')||'—',notes:[a.location,a.notes].filter(Boolean).join('\n')||'—'
      }};
    });
    const customColumns=(snapshot.projects?.planboardFields||[]).filter(field=>!field.archived&&ctx.columns?.includes('work:'+field.id)).map(field=>({key:'work:'+field.id,label:field.label}));
    for(const row of rows)for(const column of customColumns)row.values[column.key]=window.CWSPlanboardWork?.columnValue(row.item,column.key,snapshot)||'';
    const reportColumns=[['project','Project / werk'],['dateTime','Datum / tijd'],['department','Afdeling'],['people','Mensen'],['resources','Middelen'],['requirements','Benodigdheden'],['hours','Mensuren'],['release','Vrijgave'],['warnings','Waarschuwingen'],['notes','Locatie / opmerking']].map(([key,label])=>({key,label:t(label)})).concat(ctx.resourceType==='team'||ctx.columns?.includes('teams')?[{key:'teams',label:t('Ploegen')}]:[],customColumns);
    // Standard reports keep their own labels and fields. Follow the visible
    // order where fields correspond, keeping combined columns together.
    const combined={activity:'project',date:'dateTime',time:'dateTime',status:'release',vehicles:'resources',supplies:'requirements'};
    const order=['table','classic'].includes(ctx.layout)?[...new Set((ctx.columns||[]).map(key=>combined[key]||key))]:[];
    const ordered=order.map(key=>reportColumns.find(column=>column.key===key)).filter(Boolean);
    let next=0;
    const columns=reportColumns.map(column=>order.includes(column.key)?ordered[next++]:column);
    const extend=chosen=>!selected&&(weekRequest(chosen)||chosen.period==='custom'||(chosen.period!=='current'&&chosen.extend===true));
    const selectionNote=t('Alleen de geselecteerde boekingen worden afgedrukt.');
    const scopeNote=chosen=>selected?selectionNote:
      chosen.period==='current'||extend(chosen)?t('Alle boekingen binnen de gekozen periode en de huidige filters.'):
      t('De afdruk blijft beperkt tot het werk dat bij openen zichtbaar of geselecteerd was.');
    const privateWeek=!selected&&ctx.layout==='classic'?B()?.classicPrintSnapshot?.():null;
    const canPrintWeek=v=>!!privateWeek&&v.layout==='week'&&!v.projectGroup&&!v.department&&
      (v.period==='current'||(v.period==='week'&&M().validDate(v.anchor)&&monday(v.anchor)===currentRange.start));
    const includePrivate=v=>canPrintWeek(v)&&v.privateWeek===true;
    function personalPrint(filtered){
      const ids=new Set(filtered.map(row=>String(row.id)));
      const headings=privateWeek.headers.map(label=>'<th scope="col">'+esc(label)+'</th>').join('');
      return privateWeek.days.map(({date,rows})=>{
        const day=new Date(date+'T00:00:00Z').toLocaleDateString(L.locale(),{weekday:'long',timeZone:'UTC'});
        const title=day+' '+dateLabel(date)+' · W'+M().isoWeekMeta(date).week+' · '+t('Persoonlijke afdruk');
        const body=rows.filter(row=>!row.id||ids.has(row.id)).map(row=>{
          const attr=row.id?'data-print-row="'+esc(row.id)+'"':'data-personal-line';
          return '<tr '+attr+'>'+row.cells.map(value=>'<td>'+esc(value||'\u00a0')+'</td>').join('')+'</tr>';
        }).join('');
        return '<table class="cp-week-print"><thead><tr><th colspan="'+privateWeek.headers.length+'" class="cp-week-day">'+esc(title)+'</th></tr><tr>'+headings+'</tr></thead><tbody>'+body+'</tbody></table>';
      }).join('');
    }
    function renderBoard(filtered,chosen){
      if(includePrivate(chosen))return personalPrint(filtered);
      const range=printRange(chosen);
      const fields=columns.filter(column=>chosen['show_'+column.key]!==false);
      const paper=window.CWS_PrintWorkflow?.paperSizes?.[chosen.paper]||[297,420];
      const widthMm=paper[chosen.orientation==='portrait'?0:1]-24;
      const tight=widthMm*100/Number(chosen.reportScale)<240;
      const details=(row,compact,selection=fields)=>selection.flatMap(({key,label})=>{
        const value=row.values[key];
        if(!value||value==='—')return [];
        if(key==='project')return compact?['<strong>'+esc(value.replaceAll('\n',' · '))+'</strong>']:[];
        if(key==='dateTime')return compact?['<span>'+esc(dateLabel(row.date)+' · '+value.split('\n').at(-1))+'</span>']:[];
        return ['<span><b>'+esc(label)+':</b> '+esc(value.replaceAll('\n',' · '))+'</span>'];
      }).join(' ');
      const card=row=>'<div class="cp-calendar-task" data-print-row="'+esc(row.id)+'">'+details(row,true)+'</div>';
      const byDay=new Map();
      for(const row of filtered){
        if(!byDay.has(row.date))byDay.set(row.date,[]);
        byDay.get(row.date).push(row);
      }
      const weekWidth=weekRequest(chosen)||boardWeek(chosen)?weekLength:7;
      const dates=[...byDay.keys()].sort();
      const dayTasks=date=>(byDay.get(date)||[]).map(card).join('');
      const weekday=date=>new Date(date+'T00:00:00Z').toLocaleDateString(L.locale(),{weekday:'short',timeZone:'UTC'});
      const caption=`<caption>${esc(dateRange(chosen))}</caption>`;
      // The period defines the axis, while byDay determines the disclosed
      // bookings. No extra tasks are fetched to fill a quiet day or week.
      function periodDays(){
        const days=[];
        const length=1+(Date.parse(range.end)-Date.parse(range.start))/86400000;
        for(let i=0;i<length;i++){
          const date=M().addDays(range.start,i);
          const index=new Date(date+'T00:00:00Z').getUTCDay();
          if(chosen.period==='current'&&weekLength===5&&(index===0||index===6)&&!byDay.has(date))continue;
          days.push(date);
        }
        return days;
      }
      if(['week','list'].includes(chosen.layout)){
        const wholeWeek=!selected&&(weekRequest(chosen)||boardWeek(chosen));
        const wholeMonth=!selected&&(chosen.period==='month'&&extend(chosen)||chosen.period==='current'&&ctx.datedPeriod==='month');
        if(!filtered.length&&!((wholeWeek||wholeMonth)&&chosen.layout==='week'))return '';
        // Avoid ten single-word columns on a narrow sheet. Keep each chosen
        // field and its label, grouping the secondary fields within the row.
        const compact=fields.length>5&&tight;
        if(!compact&&chosen.layout==='list')return '';
        const groups=compact?[
          ['project'],['dateTime'],['department','people','hours','release'],
          ['resources','requirements','warnings','notes']
        ].map(keys=>fields.filter(field=>keys.includes(field.key))).filter(list=>list.length).sort((a,b)=>fields.indexOf(a[0])-fields.indexOf(b[0])):fields.map(field=>[field]);
        const head=groups.map(list=>{
          const team=['department','people','hours','release'].includes(list[0].key);
          const label=list.length===1?list[0].label:team?t(chosen.show_hours===false?'Bezetting en status':'Bezetting en uren'):t('Details');
          return '<th scope="col">'+esc(label)+'</th>';
        }).join('');
        function table(items,day){
          const body=items.map(row=>{
            const cells=groups.map(list=>'<td>'+(list.length===1?esc(row.values[list[0].key]||'—'):details(row,false,list)||'—')+'</td>').join('');
            return '<tr data-print-row="'+esc(row.id)+'">'+cells+'</tr>';
          }).join('');
          const title=day?'<tr><th colspan="'+groups.length+'" class="cp-week-day">'+esc(day)+'</th></tr>':'';
          return '<table class="cp-week-print'+(compact?' cp-tight':'')+'"><thead>'+title+'<tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table>';
        }
        if(chosen.layout==='list')return table(filtered,'');
        const days=wholeWeek||wholeMonth?periodDays():dates;
        return days.map(date=>table(byDay.get(date)||[],[weekday(date),dateLabel(date),'· W'+M().isoWeekMeta(date).week].join(' '))).join('');
      }
      if(chosen.layout==='timeline'){
        if(ctx.timeAxis==='left'){
          const groups=new Map(),kind=ctx.resourceType==='team'?'teams':ctx.resourceType==='employee'?'people':ctx.lens==='people'?'people':ctx.lens==='resources'?'resources':'work';
          for(const row of filtered){
            const linked=kind==='teams'?row.item.teamIds||[]:kind==='people'?row.item.employeeIds||[]:kind==='resources'?(row.item.resourceBookings||[]).map(booking=>booking.resourceId):[row.item.projectId||''];
            const ids=kind==='teams'?linked.filter(id=>!ctx.resourceId||id===ctx.resourceId):kind==='work'?linked:window.CWSPlanboardAxes.printResourceIds(linked,kind,ctx,resources,availableIds);
            for(const id of new Set(ids.length?ids:linked.length||ctx.freeOnly?[]:[''])){
              const label=kind==='teams'?(row.item.teamSnapshots||[]).find(team=>team.teamId===id)?.name||id:kind==='work'?projectLabelFromRow(row):resources.get(id)?.name||id||t(kind==='people'?'Nog geen medewerker':'Zonder middel');
              if(!groups.has(id))groups.set(id,{label,rows:new Map()});
              const days=groups.get(id).rows;if(!days.has(row.date))days.set(row.date,[]);days.get(row.date).push(row);
            }
          }
          if(!groups.size)groups.set('',{label:t(kind==='work'?'Project / werk':kind==='people'?'Medewerker':'Middel'),rows:new Map()});
          const days=periodDays();
          const entries=[...groups.values()],width=tight?2:4,tables=[];
          for(let offset=0;offset<entries.length;offset+=width){
            const batch=entries.slice(offset,offset+width);
            const showHeading=chosen['show_'+(kind==='work'?'project':kind)]!==false;
            const heading='<th scope="col" style="width:17%">'+esc(t('Datum / tijd'))+'</th>'+batch.map(group=>'<th scope="col">'+esc(showHeading?group.label:t(kind==='work'?'Project / werk':kind==='people'?'Medewerker':'Middel'))+'</th>').join('');
            const body=days.map(date=>'<tr data-print-date="'+esc(date)+'"'+(M().globalNonWorking(snapshot,date)?' class="nonwork"':'')+'><th scope="row">'+esc(weekday(date)+' '+dateLabel(date))+'<br>W'+M().isoWeekMeta(date).week+'</th>'+batch.map(group=>'<td>'+(group.rows.get(date)||[]).map(card).join('')+'</td>').join('')+'</tr>').join('');
            tables.push('<table class="cp-calendar-print cp-time-left-print">'+caption+'<thead><tr>'+heading+'</tr></thead><tbody>'+body+'</tbody></table>');
          }
          return tables.join('');
        }
        const weeks=new Map();
        for(const date of periodDays()){
          const start=monday(date);
          if(!weeks.has(start))weeks.set(start,[]);
          weeks.get(start).push(date);
        }
        const includeWork=chosen.show_project!==false,includeTime=chosen.show_dateTime!==false;
        return [...weeks].map(([start,days])=>{
          const tasks=days.flatMap(date=>byDay.get(date)||[]);
          const weekLabel='W'+M().isoWeekMeta(start).week;
          const heading='<th scope="col">'+esc(t('Details'))+'</th>';
          const axisDate=date=>tight?new Date(date+'T00:00:00Z').toLocaleDateString(L.locale(),{day:'2-digit',month:'2-digit',timeZone:'UTC'}):dateLabel(date);
          const datesHead=days.map(date=>'<th scope="col" data-print-date="'+esc(date)+'">'+esc(weekday(date))+'<br>'+esc(axisDate(date))+'</th>').join('');
          // Use one compact strip for an empty week, not a mostly blank page.
          if(!tasks.length)return '<table class="cp-quiet-week"><tbody><tr><th scope="row">'+weekLabel+'</th>'+datesHead+'</tr></tbody></table>';
          const printBar=(row,date)=>{
            if(row.date!==date)return '<td'+(M().globalNonWorking(snapshot,date)?' class="nonwork"':'')+'></td>';
            const from=M().timeMinutes(row.item.startTime),to=M().timeMinutes(row.item.endTime);
            const timed=includeTime&&from!==null&&to!==null&&to>from;
            // Each column covers one calendar day. Untimed and overnight work keeps its text interval.
            const bar=timed?'<i style="margin-left:'+100*from/1440+'%;width:'+100*(to-from)/1440+'%"></i>':'<i class="cp-day-mark"></i>';
            return '<td class="cp-axis"><div>'+bar+'</div></td>';
          };
          const body=tasks.map(row=>{
            const main=includeWork?'<strong>'+esc(row.values.project.replaceAll('\n',' · '))+'</strong>':'';
            const time=includeTime?'<time datetime="'+esc(row.date)+'">'+esc(dateLabel(row.date))+'</time><span>'+esc(row.values.dateTime.split('\n').at(-1))+'</span>':'';
            return '<tr class="cp-calendar-task" data-print-row="'+esc(row.id)+'">'+
              (includeWork||includeTime?'<td>'+main+time+'</td>':'')+
              '<td class="cp-task-fields">'+details(row,false)+'</td>'+days.map(date=>printBar(row,date)).join('')+'</tr>';
          }).join('');
          const lead=includeWork||includeTime?'<th scope="col" style="width:16%">'+esc(t(includeWork?'Project / werk':'Datum / tijd'))+'</th>':'';
          return '<table class="cp-calendar-print cp-time-print"><caption>'+esc(dateRange(chosen))+' · '+weekLabel+'</caption><thead><tr>'+lead+heading.replace('<th ','<th style="width:32%" ')+datesHead+'</tr></thead><tbody>'+body+'</tbody></table>';
        }).join('')||'<table>'+caption+'</table>';
      }
      const first=!extend(chosen)&&chosen.period==='custom' && range.start<currentRange.start?currentRange.start:range.start;
      const last=!extend(chosen)&&chosen.period==='custom' && range.end>currentRange.end?currentRange.end:range.end;
      // Reorder whole day columns, including their dates and work, in exactly
      // the same order as the calendar board. A one-day print stays a single cell.
      const names=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'];
      const offsets=calendarOrder||Array.from({length:weekWidth},(_,i)=>i);
      const headings=first===last?['Dag']:offsets.map(index=>names[index]);
      const width=headings.length,days=[];
      if(first===last)days.push(first);
      else if(first<last){
        for(let start=monday(first);start<=last;start=M().addDays(start,7)){
          const week=offsets.map(index=>M().addDays(start,index));
          if(week.some(date=>date>=first&&date<=last))days.push(...week);
        }
      }
      // Derive the number from the cell date, including reordered weekdays
      // and the ISO week that spans the December/January boundary.
      const cells=days.map(date=>`<td class="cp-day${M().globalNonWorking(snapshot,date)?' nonwork':''}"><strong>${esc(dateLabel(date))} <small>W${M().isoWeekMeta(date).week}</small></strong>${dayTasks(date)}</td>`);
      return `<table class="cp-calendar-print">${caption}<thead><tr>${headings.map(label=>`<th>${esc(t(label))}</th>`).join('')}</tr></thead><tbody>${Array.from({length:cells.length/width},(_,index)=>'<tr>'+cells.slice(index*width,(index+1)*width).join('')+'</tr>').join('')}</tbody></table>`;
    }
    function projectLabelFromRow(row){
      const project=snapshot.projects?.byId?.[row.item.projectId];
      return [project?.nr,project?.name||row.item.projectId].filter(Boolean).join(' · ');
    }
    const projects=Array.from(new Map(rows.filter(r=>r.item.projectId).map(r=>[r.item.projectId,projectLabelFromRow(r)])),([value,label])=>({value,label}));
    const boardLayout={board:'timeline',classic:'week',table:'list',calendar:'calendar'}[ctx.layout]||'list';
    return window.UI.printTable({
      key:'dayplanning',title:t('Dagplanning'),subtitle:t('Werk, mensen en middelen'),paper:'A3 landscape',columns,rows,
      reportTitle:v=>t(v.layout==='week'?'Weekplanning':v.layout==='calendar'?'Kalender':v.layout==='timeline'?'Tijdlijn':'Dagplanning'),
      departments:C().departments?.list?.(snapshot)||[],defaults:{period:'current',extend:false,anchor,end:currentRange.end,layout:boardLayout,reportScale:'100',projectGroup:'',legend:true,...Object.fromEntries(columns.map(c=>['show_'+c.key,true]))},
      fields:[{key:'period',label:t('Periode'),options:[{value:'current',label:t('Huidige bordperiode')},{value:'day',label:t('Dag')},{value:'week',label:t('Week')},{value:'month',label:t('Maand')},{value:'custom',label:t('Vrije periode')}]},{key:'anchor',type:'date',label:t('Planningsdatum'),visibleWhen:v=>v.period!=='current'||weekRequest(v)},{key:'end',type:'date',label:t('Einddatum'),visibleWhen:v=>v.period==='custom'},{key:'layout',label:t('Weergave'),help:selected?selectionNote:t('Week en vrije periode omvatten ook dagen buiten het bord. De huidige filters blijven gelden.'),options:[{value:'list',label:t('Volledige taaklijst')},{value:'calendar',label:t('Kalender per dag')},{value:'week',label:t('Verticale weekplanning')},{value:'timeline',label:t(ctx.timeAxis==='left'?'Tijd links':'Horizontale tijdlijn')}]},
        ...(!selected?[{key:'extend',type:'checkbox',label:t('Ook boekingen buiten de bordperiode'),visibleWhen:v=>['day','month'].includes(v.period)}]:[]),
        {key:'reportScale',label:t('Schaal'),options:['80','100','120'].map(value=>({value,label:value+'%'}))},
        ...(projects.length?[{key:'projectGroup',label:t('Project'),options:[{value:'',label:t('Alle projecten')},...projects]}]:[]),
        {key:'legend',type:'checkbox',label:t('Legenda'),visibleWhen:v=>['timeline','calendar'].includes(v.layout)},
        ...(privateWeek?[{key:'privateWeek',type:'checkbox',persist:false,label:t('Mijn montagekoppen en vrije regels afdrukken'),help:t('Alle zichtbare bordkolommen en persoonlijke tekst staan op deze afdruk. Vrije regels tellen niet mee voor de uren.'),visibleWhen:canPrintWeek}]:[]),
        ...columns.map(c=>({key:'show_'+c.key,type:'checkbox',label:c.label,visibleWhen:v=>!includePrivate(v)}))],
      selectColumns:(column,chosen)=>chosen['show_'+column.key]!==false,
      validate:chosen=>{printRange(chosen);if(!includePrivate(chosen)&&!columns.some(c=>chosen['show_'+c.key]!==false))throw new Error(t('Selecteer minstens één kolom.'));},
      filterRow:(row,chosen)=>{const value=printRange(chosen);return (visibleIds.has(row.id)||extend(chosen))&&(!chosen.projectGroup||String(row.item.projectId)===chosen.projectGroup)&&row.date>=value.start&&row.date<=value.end;},
      summary:(filtered,chosen)=>{const value=printRange(chosen),metrics=M().metrics(snapshot,filtered.map(row=>row.item),'',{departmentId:ctx.departmentId,start:value.start,end:value.end});const values=[dateRange(chosen),filtered.length+' '+t('planningregels')];
        if(range.availabilityFilter)values.push(range.availabilityFilter);
        if(!includePrivate(chosen)&&chosen.show_hours!==false)values.push(fmt(metrics.requiredHours)+' '+t('uur')+' ('+t('benodigde mensuren')+')',fmt(metrics.assignedHours)+' '+t('ingeplande mensuren'),fmt(metrics.machineHours)+' '+t('machineuren'));
        if(chosen.legend&&['timeline','calendar'].includes(chosen.layout)){
          values.push(t(chosen.layout==='timeline'&&ctx.timeAxis!=='left'&&chosen.show_dateTime!==false?'Blauwe balk = tijdvak binnen 24 uur · stippellijn = plandag':'Blauwe lijn = werkpakket'),t('Grijs = niet-werkdag'));
        }
        return values.join(' · ');},
      description:chosen=>dateRange(chosen)+' · '+scopeNote(chosen),renderRows:renderBoard,
      extraCss:'[data-personal-line] td{font-style:italic;min-height:1.2em;border-bottom:1px dashed #7790a3}.cp-tight td span{display:block}.cp-tight td span+span{margin-top:2px}.cp-week-print{margin-bottom:14px;table-layout:fixed}.cp-week-print thead{display:table-header-group}.cp-week-print th,.cp-week-print td{vertical-align:top;overflow-wrap:anywhere;text-align:left}.cp-week-print th{color:#174e83;background:white}.cp-week-print .cp-week-day{font-size:1.15em;border-left:4px solid #176be8}.cp-week-print tr{break-inside:avoid}.cp-calendar-print+.cp-calendar-print{break-before:page}.cp-quiet-week{table-layout:fixed;margin:8px 0;break-inside:avoid}.cp-quiet-week th{text-align:center;background:#f0f5fa;color:#345772;padding:4px 2px;overflow-wrap:anywhere}.cp-day>strong small{color:#174e83;white-space:nowrap}.cp-calendar-print th,.cp-calendar-print td{overflow-wrap:anywhere}td{white-space:pre-line}.cp-calendar-print{table-layout:fixed}.cp-calendar-print caption{text-align:left;font-size:16px;font-weight:bold;padding:0 0 8px}.cp-calendar-print th{text-align:center}.cp-calendar-print td{vertical-align:top}.cp-calendar-print tr{break-inside:auto}.cp-calendar-task{padding:3px 5px;margin:3px 0;background:#fff;border-left:3px solid #176be8;break-inside:avoid}.cp-calendar-task strong,.cp-calendar-task span{display:block;white-space:pre-line}.cp-calendar-print .nonwork{background:#e2e8f0}.cp-time-print tr.cp-calendar-task{break-inside:avoid}.cp-time-print .cp-task-fields span{display:inline;white-space:normal}.cp-time-print .cp-task-fields span+span:before{content:" · ";color:#405f80}.cp-time-print .cp-axis{padding:0;vertical-align:middle}.cp-axis div{border-top:1px solid #d6e4ef}.cp-axis i{display:block;background:#176be8;min-width:2px;height:9px;margin-top:-5px}.cp-axis .cp-day-mark{background:white;border:2px dashed #176be8;margin-inline:8%}.cp-time-print td{vertical-align:middle;padding:6px}.cp-time-print th{color:#174e83;padding-inline:3px}.cp-calendar-print .cp-day{padding:4px}.cp-calendar-task span{line-height:1.26}'
    });
  }

  async function request(url,body){const response=await fetch(url,{method:body?'POST':'GET',credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{Accept:'application/json'},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||t('De aanvraag is niet gelukt.'));return data;}
  function openShare(ids=[]){
    const items=[...new Set(typeof ids==='string'?[ids]:ids)].map(getAssignment).filter(Boolean);if(!items.length)return toast(t('Selecteer eerst één of meer opgeslagen werkpakketten.'));
    if(!canShare(items))return toast(t('Je hebt geen rechten om deze werkpakketten te delen.'));
    const employees=new Map(M().resources(state()).map(r=>[r.id,r])),recipients=[...new Map(items.flatMap(a=>a.employeeIds||[]).map(id=>employees.get(id)).filter(r=>r?.email).map(r=>[r.email.toLowerCase(),r])).values()];
    const d=dialog(({en:'Invite',de:'Einladen'}[L.get?.()]||'Uitnodigen'),`<form class="dp-share-form"><p>${esc(t('De ontvanger ziet alleen het gedeelde werkpakket en meldt zich aan met het opgegeven e-mailadres.'))}</p><div class="dp-share-work">${items.map(a=>`<div><strong>${esc(a.title)}</strong><span>${esc(projectLabel(a.projectId)+' · '+a.date+' '+a.startTime+'–'+a.endTime)}</span></div>`).join('')}</div><div class="dp-form-grid">${field(({en:'Name or email',de:'Name oder E-Mail'}[L.get?.()]||'Naam of e-mailadres'),input('email','','text','autocomplete="off" list="dp-recipient-emails"'))}${field('Geldig tot',input('expiresAt',M().addDays(today(),7),'date','required'))}</div><datalist id="dp-recipient-emails">${recipients.map(r=>`<option value="${esc(r.email)}">${esc(r.name||r.email)}</option>`).join('')}</datalist><button type="button" class="dp-button" data-add>${esc(({en:'Add',de:'Hinzufügen'}[L.get?.()]||'Toevoegen'))}</button><div data-picked aria-live="polite"></div><div class="dp-share-output" data-share-output aria-live="polite"></div><details data-history><summary>${esc(t('Uitnodigingen en reacties'))}</summary><div data-share-status>${esc(t('Laden…'))}</div></details></form>`,{wide:false,testid:'dp-share-dialog'});const form=$('form',d.el);form.onsubmit=e=>e.preventDefault();
    const words=(nl,en,de)=>({en,de}[L.get?.()]||nl);
    d.el.style.width='min(650px,calc(100vw - 20px))';
    const chosen=new Map(),email=form.elements.email,expiry=form.elements.expiresAt;
    const contractor=document.createElement('button');
    contractor.type='button';contractor.className='dp-button';contractor.dataset.r15Contractor='';
    contractor.textContent=words('Onderaannemer toevoegen met bevestiging','Add subcontractor with confirmation','Nachunternehmen mit Bestätigung hinzufügen');
    contractor.onclick=()=>{
      if(!email.value.trim()){email.focus();d.error(t('E-mailadres ontvanger'));return;}
      add(true);
    };
    $('[data-add]',form).after(contractor);

    function draw(){
      const box=$('[data-picked]',form);
      box.innerHTML=[...chosen].map(([address,p])=>`<div class="dp-form-grid">
        ${field(address,input('displayName',p.name,'text','maxlength="100"'))}
        ${field('Bevestiging vragen',select('requireConfirmation',[['false',t('Alleen delen')],['true',t('Ja, reactie vereist')]],String(p.confirm)))}
        <button type="button" class="dp-button" aria-label="${esc(t('Verwijderen')+' '+address)}">×</button></div>`).join('');
      [...chosen].forEach(([address,p],i)=>{
        const row=box.children[i];
        $('input',row).oninput=e=>p.name=e.target.value;
        $('select',row).onchange=e=>p.confirm=e.target.value==='true';
        $('button',row).onclick=()=>{chosen.delete(address);draw();};
      });
    }
    function add(confirm=false){
      const raw=email.value.trim().toLowerCase();
      const names=recipients.filter(r=>r.name?.toLowerCase()===raw);
      const addresses=names.length===1?[names[0].email.toLowerCase()]:raw.split(/[\s,;]+/).filter(Boolean);
      if(addresses.some(a=>a.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a))){
        d.error(words('Controleer het e-mailadres.','Check the email address.','E-Mail-Adresse prüfen.'));return false;
      }
      for(const address of addresses)if(!chosen.has(address))chosen.set(address,{name:recipients.find(r=>r.email.toLowerCase()===address)?.name||'',confirm:confirm===true});
      d.error('');email.value='';draw();email.focus();return true;
    }
    $('[data-add]',form).onclick=()=>add();
    form.onsubmit=e=>{e.preventDefault();add();};
    email.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add();}};
    email.onpaste=e=>{const s=e.clipboardData.getData('text');if(/[\n,;]/.test(s)){e.preventDefault();email.value=s.replace(/\s+/g,' ');add();}};
    email.focus();
    async function refresh(){try{const rows=await Promise.all(items.map(a=>request('/api/planning-share?assignmentId='+encodeURIComponent(a.id))));const shares=rows.flatMap(r=>r.shares||r.items||[]);$('[data-share-status]',form).innerHTML=shares.length?`<table class="dp-detail-table"><thead><tr>${['Ontvanger','Status','Bevestiging','Geldig tot','Actie'].map(s=>`<th>${esc(t(s))}</th>`).join('')}</tr></thead><tbody>${shares.map(s=>`<tr><td>${esc(s.displayName||s.email)}<small>${esc(s.email)}</small></td><td>${esc(t(s.stale?(s.requireConfirmation?'Opnieuw bevestigen':'Gewijzigd'):({accepted:'Bevestigd',declined:'Afgewezen',pending:'Wacht op reactie',revoked:'Ingetrokken',expired:'Verlopen',shared:'Gedeeld'})[s.status]||s.status))}<small>${esc(deliveryLabel(s.deliveryStatus))}</small>${s.comment?'<small>'+esc(s.comment)+'</small>':''}</td><td>${esc(t(s.requireConfirmation?'Ja':'Nee'))}</td><td>${esc(String(s.expiresAt||'').slice(0,10))}</td><td>${!['revoked','expired'].includes(s.status)?`<button type="button" class="dp-link" data-revoke-share="${esc(s.id)}">${esc(t('Intrekken'))}</button>`:''}</td></tr>`).join('')}</tbody></table>`:`<p class="dp-muted">${esc(t('Nog geen uitnodigingen voor deze werkpakketten.'))}</p>`;$$('[data-revoke-share]',form).forEach(n=>n.onclick=async()=>{n.disabled=true;try{await request('/api/planning-share',{action:'revoke',id:n.dataset.revokeShare});sent.clear();results.length=0;$('[data-share-output]',form).replaceChildren();await refresh();}catch(e){d.error(e.message);n.disabled=false;}});}catch(e){$('[data-share-status]',form).textContent=e.message;}}
    function prepareWhatsApp(copy,result){
      const s=result.share,raw=result.shareUrl;
      if(!s?.id||!s.email||!['pending','shared'].includes(s.status)||!raw||!canShare(items))return;
      const link=new URL(raw,location.origin);
      if(link.protocol!=='https:'||link.username||link.password||
         ![location.origin,'https://www.cws-planning.com','https://app.cws-planning.com','https://app.cws-planning.nl'].includes(link.origin))return;
      const button=document.createElement('button');
      button.type='button';button.className='dp-button';button.dataset.r15Whatsapp='';
      button.textContent=words('Delen via WhatsApp','Share via WhatsApp','Über WhatsApp teilen');
      button.onclick=()=>{
        if(!canShare(items)||!copy.isConnected||!(Date.parse(s.expiresAt)>Date.now()))return;
        const review=document.createElement('div'),hint=document.createElement('p'),proceed=document.createElement('a');
        review.style.gridColumn='1 / -1';review.style.overflowWrap='anywhere';
        hint.textContent=words('Kies in WhatsApp de juiste ontvanger en controleer de link voor verzending. Aanmelden kan alleen met ','Choose the intended contact in WhatsApp and check the link before sending. Sign in with ','Wählen Sie in WhatsApp den richtigen Kontakt und prüfen Sie den Link vor dem Senden. Anmeldung nur mit ')+s.email+' · '+t('Geldig tot')+' '+new Date(s.expiresAt).toLocaleDateString(L.locale())+'.';
        proceed.className='dp-button';proceed.textContent=words('Open WhatsApp','Open WhatsApp','WhatsApp öffnen');
        proceed.href='whatsapp://send?text='+encodeURIComponent(link.href);
        proceed.rel='noreferrer noopener';
        proceed.onclick=e=>{if(!canShare(items)||!copy.isConnected||!(Date.parse(s.expiresAt)>Date.now()))e.preventDefault();};
        const note=document.createElement('p');note.className='dp-muted';
        note.textContent=words('Geen WhatsApp-app? Kopieer de link en plak die in de juiste chat.','No WhatsApp app? Copy the link and paste it into the correct chat.','Keine WhatsApp-App? Link kopieren und in den richtigen Chat einfügen.');
        review.append(hint,proceed,note);button.replaceWith(review);proceed.focus();
      };
      copy.after(button);
    }
    const sent=new Set(),results=[];let busy=false;
    async function create(sendEmail){
      if(busy||!form.reportValidity()||!add())return;
      if(!chosen.size){d.error(t('E-mailadres ontvanger'));return;}
      const expiresAt=new Date(expiry.value+'T23:59:59').toISOString();
      busy=true;form.inert=true;
      try{
        await persist('before-planning-share');
        const rows=await Promise.all(items.map(a=>request('/api/planning-share?assignmentId='+encodeURIComponent(a.id))));
        for(const [address,p] of chosen)for(const [i,a] of items.entries()){
          const key=JSON.stringify([a.id,address]);
          const active=(rows[i].shares||rows[i].items||[]).some(s=>s.email.toLowerCase()===address&&!s.stale&&['accepted','pending','shared'].includes(s.status));
          if(active||sent.has(key)){
            $('[data-history]',form).open=true;
            d.error(words('Al gedeeld met','Already shared with','Bereits geteilt mit')+' '+address+' · '+a.title);continue;
          }
          if(!state().planningAssignments?.some(x=>x.id===a.id))throw new Error(t('Sla het werkpakket eerst op voordat je het deelt.'));
          const data=await request('/api/planning-share',{action:'create',assignmentId:a.id,email:address,displayName:p.name.trim(),expiresAt,requireConfirmation:p.confirm,sendEmail});
          sent.add(key);
          results.push({title:a.title+' · '+address,...data});
          $('[data-share-output]',form).innerHTML=results.map(r=>`<div class="dp-share-result"><strong>${esc(r.title)}</strong><p>${esc(t(r.emailSent?'Uitnodiging verstuurd.':r.deliveryStatus==='sending'?'Deel-link aangemaakt. De uitkomst van de e-mailverzending is nog onzeker. Er wordt niet automatisch opnieuw verstuurd.':sendEmail?'Deel-link aangemaakt. De e-mailverzending is niet bevestigd; gebruik de link hieronder.':'Deel-link aangemaakt.'))}</p><input readonly value="${esc(r.shareUrl||r.url||'')}" aria-label="${esc(t('Deel-link'))}"><button type="button" class="dp-button" data-copy-share="${esc(r.shareUrl||r.url||'')}">${esc(t('Link kopiëren'))}</button></div>`).join('');$$('[data-copy-share]',form).forEach(n=>n.onclick=async()=>{try{await navigator.clipboard.writeText(n.dataset.copyShare);n.textContent=t('Gekopieerd');}catch(_){n.previousElementSibling.select();}});
          $$('[data-copy-share]',form).forEach((copy,n)=>prepareWhatsApp(copy,results[n]));
        }
      }finally{busy=false;form.inert=false;await refresh();}
    }
    d.action('Sluiten',()=>d.close());d.action('Deel-link maken',()=>create(false),{testid:'dp-create-share'});d.action('Uitnodiging versturen',()=>create(true),{primary:true,testid:'dp-send-share'});refresh();return d;
  }
  window.CWS_DayPlanningDialogs={openDayWindow,canRequestStaff,openTransfer,openStaffRequests,canManageEmployees,canManageResources:canManage,openAssignment,openDetails,openTeam,openEmployee,openResource,openResourceManager,openAvailability,openColumns,canSimulateMove,openMoveScenario,copyWork,openSeries,openBatch,openSplit,openRemaining,canShare,openShare,print,saveItems};
})();
// Field work R15
