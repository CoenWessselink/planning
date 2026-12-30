/* Gantt schedule blocks. Dates, notes, live bookings and source project keys never
   become part of a reusable block. All dates in the preview are calculated on
   detached rows. The only planning write goes through the frame's checked save. */
(function(root){
  'use strict';
  const engine=()=>root.CWS_GanttR02;
  const hierarchy=()=>root.CWS_GanttHierarchy;
  const tr=(c,s)=>c.t(...s.split('|'));
  const fail=(c,s)=>{throw Error(tr(c,s));};
  const text=x=>String(x??'').trim();
  const iso=x=>!!x&&engine().isoDate(x)===x;
  const summary=r=>r.type==='summary'||r.type==='phase';
  const list=x=>Array.isArray(x)?x:[];
  const noTasks='Kies minstens één taak of een fase met taken.|Choose a task or phase containing tasks.|Wählen Sie mindestens eine Aufgabe oder eine Phase mit Aufgaben.';
  const invalid='Controleer de datums, duur en wachttijden.|Check dates, durations and lags.|Daten, Dauer und Puffer prüfen.';
  const dependency='Controleer de voorgangers en verwijder kringverwijzingen.|Check predecessors and remove cycles.|Vorgänger prüfen und Kreise entfernen.';
  const fixedWarning='Controleer vaste datums, voortgang, daguren en boekingen.|Check fixed dates, progress, daily hours and bookings.|Feste Termine, Fortschritt, Tagesstunden und Buchungen prüfen.';
  function tree(c,model){
    const index=hierarchy().tree(model);
    if(index.errors.length)throw Error(index.errors[0]);
    return index;
  }
  function length(c,row,sc){
    if(row.milestone)return 0;
    const days=Object.keys(row.dailyHoursOverrides||{}).length&&iso(sc?.start)&&iso(sc.end)
      ?engine().dates(sc.start,sc.end,c.working).length
      :Number(row.duration||sc?.workdays||row.days||engine().dates(sc?.start,sc?.end,c.working).length||1);
    if(!Number.isInteger(days)||days<1||days>2600)fail(c,invalid);
    return days;
  }
  function resources(c){
    const st=c.state;
    const all=(root.CWS_DayPlanningModel||root.parent?.CWS_DayPlanningModel)?.resources?.(st)||Object.entries(st.resources?.byId||{}).map(([id,r])=>({...r,id}));
    return new Map(all.filter(r=>r.active!==false&&!r.inactive).map(r=>[String(r.id),/^(employee|werknemer|medewerker|person|persoon|)$/i.test(r.type||'')?'people':'equipment']));
  }
  // Multiple resources can be attached directly to a Gantt task. Copy only
  // assignments by current roster key, never booking times, notes or costs.
  function copyResources(c,row,out,roster,options){
    if(root.parent?.CWSCompany?.resourcesAllowed?.()===false||c.CWS.hasPermission?.('view_resources')===false||c.CWS.hasPermission?.('planning_assign')===false)return 0;
    const unknown=new Set();
    function pick(value){
      const id=text(value),kind=roster.get(id);
      if(id&&!kind&&(options.people||options.equipment))unknown.add(id);
      return kind&&options[kind]?id:'';
    }
    const primary=pick(row.resourceId||row.resource);
    if(primary)out.resourceId=primary;
    for(const field of ['employeeIds','machineIds','equipmentIds','resourceIds']){
      const ids=[...new Set(list(row[field]).map(pick).filter(Boolean))];
      if(ids.length)out[field]=ids;
    }
    const bookings=list(row.resourceBookings).flatMap(b=>{
      const resourceId=pick(b?.resourceId),quantity=Number(b?.quantity);
      return resourceId?[{resourceId,quantity:Number.isFinite(quantity)&&quantity>0?quantity:1}]:[];
    });
    if(bookings.length)out.resourceBookings=bookings;
    return unknown.size;
  }
  function bounds(rows,sched){
    let start='',end='';
    for(const row of rows)if(!summary(row)){
      const range=sched?.[row.id];
      if(iso(range?.start)&&(!start||start>range.start))start=range.start;
      if(iso(range?.end)&&end<range.end)end=range.end;
    }
    return {start,end};
  }
  function gaps(c,rows,sched){
    const {start,end}=bounds(rows,sched),offsets=new Map();
    if(start&&end){
      const dates=engine().dates(start,end,c.working);
      dates.forEach((day,i)=>offsets.set(day,i));
      if(end>engine().add(start,36599))fail(c,invalid);
    }
    return row=>offsets.get(sched?.[row.id]?.start)||0;
  }
  function build(c,model,ids=[],options={}){
    const index=tree(c,model),wanted=new Set(ids.map(String)),keep=new Set();
    for(const node of index.byId.values())if(!ids.length||wanted.has(node.id)||keep.has(node.parentId))keep.add(node.id);
    const remap=new Map([...keep].map((id,i)=>[id,'t'+(i+1)]));
    const rows=index.rows.filter(row=>keep.has(String(row.id)));
    if(!rows.some(row=>!summary(row)))fail(c,noTasks);
    const offset=gaps(c,rows,model.sched),roster=resources(c);
    const totals=options.hours?c.CWS.gantt?.taskHoursTotals?.(c.state,{projectId:c.pid,model}):null;
    let dropped=0,unavailable=0;
    const records=rows.map(row=>{
      const node=index.byId.get(String(row.id)),id=remap.get(node.id),parent=remap.get(node.parentId)||'';
      const out={id,parent,name:text(row.name),department:text(row.department||row.dept),colorKey:text(row.colorKey)};
      if(summary(row))return {...out,type:'summary'};
      const edges=[];
      for(const edge of engine().parse(row.predecessor)){
        if(!remap.has(edge.id)){
          if(!index.byId.has(edge.id))fail(c,dependency);
          dropped++;continue;
        }
        edges.push({...edge,id:remap.get(edge.id)});
      }
      unavailable+=copyResources(c,row,out,roster,options);
      if(options.hours&&!row.milestone)out.hours=Math.max(0,Number(totals?.[node.id]??row.manualHours??row.hours)||0);
      return {...out,type:'task',offset:offset(row),duration:length(c,row,model.sched?.[node.id]),
        barShape:text(row.barShape),milestone:!!row.milestone,predecessor:engine().encode(edges)};
    });
    const checked={rows:records};
    network(c,checked);
    return {rows:records,dropped,unavailable};
  }

  // Include all children for a finish boundary. A phase's start denotes its
  // earliest child, even if a different child becomes earliest after a move.
  function network(c,model){
    const index=tree(c,model),tasks=new Map();
    for(const node of index.byId.values()){
      if(summary(node.row))continue;
      tasks.set(node.id,{id:node.id,row:node.row,incoming:[],outgoing:[],pending:0,depth:node.depth,
        duration:length(c,node.row,model.sched?.[node.id])});
    }
    if(!tasks.size)fail(c,noTasks);
    for(const entry of tasks.values())for(const edge of engine().parse(entry.row.predecessor)){
      if(!Number.isInteger(edge.lag)||Math.abs(edge.lag)>36600)fail(c,invalid);
      const predecessor=index.byId.get(edge.id);
      if(!predecessor)fail(c,dependency);
      const from=tasks.has(edge.id)?[tasks.get(edge.id)]:index.rows.slice(predecessor.index+1,predecessor.end+1)
        .filter(row=>!summary(row)).map(row=>tasks.get(String(row.id)));
      if(!from.length)fail(c,dependency);
      const link={...edge,from,to:entry};
      entry.incoming.push(link);entry.pending+=from.length;
      for(const source of from)source.outgoing.push(link);
    }
    const order=[...tasks.values()].filter(x=>!x.pending);
    for(const source of order)for(const edge of source.outgoing)if(!--edge.to.pending)order.push(edge.to);
    if(order.length!==tasks.size)fail(c,dependency);
    return {order,index};
  }
  // Coordinates are working days relative to the chosen start or completion.
  // Cache the calendar once, also for large plans with overlapping tasks.
  function calendar(c,anchor,direction){
    if(!iso(anchor))fail(c,invalid);
    const zero=engine().nearest(anchor,c.working,direction);
    const dates=new Map([[0,zero]]),indices=new Map([[zero,0]]);
    let low=0,high=0;
    function step(sign){
      const n=sign<0?--low:++high;
      if(Math.abs(n)>36600)fail(c,invalid);
      const date=engine().nearest(engine().add(dates.get(n-sign),sign),c.working,sign);
      if(!iso(date)||date>='9999-01-01'||date<'0001-01-01')fail(c,invalid);
      dates.set(n,date);indices.set(date,n);
    }
    function date(n){
      if(!Number.isSafeInteger(n)||Math.abs(n)>36600)fail(c,invalid);
      while(high<n)step(1);
      while(low>n)step(-1);
      return dates.get(n);
    }
    function coord(d){
      if(!iso(d)||!c.working(d))fail(c,invalid);
      while(dates.get(high)<d)step(1);
      while(dates.get(low)>d)step(-1);
      if(!indices.has(d))fail(c,invalid);
      return indices.get(d);
    }
    return {date,coord};
  }
  function schedule(c,source,{anchor,backward=false,spacing=true,offsets=null,fresh=false}){
    const {index,order}=network(c,source),sign=backward?-1:1,cal=calendar(c,anchor,sign);
    const offset=offsets?row=>offsets.get(String(row.id))||0:gaps(c,index.rows,source.sched);
    const fixed=root.CWSConstruction?.fixedTasks?.(c.state,String(c.pid))||new Set();
    const closures=list(c.model.meta?.constructionClosures).filter(x=>iso(x?.start)&&iso(x.end)&&x.start<=x.end)
      .map(x=>({start:engine().nearest(x.start,c.working),end:engine().nearest(x.end,c.working,-1)}))
      .filter(x=>x.start<=x.end).sort((a,b)=>sign*a.start.localeCompare(b.start));
    const sched={...source.sched},changed=[];
    let span=0;
    for(const task of order){
      const row=task.row;
      task.width=Math.max(0,task.duration-1);
      task.offset=offset(row);
      if(!Number.isInteger(task.offset)||task.offset<0||task.offset>36600)fail(c,invalid);
      span=Math.max(span,task.offset+task.width);
      let locked=false;
      for(let node=index.byId.get(task.id);node;node=node.parent)if(node.row.locked||node.row.datesLocked)locked=true;
      task.fixed=!fresh&&(locked||fixed.has(task.id)||Number(row.progress)>0||['In uitvoering','Gereed','Geblokkeerd','N.v.t.'].includes(row.status)||Object.keys(row.dailyHoursOverrides||{}).length>0);
    }
    function refuse(task){throw Error(task.row.name+' — '+tr(c,fixedWarning));}
    const distance=edge=>edge.lag+(edge.type==='FS'?1:0)-(edge.type[1]==='F'?edge.to.width:0);
    for(const task of backward?order.slice().reverse():order){
      let start=backward?(spacing?task.offset-span:-task.width):(spacing?task.offset:0);
      if(backward){
        for(const edge of task.outgoing){
          const finish=edge.type[0]==='F';
          if(!finish&&edge.from.length>1){
            // Only one child needs to witness a phase start in reverse.
            edge.witness ||= edge.from.reduce((a,b)=>a.offset<=b.offset?a:b);
            if(task!==edge.witness)continue;
          }
          start=Math.min(start,edge.to.start-distance(edge)-(finish?task.width:0));
        }
      }else{
        for(const edge of task.incoming){
          const finish=edge.type[0]==='F';
          const boundary=edge.from.reduce((n,x)=>finish?Math.max(n,x.start+x.width):Math.min(n,x.start),finish?-Infinity:Infinity);
          start=Math.max(start,boundary+distance(edge));
        }
      }
      const old=sched[task.id]||{};
      if(task.fixed){
        if(!iso(old.start)||!iso(old.end)||!c.working(old.start)||!c.working(old.end))refuse(task);
        const locked=cal.coord(old.start);
        if((backward?locked>start:locked<start)||cal.date(locked+task.width)!==old.end)refuse(task);
        start=locked;
      }
      // The CWS allocator does not exclude project shutdowns inside a range.
      // Slide the entire task to a continuous slot outside them.
      for(const block of closures){
        if(cal.date(start)>block.end||cal.date(start+task.width)<block.start)continue;
        if(task.fixed)refuse(task);
        start=backward?cal.coord(block.start)-task.width-1:cal.coord(block.end)+1;
      }
      task.start=start;
      const next={...old,start:cal.date(start),end:cal.date(start+task.width),workdays:task.duration,explicitRange:true};
      if(next.start!==old.start||next.end!==old.end)changed.push(task.id);
      if(!task.fixed)sched[task.id]=next;
    }
    const rows=index.rows.map(row=>{
      const task=index.byId.get(String(row.id));
      if(summary(row))return row;
      const sc=sched[task.id];
      return {...row,duration:sc.workdays??length(c,row,sc),unscheduled:false};
    });
    const planned=hierarchy().summarize({rows,sched},c.working);
    return {model:{...source,...planned},changed,fixed:order.filter(t=>t.fixed).length};
  }

  function insert(c,block,options){
    const existing=c.model._previewOnly?c.state.ganttV2?.byProject?.[c.pid]||{rows:[],sched:{}}:c.model;
    const used=new Set(existing.rows.map(r=>String(r.id))),ids=new Map(),offsets=new Map(),roster=resources(c);
    let unavailable=0;
    const suffix=crypto.randomUUID().slice(0,12);
    for(const r of list(block.rows)){
      if(!/^t[1-9]\d*$/.test(r.id)||ids.has(r.id))fail(c,dependency);
      let id='R17-'+suffix+'-'+r.id;
      while(used.has(id))id+='x';
      ids.set(r.id,id);used.add(id);offsets.set(id,r.offset||0);
    }
    const rows=block.rows.map(r=>{
      if(r.parent&&!ids.has(r.parent))fail(c,dependency);
      const id=ids.get(r.id),parent=ids.get(r.parent)||'';
      const edges=engine().parse(r.predecessor).map(e=>{
        if(!ids.has(e.id))fail(c,dependency);
        return {...e,id:ids.get(e.id)};
      });
      const base={id,parent,name:text(r.name),department:text(r.department),colorKey:/^c\d+$/.test(r.colorKey)?r.colorKey:'c1',
        locked:false,progress:0,predecessor:engine().encode(edges),predecessorExplicit:true};
      if(summary(r))return {...base,type:'summary'};
      const manual=options.hours&&Number.isFinite(r.hours)&&r.hours>=0&&!r.milestone;
      base.resourceId='';
      unavailable+=copyResources(c,r,base,roster,options);
      const hours=manual?r.hours:0;
      return {...base,type:'task',status:'Niet gestart',duration:r.duration,milestone:!!r.milestone,
        barShape:['capsule','rectangle'].includes(r.barShape)?r.barShape:'rounded',
        hoursMode:manual?'manual':'auto',hoursSource:manual?'manual':'project-dept-hours',manualHours:hours,hours};
    });
    const index=tree(c,{rows});
    for(const node of index.byId.values())node.row.level=node.depth;
    const result=schedule(c,{rows:index.rows,sched:{}},{...options,offsets,fresh:true});
    const model={...existing,rows:[...existing.rows,...result.model.rows],sched:{...existing.sched,...result.model.sched}};
    return {...result,model,unavailable};
  }
  // Dedicated account screen, isolated by the preferences API's company/user
  // keys. The local demo never calls that API. Local copies stay separate.
  const key=c=>c.key('gantt-templates-r17');
  const company=c=>root.parent?.CWSCompany;
  const remote=c=>c.CWS.storageStatus?.mode==='api'&&!c.CWS.storageStatus?.localTestMode&&!!company(c)?.fetch;
  const localRecords=c=>list(JSON.parse(root.localStorage.getItem(key(c))||'[]'));
  const sharedRecords=c=>list((c.CWS.getState?.()||c.state).templates?.ganttBlocks);
  const admin=c=>!!c.CWS.hasPermission?.('admin_settings')&&company(c)?.moduleAllowed?.('instellingen')!==false;
  const allowed=c=>{
    const user=c.CWS.getCurrentUser?.()||{},status=c.CWS.storageStatus;
    return !!(c.pid&&c.editable&&!c.guest&&!c.model._readOnly&&c.valid?.()!==false&&user.accessScope!=='projects'&&
      user.active!==false&&user.active!==0&&!company(c)?.planningOnly?.()&&
      !user.supportReadOnly&&!user.supportSessionId&&!status?.projectAccessChanged&&!status?.accessMissing&&
      !company(c)?.get?.()?.supportSession&&c.CWS.hasPermission?.('edit_planning',{projectId:c.pid})!==false);
  };
  const denied='Je kunt deze planning niet bewerken.|You cannot edit this schedule.|Sie können diese Planung nicht bearbeiten.';
  const conflict='De templates zijn intussen gewijzigd. Open dit venster opnieuw.|Templates changed. Please reopen this dialog.|Vorlagen wurden geändert. Bitte erneut öffnen.';
  const offline='Mijn online templates zijn niet beschikbaar. Kies indien nodig opslag in deze browser.|Online templates unavailable. You can choose storage in this browser.|Online-Vorlagen nicht verfügbar. Bei Bedarf in diesem Browser speichern.';
  const localError='Controleer de opslagruimte en browserinstellingen.|Check storage space and browser settings.|Speicherplatz und Browsereinstellungen prüfen.';
  const oversized='Deze verzameling is te groot voor je online profiel. Kies opslag in deze browser.|These templates exceed your online profile size. Choose browser storage.|Die Sammlung ist zu groß für Ihr Online-Profil. Im Browser speichern.';
  async function prefs(c,body){
    const reply=await company(c).fetch('/api/preferences?screen=gantt-templates-r17',{
      method:body?'PUT':'GET',credentials:'same-origin',cache:'no-store',
      headers:{'Content-Type':'application/json'},...(body?{body}:{})
    });
    if(reply.status===409)fail(c,conflict);
    if(!reply.ok)fail(c,offline);
    const data=await reply.json();
    if(!Number.isSafeInteger(data.version))fail(c,offline);
    return data;
  }
  async function loadPersonal(c){
    if(!allowed(c)||!remote(c))fail(c,denied);
    const {version,settings}=await prefs(c);
    let records=settings?.templates||[];
    if(typeof records==='string'&&records.startsWith('gz:')){
      const bytes=Uint8Array.from(atob(records.slice(3)),ch=>ch.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      records=await new Response(stream).json();
    }
    if(!Array.isArray(records))fail(c,offline);
    return {version,records};
  }
  async function personalBody(c,version,records){
    const wrap=templates=>JSON.stringify({version,settings:{templates}});
    const plain=wrap(records);
    if(new Blob([plain]).size<=65536)return plain;
    if(!root.CompressionStream)fail(c,oversized);
    const stream=new Blob([JSON.stringify(records)]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    if(bytes.length>49100)fail(c,oversized);
    return wrap('gz:'+btoa(String.fromCharCode(...bytes)));
  }
  function change(c,records,item,remove){
    if(remove){
      const current=records.find(r=>r.id===item.id);
      if(!current||JSON.stringify(current)!==JSON.stringify(item))fail(c,conflict);
      return records.filter(r=>r.id!==item.id);
    }
    if(records.some(r=>text(r.name).toLowerCase()===item.name.toLowerCase()))
      fail(c,'Deze naam bestaat al. Kies een andere naam.|This name already exists. Choose a different name.|Dieser Name ist bereits vergeben.');
    return [...records,item];
  }
  async function persist(c,scope,item,remove=false){
    if(!allowed(c))fail(c,denied);
    if(scope==='company'){
      if(!admin(c))fail(c,denied);
      const result=c.CWS.mutate('template_changed',{templateId:item.id},draft=>{
        draft.templates||={};
        draft.templates.ganttBlocks=change(c,list(draft.templates.ganttBlocks),item,remove);
      });
      if(!result?.ok)throw Error(result?.errors?.[0]||tr(c,denied));
    }else if(scope==='personal'){
      if(!remote(c))fail(c,offline);
      const owner=key(c),{version,records}=await loadPersonal(c);
      const body=await personalBody(c,version,change(c,records,item,remove));
      if(!remote(c)||owner!==key(c)||!allowed(c))fail(c,denied);
      await prefs(c,body);
    }else if(scope==='local'){
      const records=change(c,localRecords(c),item,remove);
      try{root.localStorage.setItem(key(c),JSON.stringify(records));}catch{fail(c,localError);}
    }else fail(c,denied);
  }

  const legend={
    personal:'Mijn templates|My templates|Meine Vorlagen',
    local:'Mijn templates in deze browser|My templates in this browser|Meine Vorlagen in diesem Browser',
    company:'Bedrijfstemplates|Company templates|Firmenvorlagen',
    settings:'Fasen uit Instellingen|Phases from Settings|Phasen aus den Einstellungen'
  };
  function extras(c,checked){
    const assignments=company(c)?.resourcesAllowed?.()!==false&&c.CWS.hasPermission?.('view_resources')!==false&&c.CWS.hasPermission?.('planning_assign')!==false;
    const choice=(k,label)=>'<label style="display:flex;align-items:center;gap:6px"><input style="width:auto;min-height:auto" type="checkbox" name="'+k+'" '+(checked?'checked':'')+'>'+tr(c,label)+'</label>';
    return '<div class="r17-fields">'+(assignments?choice('people','Werknemers|Employees|Mitarbeiter')+choice('equipment','Machines en middelen|Machines and equipment|Maschinen und Betriebsmittel'):'')+
      choice('hours','Taakuren overnemen|Copy task hours|Aufgabenstunden übernehmen')+'</div>';
  }
  const opts=el=>Object.fromEntries(['people','equipment','hours'].map(k=>[k,el.querySelector('[name="'+k+'"]')?.checked]));
  const note=(c,count,message)=>count?'<p class="r17-muted">'+count+' · '+tr(c,message)+'</p>':'';
  const unavailable='Onbekende of inactieve resources overgeslagen.|Unknown or inactive resources skipped.|Unbekannte oder inaktive Ressourcen übersprungen.';
  const cancel=c=>'<button type="button" data-close>'+tr(c,'Annuleren|Cancel|Abbrechen')+'</button>';
  const main=(c,label)=>'<button type="button" class="r17-primary" id="r17TplSubmit">'+tr(c,label)+'</button>';
  const alert='<p role="alert" class="r17-error" id="r17TplError"></p>';
  const saveLabel='Template opslaan|Save as template|Als Vorlage speichern';
  const insertLabel='Template invoegen|Insert template|Vorlage einfügen';
  function saveDialog(c){
    const scopes=[...(remote(c)?['personal']:[]),'local',...(admin(c)?['company']:[])];
    const dialog=c.dialog(tr(c,saveLabel),
      '<div class="r17-fields"><label>'+tr(c,'Naam|Name|Name')+'<input id="r17TplName" maxlength="100" required autocomplete="off"></label>'+
      '<label>'+tr(c,'Bewaren in|Save in|Speichern in')+'<select id="r17TplScope">'+scopes.map(k=>'<option value="'+k+'">'+tr(c,legend[k])+'</option>').join('')+'</select></label>'+
      '<label>'+tr(c,'Inhoud|Contents|Inhalt')+'<select id="r17TplPart"><option value="all">'+tr(c,'Hele planning|Entire schedule|Gesamter Plan')+'</option>'+
      '<option value="selection" '+(!c.ids.length?'disabled':'')+'>'+tr(c,'Selectie met subtaken|Selection with subtasks|Auswahl mit Teilaufgaben')+' ('+c.ids.length+')</option></select></label></div>'+
      extras(c,false)+'<p class="r17-muted">'+tr(c,'Datums, voortgang, notities en losse boekingen blijven bij het bronproject. De nieuwe taken starten op 0%.|Dates, progress, notes and separate bookings stay with the source project. New tasks start at 0%.|Termine, Fortschritt, Notizen und einzelne Buchungen bleiben beim Ausgangsprojekt. Neue Aufgaben starten bei 0 %.')+
      '</p><div class="r17-card" id="r17TplPreview" aria-live="polite"></div>'+alert,cancel(c)+main(c,'Opslaan|Save|Speichern'));
    const get=id=>dialog.querySelector('#r17Tpl'+id),error=get('Error'),submit=get('Submit'),preview=get('Preview');
    const capture=()=>build(c,c.model,get('Part').value==='selection'?c.ids:[],opts(dialog));
    let busy=false;
    function update(){
      error.textContent='';submit.disabled=busy;
      try{
        const {rows,dropped,unavailable:missing}=capture();
        preview.innerHTML='<strong>'+rows.filter(summary).length+' '+tr(c,'fasen|phases|Phasen')+' · '+rows.filter(r=>!summary(r)).length+' '+tr(c,'taken|tasks|Aufgaben')+'</strong>'+
          '<p>'+c.esc(rows.slice(0,5).map(r=>r.name).join(' · '))+(rows.length>5?' …':'')+'</p>'+
          note(c,dropped,'Koppelingen buiten de selectie worden weggelaten.|Links outside the selection will be omitted.|Verknüpfungen außerhalb der Auswahl entfallen.')+
          note(c,missing,unavailable);
      }catch(e){submit.disabled=true;preview.replaceChildren();error.textContent=e.message;}
    }
    dialog.onchange=update;
    submit.onclick=async()=>{
      if(busy||!get('Name').reportValidity())return;
      const name=text(get('Name').value),scope=get('Scope').value;
      if(!name){error.textContent=tr(c,'Geef de template een naam.|Name your template.|Benennen Sie die Vorlage.');return;}
      try{
        busy=submit.disabled=true;
        const {rows}=capture();
        await persist(c,scope,{id:crypto.randomUUID(),name,rows});
        if(dialog.open===false)return;
        c.close();c.toast(tr(c,'Template bewaard|Template saved|Vorlage gespeichert')+' · '+name);
      }catch(e){error.textContent=e.message;busy=submit.disabled=false;}
    };
    update();get('Name').focus();return dialog;
  }
  function defaultDate(c,backward){
    const p=c.state.projects?.byId?.[c.pid]||{};
    const raw=backward?p.deadline||p.deliveryDate||p.endDate||p.end:p.startDate||p.start;
    const value=text(raw).replace(/^(\d\d)[-/.](\d\d)[-/.](\d{4})$/,'$3-$2-$1');
    return iso(value)?value:bounds(c.model.rows,c.model.sched)[backward?'end':'start']||new Date().toISOString().slice(0,10);
  }
  function previewHtml(c,plan){
    const {model,changed}=plan,set=new Set(changed),rows=model.rows.filter(r=>set.has(String(r.id)));
    const fmt=new Intl.DateTimeFormat(c.t('nl-NL','en-GB','de-DE'),{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
    const day=d=>fmt.format(new Date(d+'T00:00:00Z'));
    const dates=sc=>iso(sc?.start)&&iso(sc.end)?day(sc.start)+(sc.end===sc.start?'':' – '+day(sc.end)):'—';
    const selected=bounds(rows,model.sched);
    const details=rows.map(r=>'<div class="r17-card"><strong>'+c.esc(r.name)+'</strong><div>'+
      (c.model.sched?.[r.id]?'<span class="r17-muted">'+c.esc(dates(c.model.sched[r.id]))+' → </span>':'')+c.esc(dates(model.sched[r.id]))+'</div></div>').join('');
    const warnings=root.CWSAssistant17?.analyze(c,model,set)||[];
    return '<p><strong>'+rows.length+' '+tr(c,'taken|tasks|Aufgaben')+'</strong> · '+dates(selected)+'</p>'+
      note(c,plan.fixed,'Taken met vaste datums blijven staan.|Tasks with fixed dates stay put.|Aufgaben mit festen Terminen bleiben unverändert.')+
      note(c,plan.unavailable,unavailable)+(warnings.length?'<details><summary>'+tr(c,'Aandachtspunten|Points to review|Hinweise')+' ('+warnings.length+')</summary>'+
        warnings.map(x=>'<p>'+c.esc(x.title)+' · '+c.esc(x.detail)+' '+c.esc(x.suggestion)+'</p>').join('')+'</details>':'')+
      '<div class="r17-list" style="max-height:30vh;overflow:auto">'+details+'</div>';
  }
  // Each template has a private ID space. Remap references before joining blocks,
  // so an omitted predecessor can never bind to a different phase by accident.
  function combine(c,parts){
    const rows=[],duplicates=new Set();
    const seen=new Set((c.model._previewOnly?[]:c.model.rows).filter(summary).map(r=>text(r.name).toLowerCase()));
    let dropped=0;
    for(const {block,roots} of parts){
      const ids=new Map(),index=tree(c,{rows:block.rows});
      for(const node of index.byId.values()){
        if(node.parentId?!ids.has(node.parentId):!roots.has(node.id))continue;
        ids.set(node.id,'t'+(rows.length+ids.size+1));
      }
      const kept=index.rows.filter(row=>ids.has(row.id));
      const start=kept.reduce((v,r)=>summary(r)?v:Math.min(v,r.offset||0),Infinity);
      for(const row of kept){
        const copy={...row,id:ids.get(row.id),parent:ids.get(row.parent)||''};
        if(summary(row)){
          const key=text(row.name).toLowerCase();
          if(seen.has(key))duplicates.add(text(row.name));
          seen.add(key);
        }else{
          copy.offset=(row.offset||0)-start;
          const edges=[];
          for(const edge of engine().parse(row.predecessor)){
            if(!index.byId.has(edge.id))fail(c,dependency);
            if(!ids.has(edge.id)){dropped++;continue;}
            edges.push({...edge,id:ids.get(edge.id)});
          }
          copy.predecessor=engine().encode(edges);
        }
        rows.push(copy);
      }
    }
    if(!rows.some(r=>!summary(r)))fail(c,noTasks);
    return {rows,duplicates:[...duplicates],dropped};
  }
  function phaseChoices(c,dialog){
    const doc=dialog.ownerDocument,extra=dialog.querySelector('#r17TplStandard');
    const standards=c.generateTemplate?list(c.state.templates?.taskSets).filter(s=>!s.inactive&&s.phases?.length):[];
    for(const item of standards){
      const option=doc.createElement('option');option.value=item.id;option.textContent=item.name;extra.append(option);
    }
    let previous;
    function generated(id){
      const model=c.generateTemplate(id);
      if(model._generationErrors?.length)throw Error(model._generationErrors.join(' '));
      return build(c,model,[],opts(dialog));
    }
    function choose(block,container,key){
      const host=dialog.querySelector('#r17Tpl'+container);
      if(host.dataset.choice!==key){
        host.replaceChildren();
        const roots=block.rows.filter(r=>!r.parent);
        for(const row of roots){
          const label=doc.createElement('label'),input=doc.createElement('input');
          label.style.cssText='display:flex;align-items:center;gap:6px;overflow-wrap:anywhere';
          input.type='checkbox';input.checked=true;input.value=row.id;input.style.cssText='width:auto;min-height:auto';
          label.append(input,doc.createTextNode(row.name));host.append(label);
        }
        host.dataset.choice=key;
      }
      return {block,roots:new Set([...host.querySelectorAll('input:checked')].map(i=>i.value))};
    }
    return entry=>{
      const settings=entry.scope==='settings',allowExtra=!settings&&standards.length>0;
      if(previous!==entry){
        previous=entry;extra.value='';
        for(const host of dialog.querySelectorAll('[data-choice]'))delete host.dataset.choice;
      }
      extra.parentElement.hidden=!allowExtra;
      const more=dialog.querySelector('#r17TplAdditional');
      more.hidden=!allowExtra||!extra.value;
      const parts=[choose(settings?generated(entry.item.id):entry.item,'Phases','main')];
      if(!more.hidden)parts.push(choose(generated(extra.value),'Additional',extra.value));
      return combine(c,parts);
    };
  }
  function scheduleDialog(c,inserting){
    const label=inserting?insertLabel:'Automatisch plannen|Automatic scheduling|Automatisch planen';
    const dialog=c.dialog(tr(c,label),
      (inserting?'<div class="r17-fields"><label>'+tr(c,'Template|Template|Vorlage')+'<select id="r17TplPick"></select></label></div>'+
        '<details open><summary>'+tr(c,'Fasen en losse taken|Phases and standalone tasks|Phasen und einzelne Aufgaben')+'</summary>'+
        '<div id="r17TplPhases" style="max-height:14vh;overflow:auto"></div></details>'+
        '<label>'+tr(c,'Standaardfasen toevoegen|Add standard phases|Standardphasen hinzufügen')+
        '<select id="r17TplStandard"><option value="">'+tr(c,'Geen extra fasen|No extra phases|Keine zusätzlichen Phasen')+'</option></select></label>'+
        '<div id="r17TplAdditional" style="max-height:14vh;overflow:auto" hidden></div>'+
        '<div class="r17-muted" id="r17TplInfo" role="status"></div><p>'+tr(c,'De nieuwe regels komen onder de bestaande planning. Alleen opgeslagen keuzes kunnen worden overgenomen.|New rows follow the existing schedule. Only options saved with the template can be copied.|Neue Zeilen werden unten eingefügt. Nur gespeicherte Optionen können übernommen werden.')+'</p>'+extras(c,true):'')+
      '<div class="r17-fields"><label>'+tr(c,'Planrichting|Direction|Planungsrichtung')+'<select id="r17TplDirection"><option value="forward">'+tr(c,'Vanaf startdatum|From start date|Ab Startdatum')+
      '</option><option value="backward">'+tr(c,'Terug vanaf opleverdatum|Back from delivery date|Rückwärts ab Fertigstellung')+'</option></select></label>'+
      '<label><span id="r17TplDateLabel">'+tr(c,'Startdatum|Start date|Startdatum')+'</span><input id="r17TplAnchor" type="date" required value="'+defaultDate(c,false)+'"></label></div>'+
      '<label style="display:flex;gap:6px;align-items:center"><input style="width:auto;min-height:auto" id="r17TplSpacing" type="checkbox" checked>'+tr(c,'Onderlinge afstanden behouden|Keep relative spacing|Abstände beibehalten')+'</label>'+
      '<p class="r17-muted">'+tr(c,'Werkdagen, koppelingen en projectsluitingen tellen mee. Zonder afstanden worden taken zo vroeg of zo laat mogelijk gepland.|Working days, dependencies and shutdowns apply. Without spacing, tasks are scheduled as early or late as possible.|Arbeitstage, Abhängigkeiten und Sperrzeiten werden berücksichtigt. Ohne Abstände werden Aufgaben frühest- oder spätestmöglich geplant.')+'</p>'+
      '<div id="r17TplPreview" aria-live="polite"></div>'+alert,
      (inserting?'<button id="r17TplRemove" type="button" hidden>'+tr(c,'Template verwijderen|Delete template|Vorlage löschen')+'</button>':'')+cancel(c)+main(c,inserting?'Invoegen|Insert|Einfügen':'Planning toepassen|Apply schedule|Plan übernehmen'));
    const get=id=>dialog.querySelector('#r17Tpl'+id),submit=get('Submit'),remove=get('Remove'),pick=get('Pick'),error=get('Error'),preview=get('Preview');
    const choices=inserting?phaseChoices(c,dialog):null;
    const records=[];
    let plan=null,busy=false,confirm=false;
    function add(scope,items){
      if(!items.length)return;
      const group=dialog.ownerDocument.createElement('optgroup');group.label=tr(c,legend[scope]);
      for(const item of items){
        const option=dialog.ownerDocument.createElement('option');
        option.textContent=item.name;option.value=String(records.length);records.push({scope,item});group.append(option);
      }
      pick.append(group);
      if(pick.selectedIndex<0)pick.selectedIndex=0;
    }
    const selected=()=>pick&&pick.selectedIndex>=0?records[Number(pick.value)]:null;
    function update(){
      if(busy)return;
      plan=null;submit.disabled=true;error.textContent='';preview.replaceChildren();
      const entry=selected();
      if(remove){
        confirm=false;remove.textContent=tr(c,'Template verwijderen|Delete template|Vorlage löschen');
        remove.hidden=!entry||entry.scope==='settings'||(entry.scope==='company'&&!admin(c));
      }
      try{
        const options={anchor:get('Anchor').value,backward:get('Direction').value==='backward',spacing:get('Spacing').checked};
        if(inserting){
          if(!entry)fail(c,'Sla eerst een template op.|Save a template first.|Speichern Sie zuerst eine Vorlage.');
          const block=choices(entry);
          plan=insert(c,block,{...options,...opts(dialog)});
          plan.duplicates=block.duplicates;plan.dropped=block.dropped;
        }else plan=schedule(c,c.model,options);
        if(!plan.changed.length)fail(c,'De datums blijven gelijk.|Dates are unchanged.|Termine bleiben unverändert.');
        const conflicts=plan.duplicates?.length?'<p role="status">'+tr(c,'Dubbele fasen bij invoegen|Duplicate phases on insertion|Doppelte Phasen beim Einfügen')+' · '+c.esc(plan.duplicates.join(', '))+'</p>':'';
        preview.innerHTML=conflicts+note(c,plan.dropped,'Koppelingen naar niet-geselecteerde fasen of taken vervallen.|Links to unselected phases or tasks will be omitted.|Verknüpfungen zu nicht ausgewählten Phasen oder Aufgaben entfallen.')+previewHtml(c,plan);
        submit.disabled=false;
      }catch(e){plan=null;error.textContent=e.message;}
    }
    dialog.onchange=e=>{
      if(e.target===get('Direction')){
        const back=e.target.value==='backward';
        get('DateLabel').textContent=tr(c,back?'Opleverdatum|Delivery date|Fertigstellung':'Startdatum|Start date|Startdatum');
        get('Anchor').value=defaultDate(c,back);
      }
      update();
    };
    submit.onclick=()=>{
      if(!plan||busy||!get('Anchor').reportValidity())return;
      if(!allowed(c)){error.textContent=tr(c,denied);return;}
      const result=c.save(plan.model,tr(c,inserting?'Template ingevoegd|Template inserted|Vorlage eingefügt':'Planning bijgewerkt|Schedule updated|Plan aktualisiert'));
      if(result?.ok===false)error.textContent=result.errors?.[0]||tr(c,denied);
    };
    if(inserting){
      remove.onclick=async()=>{
        if(busy||!selected())return;
        if(!confirm){
          confirm=true;remove.textContent=tr(c,'Verwijderen bevestigen|Confirm deletion|Löschen bestätigen');return;
        }
        const {scope,item}=selected();
        busy=remove.disabled=submit.disabled=true;
        try{
          await persist(c,scope,item,true);
          if(dialog.open===false)return;
          pick.options[pick.selectedIndex].remove();busy=remove.disabled=false;update();
        }catch(e){busy=remove.disabled=false;update();error.textContent=e.message;}
      };
      try{add('local',localRecords(c));}catch{get('Info').textContent=tr(c,localError);}
      add('company',sharedRecords(c));
      if(c.generateTemplate)add('settings',list(c.state.templates?.taskSets).filter(s=>!s.inactive&&s.phases?.length));
      if(remote(c)){
        const owner=key(c);
        get('Info').textContent=tr(c,'Mijn templates laden…|Loading my templates…|Meine Vorlagen werden geladen…');
        loadPersonal(c).then(({records:items})=>{
          if(dialog.open===false||owner!==key(c)||!allowed(c))return;
          const empty=!selected();add('personal',items);get('Info').textContent='';
          if(empty)update();
        }).catch(()=>{get('Info').textContent=tr(c,offline);});
      }
    }
    update();return dialog;
  }
  function open(c,mode){
    if(!allowed(c)){c.toast(tr(c,denied),'warn');return;}
    return mode==='saveTemplate'?saveDialog(c):scheduleDialog(c,mode==='insertTemplate');
  }
  root.CWSTemplates17=Object.freeze({open,build,combine,insert,schedule,persist,loadPersonal});
})(typeof window==='undefined'?globalThis:window);
