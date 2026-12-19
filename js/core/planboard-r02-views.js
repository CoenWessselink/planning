/* R02 projections of canonical day assignments. A view never books capacity. */
(function (root) {
  "use strict";
  const layouts = Object.freeze([
    ["board", "Tijdlijn"], ["table", "Lijst"], ["classic", "Klassieke weekplanning"], ["calendar", "Kalender"],
    ["kanban", "Kanban"], ["heatmap", "Capaciteitsheatmap"], ["map", "Geografische planning"],
    ["split", "Dubbele tijdlijn"], ["monitor", "Werkplaatsmonitor"]
  ]);
  const advanced = new Set(["kanban", "heatmap", "map", "split", "monitor"]);
  const stages = [["concept", "Concept"], ["gepland", "Gepland"], ["bezig", "In uitvoering"], ["gereed", "Gereed"]];
  root.CWSLocale?.register?.({"Kanban": {en:"Kanban",de:"Kanban"}});
  const translations = {
    "Standaardvolgorde": ["Default order", "Standardreihenfolge"],
    "Capaciteitsheatmap": ["Capacity heatmap", "Kapazitäts-Heatmap"], "Geografische planning": ["Geographic planning", "Geografische Planung"],
    "Dubbele tijdlijn": ["Dual timeline", "Doppelte Zeitleiste"], "Werkplaatsmonitor": ["Workshop monitor", "Werkstattmonitor"],
    "In uitvoering": ["In progress", "In Bearbeitung"], "Geen werk in deze status.": ["No work in this status.", "Keine Arbeit in diesem Status."],
    "Status wijzigen": ["Change status", "Status ändern"], "Status bijgewerkt": ["Status updated", "Status aktualisiert"],
    "Het werkpakket is intussen gewijzigd. Probeer opnieuw.": ["The work package has changed. Try again.", "Das Arbeitspaket wurde inzwischen geändert. Bitte erneut versuchen."],
    "Uren per medewerker": ["Hours per employee", "Stunden je Mitarbeiter"], "Uren per middel": ["Hours per resource", "Stunden je Ressource"],
    "Officiële afdelingscapaciteit": ["Official department capacity", "Offizielle Abteilungskapazität"],
    "Bezetting omvat ook boekingen die door project- of zoekfilters verborgen zijn.": ["Occupancy also includes bookings hidden by project or search filters.", "Die Belegung enthält auch Buchungen, die durch Projekt- oder Suchfilter ausgeblendet sind."],
    "Alleen projecten met status Ingepland; dezelfde bron en roosterberekening als Capaciteit.": ["Only projects with Scheduled status; the same source and roster calculation as Capacity.", "Nur Projekte mit Status Eingeplant; dieselbe Quelle und Dienstplanberechnung wie Kapazität."],
    "Bezet / beschikbaar": ["Booked / available", "Belegt / verfügbar"], "Ruimte": ["Available", "Frei"], "Vol": ["Full", "Voll"],
    "Overbezet": ["Overbooked", "Überbelegt"], "Geen capaciteit": ["No capacity", "Keine Kapazität"], "Onbekend rooster": ["Unknown roster", "Unbekannter Dienstplan"],
    "Vorige kolommen": ["Previous columns", "Vorherige Spalten"], "Volgende kolommen": ["Next columns", "Nächste Spalten"],
    "Vorige mensen / middelen": ["Previous people / resources", "Vorherige Personen / Ressourcen"], "Volgende mensen / middelen": ["Next people / resources", "Nächste Personen / Ressourcen"],
    "Automatische schaal": ["Automatic scale", "Automatische Skala"], "Geen urenroosters binnen de gekozen filters.": ["No rosters within the selected filters.", "Keine Dienstpläne innerhalb der gewählten Filter."],
    "Locatiekaart": ["Location map", "Standortkarte"], "Opgeslagen coördinaten": ["Saved coordinates", "Gespeicherte Koordinaten"],
    "Locatie ontbreekt": ["Location missing", "Standort fehlt"], "Coördinaten ontbreken": ["Coordinates missing", "Koordinaten fehlen"],
    "Open route": ["Open directions", "Route öffnen"], "Locatie bewerken": ["Edit location", "Standort bearbeiten"],
    "Noord": ["North", "Nord"], "Oost": ["East", "Ost"], "Geen coördinaten opgeslagen. Vul de locatie en coördinaten in bij Details.": ["No coordinates saved. Enter the location and coordinates in Details.", "Keine Koordinaten gespeichert. Standort und Koordinaten unter Details eingeben."],
    "Linker tijdlijn": ["Left timeline", "Linke Zeitleiste"], "Rechter tijdlijn": ["Right timeline", "Rechte Zeitleiste"],
    "Huidige afdeling": ["Current department", "Aktuelle Abteilung"], "Extra zoekfilter": ["Additional search filter", "Zusätzlicher Suchfilter"],
    "Scroll synchroniseren": ["Synchronize scrolling", "Scrollen synchronisieren"], "Breedte tijdlijnen": ["Timeline widths", "Breite der Zeitleisten"],
    "Een boeking blijft dezelfde boeking in beide tijdlijnen.": ["A booking remains the same booking in both timelines.", "Eine Buchung bleibt in beiden Zeitleisten dieselbe Buchung."],
    "Werkpakketten": ["Work packages", "Arbeitspakete"], "Te laat": ["Overdue", "Überfällig"], "Geregistreerde uren": ["Recorded hours", "Erfasste Stunden"],
    "Urenregistratie ontbreekt": ["Time registration missing", "Zeiterfassung fehlt"], "Volgende werkzaamheden": ["Upcoming work", "Nächste Arbeiten"],
    "Meldingen": ["Notifications", "Meldungen"], "Geen actieve meldingen.": ["No active notifications.", "Keine aktiven Meldungen."],
    "Alleen lezen · elke 30 seconden bijwerken": ["Read only · refresh every 30 seconds", "Nur lesen · alle 30 Sekunden aktualisieren"],
    "Server bijwerken": ["Refresh from server", "Vom Server aktualisieren"], "Huidige bedrijfsplanning": ["Current company planning", "Aktuelle Firmenplanung"],
    "Opgeslagen bedrijfsplanning": ["Saved company planning", "Gespeicherte Firmenplanung"], "Laatste uitlezing": ["Last read", "Zuletzt gelesen"],
    "Bijwerken mislukt; de laatst gelezen planning blijft zichtbaar.": ["Refresh failed; the last read planning remains visible.", "Aktualisierung fehlgeschlagen; die zuletzt gelesene Planung bleibt sichtbar."],
    "Bijwerken uitgesteld tot lokale wijzigingen zijn opgeslagen.": ["Refresh deferred until local changes are saved.", "Aktualisierung bis zum Speichern lokaler Änderungen zurückgestellt."],
    "Zichtbare selectie bij openen": ["Visible selection when opened", "Sichtbare Auswahl beim Öffnen"], "Afdruk van opgeslagen planning": ["Print of saved planning", "Ausdruck der gespeicherten Planung"]
  };
  function t(value) {
    const language = root.CWSLocale?.get?.() || "nl", index = language === "en" ? 0 : language === "de" ? 1 : -1;
    return index >= 0 && translations[value] ? translations[value][index] : root.CWSLocale?.t?.(value) || value;
  }
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const clone = value => JSON.parse(JSON.stringify(value));
  const number = value => value===null?t("Uren niet ingesteld"):Number(value || 0).toLocaleString(root.CWSLocale?.locale?.() || "nl-NL", {maximumFractionDigits:2});
  const known = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
  const unique = items => [...new Map((items || []).map(item => [String(item.id), item])).values()];
  const person = resource => ["employee", "person", "medewerker"].includes(resource?.type);
  const resourceIds = item => [...new Set([...(item.employeeIds || []), ...(item.resourceBookings || []).map(r => r.resourceId), ...(item.equipmentIds || []), ...(item.toolIds || []), ...(item.vehicleIds || []), ...(item.workspaceIds || [])].map(String))];
  const localToday = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-"); };
  const dayLabel = date => new Date(date+"T12:00:00Z").toLocaleDateString(root.CWSLocale?.locale?.() || "nl-NL", {day:"2-digit",month:"2-digit",timeZone:"UTC"});
  const btn = (label, action, attrs = "") => `<button type="button" class="dp-btn" data-r02-action="${esc(action)}" ${attrs}>${esc(t(label))}</button>`;
  const options = (values, selected) => values.map(([value,label]) => `<option value="${esc(value)}" ${String(value)===String(selected)?"selected":""}>${esc(t(label))}</option>`).join("");
  const select = (name,label,values,value) => `<label>${esc(t(label))}<select class="dp-select" data-r02="${esc(name)}" aria-label="${esc(t(label))}">${options(values,value)}</select></label>`;
  const orderKeys = {
    kanban: ["stages", "kanbanRows"], map: ["locations", "mapRows"],
    heatmap: ["periods", "people", "resources", "department"]
  };
  const cleanOrder = values => Array.isArray(values) ? [...new Set(values.filter(id=>typeof id==="string" && id.length))] : [];
  function normalizeOptions(raw = {}) {
    const pane = (value, lens) => ({rowOrder:cleanOrder(value?.rowOrder), departmentId:typeof value?.departmentId==="string"?value.departmentId.slice(0,200):"__current__", lens:["work","people","resources"].includes(value?.lens)?value.lens:lens,query:typeof value?.query==="string"?value.query.slice(0,200):""});
    return {
      orders:Object.fromEntries(Object.values(orderKeys).flat().filter(key=>Array.isArray(raw?.orders?.[key])).map(key=>[key,cleanOrder(raw.orders[key])])),
      heatmapMode:["people","resources","department"].includes(raw?.heatmapMode)?raw.heatmapMode:"people",
      heatmapScale:["auto","day","week","month"].includes(raw?.heatmapScale)?raw.heatmapScale:"auto",
      heatmapPage:Math.max(0, Math.min(1100, Math.floor(Number(raw?.heatmapPage)||0))),
      heatmapRowPage:Math.max(0,Math.min(10000,Math.floor(Number(raw?.heatmapRowPage)||0))),
      split:{left:pane(raw?.split?.left,"people"),right:pane(raw?.split?.right,"resources"),sync:raw?.split?.sync!==false,ratio:Math.max(25,Math.min(75,Number(raw?.split?.ratio)||50))}
    };
  }
  // Only permute slots with a saved key. Date ranges and filters can change
  // without moving a newly visible date or work package to the end of the board.
  function ordered(rows, order, key = row => String(row.id)) {
    if(!order?.length)return rows;
    const rank=new Map(order.map((id,i)=>[id,i]));
    const moved=rows.filter(row=>rank.has(key(row))).sort((a,b)=>rank.get(key(a))-rank.get(key(b)));
    let index=0;
    return rows.map(row=>rank.has(key(row)) ? moved[index++] : row);
  }
  function orderAttrs(c, key, id, count) {
    return c.print || c.canArrange===false || count<2 ? "" : ` data-r02-order="${key}" data-order-id="${esc(id)}"${key==="kanbanRows"?"":' draggable="true"'}`;
  }
  function arrows(c, axis, index, length) {
    if(c.print||c.canArrange===false||length<2)return "";
    const labels=axis==="x"?["Kolom naar links","Kolom naar rechts"]:["Rij omhoog","Rij omlaag"];
    const arrow=(direction,label,disabled)=>`<button type="button" class="r02-move" data-r02-move="${direction}" aria-label="${esc(t(label))}" title="${esc(t(label))}" ${disabled?"disabled":""}></button>`;
    return `<span class="r02-order-buttons">${arrow(axis==="x"?"left":"up",labels[0],index===0)}${arrow(axis==="x"?"right":"down",labels[1],index===length-1)}</span>`;
  }
  function stage(item) { return stages.some(([key])=>key===item.status)?item.status:item.startTime&&item.endTime?"gepland":"concept"; }
  function stageChanges(items, next, canEdit) {
    if (!stages.some(([key])=>key===next) || !items.length || items.some(item=>item.locked || !canEdit(item))) return [];
    return unique(items).map(item=>({...item,status:next}));
  }
  function prepare(context) {
    const c={...context}, state=c.state || {}, m=c.model || root.CWS_DayPlanningModel;
    c.model=m;c.view=c.view||{};c.range=c.range||{start:c.view.date,end:c.view.date};c.state=state;
    c.r02=normalizeOptions(c.view.r02);c.items=unique(c.items);c.allItems=unique(c.allItems || m.list(state));
    c.resources=c.resources || m.resources(state);c.resourcesById=new Map(c.resources.map(r=>[String(r.id),r]));
    c.departments=c.departments || (state.settings?.tables?.departments || []).filter(d=>d.active!==false).map(d=>({id:String(d.id),name:d.name||d.label||d.id}));
    c.projectName=id=>{const p=state.projects?.byId?.[id];return p?[p.nr,p.name].filter(Boolean).join(" · "):id||t("Zonder project");};
    c.resourceName=id=>c.resourcesById.get(String(id))?.name||id;
    c.departmentId=value=>String(c.resolveDepartment?.(value,state)||value||"");
    c.departmentName=value=>c.departments.find(d=>c.departmentId(d.id)===c.departmentId(value))?.name||value||t("Zonder afdeling");
    // Print and the monitor use independent state snapshots. Resolve phases
    // from that snapshot so the same search terms work as on the live board.
    let phases;
    c.phaseName=item=>{
      if(!phases){
        phases=new Map();
        for(const [projectId,project] of Object.entries(state.ganttV2?.byProject||{})){
          const rows=project?.rows||[],byId=new Map(rows.map(row=>[String(row.id),row]));
          for(const row of rows){
            const parent=byId.get(String(row.parentId||row.parent||""));
            if(parent)phases.set(projectId+"/"+row.id,parent.name||parent.title);
          }
        }
      }
      return item.phase||item.phaseName||phases.get(item.projectId+"/"+item.ganttTaskId)||c.departmentName(item.departmentId);
    };
    c.matchesQuery=(item,query)=>{
      if(!query)return true;
      return [item.title,item.notes,c.projectName(item.projectId),c.phaseName(item),c.departmentName(item.departmentId),...resourceIds(item).map(c.resourceName)]
        .join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase());
    };
    c.selected=new Set(c.selected || []);c.canEdit=c.canEdit || (()=>false);c.issues=c.issues || (()=>[]);
    return c;
  }
  function card(item,c,{kanban=false,readonly=false,index=0,count=0}={}) {
    const editable=!readonly && c.canEdit(item) && !item.locked, title=item.title||t("Los werkpakket"), picked=c.selected.has(String(item.id));
    const attrs=readonly?`data-r02-item="${esc(item.id)}"`:`data-assignment-id="${esc(item.id)}" data-assignment-ids="${esc(JSON.stringify([String(item.id)]))}" tabindex="0" role="group"`;
    const warnings=c.issues(item), timing=[item.date,item.startTime&&item.endTime?item.startTime+"–"+item.endTime:t("Tijd instellen")].filter(Boolean).join(" · ");
    const people=(item.employeeIds||[]).map(c.resourceName).join(", ");
    const means=resourceIds(item).filter(id=>!(item.employeeIds||[]).includes(id)).map(c.resourceName).join(", ");
    const actions=!readonly&&!c.print&&c.canEdit(item)
      ? `<button type="button" class="dp-btn" data-action="block-menu" aria-label="${esc(t("Acties"))}" aria-haspopup="menu">⋯</button>`:"";
    const detail=c.view.cardDetail||"auto",primary=({time:timing,project:c.projectName(item.projectId),people:people||t("Geen medewerker"),resources:means||t("Zonder middel"),department:c.departmentName(item.departmentId),status:t(stages.find(([key])=>key===stage(item))?.[1]||"Gepland"),hours:number(item.hours)+" "+t("mensuren")})[detail]||c.projectName(item.projectId);
    const colourKey=({project:item.projectId,department:item.departmentId,person:(item.employeeIds||[])[0],status:item.releaseStatus||stage(item),priority:item.priority||item.staffPlan?.priority||(warnings.length?"attention":"normal")})[c.view.cardColour];
    let accent="";if(colourKey){let hash=0;for(const letter of String(colourKey))hash=(hash*31+letter.charCodeAt(0))>>>0;accent="--r02-card-accent:"+["#174679","#07687e","#3656a3","#226c56","#5e558e","#386380","#075bba","#546477"][hash%8]+";";}
    return `<article class="r02-workcard ${picked?"is-selected":""} ${warnings.length?"has-attention":""}" style="${accent}" ${attrs}${orderAttrs(c,kanban?"kanbanRows":"mapRows",item.id,count)} ${kanban&&editable?`draggable="true" data-r02-kanban-id="${esc(item.id)}"`:""}>
      <header><strong>${esc(title)}</strong>${readonly?"":`<input type="checkbox" data-select-id="${esc(item.id)}" aria-label="${esc(t("Werkpakket selecteren"))}" ${picked?"checked":""}>`}</header>
      <span class="r02-card-primary">${esc(primary)}</span>${detail!=="time"?`<small>${esc(timing)}</small>`:""}${people&&detail!=="people"&&c.view.cardSize!=="small"?`<small>${esc(people)}</small>`:""}
      <small>${number(item.hours)} ${esc(t("mensuren"))}${item.locked?" · "+esc(t("Vergrendeld")):""}</small>
      ${c.view.cardSize==="large"?`<small class="r02-card-extra">${esc([means,c.departmentName(item.departmentId),item.location].filter(Boolean).join(" · "))}</small>`:""}
      ${warnings.length?`<small class="r02-warning">${esc(warnings.join(" · "))}</small>`:""}
      <footer>${arrows(c,"y",index,count)}${btn("Details","open",`data-id="${esc(item.id)}"`)}${actions}${kanban&&editable?`<label class="r02-status-label"><span class="r02-visually-hidden">${esc(t("Status wijzigen"))}</span><select class="dp-select" data-r02-status="${esc(item.id)}" aria-label="${esc(t("Status wijzigen"))+" · "+esc(title)}">${options(stages,stage(item))}</select></label>`:""}</footer>
    </article>`;
  }
  function kanban(c) {
    const columns=ordered(stages,c.r02.orders.stages,row=>row[0]);
    const sections=columns.map(([key,label],i)=>{
      const items=ordered(c.items.filter(item=>stage(item)===key),c.r02.orders.kanbanRows);
      const cards=items.map((item,index)=>card(item,c,{kanban:!c.print,index,count:items.length})).join("");
      return `<section class="r02-kanban-column" data-r02-status-column="${key}" aria-label="${esc(t(label))}">
        <h3${orderAttrs(c,"stages",key,columns.length)}>${esc(t(label))}<span>${items.length}</span>${arrows(c,"x",i,columns.length)}</h3>
        <div class="r02-kanban-cards">${cards||`<p class="dp-small">${esc(t("Geen werk in deze status."))}</p>`}</div>
      </section>`;
    });
    return `<div class="r02-kanban" data-r02-scroll="kanban" aria-label="Kanban">${sections.join("")}</div>`;
  }
  function periodColumns(c) {
    const m=c.model, scale=c.r02.heatmapScale==="auto"?({detail:"day",day:"day",week:"week",month:"month"}[c.view.scale]||"day"):c.r02.heatmapScale;
    if(!m.validDate(c.range.start)||!m.validDate(c.range.end))return [];
    const columns=[], group=new Map();let count=0;
    for(let day=c.range.start;day<=c.range.end&&count<1100;day=m.addDays(day,1),count++){
      if(c.view.weekend===false&&[0,6].includes(new Date(day+"T12:00:00Z").getUTCDay()))continue;
      const meta=m.isoWeekMeta(day),key=scale==="month"?day.slice(0,7):scale==="week"?meta.year+"-W"+meta.week:day;
      if(!group.has(key)){const col={key,start:day,end:day,days:[],label:scale==="month"?day.slice(0,7):scale==="week"?"W"+meta.week+" · "+meta.year:dayLabel(day)};columns.push(col);group.set(key,col);}
      const col=group.get(key);col.end=day;col.days.push(day);
    }
    return columns;
  }
  function loadClass(load) {
    if(!load||load.available===null)return "unknown";
    if(load.planned>load.available+1e-6)return "over";
    if(load.available===0)return "none";
    return load.planned>=load.available-1e-6?"full":"free";
  }
  function heatmapData(context) {
    const c=prepare(context),columns=ordered(periodColumns(c),c.r02.orders.periods,col=>col.key),page=Math.min(c.r02.heatmapPage,Math.max(0,Math.ceil(columns.length/31)-1)),allColumns=c.print&&!c.printWindow,visible=allColumns?columns:columns.slice(page*31,page*31+31);
    const ctx=c.model.calculationContext(c.state,c.resources),byDate=new Map();
    // Hidden work remains occupied. Indexing the existing records avoids both
    // duplicated reservations and an all-assignment scan for every cell.
    for(const item of c.allItems){if(!byDate.has(item.date))byDate.set(item.date,[]);byDate.get(item.date).push(item);}
    let rows=[];
    if(c.r02.heatmapMode==="department"&&c.capacityModel){
      const matrix=c.capacityModel.build(c.state,{start:c.range.start,end:c.range.end,mode:"day",dept:c.view.departmentId,status:"Ingepland"});
      const indices=new Map(matrix.columns.map((col,i)=>[col.start,i]));
      rows=matrix.departments.filter(dept=>!c.onlyDepartments||c.onlyDepartments.has(String(dept.id))).map(dept=>{const demand=matrix.demand(null,dept.id),supply=matrix.supply.get(dept.id)||[];return {id:String(dept.id),name:dept.label,kind:"department",unit:t("mensuren"),cells:visible.map(col=>{const positions=col.days.map(day=>indices.get(day)).filter(i=>i!==undefined);const available=positions.reduce((sum,i)=>sum+(supply[i]||0),0),planned=positions.reduce((sum,i)=>sum+(demand[i]||0),0);return {available,planned,free:available-planned};})};});
    }else if(c.r02.heatmapMode!=="department"){
      let resources=c.resources.filter(r=>r.active!==false && (c.r02.heatmapMode==="people"?person(r):!person(r)) && !["consumable","requirement"].includes(r.planningMode) && (!c.onlyResources||c.onlyResources.has(String(r.id))));
      if(c.view.departmentId)resources=resources.filter(r=>c.departmentId(r.departmentId||r.dept||r.department)===c.departmentId(c.view.departmentId));
      if(c.view.resourceId)resources=resources.filter(r=>String(r.id)===String(c.view.resourceId));
      if(c.view.resourceType)resources=resources.filter(r=>(r.customType?"custom:"+r.customType:r.type)===c.view.resourceType);
      rows=resources.map(resource=>({id:String(resource.id),name:resource.name||resource.id,kind:person(resource)?"people":"resources",unit:t(resource.planningMode==="pool"?"stukuren":person(resource)?"mensuren":"uur"),cells:visible.map(col=>{
        const items=col.days.flatMap(day=>byDate.get(day)||[]);return c.model.resourceLoad(c.state,resource,items,col.start,col.end,{skipWeekend:c.view.weekend===false,context:ctx});
      })}));
    }
    rows=ordered(rows,c.r02.orders[c.r02.heatmapMode]);
    const rowPage=Math.min(c.r02.heatmapRowPage,Math.max(0,Math.ceil(rows.length/80)-1)),totalRows=rows.length;
    if(!allColumns)rows=rows.slice(rowPage*80,rowPage*80+80);
    return {columns:visible,rows,page,rowPage,totalRows,totalColumns:columns.length};
  }
  function heatmap(c) {
    const data=heatmapData(c),modes=[["people","Uren per medewerker"],["resources","Uren per middel"],...(c.capacityModel?[["department","Officiële afdelingscapaciteit"]]:[])];
    const controls=c.print?"":`<div class="r02-controls">${select("heatmapMode","Weergave",modes,c.r02.heatmapMode)}${select("heatmapScale","Schaal",[["auto","Automatische schaal"],["day","Dag"],["week","Week"],["month","Maand"]],c.r02.heatmapScale)}<div class="dp-grow"></div>${btn("Vorige kolommen","heatmap-prev",data.page?"":"disabled")}${btn("Volgende kolommen","heatmap-next",(data.page+1)*31<data.totalColumns?"":"disabled")}</div>`;
    const legend=[['free','Ruimte'],['full','Vol'],['over','Overbezet'],['none','Geen capaciteit'],['unknown','Onbekend rooster']].map(([key,label])=>`<span class="r02-heat-${key}">${esc(t(label))}</span>`).join("");
    const note=c.r02.heatmapMode==="department"?"Alleen projecten met status Ingepland; dezelfde bron en roosterberekening als Capaciteit.":"Bezetting omvat ook boekingen die door project- of zoekfilters verborgen zijn.";
    const rows=data.rows.map((row,i)=>`<tr><th scope="row"${orderAttrs(c,c.r02.heatmapMode,row.id,data.rows.length)}>${arrows(c,"y",i,data.rows.length)}${esc(row.name)}<small>${esc(row.unit)}</small></th>${row.cells.map((load,i)=>{
      const col=data.columns[i],text=load?number(load.planned)+" / "+(load.available===null?"?":number(load.available)):"?",title=[row.name,col.start===col.end?col.start:col.start+" – "+col.end,t("Bezet / beschikbaar")+": "+text+" "+row.unit].join(" · ");
      return `<td class="r02-heat-${loadClass(load)}">${c.print?`<span>${esc(text)}</span>`:`<button type="button" data-r02-action="heatmap-open" data-id="${esc(row.id)}" data-kind="${row.kind}" data-start="${col.start}" data-end="${col.end}" title="${esc(title)}" aria-label="${esc(title)}">${esc(text)}</button>`}</td>`;
    }).join("")}</tr>`).join("");
    return `${controls}<p class="dp-small">${esc(t(note))}</p><div class="r02-heat-legend">${legend}<small>${esc(t("Bezet / beschikbaar"))}</small></div><div class="r02-heat-scroll" data-r02-scroll="heatmap"><table class="r02-heatmap"><thead><tr><th scope="col">${esc(t(c.r02.heatmapMode==="department"?"Afdeling":c.r02.heatmapMode==="people"?"Medewerker":"Middel"))}</th>${data.columns.map((col,i)=>`<th scope="col"${orderAttrs(c,"periods",col.key,data.columns.length)}>${esc(col.label)}${arrows(c,"x",i,data.columns.length)}</th>`).join("")}</tr></thead><tbody>${rows||`<tr><td colspan="${data.columns.length+1}">${esc(t("Geen urenroosters binnen de gekozen filters."))}</td></tr>`}</tbody></table></div>${!c.print&&data.totalRows>80?`<div class="r02-controls"><span>${data.rowPage*80+1}–${Math.min(data.totalRows,(data.rowPage+1)*80)} / ${data.totalRows}</span>${btn("Vorige mensen / middelen","heatmap-rows-prev",data.rowPage?"":"disabled")}${btn("Volgende mensen / middelen","heatmap-rows-next",(data.rowPage+1)*80<data.totalRows?"":"disabled")}</div>`:""}`;
  }
  function coordinates(value) {
    if(typeof value==="string"){
      const match=value.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)$/);if(!match)return null;value={latitude:match[1],longitude:match[2]};
    }
    if(!value||typeof value!=="object")return null;
    const latitude=value.latitude??value.lat,longitude=value.longitude??value.lng??value.lon;
    if(!known(latitude)||!known(longitude)||Math.abs(Number(latitude))>90||Math.abs(Number(longitude))>180)return null;
    return {latitude:Number(latitude),longitude:Number(longitude)};
  }
  function locationFor(item,state) {
    const p=state.projects?.byId?.[item.projectId]||{},raw=item.location||p.location||p.address||"";
    const label=typeof raw==="string"?raw.trim():[raw.address,raw.street,raw.postalCode,raw.city,raw.name].filter(Boolean).join(", ");
    const position=coordinates(item.details)||coordinates(item.coordinates)||coordinates(raw)||coordinates(p.coordinates)||coordinates(p.location)||coordinates(p);
    return {label,position};
  }
  function mapGroups(items,state) {
    const groups=new Map();
    for(const item of unique(items)){const location=locationFor(item,state),key=JSON.stringify([location.label,location.position]);if(!groups.has(key))groups.set(key,{...location,items:[]});groups.get(key).items.push(item);}
    return [...groups.values()];
  }
  function locationMap(c) {
    // Use booking keys in preferences; no addresses or coordinates are persisted.
    const groups=ordered(mapGroups(c.items,c.state),c.r02.orders.locations,g=>String(g.items[0].id));
    const points=groups.filter(g=>g.position),mean=points.length?points.reduce((sum,g)=>sum+g.position.latitude,0)/points.length:0;
    const factor=Math.max(.001,Math.cos(mean*Math.PI/180)),xs=points.map(g=>g.position.longitude*factor),ys=points.map(g=>g.position.latitude);
    const extent=values=>{const low=Math.min(...values),high=Math.max(...values),padding=Math.max(.005,(high-low)*.12);return [low-padding,high+padding];};
    const [west,east]=points.length?extent(xs):[0,1],[south,north]=points.length?extent(ys):[0,1];
    const plot=points.map(g=>{const i=groups.indexOf(g),x=70+(g.position.longitude*factor-west)/(east-west)*760,y=390-(g.position.latitude-south)/(north-south)*330,ids=g.items.map(a=>String(a.id)),selected=ids.every(id=>c.selected.has(id));return `<g class="r02-map-pin ${selected?"is-selected":""}" role="button" tabindex="0" data-assignment-id="${esc(ids[0])}" data-assignment-ids="${esc(JSON.stringify(ids))}" aria-label="${esc((g.label||t("Locatiekaart"))+" · "+g.position.latitude+", "+g.position.longitude)}" transform="translate(${x.toFixed(2)},${y.toFixed(2)})"><title>${esc(g.label||g.position.latitude+", "+g.position.longitude)}</title><circle r="15"></circle><text y="5" text-anchor="middle">${i+1}</text></g>`;}).join("");
    const svg=points.length?`<svg class="r02-location-map" viewBox="0 0 900 440" role="group" aria-label="${esc(t("Locatiekaart")+" · "+t("Opgeslagen coördinaten"))}"><rect x="70" y="60" width="760" height="330" fill="#edf4f7"></rect>${[0,1,2,3,4].map(i=>`<path d="M ${70+i*190} 60 V 390 M 70 ${60+i*82.5} H 830" stroke="#c6d9e3" fill="none"></path>`).join("")}<text x="70" y="32">${esc(t("Noord"))} ↑</text><text x="760" y="425">${esc(t("Oost"))} →</text><text x="70" y="412">${(west/factor).toFixed(4)}°</text><text x="750" y="412">${(east/factor).toFixed(4)}°</text><text x="6" y="70">${north.toFixed(4)}°</text><text x="6" y="390">${south.toFixed(4)}°</text>${plot}</svg>`:`<div class="r02-map-empty">${esc(t("Geen coördinaten opgeslagen. Vul de locatie en coördinaten in bij Details."))}</div>`;
    return `<section class="r02-geographic"><h3>${esc(t("Locatiekaart"))} · ${esc(t("Opgeslagen coördinaten"))}</h3>${svg}<div class="r02-location-list">${groups.map((g,i)=>{const destination=g.position?g.position.latitude+","+g.position.longitude:g.label;return `<section class="r02-location-group"><h4${orderAttrs(c,"locations",g.items[0].id,groups.length)}>${i+1}. ${esc(g.label||t("Locatie ontbreekt"))}${arrows(c,"x",i,groups.length)}</h4><small>${g.position?esc(g.position.latitude+", "+g.position.longitude):esc(t("Coördinaten ontbreken"))}</small>${destination&&!c.print?`<a class="dp-btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(destination)}">${esc(t("Open route"))} ↗</a>`:""}${ordered(g.items,c.r02.orders.mapRows).map((item,index)=>card(item,c,{index,count:g.items.length})).join("")}</section>`;}).join("")||`<p>${esc(t("Geen dagboekingen binnen deze selectie."))}</p>`}</div></section>`;
  }
  function split(c) {
    const departments=[["__current__","Huidige afdeling"],["","Alle afdelingen"],...c.departments.map(d=>[d.id,d.name])];
    const panes=["left","right"].map(key=>{
      const pane=c.r02.split[key],label=key==="left"?"Linker tijdlijn":"Rechter tijdlijn",controls=c.print?"":`<div class="r02-pane-controls">${select("split."+key+".departmentId","Afdeling",departments,pane.departmentId)}${select("split."+key+".lens","Weergave",[["work","Werk"],["people","Mensen"],["resources","Middelen"]],pane.lens)}<label>${esc(t("Extra zoekfilter"))}<input class="dp-input" type="search" data-r02="split.${key}.query" value="${esc(pane.query)}" aria-label="${esc(t(label)+" · "+t("Extra zoekfilter"))}"></label></div>`;
      return `<section class="r02-split-pane" data-r02-pane="${key}" aria-label="${esc(t(label))}"><h3${orderAttrs(c,"panes",key,2)}>${esc(t(label))}${arrows(c,"x",key==="left"?0:1,2)}</h3>${controls}${c.timelinePane?.(pane,key)||""}</section>`;
    });
    return `<div class="r02-controls"><p class="dp-small">${esc(t("Een boeking blijft dezelfde boeking in beide tijdlijnen."))}</p>${c.print?"":`<label><input type="checkbox" data-r02="split.sync" ${c.r02.split.sync?"checked":""}> ${esc(t("Scroll synchroniseren"))}</label>`}</div><div class="r02-split" style="--r02-left:${c.r02.split.ratio}%">${panes[0]}${c.print?"":`<div class="r02-split-resizer" data-r02-split-resize role="separator" tabindex="0" aria-label="${esc(t("Breedte tijdlijnen"))}" aria-orientation="vertical" aria-valuemin="25" aria-valuemax="75" aria-valuenow="${c.r02.split.ratio}"></div>`}${panes[1]}</div>`;
  }
  function monitorMetrics(items,today=localToday()) {
    const rows=unique(items),knownHours=rows.filter(item=>known(item.actualHours));
    return {total:rows.length,planned:rows.filter(item=>stage(item)==="gepland").length,active:rows.filter(item=>stage(item)==="bezig").length,done:rows.filter(item=>stage(item)==="gereed").length,
      late:rows.filter(item=>stage(item)!=="gereed" && (item.details?.deadline||item.date) && (item.details?.deadline||item.date)<today).length,
      actualHours:knownHours.reduce((sum,item)=>sum+Number(item.actualHours),0),actualKnown:knownHours.length,actualMissing:rows.length-knownHours.length};
  }
  function monitor(c) {
    const metric=monitorMetrics(c.items,c.today||localToday());
    // A transfer is also visible at its destination. Keep the booking in its
    // own department, including for KPIs, work lists, refreshes and prints.
    const incoming=c.view.departmentId&&c.allItems.some(item=>item.status==="gereed"&&item.details?.workflow?.nextDepartmentId)
      ? filterSnapshot(c,c.state,true) : [];
    const signalRows=unique([...c.items,...incoming]);
    const titles=new Map(signalRows.map(item=>[item.id,item.title||item.id]));
    const signals=c.signalsModel?.signals?.(c.state,signalRows,c.today||localToday())||[];
    const signalText=signal=>[titles.get(signal.itemId),t(signal.message),signal.kind==="handoff"?c.departmentName(signal.departmentId):""].filter(Boolean).join(" · ");
    const kpi=(key,label,value)=>`<article><span>${esc(t(label))}</span><strong data-r02-kpi="${key}">${esc(value)}</strong></article>`;
    const work=c.items.filter(item=>stage(item)!=="gereed").sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.startTime).localeCompare(String(b.startTime)));
    return `<div class="r02-monitor"><header><h2>${esc(t("Werkplaatsmonitor"))}</h2><p>${esc(t("Alleen lezen · elke 30 seconden bijwerken"))}</p>${c.print?"":btn("Server bijwerken","monitor-refresh")+`<button type="button" class="dp-btn" data-action="view-fullscreen">${esc(t("Volledig scherm"))}</button>`}</header><div class="r02-monitor-status" role="status">${esc(t(c.remote?"Opgeslagen bedrijfsplanning":"Huidige bedrijfsplanning"))} · ${esc(t("Laatste uitlezing"))}: ${esc(new Date().toLocaleTimeString(root.CWSLocale?.locale?.()||"nl-NL"))}</div><div class="r02-kpis">${kpi("total","Werkpakketten",metric.total)+kpi("planned","Gepland",metric.planned)+kpi("active","In uitvoering",metric.active)+kpi("done","Gereed",metric.done)+kpi("late","Te laat",metric.late)+kpi("actual","Geregistreerde uren",metric.actualKnown?number(metric.actualHours):"—")}</div>${metric.actualMissing?`<p class="dp-small">${esc(t("Urenregistratie ontbreekt"))}: ${metric.actualMissing} / ${metric.total}</p>`:""}<section class="r02-signals"><h3>${esc(t("Meldingen"))}</h3>${signals.length?`<ul>${signals.map(signal=>`<li data-r02-signal="${esc(signal.kind)}"><span>${esc(signalText(signal))}</span>${c.print?"":btn("Details","open",`data-id="${esc(signal.itemId)}"`)}</li>`).join("")}</ul>`:`<p>${esc(t("Geen actieve meldingen."))}</p>`}</section><h3>${esc(t("Volgende werkzaamheden"))}</h3><div class="r02-monitor-work">${work.map(item=>card(item,c,{readonly:true})).join("")||`<p>${esc(t("Geen dagboekingen binnen deze selectie."))}</p>`}</div></div>`;
  }
  function filterSnapshot(context,state,incoming=false) {
    const c=incoming?context:prepare({...context,state,resources:null,allItems:null,departments:null}),view=c.view,ctx=c.model.calculationContext(state,c.resources);
    const validation=view.status==="attention"?c.model.validate(state,c.allItems,{replacingIds:c.allItems.map(a=>a.id)}):null;
    const attention=new Set([...(validation?.errors||[]),...(validation?.warnings||[])].map(issue=>String(issue.itemId).replace(/^dp_(gantt_)/,"$1")));
    return c.allItems.filter(item=>{
      if(!item.date||item.date<c.range.start||item.date>c.range.end)return false;
      if(item.source==="gantt"&&item.hoursSource==="task-day-override"&&item.hours===0&&!item.startTime&&!item.endTime&&!item.employeeIds?.length&&!item.resourceBookings?.length)return false;
      if(view.weekend===false&&view.scale!=="detail"&&[0,6].includes(new Date(item.date+"T12:00:00Z").getUTCDay()))return false;
      if(incoming){
        if(item.status!=="gereed"||!item.details?.workflow?.nextDepartmentId||
          c.departmentId(item.details.workflow.nextDepartmentId)!==c.departmentId(view.departmentId)||
          c.departmentId(item.departmentId)===c.departmentId(view.departmentId))return false;
      }else if(view.departmentId&&c.departmentId(item.departmentId)!==c.departmentId(view.departmentId))return false;
      if(view.myPlanning&&!(item.employeeIds||[]).some(id=>c.getMyResourceIds?.().includes(String(id))))return false;
      if(view.projectId&&String(item.projectId)!==String(view.projectId))return false;
      const ids=resourceIds(item);
      if(view.resourceId&&!ids.includes(String(view.resourceId)))return false;
      if(view.resourceType&&!ids.some(id=>{const r=c.resourcesById.get(id);return (r?.customType?"custom:"+r.customType:r?.type)===view.resourceType;}))return false;
      if(view.status==="released"&&item.releaseStatus!=="released")return false;
      if(view.status==="attention"&&!item.locked&&!attention.has(String(item.id)))return false;
      if(view.status==="unassigned"&&item.hours!==null&&c.model.effortKnown(state,item,ctx)&&item.startTime&&item.endTime&&item.employeeIds?.length&&item.employeeIds.length>=Number(item.requiredPeople||0)&&c.model.assignedHours(state,item,ctx)>=Number(item.hours||0))return false;
      if(!c.matchesQuery(item,view.query))return false;
      return true;
    });
  }
  function snapshotIssues(context) {
    const check=context.model.validate(context.state,context.items,{replacingIds:context.items.map(item=>item.id)}),byId=new Map();
    for(const issue of [...check.errors,...check.warnings]){
      const id=String(issue.itemId||"");if(!byId.has(id))byId.set(id,[]);byId.get(id).push(t(issue.message));
    }
    return item=>[...new Set([...(byId.get(String(item.id))||[]),...(byId.get("dp_"+item.id)||[]),...(item.locked?[t("Vergrendeld")]:[])])];
  }
  function render(layout,context) {
    if(!advanced.has(layout))return "";
    const c=prepare(context);
    const reset=!c.print&&c.canArrange!==false&&orderKeys[layout]?.some(key=>c.r02.orders[key]?.length)?btn("Standaardvolgorde","reset-order"):"";
    return `<div class="r02-view r02-view-${layout}" data-r02-view="${layout}" data-r02-scroll="view-${layout}">${reset}${({kanban,heatmap,map:locationMap,split,monitor})[layout](c)}</div>`;
  }
  let controller=null,timer=null,dragged=null,currentMonitor=null,scrolls=new Map();
  const monitorSnapshot=view=>view?.layout==="monitor"&&currentMonitor?.view===view?currentMonitor:null;
  function beforeRender(element) {
    element?.querySelectorAll('[data-r02-scroll], [data-r02-pane] [data-dp-scroll]').forEach(node=>scrolls.set(node.dataset.r02Scroll||"split-"+node.closest('[data-r02-pane]').dataset.r02Pane,[node.scrollLeft,node.scrollTop]));
    controller?.abort();controller=null;if(timer)root.clearInterval(timer);timer=null;dragged=null;currentMonitor=null;
  }
  function destroy() { beforeRender();scrolls.clear(); }
  function bind(element,context) {
    if(!advanced.has(context.view.layout))return;
    const c=prepare(context);controller=new AbortController();const {signal}=controller;
    const change=(path,value)=>{
      const next=clone(c.r02),keys=path.split('.');
      let target=next;
      for(const key of keys.slice(0,-1))target=target[key];
      target[keys.at(-1)]=value;
      if(path.startsWith("heatmap")&&!/Page$/.test(path)){next.heatmapPage=0;next.heatmapRowPage=0;}
      (c.saveOrder||c.setState)({r02:next});
    };
    const listen=(target,type,fn,opts={})=>target.addEventListener(type,fn,{...opts,signal});
    // Layout actions write only personal preferences, never assignments. Work
    // packages may be reordered inside their current stage or location only.
    function orderSiblings(source){
      const key=source.dataset.r02Order;
      const container=key==="kanbanRows"||key==="mapRows"?source.parentElement:element;
      return [...container.querySelectorAll(`[data-r02-order="${key}"]`)];
    }
    function move(source, target, selectedIds) {
      const key=source?.dataset.r02Order;
      if(!key||!target||target===source||target.dataset.r02Order!==key)return;
      if(key==="panes"){
        const {left,right,ratio}=c.r02.split;
        return change("split",{...c.r02.split,left:right,right:left,ratio:100-ratio});
      }
      const ids=orderSiblings(source).map(node=>node.dataset.orderId);
      const moving=new Set(selectedIds||[source.dataset.orderId]),drop=target.dataset.orderId;
      if(!ids.includes(drop)||moving.has(drop))return;
      const result=ids.filter(id=>!moving.has(id));
      const after=ids.indexOf(source.dataset.orderId)<ids.indexOf(drop);
      result.splice(result.indexOf(drop)+Number(after),0,...ids.filter(id=>moving.has(id)));
      // Only save moved slots, including the rows in between. Keep previous
      // ordering for hidden rows, other groups and other heatmap pages.
      const saved=new Set(c.r02.orders[key]);
      const updated=result.filter((id,i)=>saved.has(id)||id!==ids[i]);
      const visible=new Set(updated);
      for(const id of updated)saved.add(id);
      let i=0;
      change("orders."+key,[...saved].map(id=>visible.has(id)?updated[i++]:id));
    }
    function step(button) {
      const source=button.closest("[data-r02-order]"), {r02Order:key,orderId:id}=source.dataset;
      const nodes=orderSiblings(source);
      const dir=button.dataset.r02Move;
      const target=nodes[nodes.indexOf(source)+(["left","up"].includes(dir)?-1:1)];
      if(!target)return;
      move(source,target);
      const newId=key==="panes"?target.dataset.orderId:id;
      const node=element.querySelector(`[data-r02-order="${key}"][data-order-id="${CSS.escape(newId)}"]`);
      const focus=node?.querySelector(`[data-r02-move="${dir}"]:enabled`)||node?.querySelector("[data-r02-move]:enabled");
      focus?.focus({preventScroll:true});
      focus?.scrollIntoView({block:"nearest",inline:"nearest"});
    }
    listen(element,"keydown",event=>{
      if(!event.altKey||event.target.matches("input,textarea,select")||!event.key.startsWith("Arrow"))return;
      const node=event.target.closest("[data-r02-order]");
      const button=node?.querySelector(`[data-r02-move="${event.key.slice(5).toLowerCase()}"]`);
      if(!button)return;
      event.stopPropagation();event.preventDefault();
      if(!button.disabled)step(button);
    },{capture:true});
    const setStatus=async(ids,next,snapshot)=>{
      const current=c.getItems(ids);if(current.length!==ids.length||snapshot&&JSON.stringify(current)!==snapshot){c.refresh();c.notify(t("Het werkpakket is intussen gewijzigd. Probeer opnieuw."),true);return;}
      const changes=stageChanges(current,next,c.canEdit);if(!changes.length)return;
      const saved=await c.commit(changes,"dayplanning_status_updated",t("Status bijgewerkt"));
      if(!saved)for(const item of c.getItems(ids)){
        const input=element.querySelector(`[data-r02-status="${CSS.escape(String(item.id))}"]`);
        if(input)input.value=stage(item);
      }
    };
    listen(element,"change",event=>{
      const input=event.target,path=input.dataset.r02,id=input.dataset.r02Status;
      if(!path&&!id)return;event.stopPropagation();
      if(id){const current=c.items.find(item=>String(item.id)===id);return void setStatus([id],input.value,current?JSON.stringify([current]):"");}
      change(path,input.type==="checkbox"?input.checked:input.value);
    },{capture:true});
    listen(element,"click",event=>{
      const button=event.target.closest("[data-r02-move]");
      if(button){event.stopPropagation();if(!button.disabled)step(button);return;}
      const action=event.target.closest("[data-r02-action]");if(!action||action.disabled)return;event.stopPropagation();
      const key=action.dataset.r02Action;
      if(key==="reset-order"){
        const orders={...c.r02.orders};
        for(const name of orderKeys[c.view.layout])delete orders[name];
        return change("orders",orders);
      }
      if(key==="open")return c.openDetails(action.dataset.id,c.view.layout==="monitor"?{snapshot:(currentMonitor||c).state}:{});
      if(key==="heatmap-open")return c.openHeatmap(action.dataset);
      const data=c.view.layout==="heatmap"?heatmapData(c):null;
      if(key==="heatmap-prev"||key==="heatmap-next")return change("heatmapPage",data.page+(key.endsWith("next")?1:-1));
      if(key==="heatmap-rows-prev"||key==="heatmap-rows-next")return change("heatmapRowPage",data.rowPage+(key.endsWith("next")?1:-1));
      if(key==="monitor-refresh")void refreshMonitor();
    },{capture:true});
    listen(element,"dragstart",event=>{
      const header=event.target.closest("[data-r02-order]");
      if(header&&header.dataset.r02Order!=="kanbanRows"){
        event.stopPropagation();dragged={header};
        event.dataTransfer.effectAllowed="move";
        event.dataTransfer.setData("application/x-cws-view-order",header.dataset.r02Order);
        return;
      }
      const card=event.target.closest("[data-r02-kanban-id]");if(!card)return;event.stopPropagation();
      // Checkboxes and Ctrl/Shift-click update the selection without a render.
      // Only visible cards in the current selection may move together.
      const selected=new Set(c.getSelectedIds?.()||c.selected),id=card.dataset.r02KanbanId;
      const ids=selected.has(id)?c.items.map(item=>String(item.id)).filter(key=>selected.has(key)):[id],items=c.getItems(ids);
      if(!stageChanges(items,"gepland",c.canEdit).length){event.preventDefault();return;}
      const from=stage(items[0]);
      dragged={card,ids,from:items.every(item=>stage(item)===from)?from:null,snapshot:JSON.stringify(items)};
      event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("application/x-cws-kanban",JSON.stringify(ids));
    },{capture:true});
    let highlighted;
    const clearHighlight=()=>{highlighted?.classList.remove("r02-order-target");highlighted=null;};
    function dropTarget(node) {
      if(!dragged)return;
      if(dragged.card)return node.closest("[data-r02-status-column]");
      const key=dragged.header.dataset.r02Order;
      const scope={stages:".r02-kanban-column",panes:".r02-split-pane",locations:".r02-location-group",
        people:"tr",resources:"tr",department:"tr"}[key];
      const selector=`[data-r02-order="${key}"]`;
      const target=scope?node.closest(scope)?.querySelector(selector):node.closest(selector);
      if(key==="mapRows"&&target?.parentElement!==dragged.header.parentElement)return;
      return target;
    }
    listen(element,"dragover",event=>{
      const target=dropTarget(event.target);
      if(target!==highlighted)clearHighlight();
      if(!target)return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect="move";
      highlighted=target;target.classList.add("r02-order-target");
    },{capture:true});
    listen(element,"drop",event=>{
      const target=dropTarget(event.target);if(!target)return;
      event.preventDefault();event.stopPropagation();
      const source=dragged;dragged=null;clearHighlight();
      if(source.header)return move(source.header,target);
      const next=target.dataset.r02StatusColumn;
      if(source.from===next)
        return move(source.card,event.target.closest("[data-r02-kanban-id],[data-r02-order=kanbanRows]"),source.ids);
      void setStatus(source.ids,next,source.snapshot);
    },{capture:true});
    listen(element,"dragend",()=>{dragged=null;clearHighlight();});
    const nodes=[...element.querySelectorAll('[data-r02-scroll], [data-r02-pane] [data-dp-scroll]')];
    for(const node of nodes){const saved=scrolls.get(node.dataset.r02Scroll||"split-"+node.closest('[data-r02-pane]').dataset.r02Pane);if(saved){node.scrollLeft=saved[0];node.scrollTop=saved[1];}}
    if(c.view.layout==="split"){
      const panes=[...element.querySelectorAll('[data-r02-pane] [data-dp-scroll]')];let syncing=false;
      if(c.r02.split.sync)for(const source of panes)listen(source,"scroll",()=>{if(syncing)return;syncing=true;for(const target of panes)if(target!==source){const x=source.scrollLeft/Math.max(1,source.scrollWidth-source.clientWidth);target.scrollLeft=x*Math.max(0,target.scrollWidth-target.clientWidth);target.scrollTop=source.scrollTop;}root.requestAnimationFrame(()=>{syncing=false;});},{passive:true});
      const handle=element.querySelector('[data-r02-split-resize]'),splitNode=handle?.parentElement;
      if(handle){
        listen(handle,"keydown",event=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
          event.preventDefault();event.stopPropagation();
          change("split.ratio",event.key==="Home"?25:event.key==="End"?75:c.r02.split.ratio+(event.key==="ArrowLeft"?-5:5));
          element.querySelector("[data-r02-split-resize]")?.focus({preventScroll:true});
        });
        let resize=null;
        listen(handle,"pointerdown",event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();resize={pointerId:event.pointerId,ratio:c.r02.split.ratio};handle.setPointerCapture(event.pointerId);},{capture:true});
        listen(handle,"pointermove",event=>{if(!resize||resize.pointerId!==event.pointerId)return;const box=splitNode.getBoundingClientRect();resize.ratio=Math.max(25,Math.min(75,(event.clientX-box.left)/box.width*100));splitNode.style.setProperty("--r02-left",resize.ratio+"%");handle.setAttribute("aria-valuenow",String(Math.round(resize.ratio)));});
        listen(handle,"pointerup",event=>{if(!resize||resize.pointerId!==event.pointerId)return;const ratio=resize.ratio;resize=null;handle.releasePointerCapture(event.pointerId);change("split.ratio",ratio);});
        listen(handle,"pointercancel",()=>{resize=null;splitNode.style.setProperty("--r02-left",c.r02.split.ratio+"%");handle.setAttribute("aria-valuenow",String(c.r02.split.ratio));});
      }
    }
    let refreshing=false;
    async function refreshMonitor(){
      if(c.view.layout!=="monitor"||refreshing||signal.aborted||root.document.hidden)return;
      const company=c.company,identity=company?.get?.(),api=c.api;
      const status=()=>element.querySelector('.r02-monitor-status');
      if(!identity?.companyId||typeof company.fetch!=="function")return;
      if(api?.hasPendingChanges?.()){if(status())status().textContent=t("Bijwerken uitgesteld tot lokale wijzigingen zijn opgeslagen.");return;}
      refreshing=true;
      try{
        const response=await company.fetch("/api/state?payload=raw-state",{credentials:"same-origin",cache:"no-store",signal});
        if(!response.ok)throw new Error("MONITOR_FETCH");const state=await response.json();
        if(signal.aborted||company.get()?.companyId!==identity.companyId||company.get()?.email!==identity.email||api?.hasPendingChanges?.())return;
        const header=response.headers.get("X-CWS-Company");if(header&&header!==identity.companyId)throw new Error("MONITOR_SCOPE");
        const target=element.querySelector('[data-r02-view="monitor"]');if(!target)return;
        const updated=prepare({...c,state,resources:null,allItems:null,departments:null,items:filterSnapshot(c,state),remote:true});
        updated.issues=snapshotIssues(updated);currentMonitor=updated;target.innerHTML=monitor(updated);
      }catch(error){if(!signal.aborted&&status())status().textContent=t("Bijwerken mislukt; de laatst gelezen planning blijft zichtbaar.");}
      finally{refreshing=false;}
    }
    if(c.view.layout==="monitor"){currentMonitor=c;timer=root.setInterval(()=>void refreshMonitor(),30000);}
  }
  const printCss='.r02-controls,.r02-pane-controls,.r02-workcard footer,.r02-workcard input,.r02-split-resizer{display:none!important}.r02-kanban{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.r02-kanban-column{border:1px solid #b8cbd8;padding:6px;min-width:0}.r02-kanban-column h3{display:flex;justify-content:space-between}.r02-workcard{border:1px solid #c6d7e3;padding:6px;margin:6px 0;break-inside:avoid;overflow-wrap:anywhere}.r02-workcard header{font-weight:bold}.r02-workcard>span,.r02-workcard>small{display:block}.r02-heatmap{border-collapse:collapse;width:100%;font-size:10px}.r02-heatmap td,.r02-heatmap th{border:1px solid #b8cbd8;padding:4px;text-align:center}.r02-heatmap th small{display:block}.r02-heat-free{background:#e8f4ec}.r02-heat-full{background:#fff0c2}.r02-heat-over{background:#ffe0e0}.r02-heat-none{background:#e5e9ec}.r02-heat-unknown{background:#eee}.r02-heat-legend{display:flex;gap:8px;flex-wrap:wrap}.r02-location-map{display:block;width:100%;max-height:100mm}.r02-map-pin circle{fill:#145b8b}.r02-map-pin text{fill:white}.r02-location-list,.r02-monitor-work{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.r02-kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}.r02-kpis article{border:1px solid #c6d7e3;padding:6px}.r02-kpis strong{display:block;font-size:24px}.r02-warning{color:#8e2c14}.r02-split-print{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.r02-print-timeline{border-collapse:collapse;width:100%;table-layout:fixed}.r02-print-timeline th,.r02-print-timeline td{border:1px solid #cbd9e3;padding:5px;overflow-wrap:anywhere}.r02-print-axis{background:#e5eef5;height:12px;position:relative}.r02-print-axis i{display:block;height:12px;background:#1f6b9b}.r02-signals li{break-inside:avoid}.r02-signals button{display:none}';
  function print(context,ids) {
    context=monitorSnapshot(context.view)||context;
    const availableIds=context.view.freeOnly?new Set(context.getAvailableResourceIds?.()||[]):null;
    const c=prepare({...context,state:clone(context.state),items:clone(context.items),allItems:clone(context.allItems),resources:clone(context.resources),print:true});
    const selected=c.view.layout==="monitor"||ids==null?null:new Set(ids.map(String));
    const items=selected?c.items.filter(item=>selected.has(String(item.id))):c.items;
    const layout=c.view.layout,rows=items.map(item=>({id:String(item.id),departmentId:item.departmentId,item,values:{work:item.title||t("Los werkpakket"),project:c.projectName(item.projectId),date:item.date,hours:number(item.hours)}}));
    // Freeze each side independently. An assignment visible on one side may be hidden on the other.
    const paneIds=layout==="split"&&c.range.availabilityFilter?new Map([c.r02.split.left,c.r02.split.right].map(pane=>[pane,c.getPaneIds(pane)])):null;
    function printTimeline(list,pane){
      const departmentId=pane.departmentId==="__current__"?c.view.departmentId:pane.departmentId;
      const subset=list.filter(item=>paneIds?paneIds.get(pane).has(String(item.id)):(!departmentId||c.departmentId(item.departmentId)===c.departmentId(departmentId))&&c.matchesQuery(item,pane.query));
      if(c.view.timeAxis==="left"){
        const groups=new Map();
        for(const item of subset){
          const linked=pane.lens==="people"?item.employeeIds||[]:pane.lens==="resources"?resourceIds(item).filter(id=>!["employee","person","medewerker"].includes(c.resourcesById.get(id)?.type)):[item.projectId||""];
          const ids=pane.lens==="work"?linked:root.CWSPlanboardAxes.printResourceIds(linked,pane.lens,c.view,c.resourcesById,availableIds);
          for(const id of new Set(ids.length?ids:linked.length||c.view.freeOnly?[]:[""])){
            if(!groups.has(id))groups.set(id,{label:pane.lens==="work"?c.projectName(id):id?c.resourceName(id):t("Los werkpakket"),days:new Map()});
            const days=groups.get(id).days;if(!days.has(item.date))days.set(item.date,[]);days.get(item.date).push(item);
          }
        }
        if(!groups.size)groups.set("",{label:t("Project / werk"),days:new Map()});
        const dates=[];
        for(let date=c.range.start;date<=c.range.end;date=c.model.addDays(date,1)){
          const weekday=new Date(date+"T00:00:00Z").getUTCDay();if(c.range.weekend===false&&(weekday===0||weekday===6))continue;
          dates.push(date);
        }
        const entries=[...groups.values()],tables=[];
        for(let offset=0;offset<entries.length;offset+=3){
          const batch=entries.slice(offset,offset+3);
          const headings='<th scope="col">'+esc(t("Datum / tijd"))+'</th>'+batch.map(group=>'<th scope="col">'+esc(group.label)+'</th>').join("");
          const body=dates.map(date=>'<tr data-print-date="'+esc(date)+'"><th scope="row">'+esc(new Date(date+"T00:00:00Z").toLocaleDateString(root.CWSLocale?.locale?.()||"nl-NL",{weekday:"short",day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC"}))+'<br>W'+c.model.isoWeekMeta(date).week+'</th>'+batch.map(group=>'<td>'+(group.days.get(date)||[]).map(item=>'<div class="r02-workcard" data-print-row="'+esc(item.id)+'"><strong>'+esc(item.title||t("Los werkpakket"))+'</strong><br>'+esc(item.startTime||"—")+'–'+esc(item.endTime||"—")+'<br>'+esc(c.projectName(item.projectId))+'<br>'+esc(resourceIds(item).map(c.resourceName).join(", "))+'<br>'+esc(number(item.hours))+' '+esc(t("Mensuren"))+'</div>').join("")+'</td>').join("")+'</tr>').join("");
          tables.push('<table class="r02-print-timeline r02-print-time-left"><thead><tr>'+headings+'</tr></thead><tbody>'+body+'</tbody></table>');
        }
        return tables.join("");
      }
      return `<table class="r02-print-timeline"><thead><tr><th>${esc(t("Project / werk"))}</th><th>${esc(t("Datum / tijd"))}</th></tr></thead><tbody>${subset.map(item=>{const start=c.model.timeMinutes(item.startTime),end=c.model.timeMinutes(item.endTime),valid=start!==null&&end!==null&&end>start;return `<tr data-print-row="${esc(item.id)}"><td>${esc(c.projectName(item.projectId))}<br>${esc(item.title||t("Los werkpakket"))}<br>${esc(resourceIds(item).map(c.resourceName).join(", "))}</td><td>${esc(item.date)}<br>${esc(item.startTime||"—")}–${esc(item.endTime||"—")}${valid?`<div class="r02-print-axis"><i style="margin-left:${start/1440*100}%;width:${(end-start)/1440*100}%"></i></div>`:""}</td></tr>`;}).join("")}</tbody></table>`;
    }
    return root.UI.printTable({key:"dayplanning-r02-"+layout,title:t(layouts.find(([key])=>key===layout)?.[1]||"Dagplanning"),subtitle:c.range.start+" – "+c.range.end,paper:"A3 landscape",rows,departments:c.departments,
      columns:[["project","Project"],["work","Activiteit"],["date","Datum"],["hours","Mensuren"]].map(([key,label])=>({key,label:t(label)})),
      description:t(selected?"Alleen de geselecteerde boekingen worden afgedrukt.":"Zichtbare selectie bij openen"),summary:filtered=>[filtered.length+" "+t("Werkpakketten"),c.range.availabilityFilter].filter(Boolean).join(" · "),extraCss:printCss,
      renderRows:filtered=>{
        const printContext={...c,items:filtered.map(row=>row.item),canEdit:()=>false,selected:new Set(),print:true};
        if(layout==="split")return `<div class="r02-split-print">${["left","right"].map(key=>`<section><h3>${esc(t(key==="left"?"Linker tijdlijn":"Rechter tijdlijn"))}</h3>${printTimeline(printContext.items,c.r02.split[key])}</section>`).join("")}</div>`;
        // A heatmap prints the visible heatmap window, while its occupancy still
        // uses all canonical bookings. The explanatory scope note is retained.
        if(layout==="heatmap")return heatmap({...printContext,printWindow:true,...(selected?{onlyResources:new Set(printContext.items.flatMap(resourceIds)),onlyDepartments:new Set(printContext.items.map(item=>c.departmentId(item.departmentId)))}:{})});
        return render(layout,printContext);
      }});
  }
  root.CWSPlanboardR02={layouts,advanced,normalizeOptions,stage,stageChanges,periodColumns,heatmapData,loadClass,coordinates,locationFor,mapGroups,monitorMetrics,monitorSnapshot,filterSnapshot,render,bind,beforeRender,destroy,print,t};
})(typeof window!=="undefined"?window:globalThis);
