var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
(function(){
  "use strict";

  const MARKER = "CWS_CAPACITY_TASCHE_A3_PRINT_V161";
  const PRINT_WINDOW_NAME = "cws_capacity_overview_print";
  const ROOT_ID = "cwsCapacityPrintRoot";
  const STYLE_ID = "cwsCapacityPrintRootStyle";
  const STALE_BWS_FRAME_ID = "cwsBwsA3PrintFrame";
  const WEEK_COUNT = 29;
  const PERIOD_CONTRACT = "3 weken terug t/m 26 weken vooruit";
  const LOGO_URL = "/assets/tasche-logo.png";
  let cachedLogoDataUrl="",cachedLogoKey="";
  const NL_MONTHS = ["JANUARI","FEBRUARI","MAART","APRIL","MEI","JUNI","JULI","AUGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DECEMBER"];
  const DEPARTMENT_COLORS = {
    productie:"#dff0d8",
    engineering:"#f8efc8",
    montage:"#dbeafe",
    werkvoorbereiding:"#d6f4f0",
    conservering:"#f2dfc8",
    beheer:"#e5e7eb",
    logistiek:"#e9d5ff",
    transport:"#fde2e2"
  };

  const pad = n => String(n).padStart(2, "0");
  const round = v => Math.round((Number(v) || 0) * 100) / 100;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;" }[c]));
  const norm = v => String(v || "").trim().toLowerCase();
  const num = v => {
    const n = Number(v || 0);
    if(!n) return "";
    return new Intl.NumberFormat(CWSL.locale(), { maximumFractionDigits:Number.isInteger(n) ? 0 : 2 }).format(round(n));
  };

  const clean=value=>String(value??"").replace(/\s+/g," ").trim();
  function getCws(){try{return window.CWS||(window.parent&&window.parent!==window?window.parent.CWS:null);}catch(_){return window.CWS||null;}}

  function companyOwner(){
    try{return window.CWSCompany||(window.parent&&window.parent!==window?window.parent.CWSCompany:null);}
    catch(_){return window.CWSCompany||null;}
  }
  function safeRasterData(candidate){
    const value=typeof candidate==="string"?candidate:candidate?.dataUrl;
    return typeof value==="string"&&value.length<=4*Math.ceil(2*1024*1024/3)+64&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:"";
  }
  function safePrintLogo(candidate,companyId){
    const inline=safeRasterData(candidate);if(inline)return inline;
    if(typeof candidate!=="string"||!candidate)return "";
    try{
      const url=new URL(candidate,window.location.origin);
      if(url.origin!==window.location.origin||url.username||url.password||url.hash)return "";
      if(url.pathname==="/api/files"&&url.searchParams.get("id")&&url.searchParams.get("preview")==="1")return url.href;
      if(companyId==="internal"&&url.pathname===LOGO_URL&&!url.search)return url.href;
    }catch(_){}
    return "";
  }
  function companyBranding(){
    const owner=companyOwner(),context=owner?.get?.(),id=String(context?.companyId||"");
    // Never infer an internal tenant from a legacy logo, report model or missing context.
    if(!id)return {id:"",name:"Bedrijf",internal:false,logo:"",key:""};
    const api=getCws(),internal=id==="internal";
    const name=clean(context?.company?.settings?.displayName||(internal?(api?.getCompanyName?.()||api?.getState?.()?.company?.name||"Tasche Staalbouw"):(context?.company?.name||owner?.companyName?.()||"Bedrijf")));
    const source=typeof owner?.logoUrl==="function"?owner.logoUrl():api?.getCompanyLogo?.();
    const logo=safePrintLogo(source,id)||(internal&&!Object.hasOwn(context?.company?.settings||{},"logoFileId")?new URL(LOGO_URL,window.location.origin).href:"");
    return {id,name,internal,logo,key:id+"|"+logo};
  }
  function printBranding(data){
    const branding=companyBranding();
    if(data&&Object.hasOwn(data,"printCompanyId")&&data.printCompanyId!==branding.id)throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de planning opnieuw voordat u afdrukt."));
    return branding;
  }
  function cachedLogoFor(data){
    const branding=printBranding(data);
    return cachedLogoKey===branding.key?cachedLogoDataUrl:safeRasterData(branding.logo);
  }

  function blobToDataUrl(blob){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result||""));
      reader.onerror=()=>reject(reader.error||new Error(CWSL.t("Logo kon niet als data-URL worden gelezen.")));
      reader.readAsDataURL(blob);
    });
  }

  async function resolveLogoDataUrl(data){
    const branding=printBranding(data);
    if(!branding.logo)return "";
    if(cachedLogoKey===branding.key)return cachedLogoDataUrl;
    const inline=safeRasterData(branding.logo);
    if(inline){cachedLogoKey=branding.key;cachedLogoDataUrl=inline;return inline;}
    const sharedOwner=companyOwner();
    if(typeof sharedOwner?.resolveLogoDataUrl==="function"){
      const dataUrl=safeRasterData(await sharedOwner.resolveLogoDataUrl(branding.id));
      if(companyBranding().key!==branding.key)throw new Error(CWSL.t("Het bedrijfslogo is gewijzigd. Open de afdruk opnieuw."));
      cachedLogoKey=branding.key;cachedLogoDataUrl=dataUrl;return dataUrl;
    }
    try{
      const owner=companyOwner();
      const request=owner?.fetch?owner.fetch.bind(owner):fetch;
      const response=await request(branding.logo,{cache:"no-store",credentials:"same-origin",headers:{"X-CWS-Company":branding.id}});
      if(!response.ok)throw new Error(CWSL.t("Logo HTTP ")+response.status);
      const actual=response.headers?.get?.("X-CWS-Company");
      if(actual&&actual!==branding.id)throw new Error(CWSL.t("Logo hoort bij een andere bedrijfsomgeving."));
      const blob=await response.blob();
      if(!/^image\/(?:png|jpeg|webp)$/.test(blob.type)||blob.size>2*1024*1024)return "";
      const dataUrl=safeRasterData(await blobToDataUrl(blob));
      if(dataUrl&&companyBranding().key===branding.key){cachedLogoKey=branding.key;cachedLogoDataUrl=dataUrl;return dataUrl;}
    }catch(error){console.warn("Capaciteit printlogo kon niet worden ingebed",error);}
    return "";
  }

  function state(){
    return window.CWS?.getState?.() || { projects:{ order:[], byId:{}, deptHours:[] }, resources:{ order:[], byId:{} }, departments:{ order:[], byId:{} }, gantt:{ hoursByDay:{}, sourcesByDay:{} }, settings:{ tables:{} } };
  }
  function weekStartUTC(year, week){
    const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
    const dow = simple.getUTCDay();
    simple.setUTCDate(simple.getUTCDate() + (dow <= 4 ? 1 - dow : 8 - dow));
    return simple;
  }
  function isoWeekFromDate(date){
    const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const day = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    return { isoYear:tmp.getUTCFullYear(), isoWeek:Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7) };
  }
  function addDays(date, days){
    const d = new Date(date.getTime());
    d.setUTCDate(d.getUTCDate() + days);
    return d;
  }
  function addWeeks(year, week, amount){
    const start = weekStartUTC(year, week);
    start.setUTCDate(start.getUTCDate() + amount * 7);
    return isoWeekFromDate(start);
  }
  function iso(date){
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  function todayDate(){
    const override = window.CWS_CapacityPrintTascheA3?.mockToday || window.CWS?.capacityPrintMockToday;
    const d = override ? new Date(`${String(override).slice(0, 10)}T00:00:00Z`) : new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  }
  function buildWeeks(today = todayDate()){
    const current = isoWeekFromDate(today);
    const start = addWeeks(current.isoYear, current.isoWeek, -3);
    return Array.from({ length:WEEK_COUNT }, (_, i) => {
      const w = addWeeks(start.isoYear, start.isoWeek, i);
      const monday = weekStartUTC(w.isoYear, w.isoWeek);
      const end = addDays(monday, 6);
      return {
        isoYear:w.isoYear,
        isoWeek:w.isoWeek,
        key:`${w.isoYear}-W${pad(w.isoWeek)}`,
        monthLabel:NL_MONTHS[monday.getUTCMonth()],
        mondayDate:iso(monday),
        startDate:iso(monday),
        endDate:iso(end)
      };
    });
  }
  function monthGroups(weeks){
    const groups = [];
    weeks.forEach(w => {
      const label = w.mode==="month"||w.mode==="year"?String(w.calendarYear||w.isoYear):`${w.monthLabel} ${w.calendarYear||w.isoYear}`;
      const last = groups[groups.length - 1];
      if(last && last.label === label) last.span += 1;
      else groups.push({ label, span:1, mode:w.mode||"week",month:w.monthLabel,year:w.calendarYear||w.isoYear });
    });
    groups.forEach(group=>{if(group.mode==="day"&&group.span<3)group.label=`${group.month.slice(0,3)} ${group.year}`;});
    return groups;
  }

  function departmentRows(st){
    if(window.CWS_CapacityModel){
      return window.CWS_CapacityModel.departments(st).list.map(d=>({id:d.id,name:d.label||d.id})).sort((a,b)=>a.name.localeCompare(b.name,"nl"));
    }
    const byToken = new Map();
    const add = (id, name) => {
      const display = String(name || id || "").trim();
      if(!display) return;
      const key = norm(display);
      if(!byToken.has(key)) byToken.set(key, { id:String(id || display), name:display });
    };
    const master=window.CWS?.departments?.list?.(st)||(Array.isArray(st.settings?.tables?.departments)?st.settings.tables.departments:[]);
    master.filter(d=>d.active!==false&&!window.CWS?.departments?.isDeleted?.(d.id||d.name,st)).forEach(d=>add(d.id||d.name,d.name||d.dept||d.afdeling||d.id));
    return [...byToken.values()].sort((a, b) => a.name.localeCompare(b.name, "nl"));
  }
  function selectedDepartments(st, options = {}){
    const selected = String(options.selectedDept ?? document.querySelector("#deptSel")?.value ?? document.querySelector("#mobileCapDept")?.value ?? "").trim();
    const depts = departmentRows(st);
    if(!selected) return depts;
    const wanted = norm(window.CWS_CapacityModel?.departments(st).canonical(selected) || selected);
    return depts.filter(d => norm(d.id) === wanted || norm(d.name) === wanted);
  }
  function departmentColor(name){
    const key = norm(name);
    return DEPARTMENT_COLORS[key] || "#e8edf3";
  }
  function projectRows(st){
    return (st.projects?.order || []).map(id => ({ id, ...(st.projects?.byId?.[id] || {}) })).filter(p => p.id);
  }
  function projectDeptBudget(st, projectId, dept, capacityModel){
    const canonical=capacityModel?.displayDepartment||capacityModel?.canonical || (value=>value);
    const wantDept = norm(canonical(dept));
    const project = st.projects?.byId?.[projectId] || {};
    const centralRows = (Array.isArray(st.projects?.deptHours) ? st.projects.deptHours : []).filter(row => {
      const rowProject = String(row.projectId || row.project || "").trim();
      const rowDept = String(row.deptId || row.dept || row.department || "").trim();
      return String(projectId) === rowProject && norm(canonical(rowDept)) === wantDept;
    });
    if(centralRows.length){
      const seen = new Set();
      return round(centralRows.reduce((sum, row) => {
        const key = String(row.id || row.rowId || `${projectId}|${wantDept}|${Number(row.hours || 0)}`);
        if(seen.has(key)) return sum;
        seen.add(key);
        return sum + Math.max(0, Number(row.hours || 0));
      }, 0));
    }
    let total = 0;
    Object.entries(project.deptHours || {}).forEach(([d, h]) => { if(norm(canonical(d)) === wantDept) total += Math.max(0, Number(h || 0)); });
    if(total <= 0 && project.requiredDeptHours && typeof project.requiredDeptHours === "object"){
      Object.entries(project.requiredDeptHours).forEach(([d, h]) => { if(norm(canonical(d)) === wantDept) total += Math.max(0, Number(h || 0)); });
    }
    return round(total);
  }
  function sourceKey(date, dept, item){
    return [date, dept, item?.projectId || "", item?.taskId || item?.rowId || "", item?.taskName || "", item?.resourceId || "", item?.allocationMode || "", item?.hoursSource || "", Number(item?.hours || 0)].join("|");
  }
  function dedupeSources(date, dept, arr){
    if(!Array.isArray(arr)) return [];
    const seen = new Set();
    return arr.filter(item => {
      const key = sourceKey(date, dept, item);
      if(seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function projectWeekHours(st, projectId, dept, week, capacityModel){
    if(capacityModel){ const index=capacityModel.columns.findIndex(c=>c.start===week.startDate); return round(capacityModel.demand(String(projectId),capacityModel.canonical(dept))[index]||0); }
    let total = 0;
    Object.entries(st.gantt?.sourcesByDay || {}).forEach(([date, byDept]) => {
      if(date < week.startDate || date > week.endDate) return;
      dedupeSources(date, dept, byDept?.[dept] || []).forEach(item => {
        if(String(item?.projectId || "") === String(projectId)) total += Number(item?.hours || 0);
      });
    });
    return round(total);
  }
  function isNonWorkingIso(st, dateIso){
    if(window.CWS_CapacityModel)return window.CWS_CapacityModel.globalNonWorking(st,dateIso);
    if(window.CWS?.calendar?.isNonWorkingDate)return window.CWS.calendar.isNonWorkingDate(st,dateIso);
    const cal = st.settings?.calendar || {};
    if(Object.prototype.hasOwnProperty.call(cal.overrides || {}, dateIso)) return !!cal.overrides[dateIso];
    const d = new Date(`${dateIso}T00:00:00Z`);
    const day = d.getUTCDay() || 7;
    const workweek = cal.workweek || { 1:true, 2:true, 3:true, 4:true, 5:true, 6:false, 7:false };
    return workweek[day] === false;
  }
  function availableByDeptDay(st, dept, dateIso){
    if(window.CWS_CapacityModel){ const canonical=window.CWS_CapacityModel.departments(st).canonical; return window.CWS_CapacityModel.available(st,canonical(dept),dateIso,canonical); }
    const override = st.capacity?.availabilityOverrides?.[dept]?.[dateIso];
    if(override && override.hours !== undefined) return round(override.hours);
    if(isNonWorkingIso(st, dateIso)) return 0;
    const key = ["ma","di","wo","do","vr","za","zo"][(new Date(`${dateIso}T00:00:00Z`).getUTCDay() || 7) - 1];
    const employees = Array.isArray(st.settings?.tables?.employees) ? st.settings.tables.employees : [];
    if(employees.length){
      return round(employees.filter(e => norm(e.dept) === norm(dept) && (e.active ?? true) !== false).reduce((sum, e) => sum + Number(e[key] || 0), 0));
    }
    const resources = (st.resources?.order || []).map(id => st.resources?.byId?.[id]).filter(r => norm(r?.dept) === norm(dept));
    return round(resources.reduce((sum, r) => sum + Number(r.daily || 0), 0));
  }
  function availableByDeptWeek(st, dept, week, capacityModel){
    if(capacityModel){ const index=capacityModel.columns.findIndex(c=>c.start===week.startDate); return round(capacityModel.supply.get(capacityModel.canonical(dept))?.[index]||0); }
    const start = new Date(`${week.startDate}T00:00:00Z`);
    let total = 0;
    for(let i = 0; i < 7; i += 1) total += availableByDeptDay(st, dept, iso(addDays(start, i)));
    return round(total);
  }

  function buildPrintModel(options = {}){
    const st = options.state || state();
    const current=options.range==="current"||options.range==="custom",preferences=current?(window.CWS_CapacityR02?.getPreferences?.()||{}):{};
    const standardWeeks=buildWeeks(options.today ? new Date(`${String(options.today).slice(0, 10)}T00:00:00Z`) : todayDate());
    const mode=current?(["day","week","month","year"].includes(options.mode||preferences.mode)?options.mode||preferences.mode:"week"):"week";
    const selectedDept=String(options.selectedDept??options.dept??preferences.dept??document.querySelector("#deptSel")?.value??"");
    const status=String(options.status??(current?(preferences.status??document.querySelector("#statusSel")?.value):"Alle")??"Alle");
    const modelOptions={...preferences,mode,anchor:current?(options.anchor||preferences.anchor||iso(todayDate())):standardWeeks[0].startDate,
      weeks:current?(options.weeks||preferences.weeks||8):WEEK_COUNT,
      dayWeeks:options.dayWeeks??preferences.dayWeeks??2,months:options.months??preferences.months??6,status,dept:selectedDept};
    // Both screen and output use the same source, filters and calendar calculation.
    // A changed scale must never introduce a separate interpretation of hours.
    if(current&&(options.start!==undefined||options.range==="custom"))modelOptions.start=options.start??"";
    if(current&&(options.end!==undefined||options.range==="custom"))modelOptions.end=options.end??"";
    const capacityModel=window.CWS_CapacityModel?.build(st,modelOptions);
    if(current&&!capacityModel)throw new Error(CWSL.t("Het gedeelde capaciteitsmodel is nog niet geladen. Probeer opnieuw."));
    const weeks=capacityModel?capacityModel.columns.map(column=>{
      const day=new Date(`${column.start}T00:00:00Z`),week=isoWeekFromDate(day);
      return {...column,mode,calendarYear:day.getUTCFullYear(),isoYear:week.isoYear,isoWeek:week.isoWeek,monthLabel:NL_MONTHS[day.getUTCMonth()],mondayDate:column.start,startDate:column.start,endDate:column.end};
    }):standardWeeks.map(week=>({...week,mode:"week",nonWorking:Array.from({length:7},(_,i)=>iso(addDays(new Date(`${week.startDate}T00:00:00Z`),i))).every(day=>isNonWorkingIso(st,day))}));
    const departments=capacityModel?capacityModel.departments.filter(d=>!d.unassigned||capacityModel.budgetTotal(null,d.id)>0||capacityModel.requiredTotal(null,d.id)>0||capacityModel.supply.get(d.id)?.some(value=>value>0)).map(d=>({id:d.id,name:d.label,unassigned:d.unassigned})):selectedDepartments(st,{...options,selectedDept});
    const scopedProjects=capacityModel?.projects||projectRows(st).filter(p=>status==="Alle"||p.status===status);
    const grandTotals = { availableTotal:0, plannedTotal:0, overTekortTotal:0, weeks:{}, availableWeeks:{}, remainingWeeks:{} };
    const periodTotals = { availableTotal:0, plannedTotal:0, overTekortTotal:0, weeks:{}, availableWeeks:{}, remainingWeeks:{} };
    const selected = departments.map(dept => {
      const projects = scopedProjects.map(project => {
        const weekValues = {};
        weeks.forEach(w => {
          const value = projectWeekHours(st, project.id, dept.id, w, capacityModel);
          if(value > 0) weekValues[w.key] = value;
        });
        const plannedTotal = capacityModel?.requiredTotal?capacityModel.requiredTotal(String(project.id),dept.id):round(Object.values(st.gantt?.sourcesByDay||{}).reduce((total,byDept)=>total+dedupeSources("",dept.name,byDept[dept.name]).filter(source=>String(source.projectId)===String(project.id)).reduce((n,source)=>n+Number(source.hours||0),0),0));
        const availableTotal = capacityModel?.budgetTotal?capacityModel.budgetTotal(String(project.id),dept.id):projectDeptBudget(st, project.id, dept.id, capacityModel);
        if(plannedTotal<=0&&availableTotal<=0)return null;
        return {
          id:project.id,
          name:project.name || project.nr || project.code || project.id,
          opdrachtgever:project.client || project.opdrachtgever || "",
          projectnummer:project.nr || project.code || "",
          availableTotal,
          plannedTotal,
          overTekortTotal:round(availableTotal - plannedTotal),
          weeks:weekValues
        };
      }).filter(Boolean);
      if(capacityModel){
        const linkedIds=new Set(projectRows(st).map(project=>String(project.id)));
        const unlinked=capacityModel.wholeFacts.filter(source=>source.dept===dept.id&&!linkedIds.has(String(source.projectId)));
        if(unlinked.length){
          const weekValues={};
          weeks.forEach(week=>{
            const value=round(unlinked.filter(source=>source.date>=week.startDate&&source.date<=week.endDate).reduce((sum,source)=>sum+Number(source.hours||0),0));
            if(value>0)weekValues[week.key]=value;
          });
          const plannedTotal=round(unlinked.reduce((sum,source)=>sum+Number(source.hours||0),0));
          if(plannedTotal>0)projects.push({id:`unlinked:${dept.id}`,name:"Ongekoppelde bronregels",opdrachtgever:"Geen gekoppeld projectbudget · controleer de bron",projectnummer:"",availableTotal:0,plannedTotal,overTekortTotal:-plannedTotal,weeks:weekValues,unlinked:true});
        }
      }
      const availableTotal=capacityModel?.budgetTotal?capacityModel.budgetTotal(null,dept.id):round(projects.reduce((n,p)=>n+p.availableTotal,0));
      const plannedTotal=capacityModel?.requiredTotal?capacityModel.requiredTotal(null,dept.id):round(projects.reduce((n,p)=>n+p.plannedTotal,0));
      const totals={availableTotal,plannedTotal,overTekortTotal:round(availableTotal-plannedTotal),weeks:{}};
      const departmentDemand=capacityModel?.demand(null,dept.id);
      weeks.forEach((week,index)=>{totals.weeks[week.key]=departmentDemand?departmentDemand[index]:round(projects.reduce((n,p)=>n+Number(p.weeks[week.key]||0),0));grandTotals.weeks[week.key]=round(Number(grandTotals.weeks[week.key]||0)+totals.weeks[week.key]);});
      const period={availableTotal:0,plannedTotal:0,overTekortTotal:0,weeks:{...totals.weeks},availableWeeks:{},remainingWeeks:{}};
      weeks.forEach(week=>{
        const available=availableByDeptWeek(st,dept.id,week,capacityModel),needed=Number(period.weeks[week.key]||0);
        period.availableWeeks[week.key]=available;period.remainingWeeks[week.key]=round(available-needed);
        period.availableTotal+=available;
        periodTotals.availableWeeks[week.key]=round(Number(periodTotals.availableWeeks[week.key]||0)+available);
        periodTotals.weeks[week.key]=round(Number(periodTotals.weeks[week.key]||0)+needed);
      });
      period.availableTotal=round(period.availableTotal);
      period.plannedTotal=capacityModel?capacityModel.demandTotal(null,dept.id):round(Object.values(period.weeks).reduce((n,value)=>n+value,0));
      period.overTekortTotal=round(period.availableTotal-period.plannedTotal);
      periodTotals.availableTotal+=period.availableTotal;periodTotals.plannedTotal+=period.plannedTotal;
      grandTotals.availableTotal+=availableTotal;grandTotals.plannedTotal+=plannedTotal;
      return {id:dept.id,name:dept.name,label:dept.name,color:window.CWS_CapacityModel?.departmentColor(st,dept.id)||departmentColor(dept.name),icon:"",projects,totals,periodTotals:period};
    }).filter(d=>current||!!selectedDept||d.projects.length||d.periodTotals.availableTotal>0||d.totals.availableTotal>0||options.includeEmptyDepartments);
    grandTotals.availableTotal=round(grandTotals.availableTotal);grandTotals.plannedTotal=round(grandTotals.plannedTotal);grandTotals.overTekortTotal=round(grandTotals.availableTotal-grandTotals.plannedTotal);
    if(capacityModel){
      grandTotals.availableTotal=capacityModel.projectTotals.available;grandTotals.plannedTotal=capacityModel.projectTotals.needed;grandTotals.overTekortTotal=capacityModel.projectTotals.remaining;
      weeks.forEach((week,index)=>{grandTotals.weeks[week.key]=capacityModel.totalDemand[index];});
      periodTotals.availableTotal=capacityModel.availableTotal;periodTotals.plannedTotal=capacityModel.plannedTotal;
      weeks.forEach((week,index)=>{periodTotals.availableWeeks[week.key]=capacityModel.totalSupply[index];periodTotals.weeks[week.key]=capacityModel.totalDemand[index];});
    }
    periodTotals.availableTotal=round(periodTotals.availableTotal);periodTotals.plannedTotal=round(periodTotals.plannedTotal);periodTotals.overTekortTotal=round(periodTotals.availableTotal-periodTotals.plannedTotal);
    weeks.forEach(week=>{periodTotals.remainingWeeks[week.key]=round(periodTotals.availableWeeks[week.key]-periodTotals.weeks[week.key]);});
    return {
      generatedAt:new Date().toISOString(),
      printCompanyId:companyBranding().id,
      period:{ startDate:weeks[0]?.startDate || "", endDate:weeks[weeks.length - 1]?.endDate || "", weeks, mode, range:options.range==="custom"?"custom":current?"current":"standard29" },
      filters:{status,department:capacityModel?.dept??selectedDept},
      print:{paper:["A4","A3","A2","A1","A0"].includes(options.paper)?options.paper:"A3",orientation:"landscape",detail:options.detail==="summary"?"summary":"projects"},
      selectedDepartments:selected,
      grandTotals,periodTotals
    };
  }

  function metricClass(value){
    const n = Number(value || 0);
    if(n > 0) return "pos";
    if(n < 0) return "neg";
    return "";
  }
  function departmentLabel(model){
    const names = model.selectedDepartments.map(d => d.label || d.name);
    if(!names.length) return "Geen geselecteerde afdelingen";
    return names.length === 1 ? names[0] : "Alle geselecteerde afdelingen";
  }
  function cell(value, cls = ""){
    return CWSL.html`<td class="${cls.trim()}">${esc(value===0?"0":num(value))}</td>`;
  }
  function weekCells(weeks, values, color, remaining=0){
    return weeks.map(w => {
      const v = Number(values?.[w.key] || 0);
      const style = v > 0&&color ? ` style="background:${color};"` : "";
      return CWSL.html`<td class="week-cell${w.nonWorking?" nonworking":""}${v>0?(remaining<0?" over-budget":" within-budget"):""}" data-period-start="${w.startDate}" data-nonworking="${!!w.nonWorking}" data-hours="${v}"${style}>${esc(num(v))}</td>`;
    }).join("");
  }
  function balanceWeekCells(weeks, values){
    return weeks.map(w => {
      const v = Number(values?.[w.key] || 0);
      const cls = v < 0 ? "week-cell neg balance-cell" : (v > 0 ? "week-cell pos balance-cell" : "week-cell");
      return CWSL.html`<td class="${cls}">${esc(v===0?"0":num(v))}</td>`;
    }).join("");
  }
  function periodLabels(weeks){
    const mode=weeks[0]?.mode||"week";
    return {
      main:weeks.map(w=>mode==="day"?new Date(`${w.startDate}T00:00:00Z`).toLocaleDateString(CWSL.locale(),{weekday:"short",timeZone:"UTC"}):mode==="month"||mode==="year"?(w.label||w.monthLabel):`W${pad(w.isoWeek)}`),
      detail:weeks.map(w=>mode==="month"||mode==="year"?String(w.calendarYear||w.isoYear):w.mondayDate.slice(8,10)+"/"+w.mondayDate.slice(5,7))
    };
  }
  function calendarHead(weeks,summary=false){
    const labels=periodLabels(weeks);
    const groups=weeks[0]?.mode==="day"&&window.CWS_CapacityModel?window.CWS_CapacityModel.weekGroups(weeks):monthGroups(weeks);
    // Let the compound wrap at its word boundary in the fixed 16.5 mm column.
    // Its accessible text remains "projectbudget" and period widths stay intact.
    const lead=summary?CWSL.html`<th rowspan="3" colspan="3">AFDELING / SAMENVATTING</th><th rowspan="3">Totaal<br>gekozen periode (u)</th>`:CWSL.html`<th rowspan="3">AFDELING</th><th rowspan="3">PROJECTEN</th><th rowspan="3">Beschikbaar<br>project<wbr>budget (u)</th><th rowspan="3">Benodigd<br>hele planning (u)</th><th rowspan="3">Verschil<br>(u)</th>`;
    return CWSL.html`<thead>
      <tr class="month-row">${lead}${groups.map(g=>CWSL.html`<th scope="colgroup" colspan="${g.span}" class="${g.nonWorking?"nonworking":""}"${g.key?` data-iso-week="${g.key}"`:""}>${esc(g.label)}</th>`).join("")}</tr>
      <tr class="week-row">${labels.main.map((label,i)=>CWSL.html`<th class="${weeks[i].nonWorking?"nonworking":""}" data-period-start="${weeks[i].startDate}" data-nonworking="${!!weeks[i].nonWorking}">${esc(label)}</th>`).join("")}</tr>
      <tr class="date-row">${labels.detail.map((label,i)=>CWSL.html`<th class="${weeks[i].nonWorking?"nonworking":""}" data-period-start="${weeks[i].startDate}" data-nonworking="${!!weeks[i].nonWorking}">${esc(label)}</th>`).join("")}</tr>
    </thead>`;
  }
  function mainColgroup(weeks){
    return `<colgroup><col class="dept-col"><col class="project-col"><col class="metric-col"><col class="metric-col"><col class="metric-col">${weeks.map(()=>`<col class="week-col">`).join("")}</colgroup>`;
  }
  function summaryColgroup(weeks){
    return `<colgroup><col class="summary-label-col"><col class="metric-col"><col class="metric-col"><col class="metric-col">${weeks.map(()=>`<col class="week-col">`).join("")}</colgroup>`;
  }
  function renderMainTable(model){
    const weeks=model.period.weeks,body=[];
    model.selectedDepartments.forEach(dept=>{
      dept.projects.forEach(project=>body.push(CWSL.html`<tr data-project-id="${esc(project.id)}">
        <td class="dept-cell">${esc(dept.label||dept.name)}</td>
        <td class="project-cell"><strong>${esc(project.name)}</strong>${project.projectnummer||project.opdrachtgever?`<small>${esc([project.projectnummer,project.opdrachtgever].filter(Boolean).join(" | "))}</small>`:""}</td>
        ${cell(project.availableTotal,"metric")}${cell(project.plannedTotal,"metric")}${cell(project.overTekortTotal,`metric ${metricClass(project.overTekortTotal)}`)}
        ${weekCells(weeks,project.weeks,dept.color,project.overTekortTotal)}
      </tr>`));
    });
    if(!body.length)body.push(CWSL.html`<tr><td colspan="${5+weeks.length}" class="empty">Geen projecturen gevonden voor de geselecteerde afdelingen in deze periode.</td></tr>`);
    return CWSL.html`<section class="details"><h2>PROJECTUREN</h2><p class="scope-note">Vaste kolommen vergelijken het projectbudget met alle geplande uren. Datumkolommen tonen de benodigde uren in de gekozen periode.</p><table class="capacity-table main-table">${mainColgroup(weeks)}${calendarHead(weeks)}<tbody>${body.join("")}</tbody></table></section>`;
  }
  function renderSummaryTable(model){
    const weeks=model.period.weeks,rows=[];
    function add(label,totals,grand=false){
      for(const [metric,name,total,values]of [["capacity","Capaciteit",totals.availableTotal,totals.availableWeeks],["needed","Benodigd",totals.plannedTotal,totals.weeks],["difference","Verschil",totals.overTekortTotal,totals.remainingWeeks]]){
        const difference=metric==="difference";
        const cells=weeks.map(week=>{
          const value=Number(values[week.key]||0),classes=["period-summary-cell",week.nonWorking?"nonworking":"",difference?metricClass(value):""].filter(Boolean).join(" ");
          return CWSL.html`<td class="${classes}" data-period-start="${week.startDate}" data-nonworking="${!!week.nonWorking}" data-value="${value}">${esc(value===0?"0":num(value))}</td>`;
        }).join("");
        rows.push(CWSL.html`<tr class="${grand?"grand-row":"department-summary-row"}" data-summary-department="${esc(label)}" data-capacity-metric="${metric}"><td class="summary-label" colspan="3">${esc(label)} · ${name}</td>${cell(total,`metric ${difference?metricClass(total):""}`)}${cells}</tr>`);
      }
    }
    if(model.selectedDepartments.length>1)add("TOTAAL",model.periodTotals,true);
    model.selectedDepartments.forEach(dept=>add((dept.label||dept.name).toUpperCase(),dept.periodTotals));
    if(!rows.length)rows.push(CWSL.html`<tr><td class="empty" colspan="${4+weeks.length}">Geen afdelingen in deze selectie.</td></tr>`);
    return CWSL.html`<section class="summary"><h2>CAPACITEIT PER AFDELING</h2><p class="scope-note">Capaciteit = beschikbare afdelingsuren volgens medewerkers, kalender en eventuele dagcorrecties. Benodigd = ingevulde planninguren binnen dezelfde datumkolom. Verschil = capaciteit − benodigd. Het totaal links omvat de volledige gekozen periode. Rood = tekort; groen = over; nul is neutraal. Grijs = geen werkdag.</p><table class="capacity-table summary-table">${summaryColgroup(weeks)}${calendarHead(weeks,true)}<tbody>${rows.join("")}</tbody></table></section>`;
  }
  function formatDate(date = new Date()){
    return new Intl.DateTimeFormat(CWSL.locale(), { day:"2-digit", month:"2-digit", year:"numeric" }).format(date);
  }
  function renderHtml(model,embeddedLogo){
    const branding=printBranding(model);
    const logo=embeddedLogo===undefined?(cachedLogoFor(model)||branding.logo):safeRasterData(embeddedLogo);
    const logoHtml=logo?'<img src="'+esc(logo)+'" alt="'+esc(branding.name)+'">':CWSL.html('<div class="logo-placeholder">')+esc(branding.name)+'</div>';
    const paper=["A4","A3","A2","A1","A0"].includes(model.print?.paper)?model.print.paper:"A3",mode=model.period.mode||"week",modeName={day:"Dag",week:"Week",month:"Maand",year:"Jaar"}[mode]||"Week";
    const formatted=value=>value?`${value.slice(8,10)}-${value.slice(5,7)}-${value.slice(0,4)}`:"—";
    const period=`${formatted(model.period.startDate)} t/m ${formatted(model.period.endDate)}`;
    const maxColumns={A4:14,A3:29,A2:45,A1:65,A0:90}[paper],parts=[],partCount=Math.max(1,Math.ceil(model.period.weeks.length/maxColumns));
    const columnsPerPart=Math.max(1,Math.ceil(model.period.weeks.length/partCount));
    for(let i=0;i<model.period.weeks.length;i+=columnsPerPart)parts.push(model.period.weeks.slice(i,i+columnsPerPart));
    if(!parts.length)parts.push([]);
    const pages=parts.map((weeks,index)=>{
      const pageModel={...model,period:{...model.period,weeks}};
      const sectionRange=parts.length>1?CWSL.html`<p class="part-note">Periodekolommen ${index*columnsPerPart+1}–${Math.min((index+1)*columnsPerPart,model.period.weeks.length)} van ${model.period.weeks.length}: ${formatted(weeks[0]?.startDate)} t/m ${formatted(weeks.at(-1)?.endDate)}. De samenvatting telt de volledige gekozen periode; vaste projectkolommen gelden voor de hele projectplanning.</p>`:"";
      return CWSL.html`<div class="page" data-print-part="${index+1}"><header class="top">
        <div class="logo-box">${logoHtml}</div>
        <div class="title"><h1>CAPACITEITSOVERZICHT</h1><div>${esc(branding.name)}</div></div>
        <table class="meta"><tr><td>Afdeling</td><td>${esc(departmentLabel(model))}</td></tr><tr><td>Periode</td><td>${esc(period)}</td></tr><tr><td>Projectstatus</td><td>${esc(model.filters?.status||CWSL.t("Alle"))}</td></tr><tr><td>Weergave</td><td>${esc(modeName)} · ${paper} liggend</td></tr><tr><td>Auteur</td><td>${esc(getCws()?.getCurrentUser?.()?.name||branding.name)}</td></tr><tr><td>Afdrukdatum</td><td>${esc(formatDate())}</td></tr></table>
      </header>${sectionRange}${renderSummaryTable(pageModel)}${model.print?.detail==="summary"?"":renderMainTable(pageModel)}</div>`;
    }).join("");
    return CWSL.html`<!doctype html><html lang="${CWSL.get()}" data-cws-print-kind="capacity-overview" data-cws-print-marker="${MARKER}"><head><meta charset="utf-8"><title>CAPACITEITSOVERZICHT</title>
    <style>
      @page{size:${({A2:"594mm 420mm",A1:"841mm 594mm",A0:"1189mm 841mm"})[paper]||paper+" landscape"};margin:5mm}
      *{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
      html,body{width:100%;min-height:100%;margin:0!important;padding:0!important;background:#fff!important}
      body{color:#050505;font-family:Arial,Helvetica,sans-serif;font-size:9px;line-height:1.2}
      .page{width:100%;min-height:auto;border:0.8pt solid #050505;padding:3mm;margin:0;overflow:visible;break-inside:auto;page-break-inside:auto}.page+.page{break-before:page;page-break-before:always}
      .top{display:grid;grid-template-columns:${paper==="A4"?"49mm 1fr 73mm":"75mm 1fr 100mm"};gap:4mm;align-items:start;margin-bottom:2.5mm;break-after:avoid}
      .logo-box{height:24mm;display:flex;align-items:flex-start}.logo-box img{width:100%;max-width:74mm;max-height:24mm;object-fit:contain}.logo-placeholder{max-width:74mm;font-size:18px;font-weight:800;overflow-wrap:anywhere;align-self:center}
      .title{text-align:center;padding-top:4mm}.title h1{font-size:${paper==="A4"?19:26}px;line-height:1.1;margin:0 0 3mm;font-weight:900;letter-spacing:0}.title div{font-size:${paper==="A4"?12:14}px;font-weight:800;overflow-wrap:anywhere}
      .meta{width:100%;border-collapse:collapse;font-size:8px}.meta td{border:0.45pt solid #777;padding:1mm 1.4mm;min-height:4.2mm}.meta td:first-child{font-weight:800;width:34%}
      .capacity-table{width:100%;border-collapse:collapse;table-layout:fixed;break-inside:auto;page-break-inside:auto}.capacity-table th,.capacity-table td{border:0.35pt solid #9ca3af;text-align:center;vertical-align:middle;padding:0.7mm 0.6mm;min-height:5.5mm;overflow-wrap:anywhere}
      .capacity-table th{background:#00566a;color:#fff;font-weight:900;font-size:8px;overflow-wrap:normal;word-break:normal}.month-row th{height:4.8mm}.week-row th,.date-row th{background:#f8fafc;color:#111;font-size:8px;height:3.8mm;padding:0.4mm}
      .dept-col{width:22mm}.project-col{width:52mm}.metric-col{width:16.5mm}.week-col{width:auto}.summary-label-col{width:74mm}
      .dept-cell{font-weight:800;text-transform:uppercase;background:#f8fafc;font-size:8px}.project-cell{text-align:left!important;padding-left:2mm!important;background:#fffdf3}.project-cell strong{display:block;font-size:9px}.project-cell small{display:block;color:#4b5563;font-size:8px;margin-top:0.5mm}
      .metric{font-weight:900}.metric.pos{color:#047857!important;background:#ecfdf5!important}.metric.neg{color:#b91c1c!important;background:#fef2f2!important}.week-cell{color:#050505;font-weight:700;background:#fff}.week-cell.over-budget{color:#b42328!important}.week-cell.within-budget{color:#146b45!important}.capacity-table td.nonworking,.capacity-table th.nonworking{background:#e5e8ec!important}.capacity-table th.nonworking{color:#4b5563!important}.balance-cell{font-weight:900}.empty{text-align:left!important;padding:3mm!important}
      .period-summary-cell{color:#050505;background:#fff;font-weight:700}.period-summary-cell.pos{color:#047857!important}.period-summary-cell.neg{color:#b91c1c!important}
      .summary,.details{margin-top:3mm;break-inside:auto}.summary h2,.details h2{margin:0;background:#00566a;color:#fff;font-size:11px;padding:1.5mm 2mm;border:0.35pt solid #00566a;break-after:avoid}.scope-note,.part-note{font-size:9px;color:#374151;margin:1.5mm 0 2mm;break-after:avoid}.part-note{font-weight:700}
      .summary-table th:first-child,.summary-table td:first-child{text-align:left}.summary-label{font-weight:700;background:#f3f4f6}.department-summary-row td,.grand-row td{font-weight:900}.summary-detail-row td:first-child,.summary-balance-row td:first-child{padding-left:4mm}
      thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
      @media screen{body{background:#eef2f6!important;padding:12px!important}.page{max-width:${{A4:287,A3:410,A2:584,A1:831,A0:1179}[paper]}mm;margin:0 auto 16px;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.15)}}
    </style></head><body data-cws-print-kind="capacity-overview" data-cws-print-marker="${MARKER}">${pages}</body></html>`;
  }
  function removeStalePrintFrames(){
    [document, window.parent && window.parent !== window ? window.parent.document : null].forEach(doc => {
      try {
        doc?.getElementById?.(STALE_BWS_FRAME_ID)?.remove();
      } catch (_error) {}
    });
  }
  function parsePrintHtml(printHtml){
    const parsed = new DOMParser().parseFromString(printHtml, "text/html");
    return {
      title: parsed.querySelector("title")?.textContent || CWSL.t("CAPACITEITSOVERZICHT"),
      style: parsed.querySelector("style")?.textContent || "",
      body: parsed.body?.innerHTML || ""
    };
  }
  function installCurrentDocumentPrintRoot(printHtml){
    const parsed = parsePrintHtml(printHtml);
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(ROOT_ID)?.remove();
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `${parsed.style}
      @media screen{#${ROOT_ID}{display:none!important}}
      @media print{
        body > :not(#${ROOT_ID}){display:none!important}
        #${ROOT_ID}{display:block!important}
        html,body{margin:0!important;padding:0!important;background:#fff!important}
      }`;
    document.head.appendChild(style);
    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.dataset.cwsPrintKind = "capacity-overview";
    root.dataset.cwsPrintMarker = MARKER;
    root.innerHTML = parsed.body;
    document.body.appendChild(root);
    return parsed;
  }
  function prepareCurrentDocumentPrint(options = {}){
    const viewStatus = options.status ?? window.CWS_CapacityR02?.getPreferences?.()?.status;
    const model = buildPrintModel({...options,status:viewStatus === "In te plannen" ? viewStatus : "Ingepland"});
    const printHtml = renderHtml(model);
    if(options.returnHtml) return printHtml;
    if(options.returnModel) return model;
    removeStalePrintFrames();
    const parsed = installCurrentDocumentPrintRoot(printHtml);
    const oldTitle = document.title;
    let oldParentTitle = null;
    try { oldParentTitle = window.parent && window.parent !== window ? window.parent.document.title : null; } catch (_error) {}
    document.title = parsed.title || CWSL.t("CAPACITEITSOVERZICHT");
    try { if(window.parent && window.parent.document) window.parent.document.title = document.title; } catch (_error) {}
    window.__CWS_CAPACITY_PRINT_LAST_HTML__ = printHtml;
    window.__CWS_CAPACITY_PRINT_LAST_MODEL__ = model;
    const restore = () => {
      window.removeEventListener("afterprint", restore);
      document.getElementById(ROOT_ID)?.remove();
      document.getElementById(STYLE_ID)?.remove();
      document.title = oldTitle;
      try { if(oldParentTitle != null && window.parent?.document) window.parent.document.title = oldParentTitle; } catch (_error) {}
    };
    window.addEventListener("afterprint", restore);
    setTimeout(() => {
      if(document.getElementById(ROOT_ID)) restore();
    }, 300000);
    return model;
  }
  function printCurrentDocument(options = {}){
    const viewStatus = options.status ?? window.CWS_CapacityR02?.getPreferences?.()?.status;
    const model = buildPrintModel({...options,status:viewStatus === "In te plannen" ? viewStatus : "Ingepland"});
    if(options.returnHtml) return renderHtml(model);
    if(options.returnModel) return model;
    removeStalePrintFrames();
    // Embed protected logos with the pinned company header before opening the print frame.
    void (async () => {
      const logo = await resolveLogoDataUrl(model);
      const printHtml = renderHtml(model,logo);
      window.__CWS_CAPACITY_PRINT_LAST_HTML__ = printHtml;
      window.__CWS_CAPACITY_PRINT_LAST_MODEL__ = model;
      const iframe = document.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";
      document.body.appendChild(iframe);
      try {
        const doc = iframe.contentDocument || iframe.contentWindow.document;
        doc.open();doc.write(printHtml);doc.close();
        const images = Array.from(doc.images || []);
        await Promise.all(images.map(img => img.complete ? Promise.resolve() : new Promise(resolve => {
          img.addEventListener("load",resolve,{once:true});
          img.addEventListener("error",resolve,{once:true});
          setTimeout(resolve,1500);
        })));
        await Promise.all(images.map(img => typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve()));
        printBranding(model);
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => iframe.remove(),30000);
      } catch(error) {
        iframe.remove();
        throw error;
      }
    })().catch(error => {
      console.warn("Capaciteitsoverzicht kon niet worden geprint.",error);
      const message = "Capaciteitsoverzicht kon niet worden geprint. Controleer de bedrijfsomgeving en probeer opnieuw.";
      if(window.UI?.toast) window.UI.toast(message);
      else alert(message);
    });
    return model;
  }
  function print(options = {}){
    return printCurrentDocument(options);
  }

  window.addEventListener("beforeprint", () => {
    // The shared loader is also present in the app shell. Browser Print must not
    // replace another module's document with a capacity report.
    if(window.CWS_CapacityR02?.getModel?.()&&!document.getElementById(ROOT_ID)) {
      try { prepareCurrentDocumentPrint({range:"current"}); } catch (_error) {}
    }
  });

  window.CWS_CapacityPrintTascheA3 = { print, printCurrentDocument, prepareCurrentDocumentPrint, buildPrintModel, renderHtml, resolveLogoDataUrl, colors:DEPARTMENT_COLORS, marker:MARKER, printWindowName:PRINT_WINDOW_NAME, rootId:ROOT_ID, mockToday:null, printTransport:"hidden-iframe" };
  window.CWS = window.CWS || {};
  window.CWS.capacityPrint = window.CWS.capacityPrint || {};
  window.CWS.capacityPrint.printTascheA3 = print;
  window.CWS.capacityPrint.printTascheA3CurrentDocument = printCurrentDocument;
  window.CWS.capacityPrint.prepareTascheA3CurrentDocument = prepareCurrentDocumentPrint;
})();
