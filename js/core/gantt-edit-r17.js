/* Gantt editing. Each command constructs one detached patch. The host checks
   project identity and permissions again before committing to native history. */
(function(root){
  "use strict";
  const G=root.CWS_GanttR02;
  const copy=v=>JSON.parse(JSON.stringify(v));
  const phase=r=>r?.type==="summary"||r?.type==="phase";
  const round=v=>Math.round(v*1e6)/1e6;
  const selected=ctx=>{
    const ids=new Set(ctx.ids.map(String));
    return ctx.model.rows.filter(r=>ids.has(String(r.id)));
  };
  const error=message=>{throw new Error(message);};
  const fixed=(ctx,r)=>ctx.t("Ontgrendel eerst","First unlock","Zuerst entsperren")+" · "+(r.name||r.id);
  const number=(s,max,ctx,min=0,integer=false)=>{
    const str=String(s??"").trim().replace(",",".");
    const v=Number(str);
    if(!/^\d+(?:\.\d+)?$/.test(str)||v<min||v>max||(integer&&!Number.isInteger(v)))
      error(ctx.t("Ongeldig getal","Invalid number","Ungültige Zahl")+" · "+str+" ("+min+"–"+max+")");
    return v;
  };
  function permitted(ctx){
    return !!(ctx.pid && ctx.editable && !ctx.guest && !ctx.model._readOnly);
  }
  function check(ctx,r){
    if(!permitted(ctx)||ctx.CWS?.hasPermission?.("edit_planning",{projectId:ctx.pid,departmentId:r.department})===false)
      error(ctx.t("Geen bewerkrechten.","No editing permission.","Keine Bearbeitungsrechte."));
  }
  function freshId(rows){
    const used=new Set(rows.map(r=>String(r.id)));
    let n=1;
    return ()=>{while(used.has("T17-"+n))n++;return "T17-"+n++;};
  }
  function validate(before,after,ctx){
    if(!before?.rows?.some(r=>r.locked||r.datesLocked))return "";
    const rows=new Map((after?.rows||[]).map(r=>[String(r.id),r]));
    const groups=before.rows.filter(r=>phase(r)&&(r.locked||r.datesLocked));
    const inherited=new Map();
    if(groups.length){
      // Phase dates are derived. Protect the member tasks too, including
      // operations initiated via the older Gantt toolbar and context menus.
      const a=root.CWS_GanttHierarchy.tree(before),b=root.CWS_GanttHierarchy.tree(after);
      for(const group of groups){
        const id=String(group.id),old=a.byId.get(id),next=b.byId.get(id);
        if(!old||!next)return fixed(ctx,group);
        const children=a.rows.slice(old.index+1,old.end+1),members=new Set(children.map(row=>String(row.id)));
        if(members.size!==next.end-next.index||
          b.rows.slice(next.index+1,next.end+1).some(row=>!members.has(String(row.id))))return fixed(ctx,group);
        for(const child of children)if(!inherited.get(child.id)?.locked)inherited.set(child.id,group);
      }
    }
    for(const old of before.rows){
      const group=inherited.get(old.id);
      if(!old.locked&&!old.datesLocked&&!group)continue;
      const r=rows.get(String(old.id));
      const a=before.sched?.[old.id]||{},b=after?.sched?.[old.id]||{};
      if(!r||phase(old)!==phase(r)||!!r.milestone!==!!old.milestone||!!old.unscheduled!==!!r.unscheduled||
        a.start!==b.start||a.end!==b.end||Number(a.workdays??old.duration??0)!==Number(b.workdays??r.duration??0))
        return fixed(ctx,group||old);
      if(!old.locked&&!group?.locked)continue;
      // Ignore display numbering, derived phase totals and update timestamps.
      const fields=["name","parent","predecessor","department","resourceId","status","notes","feedback","why","colorKey",
        "hoursMode","hoursSource","barShape","dailyHoursOverrides","taskFileIds","allocationWeight","dailyHoursBaseWeight"];
      if(fields.some(k=>JSON.stringify(old[k]??"")!==JSON.stringify(r[k]??""))||
        ["manualHours","hours","progress"].some(k=>Number(old[k]??0)!==Number(r[k]??0)))return fixed(ctx,group?.locked?group:old);
    }
    return "";
  }
  function progress(row,v){
    row.progress=v;row.progressUpdatedAt=new Date().toISOString();
    if(!row.status||["Gereed","In uitvoering","Niet gestart"].includes(row.status))
      row.status=v===100?"Gereed":v?"In uitvoering":"Niet gestart";
  }
  function batch(ctx,changes){
    const ids=new Set(ctx.ids.map(String)),model=copy(ctx.model);
    if(!changes.lock&&changes.progress===""&&changes.hours===""&&!changes.resource&&!changes.department)
      error(ctx.t("Kies ten minste één wijziging.","Choose at least one change.","Mindestens eine Änderung auswählen."));
    for(const r of model.rows.filter(r=>ids.has(String(r.id)))){
      check(ctx,r);
      if(changes.lock){r.locked=changes.lock==="task";r.datesLocked=changes.lock==="dates";}
      if(changes.progress!=="")progress(r,number(changes.progress,100,ctx));
      if(changes.hours!=="")setHours(ctx,r,changes.hours);
      if(changes.resource)r.resourceId=changes.resource==="-"?"":changes.resource;
      if(changes.department)r.department=changes.department;
      check(ctx,r);
    }
    return {model,ids:[]};
  }
  function setHours(ctx,row,raw){
    if(phase(row)||row.milestone)error(ctx.t("Kies alleen uitvoerbare taken voor uren.","Only work tasks can receive hours.","Stunden nur für Arbeitsaufgaben eingeben."));
    if(Object.keys(row.dailyHoursOverrides||{}).length)error(ctx.t("Controleer eerst de dagcorrecties in Capaciteit.","Review daily adjustments in Capacity first.","Tageskorrekturen zuerst unter Kapazität prüfen.")+" · "+row.name);
    row.manualHours=row.hours=number(raw,1e7,ctx);
    row.hoursMode=row.hoursSource="manual";delete row.dailyHoursBaseWeight;
  }
  function splitDays(ctx,r){
    check(ctx,r);
    if(r.locked||r.datesLocked)error(fixed(ctx,r));
    const s=ctx.model.sched[r.id]||{};
    const days=G.dates(s.start,s.end,ctx.working);
    if(phase(r)||r.milestone||days.length<2||ctx.model.rows.some(child=>String(child.parent)===String(r.id)))
      error(ctx.t("Kies één eindtaak met minstens twee werkdagen.","Choose one leaf task spanning at least two working days.","Eine Einzelaufgabe mit mindestens zwei Arbeitstagen wählen."));
    if(Object.keys(r.dailyHoursOverrides||{}).some(d=>!days.includes(d))||
       (ctx.state.planningAssignments||[]).some(a=>a.status!=="geannuleerd"&&String(a.sourceProjectId||a.projectId)===String(ctx.pid)&&String(a.sourceTaskId||a.ganttTaskId)===String(r.id)))
      error(ctx.t("Controleer eerst gekoppelde planbordregels of uren buiten werkdagen.","Review linked board assignments or nonworking day hours first.","Zuerst verknüpfte Plantafelzeilen oder Stunden an arbeitsfreien Tagen prüfen."));
    return days;
  }
  function split(ctx,id,firstDays,restart){
    const model=copy(ctx.model),i=model.rows.findIndex(r=>r.id===id),first=model.rows[i];
    const days=splitDays(ctx,first),n=number(firstDays,days.length-1,ctx,1,true),left=days.length-n;
    if(!G.isoDate(restart)||restart<=days[n-1]||!ctx.working(restart))
      error(ctx.t("Kies een latere werkdag voor de hervatting.","Choose a later working day to resume.","Einen späteren Arbeitstag für die Fortsetzung wählen."));
    const gap=G.dates(days[n-1],restart,ctx.working).length-2;
    if(gap>3650)error(ctx.t("Onderbreking te lang.","Break too long.","Unterbrechung zu lang."));
    const second=copy(first);
    second.id=freshId(model.rows)();second.name=first.name+" · "+ctx.t("vervolg","continued","Fortsetzung");
    delete second.taskFileIds;
    second.splitFrom=first.splitFrom||first.id;
    first.duration=first.days=n;second.duration=second.days=left;
    // Finish constraints refer to the end of the last part. Start constraints
    // stay attached to the original task ID. The gap is a real working-day lag.
    const incoming=G.parse(first.predecessor);
    first.predecessor=G.encode(incoming.filter(p=>p.type[1]==="S"));
    second.predecessor=G.encode([{id:first.id,type:"FS",lag:gap},...incoming.filter(p=>p.type[1]==="F")]);
    for(const row of model.rows){
      const links=G.parse(row.predecessor);
      const outgoing=links.filter(p=>p.id===String(id)&&p.type[0]==="F");
      if(!outgoing.length)continue;
      check(ctx,row);
      for(const p of outgoing)p.id=second.id;
      row.predecessor=G.encode(links);
    }
    const a=days.slice(0,n),b=[restart];
    for(let k=1;k<left;k++)b.push(G.shift(b[k-1],1,ctx.working));
    const oldOverrides=first.dailyHoursOverrides||{},manual=/^(manual|handmatig|manual-override|task-hours)$/i.test(first.hoursMode||first.hoursSource);
    const hours=Number(first.manualHours??first.hours??0);
    const weight=Number(first.dailyHoursBaseWeight??first.allocationWeight??first.weight??days.length);
    const portion=(value,part)=>{const initial=round(value*n/days.length);return part?value-initial:initial;};
    [first,second].forEach((row,part)=>{
      const dates=part?b:a;
      model.sched[row.id]={...model.sched[id],start:dates[0],end:dates.at(-1),workdays:dates.length,explicitRange:true};
      const entries=dates.flatMap((d,k)=>{
        const source=days[(part?n:0)+k];
        return Object.hasOwn(oldOverrides,source)?[[d,oldOverrides[source]]]:[];
      });
      if(entries.length)row.dailyHoursOverrides=Object.fromEntries(entries);
      else delete row.dailyHoursOverrides;
      if(manual){
        if(first.manualHours!==null||first.hours!==null)row.manualHours=row.hours=round(portion(hours,part));
      }else if(first.dailyHoursBaseWeight!=null||first.allocationWeight!=null||first.weight!=null){
        row.dailyHoursBaseWeight=round(portion(weight,part));
      }
    });
    // The existing store resets manual daily overrides when its base changes.
    // Avoid losing any such correction. Auto hours retain their weighted share.
    if(manual&&Object.keys(first.dailyHoursOverrides||{}).length&&first.manualHours!==hours)
      error(ctx.t("Controleer eerst de handmatige dagcorrecties in het eerste deel.","Review manual day adjustments in the first part first.","Manuelle Tageskorrekturen im ersten Teil zuerst prüfen."));
    model.rows.splice(i+1,0,second);
    return {model,ids:[second.id],first,second,gap};
  }
  function buffer(ctx,id,parentId,lag){
    const model=copy(ctx.model),r=model.rows.find(row=>row.id===id),s=model.sched[id];
    check(ctx,r);
    if(r.locked||r.datesLocked)error(fixed(ctx,r));
    const links=G.parse(r.predecessor);
    let rel=links.find(p=>p.id===parentId);
    if(!rel){rel={id:parentId,type:"FS"};links.push(rel);}
    rel.lag=number(lag,3650,ctx,0,true);
    const p=model.sched[parentId];
    if(!s?.start||!s.end||!p?.start||!p.end||phase(r)||String(id)===String(parentId))
      error(ctx.t("Kies twee ingeplande taken.","Choose two scheduled tasks.","Zwei eingeplante Aufgaben wählen."));
    r.predecessor=G.encode(links);
    const days=r.milestone?0:Math.max(1,G.dates(s.start,s.end,ctx.working).length);
    const start=G.shift(rel.type[0]==="F"?p.end:p.start,rel.lag+(rel.type==="FS"?1:0)-
      (rel.type[1]==="F"?Math.max(0,days-1):0),ctx.working);
    r.duration=s.workdays=days;s.explicitRange=true;s.start=start;s.end=G.shift(start,Math.max(0,days-1),ctx.working);
    const result=G.rescheduleSuccessors(model,[id],ctx.working);
    if(!result.ok&&result.errors?.length)error(result.errors[0]);
    const constraint=result?.warnings?.find(w=>String(w.id)===String(id));
    if(constraint){s.start=constraint.earliest;s.end=G.shift(s.start,Math.max(0,days-1),ctx.working);}
    return {model,ids:[id]};
  }

  // TSV is also understood by Excel and LibreOffice. Avoid interpreting user
  // text as a spreadsheet formula. All imported strings remain plain text.
  const columns={
    name:["Taak","Task","Aufgabe"],start:["Start","Start","Beginn"],end:["Eind","End","Ende"],
    hours:["Uren","Hours","Stunden"],progress:["Voortgang","Progress","Fortschritt"],
    department:["Afdeling","Department","Abteilung"],resource:["Resource","Resource","Ressource"],
    duration:["Duur","Duration","Dauer"],feedback:["Terugkoppeling","Feedback","Rückmeldung"]
  };
  const names=Object.keys(columns);
  function tsv(value){
    const raw=String(value??"").replace(/^([\s]*[=+@-])/,"'$1");
    return /["\t\r\n]/.test(raw)?'"'+raw.replaceAll('"','""')+'"':raw;
  }
  function textForCopy(ctx){
    const rows=selected(ctx),arr=[names.map(k=>ctx.t(...columns[k]))];
    if(!rows.length)error(ctx.t("Selecteer eerst één of meer taken.","Select one or more tasks first.","Zuerst Aufgaben auswählen."));
    const totals=ctx.CWS?.gantt?.taskHoursTotals?.(ctx.state,{projectId:ctx.pid,model:ctx.model})||{};
    for(const row of rows){
      const s=ctx.model.sched[row.id]||{};
      const h=totals[row.id]??row.manualHours??row.hours;
      arr.push([row.name,s.start,s.end,row.milestone||phase(row)||h==null?"":round(h),
        (row.progress||0)+"%",row.department,row.resourceId,row.milestone||phase(row)?"":s.workdays||row.duration,row.feedback]);
    }
    return arr.map(line=>line.map(tsv).join("\t")).join("\r\n");
  }
  function readTSV(ctx,text){
    if(text.length>500000)error(ctx.t("Plak maximaal 500 kB.","Paste up to 500 kB.","Maximal 500 kB einfügen."));
    const result=[];
    let line=[],value="",quoted=false;
    const source=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
    for(let i=0;i<source.length;i++){
      const c=source[i];
      if(c==='"'&&(quoted||!value)){
        if(quoted&&source[i+1]==='"'){value+='"';i++;}
        else quoted=!quoted;
      }else if(!quoted&&(c==="\n"||c==="\t")){
        line.push(value.trim());value="";
        if(c==="\n"){result.push(line);line=[];}
      }else value+=c;
    }
    if(quoted)error(ctx.t("Controleer de aanhalingstekens.","Check quotation marks.","Anführungszeichen prüfen."));
    line.push(value.trim());result.push(line);
    while(result.length&&!result.at(-1).some(Boolean))result.pop();
    if(!result.length||result.length>501)error(ctx.t("Plak 1 tot 500 rijen.","Paste 1 to 500 rows.","1 bis 500 Zeilen einfügen."));
    const synonyms={taaknaam:"name",naam:"name",name:"name",taak:"name",aufgabenname:"name",startdatum:"start",startdate:"start",
      einddatum:"end",ende:"end",einde:"end",finish:"end",enddate:"end",uren:"hours",medewerker:"resource",employee:"resource",werknemer:"resource"};
    const header=result[0].map(x=>{
      const key=x.toLowerCase().replace(/[\s.%()]/g,"");
      return names.find(k=>k===key||columns[k].some(s=>s.toLowerCase()===key))||(Object.hasOwn(synonyms,key)?synonyms[key]:"");
    });
    if(result.length>1&&header.length>1&&header.filter(Boolean).length>=2){
      if(header.some(k=>!k)||new Set(header).size!==header.length)
        error(ctx.t("Onbekende of dubbele kolomkop.","Unknown or duplicate column title.","Unbekannte oder doppelte Spaltenüberschrift."));
      return {data:result.slice(1),header};
    }
    if(result.length>500)error(ctx.t("Maximaal 500 rijen.","At most 500 rows.","Höchstens 500 Zeilen."));
    return {data:result,header:null};
  }
  function parseDate(s){
    const m=/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/.exec(s);
    return m?m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"):/^\d{5}$/.test(s)?G.add("1899-12-30",Number(s)):s;
  }
  function importDate(ctx,s){
    const iso=parseDate(s);
    if(!G.isoDate(iso)||iso.length!==10||iso<"1900-01-01"||iso>"2299-12-31"||!ctx.working(iso))
      error(ctx.t("Kies een geldige werkdag","Select a valid working day","Gültigen Arbeitstag wählen")+" · "+s);
    return iso;
  }
  const departments=ctx=>ctx.CWS?.departments?.list?.(ctx.state)||Object.values(ctx.state.departments?.byId||{});
  const resources=ctx=>Object.values(ctx.state.resources?.byId||{}).filter(r=>r.active!==false&&!r.inactive);
  function reference(ctx,value,items,current){
    if(value===current||items.some(item=>String(item.id)===value))return value;
    const matches=items.filter(item=>item.name?.toLowerCase()===value.toLowerCase());
    if(matches.length!==1)error(ctx.t("Onbekende of dubbele naam, gebruik de ID","Unknown or ambiguous name, use the ID","Unbekannter oder mehrdeutiger Name, ID verwenden")+" · "+value);
    return matches[0].id;
  }
  function paste(ctx,text,{add,anchor,visible,order}){
    const model=copy(ctx.model),{header,data}=readTSV(ctx,text);
    const keys=header||order,ids=[],changed=[],nextId=freshId(model.rows);
    const byId=new Map(model.rows.map(r=>[String(r.id),r]));
    const target=byId.get(String(anchor));
    const tree=root.CWS_GanttHierarchy.tree(model);
    if(tree.errors.length)error(tree.errors[0]);
    const node=tree.byId.get(String(anchor)),parent=phase(target)?target?.id:node?.parentId||"";
    const place=target?(phase(target)?node.index:node.end)+1:model.rows.length;
    const index=visible.indexOf(String(anchor));
    if(!add&&(index<0||index+data.length>visible.length))
      error(ctx.t("Onvoldoende zichtbare rijen. Kies nieuwe taken.","Not enough visible rows. Choose new tasks.","Zu wenige sichtbare Zeilen. Neue Aufgaben wählen."));
    if(add&&target&&phase(target)&&target.locked)error(fixed(ctx,target));
    if(add&&data.some(row=>!row[keys.indexOf("name")]))
      error(ctx.t("Een nieuwe taak heeft een naam nodig.","Each new task requires a name.","Jede neue Aufgabe benötigt einen Namen."));
    const newRows=[];
    const first=ctx.state.projects?.byId?.[ctx.pid]||{};
    const preferred=model.sched[anchor]?.start||first.startDate||first.start;
    const today=new Date().toISOString().slice(0,10);
    const defaultStart=G.nearest(G.isoDate(parseDate(preferred))||today,ctx.working);
    const catalog=departments(ctx),people=resources(ctx);
    data.forEach((line,i)=>{
      try{
        if(!line.some(Boolean))return;
        if(line.length>keys.length||keys.slice(0,line.length).some(k=>!names.includes(k)))
          error(ctx.t("De kolommen passen niet. Controleer de kolomkoppen.","Columns do not fit. Check the headers.","Spalten passen nicht. Überschriften prüfen."));
        const r=add?{id:nextId(),type:"task",parent,level:parent?(tree.byId.get(String(parent))?.depth||0)+1:0,
          department:target?.department||catalog[0]?.id||"",resourceId:"",hoursMode:"auto",hoursSource:"project-dept-hours",progress:0,
          status:"Niet gestart",predecessor:"",locked:false,colorKey:"c1"}:byId.get(visible[index+i]);
        if(!r)error(ctx.t("Doel ontbreekt.","Target missing.","Ziel fehlt."));
        check(ctx,r);
        if(r.locked)error(fixed(ctx,r));
        const values=Object.fromEntries(line.flatMap((v,k)=>v?[[keys[k],v]]:[]));
        if(values.name)r.name=values.name;
        if(values.feedback){r.feedback=r.why=values.feedback;r.feedbackUpdatedAt=new Date().toISOString();}
        if(values.progress)progress(r,number(values.progress.replace(/%$/,""),100,ctx));
        if(values.department)r.department=reference(ctx,values.department,catalog,r.department);
        if(values.resource)r.resourceId=reference(ctx,values.resource,people,r.resourceId);
        if(values.hours)setHours(ctx,r,values.hours.replace(/\s*[uh]$/i,""));
        if(add||values.start||values.end||values.duration){
          if(r.datesLocked)error(fixed(ctx,r));
          if(phase(r))error(ctx.t("Fasedatums volgen uit taken.","Phase dates are derived from tasks.","Phasendaten folgen den Aufgaben."));
          const sc=model.sched[r.id]||{};
          const start=values.start?importDate(ctx,values.start):sc.start||defaultStart;
          const days=values.duration?number(values.duration.replace(/\s*d$/i,""),3650,ctx,1,true):
            Math.max(1,Number(sc.workdays||r.duration||1));
          const end=values.end?importDate(ctx,values.end):G.shift(start,r.milestone?0:days-1,ctx.working);
          const length=G.dates(start,end,ctx.working).length;
          if(end<start||length>3650||(values.duration&&days!==length)||(r.milestone&&(end!==start||values.duration)))
            error(ctx.t("Controleer start, einde en duur.","Check start, end and duration.","Beginn, Ende und Dauer prüfen."));
          r.duration=r.milestone?0:length;r.unscheduled=false;
          model.sched[r.id]={...sc,start,end,workdays:r.duration,explicitRange:true};
          if(start!==sc.start||end!==sc.end)ids.push(r.id);
        }
        check(ctx,r);
        if(add)newRows.push(r);
        changed.push(r);
      }catch(e){error(ctx.t("Rij","Row","Zeile")+" "+(i+1+(header?1:0))+" · "+e.message);}
    });
    if(add)model.rows.splice(place,0,...newRows);
    return {model,ids,changed,keys:keys.slice(0,Math.max(...data.map(row=>row.length)))};
  }

  function form(ctx,title,body,button,make,preview){
    const {t,esc}=ctx;
    const d=ctx.dialog(title,body+'<div class="r17-error" data-edit-error role="alert"></div>',
      '<button type="button" data-close>'+t("Annuleren","Cancel","Abbrechen")+'</button><button type="button" class="r17-primary" data-edit-save>'+esc(button)+'</button>');
    const out=d.querySelector("[data-edit-error]"),submit=d.querySelector("[data-edit-save]");
    const value=key=>d.querySelector('[name="'+key+'"]').value;
    const show=e=>{out.textContent=e.message;};
    const update=()=>{
      out.textContent="";
      if(!preview)return;
      const area=d.querySelector("[data-edit-preview]");
      area.replaceChildren();
      try{preview(area,value,d);submit.disabled=false;}
      catch(e){show(e);submit.disabled=true;}
    };
    d.addEventListener("input",update);
    d.addEventListener("change",update);
    submit.onclick=()=>{
      try{
        const {model,ids}=make(value,d);
        const reason=validate(ctx.model,model,ctx);
        if(reason)error(reason);
        const saved=ctx.save(model,title,ids);
        if(saved?.ok===false)error(saved.errors?.[0]||t("Opslaan mislukt.","Unable to save.","Speichern fehlgeschlagen."));
      }catch(e){show(e);}
    };
    return d;
  }
  function splitDialog(ctx,r){
    const {t,esc}=ctx,days=splitDays(ctx,r);
    const n=Math.floor(days.length/2),restart=G.shift(days[n],1,ctx.working);
    const make=get=>split(ctx,r.id,get("days"),get("restart"));
    const d=form(ctx,t("Taak splitsen","Split task","Aufgabe teilen"),
      '<p><b>'+esc(r.name)+'</b> · '+days.length+' '+t("werkdagen","working days","Arbeitstage")+'</p>'+
      '<div class="r17-fields"><label>'+t("Werkdagen eerste deel","Working days in first part","Arbeitstage im ersten Teil")+
      '<input type="number" name="days" min="1" max="'+(days.length-1)+'" step="1" value="'+n+'"></label><label>'+
      t("Hervatten op","Resume on","Weiter ab")+'<input type="date" name="restart" min="'+days[n]+'" value="'+restart+'"></label></div>'+
      '<p class="r17-card" data-edit-preview aria-live="polite"></p><p class="r17-muted">'+
      t("Uren worden verdeeld over de twee perioden. Splits een deel opnieuw voor extra perioden.",
        "Hours are divided between both periods. Split again to add more periods.",
        "Stunden werden auf beide Zeiträume verteilt. Für weitere Zeiträume erneut teilen.")+'</p>',
      t("Splitsen","Split","Teilen"),make,(area,get)=>{
        const {model,second,gap}=make(get),a=model.sched[r.id],b=model.sched[second.id];
        area.textContent=a.start+" – "+a.end+"  ·  "+gap+" "+t("werkdagen pauze","working days off","Arbeitstage Pause")+"  ·  "+b.start+" – "+b.end;
      });
    const first=d.querySelector('[name="days"]'),next=d.querySelector('[name="restart"]');
    first.addEventListener("input",()=>{
      const v=Number(first.value);
      if(!days[v])return;
      next.min=days[v];
      if(next.value<=days[v-1]){next.value=G.shift(days[v],1,ctx.working);next.dispatchEvent(new Event("input",{bubbles:true}));}
    });
    first.dispatchEvent(new Event("input",{bubbles:true}));
  }
  function bufferDialog(ctx,r){
    const {t,esc}=ctx;
    if(r.locked||r.datesLocked)error(fixed(ctx,r));
    if(phase(r)||!ctx.model.sched[r.id]?.start)error(t("Kies een ingeplande taak.","Choose a scheduled task.","Eine eingeplante Aufgabe wählen."));
    const rows=ctx.model.rows,links=G.parse(r.predecessor);
    const choices=rows.filter(x=>x.id!==r.id&&!phase(x)&&ctx.model.sched[x.id]?.end);
    if(!choices.length)error(t("Er is geen andere ingeplande taak.","No other scheduled task.","Keine weitere geplante Aufgabe."));
    const existing=x=>links.find(p=>p.id===String(x.id));
    const prior=new Set(rows.slice(0,rows.indexOf(r)));
    const pick=choices.find(existing)||choices.filter(x=>prior.has(x)).at(-1)||choices[0];
    const make=get=>buffer(ctx,r.id,get("pred"),get("lag"));
    const d=form(ctx,t("Bufferdagen instellen","Set buffer days","Puffertage festlegen"),
      '<p><b>'+esc(r.name)+'</b></p><div class="r17-fields"><label>'+t("Voorganger","Predecessor","Vorgänger")+
      '<select name="pred">'+choices.map(x=>'<option value="'+esc(x.id)+'" '+(x===pick?"selected":"")+'>'+esc(x.name||x.id)+" · "+
        (existing(x)?.type||t("Nieuw","New","Neu")+" FS")+'</option>').join("")+'</select></label><label>'+
      t("Buffer in werkdagen","Buffer in working days","Puffer in Arbeitstagen")+
      '<input type="number" name="lag" min="0" max="3650" step="1" value="0"></label></div><p data-edit-preview class="r17-card" aria-live="polite"></p>'+
      '<p class="r17-muted">'+t("Bij een nieuwe koppeling begint de taak na het einde van de voorganger en de buffer. Bestaande koppelingen behouden hun type.",
      "A new link starts the task after the predecessor finishes and the buffer expires. Existing link types are preserved.",
      "Bei einer neuen Verknüpfung beginnt die Aufgabe nach Ende des Vorgängers und Ablauf des Puffers. Bestehende Verknüpfungsarten bleiben erhalten.")+'</p>',
      t("Toepassen","Apply","Anwenden"),make,(area,get)=>{
        const s=make(get).model.sched[r.id];
        area.textContent=t("Nieuwe periode","New period","Neuer Zeitraum")+" · "+s.start+" – "+s.end;
      });
    const select=d.querySelector('[name="pred"]'),input=d.querySelector('[name="lag"]');
    select.onchange=()=>{
      input.value=String(Math.max(0,links.find(p=>p.id===select.value)?.lag??0));
      input.dispatchEvent(new Event("input",{bubbles:true}));
    };
    select.onchange();
  }
  function batchDialog(ctx,rows){
    const {t,esc}=ctx;
    const opts=items=>'<option value="">'+t("Ongewijzigd","Unchanged","Unverändert")+'</option>'+
      items.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name||item.id)+'</option>').join("");
    const kinds=[{id:"task",name:t("Hele taak vastzetten","Lock entire task","Gesamte Aufgabe sperren")},
      {id:"dates",name:t("Alleen datums vastzetten","Lock dates only","Nur Termine sperren")},
      {id:"free",name:t("Ontgrendelen","Unlock","Entsperren")}];
    form(ctx,t("Selectie bewerken","Edit selection","Auswahl bearbeiten"),
      '<p>'+rows.length+' '+t("geselecteerd","selected","ausgewählt")+' · '+esc(rows.slice(0,3).map(r=>r.name).join(", ")+(rows.length>3?" …":""))+'</p>'+
      '<div class="r17-fields"><label>'+t("Vergrendeling","Lock","Sperre")+'<select name="lock">'+opts(kinds)+'</select></label>'+
      '<label>'+t("Voortgang (%)","Progress (%)","Fortschritt (%)")+'<input type="number" name="progress" min="0" max="100"></label>'+
      '<label>'+t("Uren per taak","Hours per task","Stunden pro Aufgabe")+'<input type="number" name="hours" min="0" step="0.01"></label>'+
      '<label>'+t("Afdeling","Department","Abteilung")+'<select name="department">'+opts(departments(ctx))+'</select></label>'+
      '<label>'+t("Resource","Resource","Ressource")+'<select name="resource">'+
      opts([{id:"-",name:t("Toewijzing wissen","Clear assignment","Zuweisung löschen")},...resources(ctx)])+'</select></label></div>'+
      '<p class="r17-muted">'+t("Leeg laten behoudt de bestaande waarde. Ontgrendel taken vóór het bewerken.",
        "Leave blank to keep current values. Unlock tasks before editing.",
        "Leere Felder bleiben unverändert. Aufgaben vor der Bearbeitung entsperren.")+'</p>',
      t("Toepassen","Apply","Anwenden"),get=>batch(ctx,{lock:get("lock"),progress:get("progress"),hours:get("hours"),department:get("department"),resource:get("resource")}));
  }
  function copyDialog(ctx){
    const {t}=ctx,text=textForCopy(ctx);
    const fallback=()=>{
      const d=ctx.dialog(t("Kopiëren naar Excel","Copy to Excel","Nach Excel kopieren"),
        '<p>'+t("Kopieer de geselecteerde tekst.","Copy the selected text.","Markierten Text kopieren.")+'</p>'+
        '<textarea aria-label="Excel" rows="8" style="width:100%" readonly></textarea>');
      const box=d.querySelector("textarea");box.value=text;box.focus();box.select();
    };
    if(!root.navigator?.clipboard?.writeText)return fallback();
    root.navigator.clipboard.writeText(text).then(()=>ctx.toast(t("Taken gekopieerd","Tasks copied","Aufgaben kopiert"))).catch(fallback);
  }
  function pasteDialog(ctx,text="",cell=null){
    const {t,esc}=ctx;
    const visible=Array.from(document.querySelectorAll("#tableRows tr[data-id]"),tr=>tr.dataset.id);
    const selection=new Set(ctx.ids.map(String));
    const anchor=cell?.closest("tr")?.dataset.id||visible.find(id=>selection.has(id))||"";
    const grid=Array.from(document.querySelectorAll("#ganttHead th[data-col]"),th=>th.dataset.col);
    const order=cell?grid.slice(grid.indexOf(cell.dataset.col)):names;
    const make=get=>paste(ctx,get("tsv"),{add:get("target")==="add",anchor,visible,order:get("target")==="add"?names:order});
    const label=ctx.model.rows.find(r=>String(r.id)===anchor)?.name;
    const d=form(ctx,t("Plakken uit Excel","Paste from Excel","Aus Excel einfügen"),
      '<div class="r17-fields"><label>'+t("Bestemming","Destination","Ziel")+'<select name="target"><option value="add">'+
      t("Nieuwe taken toevoegen","Add new tasks","Neue Aufgaben hinzufügen")+'</option>'+
      (anchor?'<option value="replace" '+(cell?"selected":"")+'>'+t("Cellen bijwerken vanaf","Update cells from","Zellen aktualisieren ab")+' · '+esc(label||anchor)+'</option>':"")+
      '</select></label></div><p class="r17-muted" data-edit-columns></p>'+
      '<textarea aria-label="Excel" name="tsv" rows="5" spellcheck="false" style="width:100%;box-sizing:border-box"></textarea>'+
      '<div class="r17-card" data-edit-preview aria-live="polite"></div><p class="r17-muted">'+
      t("Lege cellen laten waarden intact. Nieuwe taken worden als losse taken ingevoegd. Uren worden handmatig vastgelegd.",
      "Blank cells keep current values. New tasks are inserted as individual tasks. Pasted hours are set manually.",
      "Leere Zellen behalten ihre Werte. Neue Aufgaben werden einzeln eingefügt. Eingefügte Stunden werden manuell festgelegt.")+'</p>',
      t("Plakken","Paste","Einfügen"),make,(area,get,d)=>{
        const keys=get("target")==="add"?names:order;
        d.querySelector("[data-edit-columns]").textContent=t("Volgorde zonder koprij","Order without headers","Reihenfolge ohne Kopfzeile")+" · "+keys.map(k=>columns[k]?t(...columns[k]):"—").join("  /  ");
        if(!get("tsv").trim()){d.querySelector("[data-edit-save]").disabled=true;error("");}
        const {changed,keys:mapping}=make(get);
        const headline=document.createElement("b");
        headline.textContent=changed.length+" "+t("rijen","rows","Zeilen")+" · "+mapping.map(k=>t(...columns[k])).join(" / ");
        area.append(headline);
        for(const row of changed.slice(0,4)){const p=document.createElement("div");p.textContent=row.name;area.append(p);}
      });
    const box=d.querySelector("textarea");
    box.value=text;box.dispatchEvent(new Event("input",{bubbles:true}));box.focus();
  }
  function open(ctx,mode,text="",cell=null){
    try{
      if(!permitted(ctx))return;
      const rows=selected(ctx),t=ctx.t;
      if(mode==="paste")return pasteDialog(ctx,text,cell);
      if(!rows.length)error(t("Selecteer eerst één of meer taken.","Select one or more tasks first.","Zuerst Aufgaben auswählen."));
      if(mode==="copy")return copyDialog(ctx);
      if(mode==="batch")return batchDialog(ctx,rows);
      if(rows.length!==1)error(t("Selecteer één taak.","Select one task.","Eine Aufgabe auswählen."));
      if(mode==="split")return splitDialog(ctx,rows[0]);
      if(mode==="buffer")return bufferDialog(ctx,rows[0]);
    }catch(e){ctx.toast(e.message,"warn");}
  }
  let installed=false;
  function init(getCtx){
    if(installed)return;installed=true;
    const blocked=e=>e.defaultPrevented||document.querySelector("dialog[open],#modalBack.show")||
      e.target.closest?.('textarea,[role="dialog"],[contenteditable=true],select,input:not([type=checkbox]):not([data-k])');
    document.addEventListener("copy",e=>{
      if(blocked(e)||!e.clipboardData||e.target.closest?.("input:not([type=checkbox])")||root.getSelection()?.toString())return;
      const ctx=getCtx();
      if(!ctx||!permitted(ctx)||!ctx.ids.length)return;
      try{e.clipboardData.setData("text/plain",textForCopy(ctx));e.preventDefault();}
      catch(err){ctx.toast(err.message,"warn");}
    });
    document.addEventListener("paste",e=>{
      if(blocked(e)||!e.clipboardData)return;
      const text=e.clipboardData.getData("text/plain");
      if(!text)return;
      const cell=e.target.closest?.("#tableRows td[data-col]");
      if(e.target.closest?.('input:not([type=checkbox])')&&(!cell||!/[\t\n\r]/.test(text)))return;
      const ctx=getCtx();
      if(!ctx||!permitted(ctx))return;
      e.preventDefault();open(ctx,"paste",text,cell);
    });
    document.addEventListener("keydown",e=>{
      if(e.defaultPrevented||e.isComposing||e.key!=="Enter"||e.ctrlKey||e.metaKey||e.altKey||blocked(e))return;
      const field=e.target.closest?.('#tableRows input[data-k]:not([type=checkbox])');
      if(!field)return;
      e.preventDefault();
      const row=field.closest("tr"),neighbor=e.shiftKey?row.previousElementSibling:row.nextElementSibling;
      const id=neighbor?.dataset.id,key=field.dataset.k;
      field.blur();
      if(!id||document.querySelector("dialog[open]"))return;
      const target=Array.from(document.querySelectorAll("#tableRows tr[data-id]")).find(tr=>tr.dataset.id===id);
      const next=Array.from(target?.querySelectorAll('input[data-k]:enabled')||[]).find(el=>el.dataset.k===key);
      next?.focus();next?.select();
    });
  }
  root.CWSEdit17=Object.freeze({open,init,validate,split,buffer,batch,paste,textForCopy,readTSV});
})(typeof window==="undefined"?globalThis:window);
