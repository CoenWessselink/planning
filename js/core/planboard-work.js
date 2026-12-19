/* Project work stock and resource sequence use the existing project/task IDs. */
(() => {
  'use strict';
  const W=window,L=W.CWSLocale||{t:s=>s},t=s=>L.t(s),M=W.CWSPlanboardWorkModel;
  const texts={
    'Groeperen op':['Group by','Gruppieren nach'],'Geen groepering':['No grouping','Keine Gruppierung'],
    'Niet toegewezen':['Not assigned','Nicht zugewiesen'],'Zonder afdeling':['No department','Ohne Abteilung'],
    'Verplaats binnen dezelfde groep.':['Move within the same group.','Innerhalb derselben Gruppe verschieben.'],
    'Geen werktekeningen ontvangen':['No working drawings received','Keine Werkzeichnungen erhalten'],
    'Werktekeningen ontvangen':['Working drawings received','Werkzeichnungen erhalten'],
    'Ter controle':['For review','Zur Prüfung'],'Gecontroleerd retour':['Reviewed and returned','Geprüft zurück'],
    'Definitief':['Final','Endgültig'],'Voor uitvoering':['For execution','Zur Ausführung'],
    'Koppel aan een resource of boeking voordat je dit veld invult.':['Link a resource or booking before entering this field.','Verknüpfen Sie zuerst eine Ressource oder Buchung.'],
    'Andere bron. Maak een nieuwe kolom om bestaande waarden te behouden.':['Different source. Create a new column to keep existing values.','Andere Quelle. Erstellen Sie eine neue Spalte, um die Werte zu behalten.'],
    'Boeking':['Booking','Buchung'],'Resource binnen dit project':['Resource in this project','Ressource in diesem Projekt'],
    'Uren per boeking':['Hours per booking','Stunden je Buchung'],'Per gekoppelde boeking':['Per linked booking','Je verknüpfter Buchung'],
    'Per resource binnen het project':['Per resource within the project','Je Ressource innerhalb des Projekts'],
    'Werkvolgorde':['Work order','Arbeitsreihenfolge'],'Zonder datum':['Undated','Ohne Datum'],
    'Rij verplaatsen':['Move row','Zeile verschieben'],'Naar boven':['Move up','Nach oben'],'Naar beneden':['Move down','Nach unten'],
    'Kolom rechts invoegen':['Insert column on the right','Spalte rechts einfügen'],'Kolom vastzetten':['Pin column','Spalte fixieren'],
    'Kolom losmaken':['Unpin column','Spalte lösen'],'Filter op kolom':['Filter column','Spalte filtern'],
    'Kolomfilter wissen':['Clear column filter','Spaltenfilter löschen'],'Sortering wissen':['Clear sort','Sortierung löschen'],
    'Bevat tekst':['Contains text','Enthält Text'],'Hier neerzetten':['Drop here','Hier ablegen'],
    'Sleep een opdracht hierheen':['Drag a task here','Auftrag hierher ziehen'],'Verantwoordelijke':['Person responsible','Verantwortlich'],
    'Positie':['Position','Position'],'Eerst':['First','Zuerst'],'Daarna':['Next','Danach'],'Vervolgens':['Then','Anschließend'],
    'Andere volgorde kiezen':['Change order','Reihenfolge ändern'],'Nieuwe positie':['New position','Neue Position'],
    'Naar Werkvoorraad':['Go to work stock','Zum Arbeitsvorrat'],'Alleen deze wachtrij verandert.':['Only this queue changes.','Nur diese Warteschlange ändert sich.'],
    'Verantwoordelijke en boekingen blijven gelijk.':['Responsibility and bookings stay unchanged.','Verantwortung und Buchungen bleiben gleich.'],
    'Rij naar boven':['Move row up','Zeile nach oben'],'Rij naar beneden':['Move row down','Zeile nach unten'],
    'Opdrachtgever':['Client','Auftraggeber'],'Nummer':['Number','Nummer'],'Werkstatus':['Work status','Arbeitsstatus'],
    'Volgorde bij resource':['Resource queue','Ressourcenreihenfolge'],'Toon alle kolommen':['Show all columns','Alle Spalten anzeigen'],
    'Wis de sortering om de volgorde te wijzigen.':['Clear sorting to reorder rows.','Löschen Sie die Sortierung, um Zeilen zu verschieben.']
  };
  L.register?.(Object.fromEntries(Object.entries(texts).map(([label,[en,de]])=>[label,{en,de}])));
  const C=()=>W.CWS||W.parent?.CWS,B=()=>W.CWS_DayPlanningBoard,D=()=>W.CWS_DayPlanningDialogs;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon=type=>W.CWSPlanboardIcons?.object(type)||'';
  const clone=v=>JSON.parse(JSON.stringify(v)),num=v=>v===null?t('Uren niet ingesteld'):Number(v).toLocaleString(L.locale?.()||'nl-NL',{maximumFractionDigits:2});
  const state=()=>C().getState(),resources=()=>W.CWS_DayPlanningModel.resources(state());
  const canEdit=()=>W.CWS_InteractivePlanning?.canEdit?.()&&(W.parent?.CWSCompany?.moduleAllowed?.('projecten')!==false)&&['admin','planner'].includes(C().getCurrentUser?.()?.role);
  const gripIcon='<svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true" fill="currentColor">'+[3,8,13].map(y=>'<circle cx="4" cy="'+y+'" r="1.25"/><circle cx="10" cy="'+y+'" r="1.25"/>').join('')+'</svg>';
  const moveIcon=forward=>'<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path transform="rotate('+(forward?180:0)+' 10 10)" d="M3 10H17 M9 4L3 10L9 16"/></svg>';
  const button=(label,action,id='')=>'<button type="button" class="dp-btn" aria-label="'+esc(t(label==='⋯'?'Acties':label==='←'?'Werkitem naar voren':label==='→'?'Werkitem naar achteren':label))+'" data-work-act="'+action+'" data-work-id="'+esc(id)+'">'+(action==='next'||action==='previous'?moveIcon(action==='next'):(W.CWSPlanboardIcons?.action(({edit:'batch',print:'print',field:'columns'})[action])||'')+esc(t(label)))+'</button>';
  const bindings=Object.freeze({'project.nr':'Projectnummer','project.name':'Projectnaam','project.client':'Opdrachtgever','project.status':'Projectstatus','work.title':'Werkitemnaam','work.hours':'Benodigde mensuren','work.assignedHours':'Toegewezen mensuren','work.remainingHours':'Nog te verdelen','work.workStatus':'Werkstatus','work.action':'Actie','booking.hours':'Uren per boeking'});
  const allFields=(st=state())=>st.projects?.planboardFields||[],fields=(st=state())=>allFields(st).filter(field=>!field.archived);
  const value=(row,field,st=state())=>M.fieldValue(st,row,field);
  const standard=[['title','Project / werkitem'],['owners','Behandelaar'],['workStatus','Werkstatus'],['action','Actie'],['hours','Benodigd'],['assignedHours','Toegewezen'],['remainingHours','Nog te verdelen'],['planningStatus','Planning']];
  const additional=[['projectNumber','Nummer'],['client','Opdrachtgever'],['order','Volgorde']];
  const widthFor=key=>({projectNumber:110,title:215,owners:135,workStatus:155,action:225,client:155,order:95})[key]||130;
  function columns(view=B().getState(),includeHidden=false,manage=false){
    // Historical saved layouts must not acquire client details on publication.
    const order=view.workColumnOrder||[],rank=new Map(order.map((key,i)=>[key,i]));
    const fresh=!order.length&&!allFields().length&&view.layout==='work-stock';
    const extra=additional.filter(([key])=>manage||fresh||rank.has(key));
    const base=standard.slice();
    base.push(...extra);
    const defs=base.map(([key,label])=>({key,label:t(label)})).concat(fields().map(field=>({key:'field:'+field.id,label:field.label,field})));
    return defs.map((column,i)=>({...column,index:i})).sort((a,b)=>(rank.get(a.key)??1e5+a.index)-(rank.get(b.key)??1e5+b.index)).filter(column=>includeHidden||!(view.workHiddenColumns||[]).includes(column.key));
  }
  function cellValue(row,column,context={}){
    if(column.field)return M.fieldValue(state(),row,column.field,context);
    if(column.key==='owners')return names(row.ownerIds);
    if(['workStatus','planningStatus'].includes(column.key))return t(row[column.key]);
    if(['hours','assignedHours','remainingHours'].includes(column.key))return num(row[column.key]);
    return row[column.key]??'';
  }
  function fieldControl(field,row,context={},name='custom-'+field.id){
    const current=M.fieldValue(state(),row,field,context);
    if(M.fieldType(field)==='select')return '<select name="'+esc(name)+'"><option value=""></option>'+(field.options||[]).map(option=>'<option value="'+esc(option)+'" '+(option===current?'selected':'')+'>'+esc(option)+'</option>').join('')+'</select>';
    return '<input name="'+esc(name)+'" type="'+(M.fieldType(field)==='date'?'date':'text')+'" '+(M.fieldType(field)==='number'?'inputmode="decimal"':'maxlength="10000"')+' value="'+esc(current)+'">';
  }
  function workForAssignment(item,st=state()){return M.list(st).find(row=>item.workItemId?row.id===item.workItemId:row.projectId===item.projectId&&(row.ganttTaskId?row.ganttTaskId===String(item.ganttTaskId||item.sourceTaskId):!item.ganttTaskId));}
  function columnValue(item,key,st=state()){const field=fields(st).find(f=>'work:'+f.id===key),row=workForAssignment(item,st);return field&&row?String(M.fieldValue(st,row,field,{bookingId:item.id})??''):'';}
  function filtered(view){
    const query=String(view.query||'').toLocaleLowerCase();
    const mine=B().getMyResourceIds?.()||[],mineBookings=new Set(W.CWS_DayPlanningModel.list(state()).filter(item=>item.employeeIds.some(id=>mine.includes(id))).map(item=>String(item.id)));
    const catalogue=columns(view,true),filter=catalogue.find(c=>c.key===view.workFilter?.key),needle=String(view.workFilter?.text||'').trim().toLowerCase();
    const result=M.orderStock(M.list(state()).filter(row=>
      (!view.myPlanning||row.ownerIds.some(id=>mine.includes(id))||row.resourceIds.some(id=>mine.includes(id))||row.bookingIds.some(id=>mineBookings.has(id)))&&
      (!view.projectId||row.projectId===view.projectId)&&(!view.departmentId||row.departmentId===view.departmentId)&&
      (!query||[row.title,row.projectName,row.projectNumber,row.client,row.action,row.workStatus,...fields().map(field=>value(row,field))].join(' ').toLocaleLowerCase().includes(query))&&
      (!view.workStatus||row.workStatus===view.workStatus)&&(!view.workOwner||row.ownerIds.includes(view.workOwner))));
    result.forEach((row,i)=>row.order=i+1);
    const visible=filter&&needle?result.filter(row=>String(M.filterValue(row,filter.key,filter.field,state())).toLowerCase().includes(needle)):result;
    const column=catalogue.find(column=>column.key===view.workSort?.key);
    if(column)visible.sort((a,b)=>{
      const read=row=>M.filterValue(row,column.key,column.field,state()),left=read(a),right=read(b);
      const comparison=typeof left==='number'&&typeof right==='number'?left-right:String(left??'').localeCompare(String(right??''),L.locale?.()||'nl-NL',{numeric:true});
      return comparison*(view.workSort.direction==='desc'?-1:1);
    });
    if(view.layout==='work-stock'&&groupChoices.some(([key])=>key&&key===view.workGroup)){
      const groups=new Map();
      for(const row of visible){
        const id=view.workGroup==='owners'?JSON.stringify(row.ownerIds.slice().sort()):row[view.workGroup];
        if(!groups.has(id))groups.set(id,[]);
        groups.get(id).push(row);
      }
      return [...groups.values()].flat();
    }
    return visible;
  }
  const groupChoices=[['','Geen groepering'],['owners','Behandelaar'],['departmentId','Afdeling'],['projectId','Project'],['workStatus','Werkstatus']];
  function grouping(view){
    if(view.layout!=='work-stock')return '';
    return '<select class="dp-select" data-work-filter="workGroup" aria-label="'+esc(t('Groeperen op'))+'">'+groupChoices.map(([key,label])=>'<option value="'+key+'" '+(view.workGroup===key?'selected':'')+'>'+esc((key?t('Groeperen op')+' · ':'')+t(label))+'</option>').join('')+'</select>';
  }
  function groupLabel(row,key){
    if(key==='projectId')return [row.projectNumber,row.projectName].filter(Boolean).join(' · ');
    if(key==='owners')return names(row.ownerIds)||t('Niet toegewezen');
    if(key==='departmentId')return state().settings?.tables?.departments?.find(dept=>dept.id===row.departmentId)?.name||row.departmentId||t('Zonder afdeling');
    return t(row.workStatus);
  }
  function names(ids){const byId=new Map(resources().map(r=>[r.id,r.name||r.id]));return ids.map(id=>byId.get(id)||id).join(', ');}
  function render(view){
    const rows=filtered(view),extra=fields(),edit=canEdit(),people=resources().filter(r=>r.type==='employee'&&r.active!==false);
    const controls='<div class="pw-tools"><h3>'+esc(t(view.layout==='work-sequence'?'Volgorde':'Werkvoorraad'))+'</h3>'+grouping(view)+'<select class="dp-select" data-work-filter="workStatus" aria-label="'+esc(t('Werkstatus'))+'"><option value="">'+esc(t('Alle werkstatussen'))+'</option>'+M.statuses.map(s=>'<option value="'+esc(s)+'" '+(view.workStatus===s?'selected':'')+'>'+esc(t(s))+'</option>').join('')+'</select><select class="dp-select" data-work-filter="workOwner" aria-label="'+esc(t('Behandelaar'))+'"><option value="">'+esc(t('Alle behandelaars'))+'</option>'+people.map(p=>'<option value="'+esc(p.id)+'" '+(view.workOwner===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select>'+(edit?button('+ Werkitem','add'):'')+button('Eigen kolom','field')+button('Afdrukken','print')+button('CSV','export')+'</div>';
    const grip=()=>edit?'<button type="button" class="pw-grip" draggable="true" data-work-grip aria-label="'+esc(t('Rij verplaatsen'))+'" title="'+esc(t('Rij verplaatsen'))+'">'+gripIcon+'</button>':'';
    const summary=extra=>'<span class="pw-muted">'+icon('project')+esc([extra.projectNumber,extra.projectName].filter(Boolean).join(' · '))+'</span>';
    let content;
    if(view.layout==='work-sequence'){
      const groupResources=resources().filter(r=>(!view.myPlanning||(B().getMyResourceIds?.()||[]).includes(r.id))&&r.active!==false&&(!view.resourceId||view.resourceId===r.id)&&(!view.resourceType||view.resourceType===r.type));
      const groups=[{id:'',name:t('Nog toewijzen')},...groupResources],queues=new Map(groups.map(r=>[r.id,[]]));
      for(const row of rows)for(const id of row.resourceIds.length?row.resourceIds:[''])queues.get(id)?.push(row);
      const slots=Math.max(4,...groups.map(g=>queues.get(g.id).length+(edit?1:0)));
      const header='<div class="pw-sequence pw-position"><div class="pw-resource">'+esc(t('Naam'))+'</div>'+Array.from({length:slots},(_,i)=>'<div>'+(i+1)+(i<3?' · '+esc(t(['Eerst','Daarna','Vervolgens'][i])):'')+'</div>').join('')+'</div>';
      content=header+groups.map(resource=>{
        const items=queues.get(resource.id).sort((a,b)=>(a.rankByResource[resource.id||'all']??1e8)-(b.rankByResource[resource.id||'all']??1e8));
        const identification='<div class="pw-resource">'+icon(resource.id?resource.type:'work')+esc(resource.name)+'</div>';
        const cards=items.map((row,index)=>{
          const extraValues=columns(view).filter(c=>c.field).map(c=>{const val=cellValue(row,c,{resourceId:resource.id});return val!==''&&val!=null?'<small>'+esc(c.label)+' · '+esc(val)+'</small>':'';}).join('');
          return '<article class="pw-card" tabindex="0" draggable="'+edit+'" data-work-row="'+esc(row.id)+'">'+
            '<div class="pw-card-head">'+grip()+'<strong>'+icon('work')+esc(row.title)+'</strong>'+button('⋯','menu',row.id)+'</div>'+summary(row)+
            '<p>'+esc(t(row.workStatus))+' · '+esc(row.start||t('Zonder datum'))+'</p><p>'+num(row.hours)+(row.hours===null?'':' '+esc(t('mensuren')))+'</p>'+
            (row.action?'<p>'+esc(row.action)+'</p>':'')+extraValues+
            '<div class="pw-card-actions">'+button('Gegevens','edit',row.id)+(edit?button('Inplannen','schedule',row.id)+button('←','previous',row.id)+button('→','next',row.id):'')+'</div></article>';
        }).join('');
        return '<section class="pw-sequence" data-work-resource="'+esc(resource.id)+'">'+identification+cards+(edit?'<div class="pw-drop-slot">'+esc(t('Sleep een opdracht hierheen'))+'</div>':'')+'</section>';
      }).join('');
    }else{
      const visible=columns(view),pinned=view.workPinned??visible[0]?.key;
      const header=column=>{
        const width=Math.max(70,Math.min(800,Number(view.workColumnWidths?.[column.key])||widthFor(column.key)))+(edit&&column===visible[0]?32:0);
        return '<th tabindex="0" draggable="true" data-work-column="'+esc(column.key)+'" class="'+(pinned===column.key?'pw-pinned':'')+'" style="min-width:'+width+'px;width:'+width+'px"><span>'+esc(column.label)+'</span><button type="button" class="dp-icon-btn" data-work-column-menu="'+esc(column.key)+'" aria-label="'+esc(t('Kolom beheren')+' · '+column.label)+'">⋯</button></th>';
      };
      const cell=(row,column)=>{
        if(column.key==='title')return '<strong>'+icon('work')+esc(row.title)+'</strong>'+summary(row);
        if(column.key==='action'&&edit)return '<input data-work-edit="action" data-work-id="'+esc(row.id)+'" aria-label="'+esc(t('Actie')+' '+row.title)+'" maxlength="10000" value="'+esc(row.action)+'">';
        if(column.key==='workStatus'&&edit)return '<select data-work-edit="workStatus" data-work-id="'+esc(row.id)+'" aria-label="'+esc(t('Werkstatus')+' '+row.title)+'">'+M.statuses.map(status=>'<option value="'+esc(status)+'" '+(status===row.workStatus?'selected':'')+'>'+esc(t(status))+'</option>').join('')+'</select>';
        return esc(cellValue(row,column));
      };
      const output=rows.map(row=>'<tr tabindex="0" data-work-row="'+esc(row.id)+'">'+visible.map(column=>{
        const inline=edit&&(column.field?.kind==='free'||column.key==='owners');
        const content=edit&&column===visible[0]?'<div class="pw-lead">'+grip()+'<div class="pw-lead-body">'+cell(row,column)+'</div></div>':cell(row,column);
        return '<td data-work-cell="'+esc(column.key)+'" class="'+(column.key==='action'?'pw-action ':'')+(column.key===pinned?'pw-pinned':'')+'"'+(inline?' tabindex="0" data-inline':'')+'>'+content+'</td>';
      }).join('')+'<td class="pw-actions">'+button('Gegevens','edit',row.id)+(edit?button('Inplannen','schedule',row.id):'')+button('⋯','menu',row.id)+'</td></tr>');
      const groups=new Map(),group=groupChoices.find(([key])=>key&&key===view.workGroup)?.[0];
      rows.forEach((row,index)=>{
        const id=group==='owners'?JSON.stringify(row.ownerIds.slice().sort()):group?row[group]:'';
        if(!groups.has(id))groups.set(id,{label:group?groupLabel(row,group):'',rows:[]});
        groups.get(id).rows.push(output[index]);
      });
      const bodies=[...groups.values()].map(({label,rows})=>'<tbody>'+(group?'<tr data-work-group><th scope="rowgroup" colspan="'+(visible.length+1)+'"><span>'+esc(label)+' · '+rows.length+'</span></th></tr>':'')+rows.join('')+'</tbody>').join('');
      content='<table class="pw-table"><thead><tr>'+visible.map(header).join('')+'<th>'+esc(t('Acties'))+'</th></tr></thead>'+bodies+'</table>';
    }
    const active=(view.workFilter?button('Kolomfilter wissen','clear-filter')+'<span>'+esc(view.workFilter.text)+'</span>':'')+(view.workSort?button('Sortering wissen','clear-sort'):'');
    return '<section class="pw-content" data-testid="planboard-work"><div class="pw-note">'+esc(t('Volgorde en werkstatus leggen geen datum of capaciteit vast. Inplannen maakt een gekoppelde datumboeking.'))+'</div>'+controls+active+'<div class="pw-scroll" data-dp-scroll>'+(!rows.length?'<p class="pw-empty">'+esc(t('Geen werkzaamheden binnen deze selectie.'))+'</p>':'<div class="pw-sheet">'+content+'</div>')+'</div><div class="pw-note" data-work-feedback role="status"></div></section>';
  }
  async function save(action,mutator){
    if(!canEdit())throw Error(t('Je hebt geen bewerkrechten.'));
    const result=C().mutate(action,{},mutator);if(result?.ok===false)throw Error(result.errors?.[0]||t('Opslaan is niet gelukt.'));
    if(!await C().persistNow(action)||C().hasPendingChanges?.())throw Error(t('De wijziging is lokaal bewaard, maar nog niet centraal bevestigd.'));
    B().refresh();
  }
  function modal(title,body,run,{personal=false}={}){
    const d=document.createElement('dialog');d.className='dp-dialog dp-dialog-wide';d.innerHTML='<header class="dp-dialog-head"><h2>'+esc(t(title))+'</h2><button type="button" data-close aria-label="'+esc(t('Sluiten'))+'">×</button></header><form class="dp-dialog-content">'+body+'<p data-error role="alert"></p></form><footer class="dp-dialog-foot">'+button('Annuleren','cancel')+'<button type="button" class="dp-button dp-primary" data-save>'+esc(t('Opslaan'))+'</button></footer>';document.body.append(d);d.showModal();const close=()=>{d.close();d.remove();};d.querySelector('[data-close]').onclick=close;d.querySelector('[data-work-act=cancel]').onclick=close;d.addEventListener('cancel',e=>{e.preventDefault();close();});d.querySelector('form').onsubmit=e=>e.preventDefault();d.querySelector('[data-save]').hidden=!personal&&!canEdit();d.querySelector('[data-save]').onclick=async()=>{const b=d.querySelector('[data-save]');if(!d.querySelector('form').reportValidity())return;b.disabled=true;try{if(await run(d)!==false)close();}catch(e){d.querySelector('[data-error]').textContent=message(e);}finally{b.disabled=false;}};return d;
  }
  function message(error){return t(({WORK_TARGET_CONFLICT:'Andere bron. Maak een nieuwe kolom om bestaande waarden te behouden.',WORK_TARGET_MISSING:'Koppel aan een resource of boeking voordat je dit veld invult.',WORK_FIELD_VALUE:'De waarde past niet bij het gekozen veldtype.',WORK_FIELD_SCOPE_CONFLICT:'Werkitems hebben verschillende waarden. Kies eerst één projectwaarde of maak een nieuwe projectkolom.',WORK_FIELD_INVALID:'Controleer de kolomnaam, het veldtype en de keuzewaarden.',WORK_CONFLICT:'De bron is gewijzigd. Open de actuele gegevens opnieuw.'})[error.message]||error.message);}
  function targetControls(field,row,controls){
    const scope=M.fieldScope(field),scoped=['booking','resource'].includes(scope);
    if(!scoped)return '<label>'+esc(field.label)+'<small>'+esc(t(scope==='project'?'Geldt voor alle werkitems van dit project':'Alleen dit werkitem'))+'</small>'+fieldControl(field,row)+'</label>';
    const targets=M.fieldTargets(state(),row,field);
    if(!targets.length)return '<p>'+esc(field.label)+' · '+esc(t('Koppel aan een resource of boeking voordat je dit veld invult.'))+'</p>';
    return targets.map(target=>{
      const context={[scope+'Id']:target.id},name='target-'+field.id+'-'+controls.length;
      controls.push({field,target:target.id,context,name,before:M.fieldValue(state(),row,field,context)});
      return '<label>'+esc(field.label)+'<small>'+esc(t(scope==='booking'?'Boeking':'Resource binnen dit project'))+' · '+esc(target.label)+'</small>'+fieldControl(field,row,context,name)+'</label>';
    }).join('');
  }
  function editor(id){
    const row=M.list(state()).find(r=>r.id===id);if(!row)return;
    const before=clone(state().projects.byId[row.projectId].planWork?.byId?.[id]||{}),people=resources().filter(r=>r.active!==false),controls=[];
    const owners='<fieldset><legend>'+esc(t('Verantwoordelijke'))+'</legend>'+people.filter(r=>r.type==='employee').map(p=>'<label><input type="checkbox" name="owner" value="'+esc(p.id)+'" '+(row.ownerIds.includes(p.id)?'checked':'')+'> '+esc(p.name)+'</label>').join('')+'</fieldset>';
    const custom=fields().map(f=>f.kind==='free'?targetControls(f,row,controls):'<p>'+esc(f.label)+' · '+esc(value(row,f))+'</p>').join('');
    const d=modal('Werkitemgegevens','<div class="dp-form-grid"><label>'+esc(t('Projectnaam'))+'<input name="projectName" value="'+esc(row.projectName)+'" '+(C().hasPermission?.('edit_projects')?'':'disabled')+'></label><label>'+esc(t('Werkitemnaam'))+'<input name="title" value="'+esc(row.title)+'" '+(row.locked?'disabled':'')+' required maxlength="500"></label><label>'+esc(t('Werkstatus'))+'<select name="workStatus">'+M.statuses.map(s=>'<option value="'+esc(s)+'" '+(s===row.workStatus?'selected':'')+'>'+esc(t(s))+'</option>').join('')+'</select></label><label>'+esc(t('Prioriteit'))+'<input type="number" name="priority" min="0" max="9" value="'+row.priority+'"></label><label>'+esc(t('Actie'))+'<textarea name="action" maxlength="10000">'+esc(row.action)+'</textarea></label>'+owners+'<fieldset><legend>'+esc(t('Volgorde bij resource'))+'</legend>'+people.map(p=>'<label><input type="checkbox" name="resource" value="'+esc(p.id)+'" '+(row.resourceIds.includes(p.id)?'checked':'')+'> '+esc(p.name)+'</label>').join('')+'</fieldset>'+custom+'</div><p>'+esc(t('Benodigde mensuren'))+': '+num(row.hours)+' · '+esc(t(row.planningStatus))+'</p>',async dialog=>{
      const form=dialog.querySelector('form');
      const chosen=(key,old)=>{
        const boxes=[...form.querySelectorAll('[name='+key+']')],shown=new Set(boxes.map(n=>n.value)),selected=boxes.filter(n=>n.checked).map(n=>n.value);
        return [...old.filter(id=>!shown.has(id)||selected.includes(id)),...selected.filter(id=>!old.includes(id))];
      };
      const patch={workStatus:form.elements.workStatus.value,action:form.elements.action.value.trim(),priority:Number(form.elements.priority.value),
        resourceIds:chosen('resource',row.resourceIds),ownerIds:chosen('owner',row.ownerIds),customFields:{...row.customFields}};
      if(!row.ganttTaskId)patch.title=form.elements.title.value.trim();
      fields().filter(f=>f.kind==='free'&&M.fieldScope(f)==='work').forEach(f=>{patch.customFields[f.id]=M.parseFieldValue(f,form.elements['custom-'+f.id].value);});
      await save('planboard_work_updated',draft=>{let next=M.update(draft,{id,projectId:row.projectId,patch,expected:before});if(!form.elements.projectName.disabled)next.projects.byId[row.projectId].name=form.elements.projectName.value.trim()||row.projectName;if(row.ganttTaskId&&!form.elements.title.disabled){const task=next.ganttV2?.byProject?.[row.projectId]?.rows?.find(task=>String(task.id)===row.ganttTaskId);if(task)task.name=form.elements.title.value.trim();}for(const field of fields().filter(field=>field.kind==='free'&&M.fieldScope(field)==='project'))next=M.writeField(next,row,field,form.elements['custom-'+field.id].value);for(const {field,target,name,context,before:prior}of controls){
        const raw=form.elements[name].value;
        if(raw===String(prior))continue;
        if(M.fieldValue(draft,row,field,context)!==prior)throw Error('WORK_CONFLICT');
        next=M.writeField(next,row,field,raw,target);
      }
      return next;});
    });
    if(!canEdit())d.querySelectorAll('input,select,textarea').forEach(n=>n.disabled=true);
    return d;
  }
  function add(){
    const projects=Object.values(state().projects?.byId||{});
    modal('Werkitem toevoegen','<div class="dp-form-grid"><label>'+esc(t('Project'))+'<select name="projectId" required><option value=""></option>'+projects.map(p=>'<option value="'+esc(p.id)+'">'+esc([p.nr,p.name].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label><label>'+esc(t('Werkitemnaam'))+'<input name="title" required maxlength="500"></label><label>'+esc(t('Benodigde mensuren, optioneel'))+'<input type="number" min="0" step=".01" name="hours"></label></div>',async d=>{const form=d.querySelector('form');await save('planboard_work_created',draft=>M.add(draft,{id:'W:'+crypto.randomUUID(),projectId:form.elements.projectId.value,title:form.elements.title.value,hours:form.elements.hours.value===''?null:Number(form.elements.hours.value)}));});
  }
  function fieldEditor(id='',beforeColumn='',after=false){
    const previous=columns(B().getState(),true).map(c=>c.key);
    const appendBeforeExtras=previous.indexOf('projectNumber')>=standard.length;
    const admin=C().getCurrentUser?.()?.role==='admin',old=allFields().find(field=>field.id===id),definition=old||{id:'f'+crypto.randomUUID().replaceAll('-',''),label:'',kind:'free',binding:'work.action',valueType:'text',scope:'work',options:[]};
    const types={text:'Tekst',number:'Getal',date:'Datum',select:'Keuzelijst'};
    const body='<div class="dp-form-grid"><label>'+esc(t('Kolomnaam'))+'<input name="label" required maxlength="80" value="'+esc(definition.label)+'"></label><label>'+esc(t('Soort kolom'))+'<select name="kind">'+['free','data'].map(kind=>'<option value="'+kind+'" '+(definition.kind===kind?'selected':'')+'>'+esc(t(kind==='free'?'Vrij veld':'Gegevensveld'))+'</option>').join('')+'</select></label><label data-free>'+esc(t('Veldtype'))+'<select name="valueType">'+Object.entries(types).map(([kind,label])=>'<option value="'+kind+'" '+(M.fieldType(definition)===kind?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label data-free>'+esc(t('Waarde bewaren bij'))+'<select name="scope"><option value="work">'+esc(t('Werkitem'))+'</option><option value="project" '+(M.fieldScope(definition)==='project'?'selected':'')+'>'+esc(t('Project'))+'</option>'+[['booking','Boeking'],['resource','Resource binnen dit project']].map(([key,title])=>'<option value="'+key+'" '+(M.fieldScope(definition)===key?'selected':'')+'>'+esc(t(title))+'</option>').join('')+'</select></label><label data-options>'+esc(t('Keuzewaarden, één per regel'))+'<textarea name="options" maxlength="24000">'+esc((definition.options||[]).join('\n'))+'</textarea></label><label data-source>'+esc(t('Gegevensbron'))+'<select name="binding">'+Object.entries(bindings).map(([value,label])=>'<option value="'+value+'" '+(definition.binding===value?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label><input type="checkbox" name="active" '+(!definition.archived?'checked':'')+'> '+esc(t('Kolom actief voor dit bedrijf'))+'</label></div><p>'+esc(t('Een gegevensveld leest dezelfde bron. Berekende totalen blijven alleen-lezen.'))+'</p><p data-effect role="status"></p>';
    const d=modal(old?'Eigen kolom beheren':'Eigen kolom toevoegen',body,async dialog=>{
      if(!admin)throw Error(t('Alleen een beheerder kan kolommen definiëren.'));
      const form=dialog.querySelector('form'),next={id:definition.id,label:form.elements.label.value.trim(),kind:form.elements.kind.value,binding:form.elements.binding.value,valueType:form.elements.valueType.value,scope:form.elements.scope.value,options:form.elements.options.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),archived:!form.elements.active.checked};
      M.defineField(state(),next);
      const effectiveOld=old?{...old,valueType:M.fieldType(old),scope:M.fieldScope(old),options:old.options||[],archived:!!old.archived}:null;
      const structural=effectiveOld&&['kind','binding','valueType','scope','options','archived'].some(key=>M.stable(effectiveOld[key])!==M.stable(next[key]));
      if(structural&&!window.confirm(t('De velddefinitie voor dit bedrijf aanpassen? Waarden blijven behouden; passende waarden worden omgezet naar het gekozen type. Gekoppelde brongegevens worden niet verwijderd.')))return false;
      await save(old?'planboard_field_updated':'planboard_field_created',draft=>{const current=(draft.projects.planboardFields||[]).find(field=>field.id===definition.id);if(M.stable(current)!==M.stable(old))throw Error('WORK_CONFLICT');return M.defineField(draft,next);});
      if(!old&&(beforeColumn||appendBeforeExtras)){
        const index=previous.indexOf(beforeColumn||'projectNumber');
        previous.splice(index<0?previous.length:index+(after?1:0),0,'field:'+next.id);
        B().setState({workColumnOrder:previous});
      }
    });
    const form=d.querySelector('form'),refresh=()=>{const free=form.elements.kind.value==='free';d.querySelectorAll('[data-free]').forEach(node=>node.hidden=!free);d.querySelector('[data-source]').hidden=free;d.querySelector('[data-options]').hidden=!free||form.elements.valueType.value!=='select';d.querySelector('[data-effect]').textContent=t(free?(({booking:'Per gekoppelde boeking',resource:'Per resource binnen het project',project:'Alle werkitems van hetzelfde project tonen dezelfde vrije projectwaarde.'})[form.elements.scope.value]||'Ieder werkitem bewaart zijn eigen vrije waarde.'):'Het veld toont de gekozen actuele bron; de kolomnaam verandert de bron niet.');};
    for(const key of ['kind','scope','valueType'])form.elements[key].onchange=refresh;refresh();
    if(!admin){d.querySelector('[data-save]').hidden=true;d.querySelectorAll('input,select,textarea').forEach(node=>node.disabled=true);form.insertAdjacentHTML('beforeend','<p>'+esc(t('Alleen een beheerder kan kolommen definiëren.'))+'</p>');}
    return d;
  }
  function openColumns(focusKey=''){
    const view=B().getState(),ordered=columns(view,true,true),visible=new Set(columns(view).map(c=>c.key)),hidden=new Set(ordered.filter(c=>!visible.has(c.key)).map(c=>c.key));
    const d=modal('Kolommen beheren','<p>'+esc(t('Zichtbaarheid, breedte en volgorde zijn persoonlijk. Velddefinities gelden voor het bedrijf.'))+'</p><div class="pw-column-list">'+ordered.map(column=>'<div data-column-row="'+esc(column.key)+'"><label><input type="checkbox" data-visible '+(!hidden.has(column.key)?'checked':'')+'> '+esc(column.label)+'</label><label>'+esc(t('Breedte'))+'<input type="number" data-width min="70" max="800" step="10" value="'+(view.workColumnWidths?.[column.key]||(['title','action'].includes(column.key)?220:130))+'"></label><button type="button" data-column-shift="-1" aria-label="'+esc(t('Kolom naar links'))+'">←</button><button type="button" data-column-shift="1" aria-label="'+esc(t('Kolom naar rechts'))+'">→</button>'+(column.field?'<button type="button" data-definition="'+esc(column.field.id)+'">'+esc(t('Veld beheren'))+'</button>':'')+'</div>').join('')+'</div><p><button type="button" data-add-field>'+esc(t('+ Kolom'))+'</button> <button type="button" data-reset-columns>'+esc(t('Standaardkolommen herstellen'))+'</button></p><details><summary>'+esc(t('Gearchiveerde kolommen'))+'</summary>'+allFields().filter(field=>field.archived).map(field=>'<button type="button" data-definition="'+esc(field.id)+'">'+esc(field.label)+'</button>').join('')+'</details>',async dialog=>{const rows=[...dialog.querySelectorAll('[data-column-row]')];if(!rows.some(row=>row.querySelector('[data-visible]').checked))throw Error(t('Laat minstens één kolom zichtbaar.'));B().setState({workColumnOrder:rows.map(row=>row.dataset.columnRow),workHiddenColumns:rows.filter(row=>!row.querySelector('[data-visible]').checked).map(row=>row.dataset.columnRow),workColumnWidths:Object.fromEntries(rows.map(row=>[row.dataset.columnRow,Number(row.querySelector('[data-width]').value)]))});},{personal:true});
    d.querySelectorAll('[data-column-shift]').forEach(button=>button.onclick=()=>{const row=button.closest('[data-column-row]'),other=Number(button.dataset.columnShift)<0?row.previousElementSibling:row.nextElementSibling;if(!other)return;if(Number(button.dataset.columnShift)<0)other.before(row);else other.after(row);});
    const close=()=>{d.close();d.remove();};d.querySelectorAll('[data-definition]').forEach(button=>button.onclick=()=>{close();fieldEditor(button.dataset.definition);});d.querySelector('[data-add-field]').onclick=()=>{close();fieldEditor('',focusKey);};d.querySelector('[data-reset-columns]').onclick=()=>{B().setState({workColumnOrder:[],workHiddenColumns:[],workColumnWidths:{},workSort:null,workPinned:'title',workFilter:null});close();};
    if(focusKey)d.querySelectorAll('[data-column-row]').forEach(row=>{if(row.dataset.columnRow===focusKey){row.classList.add('pw-focused-column');row.scrollIntoView({block:'nearest'});}});
    return d;
  }
  function schedule(id){D().openAssignment(M.planningSeed(state(),id,B().getState().date));}
  function exportRows(){
    const view=B().getState(),visibleResources=new Set(view.layout==='work-sequence'?resources().filter(resource=>resource.active!==false&&(!view.myPlanning||(B().getMyResourceIds?.()||[]).includes(resource.id))&&(!view.resourceId||view.resourceId===resource.id)&&(!view.resourceType||view.resourceType===resource.type)).map(resource=>resource.id):[]);
    // A work item can occur in several queues. The publication source keeps its
    // canonical ID once, and excludes work absent from every visible queue.
    const rows=filtered(view).filter(row=>view.layout!=='work-sequence'||!row.resourceIds.length||row.resourceIds.some(id=>visibleResources.has(id))),visible=columns(view);
    const queueValues=view.layout==='work-sequence'?new Map(rows.map(row=>[row.id,Object.fromEntries((row.resourceIds.length?row.resourceIds:['']).filter(id=>!id||visibleResources.has(id)).map(resourceId=>[resourceId,Object.fromEntries(visible.filter(c=>c.field?.scope==='resource').map(c=>[c.key,cellValue(row,c,{resourceId})]))]))])):new Map();
    const values=row=>Object.fromEntries(visible.map(column=>{
      if(column.key==='title')return [column.key,[row.title,row.projectNumber+' · '+row.projectName].join('\n')];
      if(queueValues.has(row.id)&&column.field?.scope==='resource'){
        const data=Object.values(queueValues.get(row.id)).map(value=>value[column.key]).filter(value=>value!=null&&value!=='');
        return [column.key,data.join(' · ')];
      }
      return [column.key,cellValue(row,column)];
    }));
    const items=rows.map(row=>({...clone(row),values:values(row)}));
    return {queueValues,headers:visible.map(column=>column.label),columns:visible.map(column=>({key:column.key,label:column.label})),items,rows:items.map(item=>visible.map(column=>item.values[column.key]))};
  }
  function exportCsv(){const data=exportRows(),quote=v=>{let text=String(v??'');if(/^[\s]*[=+\-@]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};const blob=new Blob(['\ufeff'+[data.headers,...data.rows].map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='CWS-'+B().getState().layout+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);}
  function print(){
    const data=exportRows(),view=B().getState(),sequence=view.layout==='work-sequence',version=C().getRemoteVersion?.(),catalog=clone(resources());
    return W.UI.printTable({key:sequence?'work-sequence':'work-stock',title:t(sequence?'Volgorde':'Werkvoorraad'),subtitle:t('Werk zonder datum is niet als capaciteit geboekt.')+' · '+t('Versie')+' '+String(version??'—'),paper:'A3 landscape',columns:data.columns,rows:data.items,defaults:Object.fromEntries(data.columns.map(column=>['show_'+column.key,true])),fields:data.columns.map(column=>({key:'show_'+column.key,type:'checkbox',label:column.label})),selectColumns:(column,chosen)=>chosen['show_'+column.key]!==false,validate:chosen=>{if(!data.columns.some(column=>chosen['show_'+column.key]!==false))throw Error(t('Selecteer minstens één kolom.'));},summary:rows=>rows.length+' '+t('werkitems'),description:t('De huidige filters, kolommen en versie blijven behouden. Vrije actietekst wordt niet uitgevoerd.'),
      renderRows:sequence?(rows,chosen,shown)=>{
        const groups=[{id:'',name:t('Nog toewijzen')},...catalog.filter(resource=>(!view.myPlanning||B().getMyResourceIds?.().includes(resource.id))&&resource.active!==false&&(!view.resourceId||view.resourceId===resource.id)&&(!view.resourceType||view.resourceType===resource.type))];
        return groups.map(resource=>{const items=rows.filter(row=>resource.id?row.resourceIds.includes(resource.id):!row.resourceIds.length).sort((a,b)=>(a.rankByResource[resource.id]??1e8)-(b.rankByResource[resource.id]??1e8));if(!items.length)return '';return '<section class="pw-print-sequence"><h2>'+esc(resource.name)+'</h2><ol>'+items.map(row=>'<li>'+shown.map(column=>'<p><strong>'+esc(column.label)+':</strong> '+esc(data.queueValues.get(row.id)?.[resource.id]?.[column.key]??row.values[column.key])+'</p>').join('')+'</li>').join('')+'</ol></section>';}).join('');
      }:undefined,extraCss:'td{white-space:pre-line}.pw-print-sequence{break-inside:avoid}.pw-print-sequence ol{display:flex;flex-wrap:wrap;gap:12px;padding-left:22px}.pw-print-sequence li{width:55mm;border:1px solid #c5d6e7;padding:6px;break-inside:avoid}.pw-print-sequence p{margin:2px 0;font-size:10px}'});
  }
  function showPlanning(id){const row=M.list(state()).find(row=>row.id===id);if(!row?.start)return;B().setState({layout:'board',lens:'work',date:row.start,projectId:row.projectId,departmentId:'',query:'',status:'all',scale:'day'});if(row.bookingIds.length)B().setSelectedIds([row.bookingIds[0]]);}
  async function openProject(id){const row=M.list(state()).find(row=>row.id===id);if(!row)return;if(C().hasPendingChanges?.()&&!await C().persistNow())throw Error(t('Sla de bestaande wijzigingen eerst centraal op.'));C().setUi(ui=>ui.globalSearchTarget={module:'projecten',projectId:row.projectId,openedAt:new Date().toISOString()});await W.parent.Router.loadApp('projecten');}
  let activeMenu;
  function menuAt(event,entries,label){
    activeMenu?.();const trigger=event.currentTarget||document.activeElement,node=document.createElement('div'),controller=new AbortController();node.className='pw-menu';node.setAttribute('role','menu');node.setAttribute('aria-label',t(label));node.innerHTML=entries.map((entry,i)=>'<button type="button" role="menuitem" data-menu-item="'+i+'" '+(entry.disabled?'disabled':'')+'>'+esc(t(entry.label))+'</button>').join('');document.body.append(node);
    const close=()=>{controller.abort();node.remove();if(activeMenu===close)activeMenu=null;};activeMenu=close;
    const rect=event.currentTarget?.getBoundingClientRect?.()||{left:8,bottom:8},x=event.clientX??rect.left,y=event.clientY??rect.bottom;Object.assign(node.style,{left:Math.max(8,Math.min(x,innerWidth-node.offsetWidth-8))+'px',top:Math.max(8,Math.min(y,innerHeight-node.offsetHeight-8))+'px'});
    node.querySelectorAll('button').forEach(button=>button.onclick=async()=>{const entry=entries[Number(button.dataset.menuItem)];close();try{await entry.run();}catch(error){W.UI?.toast?.(message(error));}});
    node.addEventListener('keydown',event=>{const buttons=[...node.querySelectorAll('button:not(:disabled)')],i=buttons.indexOf(document.activeElement);if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();trigger?.focus?.({preventScroll:true});return;}if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus();}});
    document.addEventListener('pointerdown',event=>{if(!node.contains(event.target))close();},{signal:controller.signal,capture:true});node.querySelector('button:not(:disabled)')?.focus();return node;
  }
  function workMenu(event,id){const row=M.list(state()).find(row=>row.id===id);if(!row)return;const entries=[{label:'Gegevens',run:()=>editor(id)},{label:'Project openen',run:()=>openProject(id)}];if(canEdit())entries.push({label:'Naam wijzigen',run:()=>{const d=editor(id);d?.querySelector('[name=title]')?.focus();}},{label:'Inplannen',run:()=>schedule(id)});if(row.start)entries.push({label:'Planning openen',run:()=>showPlanning(id)});if(W.parent?.CWSProjectSplit?.canSplit?.())entries.push({label:'Project splitsen',run:()=>W.parent.CWSProjectSplit.open(row.projectId)});if(B().getState().layout==='work-sequence')entries.push({label:'Naar Werkvoorraad',run:()=>B().setState({layout:'work-stock',lens:'work'})});
    if(canEdit()){
      const target=event.currentTarget?.closest?.('[data-work-row]')||document.activeElement?.closest?.('[data-work-row]');
      if(target?.dataset.workRow===id)entries.push({label:'Rij naar boven',run:()=>shift(target,-1)},{label:'Rij naar beneden',run:()=>shift(target,1)});
    }
    menuAt(event,entries,'Werkitemacties');}
  function moveColumn(key,delta){const order=columns(B().getState(),true).map(column=>column.key),from=order.indexOf(key),to=from+delta;if(from<0||to<0||to>=order.length)return;[order[from],order[to]]=[order[to],order[from]];B().setState({workColumnOrder:order});}
  function columnMenu(event,key){
    const view=B().getState(),list=columns(view,true),column=list.find(c=>c.key===key);if(!column)return;
    const index=list.indexOf(column),pinned=(view.workPinned??columns(view)[0]?.key)===key;
    const entries=[{label:'Kolommen beheren',run:()=>openColumns(key)},
      {label:'Kolom naar links',disabled:index===0,run:()=>moveColumn(key,-1)},
      {label:'Kolom naar rechts',disabled:index===list.length-1,run:()=>moveColumn(key,1)},
      {label:pinned?'Kolom losmaken':'Kolom vastzetten',run:()=>B().setState({workPinned:pinned?'':key})},
      {label:'Oplopend sorteren',run:()=>B().setState({workSort:{key,direction:'asc'}})},
      {label:'Aflopend sorteren',run:()=>B().setState({workSort:{key,direction:'desc'}})},
      {label:'Filter op kolom',run:()=>filterColumn(column,view)},
      {label:'Kolom verbergen',disabled:columns(view).length<=1,run:()=>B().setState({workHiddenColumns:[...new Set([...(view.workHiddenColumns||[]),key])]})}];
    if(view.workSort)entries.push({label:'Sortering wissen',run:()=>B().setState({workSort:null})});
    if(view.workFilter)entries.push({label:'Kolomfilter wissen',run:()=>B().setState({workFilter:null})});
    if(column.field)entries.push({label:'Eigen kolom beheren',run:()=>fieldEditor(column.field.id)});
    if(C().getCurrentUser?.()?.role==='admin')entries.push({label:'Kolom links invoegen',run:()=>fieldEditor('',key)},{label:'Kolom rechts invoegen',run:()=>fieldEditor('',key,true)});
    menuAt(event,entries,'Kolomacties');
  }
  function filterColumn(column,view){
    const value=view.workFilter?.key===column.key?view.workFilter.text:'';
    const dialog=modal('Filter op kolom','<label>'+esc(column.label)+' · '+esc(t('Bevat tekst'))+'<input name="contains" maxlength="240" value="'+esc(value)+'"></label>',d=>{
      const text=d.querySelector('[name=contains]').value.trim();
      B().setState({workFilter:text?{key:column.key,text}:null});
    },{personal:true});
    dialog.querySelector('input').focus();
  }
  async function reorder(group,ids,movedId,fromResourceId){
    if(B().getState().workSort)throw Error(t('Wis de sortering om de volgorde te wijzigen.'));
    const resourceId=group.dataset.workResource||'';
    await save('planboard_work_reordered',draft=>M.reorder(draft,{resourceId,ids,movedId,fromResourceId}));
  }
  async function shift(node,delta){
    const group=node.closest('[data-work-resource],tbody'),ids=[...group.querySelectorAll('[data-work-row]')].map(n=>n.dataset.workRow),from=ids.indexOf(node.dataset.workRow),to=from+delta;
    if(from<0||to<0||to>=ids.length)return;
    [ids[from],ids[to]]=[ids[to],ids[from]];
    await reorder(group,ids);
  }
  function editOwners(cell,row,feedback){
    const target=cell.querySelector('.pw-lead-body')||cell;
    if(target.querySelector('.pw-owners'))return;
    const people=resources().filter(r=>r.type==='employee'&&r.active!==false);
    const expected=clone(state().projects.byId[row.projectId].planWork?.byId?.[row.id]||{});
    const old=target.innerHTML;
    const label=esc(t('Behandelaar')+' · '+row.title);
    target.innerHTML='<div class="pw-owners" role="group" aria-label="'+label+'"><div class="pw-choices">'+
      people.map(p=>'<label><input type="checkbox" value="'+esc(p.id)+'" '+(row.ownerIds.includes(p.id)?'checked':'')+'> '+esc(p.name)+'</label>').join('')+
      '</div><div class="pw-buttons"><button type="button" class="dp-btn" data-confirm-owners>'+esc(t('Opslaan'))+'</button>'+
      '<button type="button" class="dp-btn" data-cancel-owners>'+esc(t('Annuleren'))+'</button></div></div>';
    const picker=target.querySelector('.pw-owners'),inputs=[...picker.querySelectorAll('input')];
    const restore=()=>{target.innerHTML=old;cell.focus();};
    const confirm=picker.querySelector('[data-confirm-owners]');
    const cancel=picker.querySelector('[data-cancel-owners]');
    cancel.onclick=restore;
    picker.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape'){e.preventDefault();if(!confirm.disabled)restore();}
      if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();confirm.click();}
    };
    confirm.onclick=async()=>{
      const removed=new Set(inputs.filter(box=>!box.checked).map(box=>box.value));
      const added=inputs.filter(box=>box.checked&&!row.ownerIds.includes(box.value)).map(box=>box.value);
      // Preserve dormant owners and their order. Ownership never changes a resource allocation.
      const ownerIds=[...row.ownerIds.filter(id=>!removed.has(id)),...added];
      if(!added.length&&ownerIds.length===row.ownerIds.length){restore();return;}
      const controls=[...inputs,confirm,cancel];
      controls.forEach(n=>n.disabled=true);
      try{
        await save('planboard_work_updated',draft=>M.update(draft,{id:row.id,projectId:row.projectId,patch:{ownerIds},expected}));
      }catch(e){controls.forEach(n=>n.disabled=false);feedback(e);confirm.focus();}
    };
    (inputs[0]||cancel).focus();
  }
  function beginInline(cell,feedback){
    if(!canEdit()||cell.querySelector('select,input'))return;
    const id=cell.closest('tr').dataset.workRow,key=cell.dataset.workCell,row=M.list(state()).find(r=>r.id===id);
    const field=columns().find(c=>c.key===key)?.field;
    if(!row)return;
    if(key==='owners')return editOwners(cell,row,feedback);
    if(field&&['booking','resource'].includes(field.scope)){
      const d=editor(id);d?.querySelector('[name^="target-'+field.id+'-"]')?.focus();return;
    }
    if(!row||field?.kind!=='free')return;
    cell=cell.querySelector('.pw-lead-body')||cell;
    const prior=value(row,field),html=cell.innerHTML;
    cell.innerHTML=fieldControl(field,row);
    const input=cell.firstElementChild;
    input.setAttribute('aria-label',field.label+' · '+row.title);
    let active=true;
    const finish=async cancel=>{
      if(!active)return;
      active=false;
      if(cancel||input.value===String(prior)){cell.innerHTML=html;return;}
      try{
        M.parseFieldValue(field,input.value);
        await save('planboard_work_field_updated',draft=>{
          if(M.fieldValue(draft,row,field)!==prior)throw Error('WORK_CONFLICT');
          return M.writeField(draft,row,field,input.value);
        });
      }catch(e){active=true;feedback(e);input.focus();}
    };
    input.onblur=()=>finish(false);
    input.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'||e.key==='Enter'){e.preventDefault();void finish(e.key==='Escape');}};
    input.focus();input.select?.();
  }
  function bindDrag(host,feedback){
    const scroll=host.querySelector('.pw-scroll'),mime='application/x-cws-work-row';
    let drag,over;
    const clear=()=>{over?.classList.remove('pw-over','pw-after');over=null;};
    const end=()=>{clear();drag=null;host.querySelector('[data-work-feedback]').textContent='';};
    const edge=e=>{
      const r=scroll.getBoundingClientRect();
      scroll.scrollBy(e.clientX>r.right-35?22:e.clientX<r.left+35?-22:0,e.clientY>r.bottom-34?20:e.clientY<r.top+54?-20:0);
    };
    host.addEventListener('dragover',e=>{if(drag||e.dataTransfer.types.includes('application/x-cws-work-column'))edge(e);},true);
    if(!canEdit())return;
    host.querySelectorAll('.pw-card,[data-work-grip]').forEach(node=>{
      node.ondragstart=e=>{
        e.stopPropagation();
        const item=node.closest('[data-work-row]'),group=item.closest('[data-work-resource],tbody');
        drag={id:item.dataset.workRow,from:group.dataset.workResource||'',group};
        e.dataTransfer.effectAllowed='move';e.dataTransfer.setData(mime,drag.id);
      };
      node.ondragend=end;
    });
    host.querySelectorAll('[data-work-resource],tbody').forEach(group=>{
      const sequence=group.hasAttribute('data-work-resource');
      const resolve=e=>{
        const target=e.target.closest('[data-work-row]'),rect=target?.getBoundingClientRect();
        const after=!!rect&&(sequence?e.clientX>=rect.left+rect.width/2:e.clientY>=rect.top+rect.height/2);
        return {target,after};
      };
      group.ondragover=e=>{
        if(!drag||!e.dataTransfer.types.includes(mime))return;
        e.preventDefault();e.stopPropagation();clear();
        if(!sequence&&drag.group!==group){
          e.dataTransfer.dropEffect='none';host.querySelector('[data-work-feedback]').textContent=t('Verplaats binnen dezelfde groep.');return;
        }
        const {target,after}=resolve(e);over=target||group;over.classList.add('pw-over');over.classList.toggle('pw-after',after);
        const ids=[...group.querySelectorAll('[data-work-row]')].map(node=>node.dataset.workRow).filter(id=>id!==drag.id);
        const pos=target?Math.max(0,ids.indexOf(target.dataset.workRow)+(after?1:0)):ids.length;
        const resource=group.querySelector('.pw-resource')?.textContent;
        host.querySelector('[data-work-feedback]').textContent=[resource,t('Nieuwe positie')+' '+(pos+1),t('Verantwoordelijke en boekingen blijven gelijk.')].filter(Boolean).join(' · ');
      };
      group.ondrop=async e=>{
        if(!drag||!e.dataTransfer.types.includes(mime))return;
        e.preventDefault();e.stopPropagation();
        if(!sequence&&drag.group!==group){end();return;}
        const {target,after}=resolve(e),{id,from}=drag;end();
        if(target?.dataset.workRow===id&&from===(group.dataset.workResource||''))return;
        const ids=[...group.querySelectorAll('[data-work-row]')].map(node=>node.dataset.workRow).filter(x=>x!==id);
        const pos=target?ids.indexOf(target.dataset.workRow):ids.length;
        ids.splice(pos<0?0:pos+(after?1:0),0,id);
        try{await reorder(group,ids,id,from);}catch(error){feedback(error);}
      };
    });
  }
  function bind(root){
    const host=root.querySelector('[data-testid=planboard-work]');if(!host)return;
    const feedback=e=>{const target=host.querySelector('[data-work-feedback]');if(target)target.textContent=message(e);};
    bindDrag(host,feedback);
    host.querySelectorAll('[data-inline]').forEach(cell=>{
      cell.ondblclick=e=>{e.stopPropagation();beginInline(cell,feedback);};
      cell.onkeydown=e=>{if(e.target===cell&&['F2','Enter'].includes(e.key)){e.stopPropagation();e.preventDefault();beginInline(cell,feedback);}};
    });
    host.querySelectorAll('[data-work-grip]').forEach(grip=>{
      grip.onclick=e=>{e.stopPropagation();workMenu(e,grip.closest('[data-work-row]').dataset.workRow);};
      grip.onkeydown=e=>{if(e.altKey&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();shift(grip.closest('[data-work-row]'),['ArrowLeft','ArrowUp'].includes(e.key)?-1:1).catch(feedback);}};
    });
    host.querySelectorAll('[data-work-filter]').forEach(select=>select.onchange=()=>B().setState({[select.dataset.workFilter]:select.value}));
    host.querySelectorAll('[data-work-row]').forEach(row=>{row.ondblclick=e=>{if(!e.target.closest('button,input,select'))editor(row.dataset.workRow);};row.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();workMenu(e,row.dataset.workRow);};row.onkeydown=e=>{if(e.target!==row)return;if(e.key==='F2'||e.key==='Enter'){e.preventDefault();editor(row.dataset.workRow);}else if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey){e.preventDefault();e.stopPropagation();const rect=row.getBoundingClientRect();workMenu({currentTarget:row,clientX:rect.left+8,clientY:rect.top+8},row.dataset.workRow);}};});
    host.querySelectorAll('[data-work-act]').forEach(b=>b.onclick=async e=>{e.stopPropagation();try{const id=b.dataset.workId,action=b.dataset.workAct;if(action==='clear-filter')B().setState({workFilter:null});else if(action==='clear-sort')B().setState({workSort:null});else if(action==='add')add();else if(action==='edit')editor(id);else if(action==='field')fieldEditor();else if(action==='menu')workMenu(e,id);else if(action==='schedule')schedule(id);else if(action==='project-split'){const row=M.list(state()).find(r=>r.id===id);if(row)await W.parent.CWSProjectSplit.open(row.projectId);}else if(action==='print')print();else if(action==='export')exportCsv();else if(['previous','next'].includes(action))await shift(b.closest('[data-work-row]'),action==='next'?1:-1);}catch(e){feedback(e);}});
    host.querySelectorAll('[data-work-column-menu]').forEach(button=>button.onclick=event=>{event.stopPropagation();columnMenu(event,button.dataset.workColumnMenu);});
    host.querySelectorAll('[data-work-column]').forEach(header=>{
      header.oncontextmenu=event=>{event.preventDefault();event.stopPropagation();columnMenu(event,header.dataset.workColumn);};
      header.ondragstart=event=>{if(event.target.closest('button')){event.preventDefault();return;}event.stopPropagation();event.dataTransfer.setData('application/x-cws-work-column',header.dataset.workColumn);};
      header.ondragover=event=>{if(event.dataTransfer.types.includes('application/x-cws-work-column')){event.preventDefault();event.stopPropagation();}};
      header.ondrop=event=>{const key=event.dataTransfer.getData('application/x-cws-work-column');if(!key)return;event.preventDefault();event.stopPropagation();const order=columns(B().getState(),true).map(column=>column.key),from=order.indexOf(key),to=order.indexOf(header.dataset.workColumn);if(from<0||to<0)return;order.splice(to,0,order.splice(from,1)[0]);B().setState({workColumnOrder:order});};
      header.onkeydown=event=>{if(event.target!==header)return;if(event.altKey&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();event.stopPropagation();moveColumn(header.dataset.workColumn,event.key==='ArrowLeft'?-1:1);}else if(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey){event.preventDefault();event.stopPropagation();columnMenu(event,header.dataset.workColumn);}};
    });
    const map=new Map(M.list(state()).map(row=>[row.id,row]));
    host.querySelectorAll('[data-work-edit]').forEach(input=>{
      const row=map.get(input.dataset.workId),expected=clone(state().projects.byId[row.projectId].planWork?.byId?.[row.id]||{});
      input.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')input.value=row[input.dataset.workEdit];if(['Escape','Enter'].includes(e.key)){e.preventDefault();input.blur();}};
      input.onchange=async()=>{
        try{await save('planboard_work_action_updated',draft=>M.update(draft,{id:row.id,projectId:row.projectId,patch:{[input.dataset.workEdit]:input.value},expected}));}
        catch(e){feedback(e);}
      };
    });
  }
  W.CWSPlanboardWork={layouts:[['work-stock','Werkvoorraad'],['work-sequence','Volgorde']],bindings,render,bind,columnValue,print,exportCsv,exportRows,openColumns,fieldEditor,editor,showPlanning};
})();
