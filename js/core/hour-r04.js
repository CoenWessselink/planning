// Daily detail uses the same source replacement and permission rules as the planboard.
(() => {
  const M=window.CWS_DayPlanningModel, api=window.CWS||parent.CWS;
  const cp=window.CWS_InteractivePlanning||parent.CWS_InteractivePlanning;
  const t=(nl,en,de)=>({en,de}[window.CWSL?.get?.()]||nl);
  const localDate=()=>{const d=new Date();return M.iso(new Date(d.getTime()-d.getTimezoneOffset()*60000));};
  const label=t('Uren','Hours','Stunden');
  window.CWS_ActivityDetailsModel ||= parent.CWS_ActivityDetailsModel;
  window.CWS_InteractivePlanning ||= cp;
  const controls=document.querySelectorAll('[data-hour-r04]');
  controls.forEach(b=>{b.textContent='◷ '+label;b.title=t('Dagplanning per uur','Hourly schedule','Stundenplanung');});
  document.addEventListener('click',e=>{
    if(!e.target.closest('[data-hour-r04]'))return;
    const gantt=window.CWS_GanttFrameAPI, scope=gantt?.hourScope?.()||{};
    if(scope.revision||scope.guest||parent.CWSCompany?.planningOnly?.()){
      alert(t('Open de actuele planning als bedrijfsgebruiker.','Open the live company schedule.','Aktuelle Firmenplanung öffnen.'));
      return;
    }
    openHours(gantt?.getProjectId(),scope,window.CWS_DayPlanningBoard?.getState());
  });
  function openHours(project,scope,board){
    const host=document.createElement('div');
    document.body.append(host);
    const root=host.attachShadow({mode:'open'});
    const el=(parent,tag,text='',cls='')=>{
      const n=document.createElement(tag); n.className=cls;n.textContent=text;parent.append(n);return n;
    };
    const css=el(root,'style',`
      dialog{width:min(1450px,96vw);max-width:96vw;padding:0;border:none;border-radius:12px;box-shadow:0 12px 64px #0f244244;font:14px system-ui;color:#153352;background:white;max-height:94vh}
      dialog::backdrop{background:#10264188}
      header,form,footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px;background:#f4f8fc}
      button,select,input{font:inherit;border:1px solid #c6d6e7;border-radius:6px;color:inherit;background:white;min-height:36px;padding:4px 10px;box-sizing:border-box}
      button{cursor:pointer;font-weight:600}button:hover{border-color:#1968d9;background:#edf5ff}button:disabled{opacity:.55;cursor:default}
      .blue,.bar,.bar:hover{background:#176be8;color:white;border:0}
      .grid{overflow:auto;max-height:53vh;position:relative}
      .row{display:grid;grid-template-columns:var(--name,220px) 1680px;width:max-content;border-bottom:1px solid #dfe7ef}
      .name{position:sticky;left:0;z-index:2;background:white;text-align:left;border:none;border-radius:0;padding:8px;font-size:13px;border-right:1px solid #dfe7ef;overflow-wrap:anywhere}
      small{display:block;color:#506986;font-weight:400}
      .track{position:relative;min-height:54px;background:repeating-linear-gradient(90deg,#dbe6f2 0 1px,transparent 1px 70px),repeating-linear-gradient(90deg,#f0f5fa 0 1px,transparent 1px var(--step))}
      .axis{position:sticky;top:0;z-index:4}.axis>*{background:#173651;color:white;min-height:32px;display:flex;align-items:center}
      .axis span{width:calc(100% / 24);text-align:center;font-size:12px}
      .bar{position:absolute;top:8px;height:38px;display:flex;align-items:center;padding:0;touch-action:none;cursor:grab;overflow:hidden;font-size:12px;white-space:nowrap;justify-content:space-between}
      .bar b{overflow:hidden;text-overflow:ellipsis}.bar i{cursor:ew-resize;height:100%;flex:0 0 10px;background:#0002}
      .now{position:absolute;width:2px;background:#dc391c;top:0;bottom:0;pointer-events:none;z-index:1}
      .bad{background:#b33421}.shade{position:absolute;top:0;bottom:0;background:#64748b30;pointer-events:none}
      form{border-top:1px solid #dfe7ef;align-items:end}label{display:grid;gap:4px;font-size:12px}input[type=number]{width:85px}
      output{padding:8px 12px;display:block;font-weight:600;color:#174e83}output.error{color:#a52a18}
      @media(max-width:700px){dialog{--name:130px}button,input,select{min-height:44px}header,form{padding:6px;gap:4px}.grid{max-height:42vh}.bar{top:5px}}
      @media print{@page{size:A3 landscape;margin:10mm}header,form,output,.now,.bar i{display:none!important}.grid{max-height:none;overflow:visible}.row{grid-template-columns:22% 78%;width:100%;break-inside:avoid}.axis,.name{position:static}.track{background-size:100% 100%}.bar,.axis>*{print-color-adjust:exact}.axis span,.bar{font-size:10px}}
    `);
    const dlg=el(root,'dialog');dlg.setAttribute('aria-label',label);
    const head=el(dlg,'header');el(head,'strong',label);
    const btn=(p,str,fn,cls='')=>{const b=el(p,'button',str,cls);b.type='button';b.onclick=fn;return b;};
    const select=(name,options)=>{const s=el(head,'select');s.setAttribute('aria-label',name);for(const [v,x] of options)el(s,'option',x).value=v;return s;};
    btn(head,'‹',()=>go(M.addDays(date.value,-1)));
    const date=el(head,'input');date.type='date';date.setAttribute('aria-label',t('Datum','Date','Datum'));
    btn(head,'›',()=>go(M.addDays(date.value,1)));
    btn(head,t('Vandaag','Today','Heute'),()=>go(localDate()));
    const step=select(t('Tijdstap','Step','Schritt'),[15,30,60].map(n=>[n,n+' min']));
    const mode=select(label,[['task',t('Taken','Tasks','Aufgaben')],['employee',t('Personeel','Staff','Personal')],['machine',t('Machines','Machines','Maschinen')],['other',t('Materieel','Equipment','Betriebsmittel')]]);
    const filter=el(head,'input');filter.type='search';filter.placeholder=t('Zoeken','Search','Suchen');
    btn(head,t('Afdrukken','Print','Drucken'),printDay);
    btn(head,t('Sluiten','Close','Schließen'),()=>dlg.close());
    const summary=el(dlg,'footer'),grid=el(dlg,'div','','grid'),editor=el(dlg,'div'),msg=el(dlg,'output');
    const dept=scope.dept||board?.departmentId||document.querySelector('#deptSel')?.value;
    const inScope=a=>(!project||a.projectId===project)&&(!board?.projectId||a.projectId===board.projectId)&&(!dept||['all','*'].includes(dept)||M.department(st,dept)===M.department(st,a.departmentId));
    let st,ctx,items,busy=false;
    const capacity=document.querySelector('[data-cap-view]');
    const refresh=()=>{st=api.getState();ctx=M.calculationContext(st);items=M.list(st).filter(inScope).sort((a,b)=>a.date.localeCompare(b.date));};
    refresh();
    // Open the same resource category selected in the planboard. A selected
    // machine must not appear as a task/person view until manually corrected.
    const selectedResource=board?.resourceType==='team'?null:ctx.byId.get(board?.resourceId);
    const selectedType=selectedResource?.type||board?.resourceType;
    mode.value=selectedType==='employee'||board?.resourceType==='team'?'employee':selectedType==='machine'?'machine':selectedType&&selectedType!=='task'?'other':board?.lens==='people'?'employee':board?.lens==='resources'?'other':'task';
    const dates=[...new Set(items.map(a=>a.date).filter(M.validDate))];
    const today=localDate();
    let day=board?.date||dates.find(d=>d>=today)||dates.at(-1)||today;
    function go(d){if(!M.validDate(d)){date.value=day;return;}day=d;refresh();draw(true);}
    date.onchange=()=>go(date.value);
    step.onchange=mode.onchange=filter.oninput=()=>draw(false);
    const report=(s,error=false)=>{msg.className=error?'error':'';msg.textContent=s;};
    const span=a=>[M.timeMinutes(a.startTime),M.timeMinutes(a.endTime)];
    const pct=n=>n/14.4+'%';
    const num=n=>Math.round(n*100)/100;
    const elapsed=t('Doorlooptijd','Elapsed','Dauer'),labour=t('Mensuren','Labour hours','Personenstunden');
    function work(a){
      const missing=Math.max(0,a.requiredPeople-a.employeeIds.length);
      // Unfilled positions follow company breaks, or the lead worker's shift if no company schedule exists.
      const schedule=st.settings?.dayPlanning;
      const generic=(!schedule?.breaks&&!schedule?.workIntervals&&ctx.byId.get(a.employeeIds[0]))||{id:'',type:'employee',active:true};
      const h=M.assignedHours(st,a,ctx)+missing*M.productiveHours(st,a,generic,ctx);
      return num(h);
    }
    function totals(a){
      const [x,y]=span(a),h=work(a);
      return elapsed+' '+num((y-x)/60)+' h · '+labour+' '+num(h)+' h';
    }
    function clock(){
      const now=new Date();
      grid.querySelectorAll('.now').forEach(n=>{n.hidden=day!==localDate();n.style.left=pct(now.getHours()*60+now.getMinutes());});
    }
    const timer=setInterval(clock,30000);
    dlg.onclose=()=>{clearInterval(timer);host.remove();};
    function hourTotals(unique){
      const people=ctx.resources.filter(r=>r.active&&r.type==='employee'&&(!dept||['all','*'].includes(dept)||M.department(st,dept)===r.departmentId));
      const rosters=people.map(r=>M.availability(st,r,day)).filter(s=>s.known);
      const assigned=Array(24).fill(0),available=Array(24).fill(0);
      for(let h=0;h<24;h++){
        for(const s of rosters)for(const slot of s.intervals){
          const lo=Math.max(h*60,M.timeMinutes(slot.start)),hi=Math.min((h+1)*60,M.timeMinutes(slot.end));
          available[h]+=Math.max(0,hi-lo)/60;
        }
        for(const a of unique){
          const [x,y]=span(a);
          if(x==null||y==null||y<=h*60||x>=(h+1)*60)continue;
          assigned[h]+=M.assignedHours(st,{...a,startTime:M.timeString(Math.max(x,h*60)),endTime:M.timeString(Math.min(y,(h+1)*60))},ctx);
        }
      }
      const line=el(grid,'div','','row');
      const name=el(line,'div',t('Inzet / rooster (h)','Assigned / roster (h)','Einsatz / Plan (h)'),'name');
      el(name,'small',t('Bekende werktijden','Known shifts','Bekannte Zeiten')+' · '+rosters.length+'/'+people.length);
      const cells=el(line,'div','','track');cells.style.display='flex';
      for(let h=0;h<24;h++){
        const cell=el(cells,'span',num(assigned[h])+' / '+(rosters.length?num(available[h]):'–'));
        cell.style.cssText='font-size:12px;width:4.16667%;text-align:center;align-content:center';
        if(rosters.length===people.length&&assigned[h]>available[h]+0.01)cell.style.color='#b33421';
      }
    }
    function draw(center){
      const old=grid.scrollLeft,top=grid.scrollTop;
      grid.replaceChildren();editor.replaceChildren();report('');date.value=day;
      grid.style.setProperty('--step',70*step.value/60+'px');
      const axis=el(grid,'div','','row axis');
      el(axis,'div',mode.selectedOptions[0].text,'name');
      const ticks=el(axis,'div','','track');
      for(let h=0;h<24;h++)el(ticks,'span',M.timeString(h*60));
      const rows=[],unique=new Set();
      for(const a of items.filter(a=>a.date===day)){
        const ids=[...a.employeeIds,...a.resourceBookings.map(b=>b.resourceId)];
        const resources=ids.map(id=>ctx.byId.get(id)).filter(Boolean);
        const names=resources.map(r=>r.name).join(', ');
        const projectName=st.projects?.byId?.[a.projectId]?.name||a.projectId;
        if(![names,a.title,projectName].join(' ').toLowerCase().includes(filter.value.toLowerCase()))continue;
        const group=mode.value==='task'?[null]:resources.filter(r=>mode.value==='other'?!['machine','employee'].includes(r.type):r.type===mode.value);
        for(const r of group){rows.push({a,r,names,projectName});unique.add(a);}
      }
      if(mode.value!=='task')rows.sort((a,b)=>a.r.name.localeCompare(b.r.name));
      const sum=f=>num([...unique].reduce((n,a)=>n+f(a),0));
      summary.textContent=day+' · '+unique.size+' '+t('taken','tasks','Aufgaben')+' · '+t('Benodigd','Required','Bedarf')+' '+sum(a=>a.hours)+' h · '+t('Toegewezen','Assigned','Zugewiesen')+' '+sum(a=>M.assignedHours(st,a,ctx))+' h';
      if(capacity||mode.value==='employee')hourTotals(unique);
      const problems=new Map();
      if(unique.size){
        const check=M.validate(st,[...unique]);
        for(const error of check.errors)problems.set(error.itemId,error.message);
      }
      if(!rows.length)el(grid,'footer',t('Geen boekingen voor deze selectie.','No bookings in this selection.','Keine Buchungen für diese Auswahl.'));
      let earliest=1440;
      for(const {a,r,names,projectName} of rows){
        const row=el(grid,'div','','row'),name=btn(row,r?.name||a.title,()=>edit(a),'name');
        el(name,'small',[projectName,r?a.title:names,a.startTime&&a.startTime+'–'+a.endTime].filter(Boolean).join(' · '));
        const track=el(row,'div','','track');
        const supply=M.availability(st,r||ctx.byId.get(a.employeeIds[0])||{id:'',type:'employee'},day);
        for(const p of [...supply.breaks,...supply.blocked]){
          const v=el(track,'div','','shade');v.style.left=pct(M.timeMinutes(p.start));v.style.width=pct(M.timeMinutes(p.end)-M.timeMinutes(p.start));
        }
        el(track,'div','','now');
        const [x,y]=span(a);
        if(x==null||y==null||x>=y){el(name,'small',t('Tijd instellen','Set time','Zeit wählen'));continue;}
        earliest=Math.min(earliest,x);
        const bar=btn(track,'',()=>{if(!editor.firstChild||editor.dataset.item!==a.id)edit(a);},'bar');
        bar.dataset.hourItem=a.id;
        const problem=problems.get(a.id)||problems.get('dp_'+a.id);
        if(problem){bar.classList.add('bad');el(name,'small','⚠ '+problem);}
        bar.title=a.title+' · '+a.startTime+'–'+a.endTime+' · '+totals(a);
        bar.setAttribute('aria-label',bar.title);
        const start=el(bar,'i'),caption=el(bar,'b',a.title),end=el(bar,'i');
        const place=(l,h)=>{bar.style.left=pct(l);bar.style.width=pct(h-l);};
        place(x,y);
        if(editable(a))bar.onpointerdown=e=>{
          if(busy||e.button!==0)return;
          const unit=Number(step.value),origin=e.clientX,edge=e.target;
          const ceiling=Math.floor(1439/unit)*unit;
          let l=x,h=y;
          bar.setPointerCapture(e.pointerId);
          bar.onpointermove=v=>{
            const delta=Math.round((v.clientX-origin)*1440/track.clientWidth/unit)*unit;
            if(!delta){l=x;h=y;}
            else if(edge===start)l=Math.max(0,Math.min(y-unit,x+delta));
            else if(edge===end)h=Math.min(Math.max(ceiling,y),Math.max(x+unit,y+delta));
            else {l=Math.max(0,Math.min(Math.max(ceiling,y)-y+x,x+delta));h=l+y-x;}
            place(l,h);caption.textContent=M.timeString(l)+'–'+M.timeString(h);report(caption.textContent);
          };
          bar.onpointerup=bar.onpointercancel=v=>{
            bar.onpointermove=bar.onpointerup=bar.onpointercancel=null;
            place(x,y);caption.textContent=a.title;report('');
            if(v.type==='pointerup'&&(l!==x||h!==y))edit(a,M.timeString(l),M.timeString(h));
          };
        };
        bar.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();edit(a);}};
      }
      grid.scrollLeft=center?Math.max(0,((earliest===1440?480:earliest)-60)*70/60):old;
      grid.scrollTop=center?0:top;clock();
    }
    function editable(a){
      return !a.locked&&scope.edit!==false&&board?.layout!=='monitor'&&cp?.canEditDepartment(a.departmentId);
    }
    function edit(a,from=a.startTime||'08:00',until=a.endTime||'12:00'){
      if(busy)return;
      editor.replaceChildren();editor.dataset.item=a.id;
      const form=el(editor,'form');
      el(form,'strong',a.title);
      const field=(str,type,value)=>{
        const input=el(el(form,'label',str),'input');input.type=type;input.value=value;input.required=true;
        input.disabled=!editable(a);return input;
      };
      const start=field(t('Begin','Start','Beginn'),'time',from),end=field(t('Einde','End','Ende'),'time',until);
      const people=field(t('Personen','People','Personen'),'number',Math.max(a.requiredPeople,a.employeeIds.length));
      people.min=a.employeeIds.length;people.max=10000;
      const calc=field(t('Mensuren herberekenen','Recalculate hours','Stunden berechnen'),'checkbox','');
      calc.required=false;calc.checked=!a.hours;
      const result=el(form,'strong');
      const save=el(form,'button',t('Opslaan','Save','Speichern'),'blue');save.hidden=!editable(a);
      btn(form,t('Annuleren','Cancel','Abbrechen'),()=>{editor.replaceChildren();report('');});
      function preview(){
        const value=M.materialize(st,a,{startTime:start.value,endTime:end.value,requiredPeople:Number(people.value)});
        const [x,y]=span(value);
        if(x==null||y==null||x>=y){
          report(t('Controleer de begin- en eindtijd.','Check start and end.','Zeiten prüfen.'),true);save.disabled=true;result.textContent='';return;
        }
        if(calc.checked)value.hours=work(value);
        result.textContent=totals(value)+' · '+t('Benodigd','Required','Bedarf')+' '+value.hours+' h';
        const check=M.validate(st,[value],{replacingIds:[value.id]});
        report([...check.errors,...check.warnings].map(p=>p.message).join(' · '),!check.ok);
        save.disabled=!check.ok;
        return check.ok?value:null;
      }
      form.oninput=preview;
      preview();
      form.onsubmit=async e=>{
        e.preventDefault();
        if(busy||!editable(a))return;
        const value=preview();if(!value)return;
        busy=true;save.disabled=true;
        try{
          const reason='dayplanning_assignment_updated';
          const changed=api.mutate(reason,{assignmentIds:[value.id],removeIds:[]},draft=>{
            const current=M.list(draft).find(row=>row.id===a.id);
            if(!current||!editable(current)||JSON.stringify(current)!==JSON.stringify(a))throw Error(t('Boeking gewijzigd. Open de dag opnieuw.','Booking changed. Reopen this day.','Buchung geändert. Tag neu öffnen.'));
            const check=M.applyToDraft(draft,[value],{replacingIds:[value.id]});
            if(!check.ok)throw Error(check.errors.map(p=>p.message).join(' · '));
            return draft;
          });
          if(changed?.ok===false)throw Error(changed.errors?.join(' · ')||t('Opslaan mislukt','Save failed','Speichern fehlgeschlagen'));
          const persisted=await api.persistNow(reason);
          if(persisted===false||api.hasPendingChanges?.())throw Error(t('Lokale wijziging nog niet gesynchroniseerd.','Local change not yet synced.','Änderung noch nicht synchronisiert.'));
          refresh();draw(false);report(t('Opgeslagen','Saved','Gespeichert'));
        }catch(error){report(error.message,true);save.disabled=false;}
        finally{busy=false;}
      };
    }
    function printDay(){
      const frame=el(dlg,'iframe');frame.style.cssText='position:fixed;left:-200vw;width:1500px;height:900px';
      const doc=frame.contentDocument;doc.head.append(css.cloneNode(true));doc.title=label+' '+day;
      el(doc.body,'h2','CWS Planning · '+mode.selectedOptions[0].text);
      doc.body.append(summary.cloneNode(true),grid.cloneNode(true));
      frame.contentWindow.onafterprint=()=>frame.remove();
      frame.contentWindow.print();
    }
    dlg.addEventListener('keydown',e=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
        e.preventDefault();e.stopPropagation();
        const submit=editor.querySelector('button.blue');
        if(submit&&!submit.disabled&&!submit.hidden)submit.click();
      }
    });
    dlg.showModal();draw(true);
  }
})();
