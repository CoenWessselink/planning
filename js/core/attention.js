var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* CWS Planning V31 - centrale attention/gezondheid engine */
window.CWS = window.CWS || {};
(function(){
  const esc = v => String(v ?? "").replace(/[&<>\"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const pad = n => String(n).padStart(2,"0");
  const todayIso = () => new Date().toISOString().slice(0,10);
  function parseDate(v){ if(!v) return null; const s=String(v).slice(0,10); let m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if(m) return new Date(Date.UTC(+m[1],+m[2]-1,+m[3])); m=s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/); if(m) return new Date(Date.UTC(+m[3],+m[2]-1,+m[1])); return null; }
  function clampPct(v){ return Math.max(0, Math.min(100, Math.round(Number(v)||0))); }
  function dayDiff(a,b){ const da=parseDate(a), db=parseDate(b); if(!da||!db) return 0; return Math.round((db-da)/86400000); }
  function duration(start,end){ return Math.max(1, dayDiff(start,end)+1 || 1); }
  function projectList(st){ return (st.projects?.order||[]).map(id=>st.projects?.byId?.[id]).filter(Boolean); }
  function deptList(st){
    return (window.CWS?.departments?.list?.(st)||[]).map(row=>row.name).sort((a,b)=>a.localeCompare(b,'nl'));
  }
  function taskItems(st, projectId){
    const model = st.ganttV2?.byProject?.[projectId] || {rows:[], sched:{}};
    return (model.rows||[]).filter(r=>r.type !== "summary").map((row,index)=>({row, sched:model.sched?.[row.id]||{}, index, projectId}));
  }
  function taskWeight(t){ const h=Number(t.row?.hours||0); return h>0?h:duration(t.sched?.start,t.sched?.end); }
  function progressSummary(st, projectId){
    const tasks = taskItems(st, projectId);
    const totalWeight = tasks.reduce((n,t)=>n+taskWeight(t),0);
    const pct = totalWeight ? Math.round(tasks.reduce((n,t)=>n+clampPct(t.row.progress)*taskWeight(t),0)/totalWeight) : 0;
    const today = parseDate(todayIso());
    const overdue = tasks.filter(t=>{ const e=parseDate(t.sched?.end || t.row?.end); return e && today && e < today && clampPct(t.row.progress)<100; });
    const blocked = tasks.filter(t=>String(t.row.status||"").toLowerCase().match(/blok|aandacht|probleem/));
    const started = tasks.some(t=>clampPct(t.row.progress)>0);
    const completed = tasks.length>0 && tasks.every(t=>clampPct(t.row.progress)>=100);
    const feedback = tasks.map(t=>({ text:String(t.row.feedback||t.row.why||"").trim(), ts:t.row.feedbackUpdatedAt||t.row.progressUpdatedAt||"" })).filter(x=>x.text).sort((a,b)=>String(b.ts).localeCompare(String(a.ts)))[0];
    let status = "Niet gestart";
    if(completed) status="Gereed"; else if(blocked.length) status="Aandacht"; else if(overdue.length) status="Vertraagd"; else if(started) status="In uitvoering";
    return { pct, status, tasks, overdue, blocked, latestFeedback:feedback?.text||"", latestFeedbackAt:feedback?.ts||"" };
  }
  function isoWeek(d){
    const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const day = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1));
    return { year:date.getUTCFullYear(), week:Math.ceil((((date-yearStart)/86400000)+1)/7) };
  }
  function weekKeyFromDate(iso){ const d=parseDate(iso); if(!d) return ""; const w=isoWeek(d); return `${w.year}-W${pad(w.week)}`; }
  function capacityDemandByWeekDept(st){
    const out={},model=window.CWS_CapacityModel||window.parent?.CWS_CapacityModel;
    const add=(date,dept,hours)=>{const wk=weekKeyFromDate(date),h=Number(hours)||0;if(!wk||!h)return;out[wk]||={};out[wk][dept]=(out[wk][dept]||0)+h;};
    if(model?.sourceRows){const ds=model.departments(st);model.sourceRows(st,ds.canonical).forEach(r=>add(r.date,r.dept,r.hours));}
    else Object.entries(st.gantt?.hoursByDay||{}).forEach(([date,byDept])=>Object.entries(byDept||{}).forEach(([dept,hours])=>add(date,dept,hours)));
    Object.values(out).forEach(byDept=>Object.keys(byDept).forEach(d=>byDept[d]=Math.round(byDept[d]*100)/100));
    return out;
  }
  function defaultAvailableWeek(st,dept,weekKey=weekKeyFromDate(todayIso())){
    const model=window.CWS_CapacityModel||window.parent?.CWS_CapacityModel,m=String(weekKey).match(/^(\d{4})-W(\d{2})$/);
    if(model?.available&&m){
      const fourth=new Date(Date.UTC(+m[1],0,4)),first=new Date(fourth);first.setUTCDate(fourth.getUTCDate()+1-(fourth.getUTCDay()||7)+(+m[2]-1)*7);
      const canonical=model.departments(st).canonical;let hours=0;
      for(let i=0;i<7;i++){const day=new Date(first);day.setUTCDate(day.getUTCDate()+i);hours+=model.available(st,canonical(dept),day.toISOString().slice(0,10),canonical);}
      return Math.round(hours*100)/100;
    }
    let sum=0;
    (st.resources?.order||[]).forEach(id=>{const r=st.resources?.byId?.[id]||{};if(String(r.dept||'')===String(dept))sum+=Number(r.daily||0)*5;});
    return Math.round(sum*100)/100;
  }
  function overridesCount(st){ return Object.values(st.capacity?.availabilityOverrides||{}).reduce((n,days)=>n+Object.keys(days||{}).length,0); }
  function attentionItems(st, options={}){
    const items=[]; const projects=projectList(st).filter(p=>p.status!=='Gereed'); const company=window.CWSCompany||window.parent?.CWSCompany;
    projects.forEach(p=>{
      const s=progressSummary(st,p.id);
      const hasGantt=s.tasks.length>0;
      const deptHours=Object.values(p.deptHours||{}).reduce((n,v)=>n+Number(v||0),0);
      if(!hasGantt) items.push({severity:deptHours>0?'red':'orange',type:'project_no_gantt',projectId:p.id,title:CWSL.t('Project zonder Gantt-planning'),message:CWSL.text`${p.nr||p.id} heeft ${deptHours||0} afdelingsuren maar geen Gantt-taken.`,module:'gantt',action:'Open Gantt'});
      if(deptHours<=0) items.push({severity:'orange',type:'project_no_hours',projectId:p.id,title:CWSL.t('Project zonder afdelingsuren'),message:CWSL.text`${p.nr||p.id} heeft geen uren per afdeling.`,module:'projecten',action:'Open Projecten'});
      s.overdue.forEach(t=>items.push({severity:'red',type:'task_overdue',projectId:p.id,taskId:t.row.id,title:CWSL.t('Taak verlopen'),message:CWSL.text`${p.nr||p.id} · ${t.row.name||t.row.id} is verlopen en ${clampPct(t.row.progress)}% gereed.`,module:'gantt',action:'Open Gantt'}));
      s.blocked.forEach(t=>items.push({severity:'red',type:'task_blocked',projectId:p.id,taskId:t.row.id,title:CWSL.t('Taak geblokkeerd/aandacht'),message:`${p.nr||p.id} · ${t.row.name||t.row.id}: ${t.row.feedback||t.row.why||t.row.status||CWSL.t('aandacht nodig')}.`,module:'projectoverzicht',action:'Open voortgang'}));
      s.tasks.filter(t=>!t.row.department).forEach(t=>items.push({severity:'orange',type:'task_no_dept',projectId:p.id,taskId:t.row.id,title:CWSL.t('Taak zonder afdeling'),message:CWSL.text`${p.nr||p.id} · ${t.row.name||t.row.id} heeft geen afdeling.`,module:'gantt',action:'Open Gantt'}));
      if(company?.resourcesAllowed?.()!==false)s.tasks.filter(t=>!t.row.resource&&!t.row.resourceId&&!(t.row.employeeIds||[]).length).forEach(t=>items.push({severity:'orange',type:'task_no_resource',projectId:p.id,taskId:t.row.id,title:CWSL.t('Taak zonder resource'),message:CWSL.text`${p.nr||p.id} · ${t.row.name||t.row.id} heeft geen resource.`,module:'gantt',action:'Open Gantt'}));
      const lastTs=s.latestFeedbackAt||p.statusUpdatedAt||"";
      if(s.status!=='Gereed' && s.tasks.length && lastTs){ const age=dayDiff(lastTs.slice(0,10), todayIso()); if(age>7) items.push({severity:'orange',type:'stale_feedback',projectId:p.id,title:CWSL.t('Terugkoppeling ouder dan 7 dagen'),message:CWSL.text`${p.nr||p.id} heeft al ${age} dagen geen recente terugkoppeling.`,module:'projectoverzicht',action:'Open voortgang'}); }
    });
    if(company?.moduleAllowed?.('capaciteit')===false)return items;
    const demand=options.demand || capacityDemandByWeekDept(st);
    Object.entries(demand).forEach(([wk,byDept])=>Object.entries(byDept||{}).forEach(([dept,needed])=>{ const available=defaultAvailableWeek(st,dept,wk),label=window.CWS?.departments?.label?.(dept,st)||'Zonder afdeling'; if(needed>available) items.push({severity:'red',type:'capacity_shortage',dept,week:wk,title:CWSL.t('Tekort personeelscapaciteit'),message:CWSL.text`${label} ${wk}: benodigd ${needed} u / personeelscapaciteit ${available} u.`,module:'capaciteit',action:'Open Capaciteit'}); else if(available && needed>available*.85) items.push({severity:'orange',type:'capacity_warn',dept,week:wk,title:CWSL.t('Personeelscapaciteit bijna vol'),message:CWSL.text`${label} ${wk}: ${needed} u van ${available} u.`,module:'capaciteit',action:'Open Capaciteit'}); }));
    if(options.includeOverrides!==false && overridesCount(st)>0) items.push({severity:'blue',type:'capacity_overrides',title:CWSL.t('Handmatige capaciteitsafwijkingen'),message:CWSL.text`${overridesCount(st)} handmatige dagcapaciteit-overrides actief.`,module:'capaciteit',action:'Open Capaciteit'});
    return items;
  }
  // Reports deliberately use a bounded source set. Dashboard totals must never
  // leak into a selected company/project/week/scenario report.
  function reportItems(st, {projectIds=null, scope='all', weekKey='', scenario=''}={}){
    const ids=new Set((projectIds || st.projects?.order || []).map(String));
    const model=window.CWS_CapacityModel||window.parent?.CWS_CapacityModel;
    const planning=window.CWS_InteractivePlanning||window.parent?.CWS_InteractivePlanning;
    const canonical=model?.departments ? model.departments(st).canonical : value=>String(value||'');
    const allocations=planning?.scenarioAllocations ? planning.scenarioAllocations(st,{scope,weekKey,scenario,projectIds:[...ids]}) : [];
    const demand={}, relevant=new Set();
    const add=(week,dept,hours,projectId)=>{
      const h=Number(hours)||0;
      if(!week||!h||!ids.has(String(projectId))||(scope==='week'&&week!==weekKey))return;
      relevant.add(String(projectId)); demand[week]||={};
      const key=canonical(dept)||'Onbekend';demand[week][key]=(demand[week][key]||0)+h;
    };
    if(scenario){
      allocations.forEach(a=>add(String(a.week).split('@')[0],a.departmentId||a.dept||st.resources?.byId?.[a.resId]?.dept,a.hours,a.projectId));
    }else if(model?.sourceRows){
      model.sourceRows(st,canonical).forEach(r=>add(weekKeyFromDate(r.date),r.dept,r.hours,r.projectId));
    }
    Object.values(demand).forEach(byDept=>Object.keys(byDept).forEach(d=>byDept[d]=Math.round(byDept[d]*100)/100));
    allocations.forEach(a=>relevant.add(String(a.projectId)));
    const match=/^(\d{4})-W(\d{2})$/.exec(weekKey);
    let start=null,end=null;
    if(scope==='week'&&match){
      start=new Date(Date.UTC(+match[1],0,4));start.setUTCDate(start.getUTCDate()+1-(start.getUTCDay()||7)+(+match[2]-1)*7);
      end=new Date(start);end.setUTCDate(end.getUTCDate()+6);
    }
    const overlaps=(a,b)=>{const first=parseDate(a||b),last=parseDate(b||a);return scope!=='week'||!!(first&&last&&start&&end&&first<=end&&last>=start);};
    const projectMatches=id=>{
      if(scope!=='week'||relevant.has(String(id)))return true;
      const p=st.projects?.byId?.[id]||{};
      return overlaps(p.start,p.end)||taskItems(st,id).some(t=>overlaps(t.sched.start||t.row.start,t.sched.end||t.row.end));
    };
    const selected=[...ids].filter(projectMatches);
    const bounded={...st,projects:{...st.projects,order:selected}};
    return attentionItems(bounded,{demand,includeOverrides:false}).filter(item=>{
      if(item.week)return scope!=='week'||item.week===weekKey;
      if(item.taskId&&scope==='week'){
        const t=taskItems(st,item.projectId).find(t=>String(t.row.id)===String(item.taskId));
        return !!t&&overlaps(t.sched.start||t.row.start,t.sched.end||t.row.end);
      }
      return !item.projectId||ids.has(String(item.projectId));
    });
  }
  function projectNeededHours(st,projectId){
    const project=st.projects?.byId?.[projectId]||{};
    const value=project.needHours;
    if(value!==undefined&&value!==null&&value!==''&&Number.isFinite(Number(value)))return Math.max(0,Number(value));
    const departments=Object.values(project.deptHours||{});
    if(departments.length)return departments.reduce((sum,h)=>sum+Math.max(0,Number(h)||0),0);
    return taskItems(st,projectId).reduce((sum,t)=>sum+Math.max(0,Number(t.row.hoursNeeded??t.row.hours??t.row.manualHours)||0),0);
  }
  function healthForProject(st, projectId, allItems){
    const p=st.projects?.byId?.[projectId]||{}; const s=progressSummary(st,projectId); const items=(Array.isArray(allItems)?allItems:attentionItems(st)).filter(i=>i.projectId===projectId);
    let severity='green', label='Op schema';
    if(s.status==='Gereed' || s.pct>=100){ severity='gray'; label='Afgerond'; }
    else if(!s.tasks.length){ severity='blue'; label='Voorbereiding'; }
    if(items.some(i=>i.severity==='orange')){ severity='orange'; label='Aandacht'; }
    if(items.some(i=>i.severity==='red')){ severity='red'; label='Probleem'; }
    return { projectId, project:p, pct:s.pct, status:s.status, severity, label, reasons:items, latestFeedback:s.latestFeedback, taskCount:s.tasks.length, planningComplete:s.tasks.length>0 && !items.some(i=>['project_no_gantt','task_no_dept'].includes(i.type)) };
  }
  function dashboard(st){
    // Reuse this render's assessment; never cache mutable planning across renders.
    const items=attentionItems(st); const projects=projectList(st); const health=projects.map(p=>healthForProject(st,p.id,items));
    return {
      items, health,
      counters:{
        redProjects:health.filter(h=>h.severity==='red').length,
        orangeProjects:health.filter(h=>h.severity==='orange').length,
        overdueTasks:items.filter(i=>i.type==='task_overdue').length,
        capacityShortages:items.filter(i=>i.type==='capacity_shortage').length,
        noPlanning:items.filter(i=>i.type==='project_no_gantt').length,
        blockedTasks:items.filter(i=>i.type==='task_blocked').length,
        staleFeedback:items.filter(i=>i.type==='stale_feedback').length,
        overrides:overridesCount(st)
      }
    };
  }
  function severityClass(sev){ return ({red:'att-red',orange:'att-orange',green:'att-green',blue:'att-blue',gray:'att-gray'}[sev] || 'att-gray'); }
  function severityLabel(sev){ return ({red:'Rood',orange:'Oranje',green:'Groen',blue:'Blauw',gray:'Grijs'}[sev] || 'Info'); }
  function reasonHtml(items){ if(!items?.length) return CWSL.html('<p class="smallmuted">Geen aandachtspunten. Project staat op schema.</p>'); return CWSL.html`<ul class="attention-list">${items.map(i=>CWSL.html`<li class="${severityClass(i.severity)}"><strong>${esc(i.title)}</strong><br><span>${esc(i.message)}</span></li>`).join('')}</ul>`; }
  function openModule(module){ try{ if(window.parent?.Router) window.parent.Router.loadApp(module); else if(window.Router) window.Router.loadApp(module); }catch(_e){} }
  CWS.attention = { attentionItems, reportItems, projectNeededHours, healthForProject, progressSummary, dashboard, deptList, capacityDemandByWeekDept, defaultAvailableWeek, severityClass, severityLabel, reasonHtml, openModule, esc };
})();
