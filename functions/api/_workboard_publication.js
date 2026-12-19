import {PLANBOARD_PACKAGE_SQL} from './_module_scope.js';
import '../../js/core/planning-calendar-model.js';
import '../../js/core/dayplanning_model.js';
import '../../js/core/planboard-work-model.js';
import {httpError,json} from './_shared.js';
import {readActiveState,sha256Hex} from './_state_storage.js';
import {departmentIndex} from './_department_scope.js';
import {byteLength} from './_validation.js';
import {calculateProjectSources} from './_gantt_sources.js';

const M=globalThis.CWS_DayPlanningModel,W=globalThis.CWSPlanboardWorkModel;
const invalid=()=>httpError('Controleer de bron, filters en gekozen kolommen van het planbord.',400,'WORKBOARD_SOURCE_INVALID');
const conflict=()=>httpError('De planning is gewijzigd. Herlaad en controleer de selectie opnieuw.',409,'WORKBOARD_SOURCE_CHANGED');
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),list=x=>Array.isArray(x)?x:[],text=x=>String(x??''),norm=x=>text(x).trim().toLowerCase();
const stable=x=>Array.isArray(x)?x.map(stable):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const own=(o,k)=>Object.hasOwn(o||{},k);
// Format the typed values in the immutable display projection, so the reader
// and its PDF agree. Calendar days have no time zone. Leave raw custom fields,
// project codes, free text and the source contract untouched.
export function workboardDay(value,lang){
  if(!M.validDate(value))return value||'';
  return value.split('-').reverse().join(lang==='en'?'/':lang==='de'?'.':'-');
}
const words={nl:['Projectplanning','Werkvoorraad','Volgorde','Project / werkitem','Behandelaar','Werkstatus','Actie','Benodigd','Toegewezen','Nog te verdelen','Planning','Project','Werkpakket','Datum','Van','Tot','Mensuren','Mensen','Middelen','Afdeling','Status','Werkitem'],en:['Project planning','Work stock','Sequence','Project / work item','Owner','Work status','Action','Required','Assigned','Remaining','Planning','Project','Work package','Date','From','Until','Person hours','People','Resources','Department','Status','Work item'],de:['Projektplanung','Arbeitsvorrat','Reihenfolge','Projekt / Arbeitseintrag','Bearbeiter','Arbeitsstatus','Aktion','Benötigt','Zugewiesen','Verbleibend','Planung','Projekt','Arbeitspaket','Datum','Von','Bis','Personenstunden','Personen','Ressourcen','Abteilung','Status','Arbeitseintrag']};
// Applies to JSON reads, PDFs, acknowledgement and queued mail through the
// existing delivery gate. Project-only recipients need current full-project
// access to every disclosed project; an explicit named external grant remains
// bounded to this frozen selection and never creates company access.
export const workboardAvailable=`NOT EXISTS (
 SELECT 1 FROM cws_workboard_sources ws JOIN cws_planboard_revisions wr
 ON wr.company_id=ws.company_id AND wr.board_id=ws.board_id AND wr.board_version=ws.version
 WHERE wr.company_id=d.company_id AND wr.board_id=d.board_id AND wr.sequence=d.sequence AND (
 (d.workboard_project_recipient=1 AND NOT EXISTS(SELECT 1 FROM cws_memberships retained WHERE retained.company_id=d.company_id AND retained.email=d.recipient COLLATE NOCASE AND retained.active=1))
 OR NOT EXISTS(SELECT 1 FROM cws_memberships publisher WHERE publisher.company_id=d.company_id AND publisher.email=d.actor COLLATE NOCASE AND publisher.active=1 AND publisher.access_scope='company' AND publisher.role='admin')
 OR EXISTS(SELECT 1 FROM cws_memberships recipient WHERE recipient.company_id=d.company_id AND recipient.email=d.recipient COLLATE NOCASE AND recipient.access_scope='projects' AND (
 json_extract(ws.source_json,'$.requiresCompanyAccess')=1 OR EXISTS(SELECT 1 FROM json_each(ws.source_json,'$.projectIds') p WHERE NOT EXISTS(
 SELECT 1 FROM cws_project_members grant WHERE grant.company_id=d.company_id AND grant.email=d.recipient COLLATE NOCASE AND grant.project_id=p.value AND grant.active=1 AND grant.scope_kind='project' AND (grant.expires_at IS NULL OR julianday(grant.expires_at)>julianday('now'))))))
 ))`;
function checkedSource(body){
  const s=body.source;
  if(!obj(s)||Object.keys(s).some(k=>!['kind','stateVersion','view','ids','lang'].includes(k))||!['dayplanning','work-stock','work-sequence'].includes(s.kind)||!Number.isSafeInteger(s.stateVersion)||s.stateVersion<1||!obj(s.view))throw invalid();
  const v=s.view,allowed=['date','periodStart','periodEnd','lens','resourceId','resourceType','projectId','departmentId','status','query','workOwner','workStatus','timeAxis','columns','myPlanning','workSort','workFilter','weekend'];
  if(Object.keys(v).some(k=>!allowed.includes(k)))throw invalid();
  for(const [k,value]of Object.entries(v))if(!['columns','myPlanning','workSort','workFilter','weekend'].includes(k)&&(typeof value!=='string'||value.length>1000))throw invalid();
  if(v.myPlanning!==undefined&&typeof v.myPlanning!=='boolean'||v.weekend!==undefined&&typeof v.weekend!=='boolean')throw invalid();
  if(v.workFilter!==undefined&&(s.kind==='dayplanning'||!obj(v.workFilter)||Object.keys(v.workFilter).some(k=>!['key','text'].includes(k))||typeof v.workFilter.key!=='string'||typeof v.workFilter.text!=='string'||v.workFilter.text.length>240))throw invalid();
  if(v.workSort!==undefined&&(!obj(v.workSort)||Object.keys(v.workSort).some(k=>!['key','direction'].includes(k))||typeof v.workSort.key!=='string'||!['asc','desc'].includes(v.workSort.direction)))throw invalid();
  if(!Array.isArray(v.columns)||!v.columns.length||v.columns.length>100||new Set(v.columns).size!==v.columns.length||v.columns.some(k=>typeof k!=='string'||k.length>160))throw invalid();
  if(!Array.isArray(s.ids)||!s.ids.length||s.ids.length>5000||new Set(s.ids).size!==s.ids.length||s.ids.some(id=>typeof id!=='string'||!id||id.length>500))throw invalid();
  if(s.kind==='dayplanning'&&(!M.validDate(v.periodStart)||!M.validDate(v.periodEnd)||v.periodStart>v.periodEnd||(Date.parse(v.periodEnd)-Date.parse(v.periodStart))/86400000>1100))throw invalid();
  if(v.timeAxis&&!['top','left'].includes(v.timeAxis)||v.status&&!['all','unassigned','attention','released'].includes(v.status))throw invalid();
  if(s.lang!==undefined&&!['nl','en','de'].includes(s.lang))throw invalid();
  return JSON.parse(JSON.stringify(s));
}
function projection(state,source,actor){
  // Use the canonical server allocator for automatic task hours. Its absence
  // never turns an unknown demand into a fabricated zero or pixel estimate.
  state=structuredClone(state);
  for(const [id,model]of Object.entries(state.ganttV2?.byProject||{})){
    const allocation=calculateProjectSources(state,id),totals=new Map();
    for(const day of Object.values(allocation.sources))for(const rows of Object.values(day))for(const row of rows)totals.set(String(row.taskId),row.taskHours);
    for(const row of model.rows||[])if(row.hoursMode==='auto'){const amount=row.unscheduled?null:totals.get(String(row.id))??null;row.hoursMode='manual';row.manualHours=amount;row.hours=amount;}
  }
  const view=source.view,lang=source.lang||'nl',l=words[lang],resources=M.resources(state),byResource=new Map(resources.map(r=>[String(r.id),r])),departments=departmentIndex(state);
  if(view.departmentId&&!departments.canonical(view.departmentId))throw invalid();
  const names=ids=>list(ids).map(id=>byResource.get(String(id))?.name||id).join(', '),mine=new Set(resources.filter(r=>r.active!==false&&['employee','person','medewerker'].includes(r.type)&&norm(r.email)===norm(actor)).map(r=>String(r.id)));
  const enumValues={
    'Geen werktekeningen ontvangen':['No working drawings received','Keine Werkzeichnungen erhalten'],
    'Werktekeningen ontvangen':['Working drawings received','Werkzeichnungen erhalten'],
    'Ter controle':['For review','Zur Prüfung'],'Gecontroleerd retour':['Reviewed and returned','Geprüft zurück'],
    'Definitief':['Final','Endgültig'],'Voor uitvoering':['For execution','Zur Ausführung'],
    'Open':['Open','Offen'],'In behandeling':['In progress','In Bearbeitung'],'Wacht op informatie':['Waiting for information','Warten auf Informationen'],'Geblokkeerd':['Blocked','Blockiert'],'Gereed':['Done','Fertig'],'Uren niet ingesteld':['Hours not set','Stunden nicht festgelegt'],'Nog in te plannen':['Not scheduled yet','Noch einzuplanen'],'Gedeeltelijk ingepland':['Partially scheduled','Teilweise eingeplant'],'Volledig ingepland':['Fully scheduled','Vollständig eingeplant'],'concept':['Draft','Entwurf'],'gepland':['Scheduled','Geplant'],'bezig':['In progress','In Bearbeitung'],'gereed':['Done','Fertig']};
  const enumText=value=>lang==='nl'?value:enumValues[value]?.[lang==='en'?0:1]||value;
  const resourceIds=row=>[...new Set([...list(row.employeeIds),...list(row.resourceIds),...list(row.resourceBookings).map(r=>r.resourceId),...list(row.equipmentIds),...list(row.toolIds),...list(row.vehicleIds),...list(row.workspaceIds)].map(String))];
  const category=id=>{const r=byResource.get(id);return r?.customType?'custom:'+r.customType:r?.type;};
  const definitions=list(state.projects?.planboardFields).filter(f=>!f.archived),fieldByKey=new Map(definitions.map(f=>[(source.kind==='dayplanning'?'work:':'field:')+f.id,f]));
  const standard=source.kind==='dayplanning'?[['activity',12],['project',11],['date',13],['time',14],['hours',16],['people',17],['resources',18],['department',19],['status',20],['workItemId',21]]:[['title',3],['owners',4],['workStatus',5],['action',6],['hours',7],['assignedHours',8],['remainingHours',9],['planningStatus',10]];
  const labels=new Map(standard.map(([key,i])=>[key,l[i]]));
  if(source.kind!=='dayplanning')for(const [key,translations]of Object.entries({client:['Opdrachtgever','Client','Auftraggeber'],projectNumber:['Nummer','Number','Nummer'],order:['Volgorde','Sequence','Reihenfolge']}))labels.set(key,translations[lang==='en'?1:lang==='de'?2:0]);
  if(source.kind==='dayplanning')for(const [key,translations]of Object.entries({location:['Locatie','Location','Ort'],teams:['Ploegen','Teams','Teams'],phase:['Fase','Phase','Phase'],time:['Tijd','Time','Zeit'],notes:['Locatie / opmerking','Location / note','Ort / Notiz'],vehicles:['Voertuigen','Vehicles','Fahrzeuge'],supplies:['Benodigdheden','Requirements','Bedarf']}))labels.set(key,translations[lang==='en'?1:lang==='de'?2:0]);for(const [key,f]of fieldByKey)labels.set(key,f.label);
  if(view.columns.some(k=>!labels.has(k))||view.workFilter&&!labels.has(view.workFilter.key))throw invalid();
  const sequenceResources=source.kind==='work-sequence'?resources.filter(resource=>resource.active!==false&&(!view.myPlanning||mine.has(String(resource.id)))&&(!view.resourceId||view.resourceId===resource.id)&&(!view.resourceType||view.resourceType===resource.type)):[],sequenceResourceIds=new Set(sequenceResources.map(resource=>String(resource.id)));
  const sourceRows=source.kind==='dayplanning'?M.list(state):W.list(state),all=new Map(sourceRows.map(r=>[String(r.id),r]));
  const validation=view.status==='attention'?M.validate(state,sourceRows,{replacingIds:sourceRows.map(row=>row.id)}):null,issueIds=new Set([...(validation?.errors||[]),...(validation?.warnings||[])].map(issue=>String(issue.itemId).replace(/^dp_/,'')));
  const myBookings=new Set(M.list(state).filter(row=>list(row.employeeIds).some(id=>mine.has(String(id)))).map(row=>String(row.id)));
  const chosen=source.ids.map(id=>all.get(id));if(chosen.some(row=>!row))throw conflict();
  const match=row=>{
    const project=state.projects?.byId?.[row.projectId];if(!project||project.deleted||project.deletedAt||project.isDeleted||row.deleted||row.deletedAt||row.status==='geannuleerd')return false;
    if(view.projectId&&row.projectId!==view.projectId||view.departmentId&&departments.canonical(row.departmentId)!==departments.canonical(view.departmentId))return false;
    if(source.kind==='dayplanning'){
      if(!row.date||row.date<view.periodStart||row.date>view.periodEnd)return false;
      if(view.weekend===false&&[0,6].includes(new Date(row.date+'T12:00:00Z').getUTCDay()))return false;
      if(view.myPlanning&&!list(row.employeeIds).some(id=>mine.has(String(id))))return false;
      if(view.status==='released'&&row.releaseStatus!=='released')return false;
      if(view.status==='unassigned'&&typeof row.hours==='number'&&Number.isFinite(row.hours)&&M.effortKnown(state,row)&&row.startTime&&row.endTime&&list(row.employeeIds).length>=Number(row.requiredPeople||1)&&M.assignedHours(state,row)>=Number(row.hours||0))return false;
      if(view.status==='attention'&&!issueIds.has(String(row.id).replace(/^dp_/,'')))return false;
    }else{
      if(view.myPlanning&&!list(row.ownerIds).some(id=>mine.has(String(id)))&&!list(row.resourceIds).some(id=>mine.has(String(id)))&&!list(row.bookingIds).some(id=>myBookings.has(String(id))))return false;
      if(view.workOwner&&!list(row.ownerIds).includes(view.workOwner)||view.workStatus&&row.workStatus!==view.workStatus)return false;
    }
    const ids=resourceIds(row),teams=list(row.teamIds);
    if(source.kind==='dayplanning'&&view.resourceType==='team'){
      if(!teams.length||view.resourceId&&!teams.includes(view.resourceId))return false;
    }else if(source.kind==='dayplanning'&&view.resourceType==='employee'){
      if(!list(row.employeeIds).length||view.resourceId&&!list(row.employeeIds).includes(view.resourceId))return false;
    }else if(source.kind==='work-sequence'){
      // The unassigned queue is visible alongside filtered resource queues.
      // A selected item must occur in a current visible group, not merely hold
      // a reference to an inactive or filtered-out catalogue resource.
      if(ids.length&&!ids.some(id=>sequenceResourceIds.has(id)))return false;
    }else if(view.resourceId&&!ids.includes(view.resourceId)||view.resourceType&&!ids.some(id=>category(id)===view.resourceType))return false;
    if(view.query&&!text([row.title,row.notes,project.nr,project.name,source.kind==='dayplanning'?'':row.client,row.action,row.workStatus,...list(row.teamSnapshots).filter(team=>teams.includes(team.teamId)).map(team=>team.name),...list(row.employeeIds).map(id=>byResource.get(id)?.name),...ids.map(id=>byResource.get(id)?.name),...definitions.map(f=>source.kind==='dayplanning'?'':W.fieldValue(state,row,f))].join(' ')).toLocaleLowerCase().includes(view.query.toLocaleLowerCase()))return false;
    return true;
  };
  if(source.kind!=='dayplanning'){
    const stock=W.orderStock(sourceRows.filter(match));
    stock.forEach((row,index)=>row.order=index+1);
    if(view.workFilter){
      const {key,text}=view.workFilter;
      if(chosen.some(row=>!String(W.filterValue(row,key,fieldByKey.get(key),state)).toLowerCase().includes(text.trim().toLowerCase())))throw httpError('De selectie valt buiten het kolomfilter.',403,'WORKBOARD_SCOPE_MISMATCH');
    }
  }
  if(chosen.some(row=>!match(row)))throw httpError('De selectie valt buiten de opgegeven filters of actuele gegevens.',403,'WORKBOARD_SCOPE_MISMATCH');
  const work=W.list(state),workFor=row=>work.find(item=>row.workItemId?item.id===row.workItemId:item.projectId===row.projectId&&(item.ganttTaskId?item.ganttTaskId===String(row.ganttTaskId||row.sourceTaskId):!row.ganttTaskId));
  const scalar=value=>value===null?'':typeof value==='number'?Number.isFinite(value)?String(value):'':['string','boolean'].includes(typeof value)?String(value):'';
  const quantity=value=>lang==='en'?scalar(value):scalar(value).replace('.',',');
  const value=(row,key,resourceId)=>{
    const project=state.projects.byId[row.projectId],field=fieldByKey.get(key);
    if(field){
      const dated=source.kind==='dayplanning',item=dated?workFor(row):row;
      if(!item||item.projectId!==row.projectId)return '';
      const context=dated?{bookingId:row.id}:source.kind==='work-sequence'?{resourceId}:{};
      return scalar(W.fieldValue(state,item,field,context));
    }
    if(key==='location')return scalar(row.location);
    if(key==='date')return workboardDay(row.date,lang);
    if(['hours','assignedHours','remainingHours'].includes(key))return quantity(row[key]);
    if(key==='project')return [project.nr,project.name].filter(Boolean).join(' · ');
    if(key==='title')return [row.title,[project.nr,project.name].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
    if(key==='activity')return row.title||'';
    if(key==='phase'){
      const model=state.ganttV2?.byProject?.[row.projectId],task=list(model?.rows).find(task=>String(task.id)===String(row.ganttTaskId||row.sourceTaskId||''));
      return list(model?.rows).find(phase=>String(phase.id)===String(task?.parent||task?.parentId||''))?.name||'';
    }
    if(key==='notes')return [row.location,row.notes].filter(Boolean).join(' · ');
    if(key==='vehicles')return names(resourceIds(row).filter(id=>byResource.get(id)?.type==='vehicle'));
    if(key==='supplies'){
      const conditions=list(row.requirements).map(req=>[req.label,req.quantity==null?'':quantity(req.quantity)+(req.unit?' '+req.unit:''),enumText(req.status==='ready'?'Gereed':req.status==='blocked'?'Geblokkeerd':'Open')].filter(Boolean).join(' · '));
      const index=lang==='en'?1:lang==='de'?2:0,typeNames={machine:['Machine','Machine','Maschine'],equipment:['Middel','Equipment','Betriebsmittel'],tool:['Gereedschap','Tool','Werkzeug'],vehicle:['Voertuig','Vehicle','Fahrzeug'],workspace:['Werkplek','Workspace','Arbeitsplatz'],consumable:['Verbruiksartikel','Consumable','Verbrauchsmaterial'],material:['Materiaal','Material','Material'],document:['Document','Document','Dokument'],certificate:['Certificaat','Certificate','Zertifikat']};
      const demands=list(row.resourceRequirements).map(need=>{
        const name=byResource.get(String(need.resourceId||''))?.name||typeNames[need.type]?.[index]||(String(need.type||'').startsWith('custom:')?String(need.type).slice(7):typeNames.equipment[index]);
        const amount=typeof need.quantity==='number'&&Number.isFinite(need.quantity)?' × '+quantity(need.quantity)+(need.unit?' '+need.unit:''):'';
        const from=need.startTime||row.startTime,to=need.endTime||row.endTime,window=from&&to?' · '+from+'–'+to:'';
        return ['Benodigd','Required','Benötigt'][index]+': '+name+amount+window+' · '+['behoefte, geen reservering','demand, not a reservation','Bedarf, keine Reservierung'][index];
      });return [...conditions,...demands].join('\n');
    }
    if(['status','workStatus','planningStatus'].includes(key))return enumText(scalar(row[key]));
    if(key==='people')return names(row.employeeIds);
    if(key==='teams')return list(row.teamSnapshots).filter(snapshot=>list(row.teamIds).includes(snapshot.teamId)).map(snapshot=>snapshot.name).filter(name=>typeof name==='string').join(', ');
    if(key==='resources')return names(resourceIds(row).filter(id=>!list(row.employeeIds).includes(id)));
    if(key==='owners')return names(row.ownerIds);
    if(key==='department')return list(state.settings?.tables?.departments).find(d=>d.id===departments.canonical(row.departmentId))?.name||row.departmentId||'';
    if(key==='time'){
      const slot=[row.startTime,row.endTime].filter(Boolean).join('–'),pause=M.bookingBreak(row);
      return pause?slot+' · '+({nl:'Pauze',en:'Break',de:'Pause'})[lang]+' '+M.timeString(pause.start)+'–'+M.timeString(pause.end):slot;
    }
    return scalar(row[key]);
  };
  const sequence=source.kind==='work-sequence',offset=sequence?2:0;
  const columns=view.columns.map((key,i)=>({id:'c'+(i+offset),name:labels.get(key),width:['activity','project','title','action'].includes(key)?220:130}));
  let display=chosen.map(row=>({row}));
  if(sequence){
    // These two structural columns represent the visible queue context. Only
    // canonical catalogue names and per-resource ranks cross this boundary;
    // request ID order, client strings and a different resource's rank do not.
    const index=lang==='en'?1:lang==='de'?2:0,context=[['Resource','Resource','Ressource'],['Positie','Position','Position']];
    columns.unshift(...context.map((names,i)=>({id:'c'+i,name:names[index],width:i?90:160})));
    const canonicalOrder=new Map(sourceRows.map((row,i)=>[row.id,i])),ordered=[...chosen].sort((a,b)=>(a.rankByResource.all??1e8)-(b.rankByResource.all??1e8)||b.priority-a.priority||a.projectNumber.localeCompare(b.projectNumber)||canonicalOrder.get(a.id)-canonicalOrder.get(b.id));
    if(view.workSort){
      if(!labels.has(view.workSort.key))throw invalid();
      const field=fieldByKey.get(view.workSort.key),sortValue=row=>W.filterValue(row,view.workSort.key,field,state);
      ordered.sort((a,b)=>{const left=sortValue(a),right=sortValue(b),comparison=typeof left==='number'&&typeof right==='number'?left-right:String(left??'').localeCompare(String(right??''),{nl:'nl-NL',en:'en-GB',de:'de-DE'}[lang],{numeric:true});return comparison*(view.workSort.direction==='desc'?-1:1);});
    }
    const queues=new Map([['',[]],...sequenceResources.map(resource=>[String(resource.id),[]])]);
    for(const row of ordered){if(!row.resourceIds.length)queues.get('').push(row);else for(const id of row.resourceIds)queues.get(String(id))?.push(row);}
    display=[];
    for(const resource of [{id:'',name:['Nog toewijzen','Not assigned yet','Noch zuweisen'][index]},...sequenceResources]){
      const queue=queues.get(String(resource.id));
      queue.sort((a,b)=>(a.rankByResource[resource.id]??1e8)-(b.rankByResource[resource.id]??1e8));
      for(const [position,row]of queue.entries()){
        if(display.length>=5000)throw httpError('Kies minder regels, kolommen of kortere tekst voor deze gedeelde selectie.',413,'WORKBOARD_SELECTION_LIMIT');
        display.push({row,resource:resource.name,resourceId:resource.id,position:position+1});
      }
    }
  }
  const document={view:'list',columns,rows:display.map(({row,resource,resourceId,position},i)=>({id:'r'+i,cells:{...(sequence?{c0:{text:resource},c1:{text:String(position)}}:{}),...Object.fromEntries(view.columns.map((key,j)=>['c'+(j+offset),{text:value(row,key,resourceId)}]))}}))};
  const contract={...source,projectIds:[...new Set(chosen.map(row=>row.projectId))].sort(),requiresCompanyAccess:view.columns.some(key=>key==='client'||fieldByKey.get(key)?.binding==='project.client')};
  const name=(source.kind==='dayplanning'&&view.lens&&view.lens!=='work'?({nl:'Inzetplanning',en:'Resource planning',de:'Einsatzplanung'})[lang]:l[source.kind==='dayplanning'?0:source.kind==='work-stock'?1:2])+' · v'+source.stateVersion+(view.periodStart?' · '+workboardDay(view.periodStart,lang)+' – '+workboardDay(view.periodEnd,lang):'');
  return {document,contract,name};
}
export async function prepareWorkboard(scope,body){
  if(scope.user.role!=='admin'||scope.user.accessScope==='projects'||scope.supportSession)throw httpError('Alleen een bedrijfsbeheerder mag deze selectie publiceren.',403,'WORKBOARD_PUBLISH_FORBIDDEN');
  if(typeof body.requestId!=='string'||!/^[a-zA-Z0-9._:-]{1,120}$/.test(body.requestId))throw invalid();
  const source=checkedSource(body),{db,tenantId,identity}=scope;
  const requestHash=await sha256Hex(JSON.stringify(stable(source)));
  const previous=await db.prepare('SELECT ws.*,v.name,v.document_json FROM cws_workboard_sources ws JOIN cws_planboard_versions v USING(company_id,board_id,version) WHERE ws.company_id=? AND ws.actor=? AND ws.request_id=?').bind(tenantId,identity.email,body.requestId).first();
  if(previous){if(previous.request_hash!==requestHash)throw httpError('Dit aanvraagkenmerk is al gebruikt voor een andere selectie.',409,'REQUEST_CONFLICT');return result(previous,true);}
  const current=await readActiveState(db,{recover:false}),version=Number(current.activeVersion??current.version??0);if(version!==source.stateVersion)throw conflict();
  const prepared=projection(current.state||{},source,identity.email),{document,contract,name}=prepared;
  if(byteLength(JSON.stringify(document))>512000)throw httpError('Kies minder regels, kolommen of kortere tekst voor deze gedeelde selectie.',413,'WORKBOARD_SELECTION_LIMIT');
  const idSource={...source,stateVersion:undefined};
  const boardId='work-'+(await sha256Hex(JSON.stringify([tenantId,identity.email,stable(idSource)]))).slice(0,40),createdAt=new Date().toISOString();
  const next=await db.prepare('SELECT COALESCE(MAX(version),0)+1 AS version FROM cws_planboard_versions WHERE company_id=? AND board_id=?').bind(tenantId,boardId).first();
  const inserted=await db.batch([
    db.prepare(`INSERT INTO cws_planboard_versions(company_id,board_id,version,request_id,request_hash,operation,name,locked,document_json,undo_json,redo_json,created_at,created_by)
      SELECT ?,?,?,?,?,'prepare-workboard',?,1,?,'[]','[]',?,? WHERE EXISTS(SELECT 1 FROM app_state WHERE tenant_id=? AND state_key='main' AND version=?)
      AND EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
        WHERE m.company_id=? AND m.email=? COLLATE NOCASE AND m.role='admin' AND m.active=1 AND m.access_scope='company'
        AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
        AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
        AND ${PLANBOARD_PACKAGE_SQL})
      AND ?=(SELECT COALESCE(MAX(version),0)+1 FROM cws_planboard_versions WHERE company_id=? AND board_id=?)`).bind(tenantId,boardId,next.version,body.requestId,requestHash,name,JSON.stringify(document),createdAt,identity.email,tenantId,version,tenantId,identity.email,next.version,tenantId,boardId),
    db.prepare(`INSERT INTO cws_workboard_sources(company_id,board_id,version,actor,state_version,kind,source_json,request_id,request_hash,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(tenantId,boardId,next.version,identity.email,version,source.kind,JSON.stringify(contract),body.requestId,requestHash,createdAt),
    db.prepare(`INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json) SELECT ?,?,'workboard_selection_prepared','planboard',?,? WHERE changes()=1`).bind(tenantId,identity.email,boardId,JSON.stringify({boardId,version:next.version,stateVersion:version,kind:source.kind,rows:document.rows.length,columns:document.columns.length}))
  ]);
  if(!inserted[0].meta.changes){
    const replay=await db.prepare('SELECT ws.*,v.name,v.document_json FROM cws_workboard_sources ws JOIN cws_planboard_versions v USING(company_id,board_id,version) WHERE ws.company_id=? AND ws.actor=? AND ws.request_id=?').bind(tenantId,identity.email,body.requestId).first();
    if(replay?.request_hash===requestHash)return result(replay,true);
    throw conflict();
  }
  return result({board_id:boardId,version:next.version,name,lang:source.lang,document_json:JSON.stringify(document)},false);
}
function result(row,replayed){
  const document=JSON.parse(row.document_json),lang=(replayed?JSON.parse(row.source_json).lang:row.lang)||'nl';
  return json({ok:true,board:{boardId:row.board_id,version:row.version,name:row.name,document,locked:true},
    presentation:{scope:'visible',lang,rows:document.rows.map((_,i)=>i),columns:document.columns.map((_,i)=>i)},replayed},replayed?200:201);
}
export async function assertWorkboardPublication(scope,boardId,version,recipients,presentation){
  const source=await scope.db.prepare('SELECT source_json FROM cws_workboard_sources WHERE company_id=? AND board_id=? AND version=?').bind(scope.tenantId,boardId,version).first();
  if(!source)return;
  if(scope.user.role!=='admin'||!['visible','period','cells-v1'].includes(presentation?.scope))throw httpError('Deel uitsluitend de gecontroleerde selectie met een bevoegde bedrijfsbeheerder.',403,'WORKBOARD_PUBLISH_FORBIDDEN');
  const contract=JSON.parse(source.source_json);
  for(const email of recipients){
    const member=await scope.db.prepare("SELECT access_scope FROM cws_memberships WHERE company_id=? AND email=? COLLATE NOCASE").bind(scope.tenantId,email).first();
    if(member?.access_scope!=='projects')continue;
    if(contract.requiresCompanyAccess)throw httpError('Deze gekozen kolom valt buiten de projecttoegang van een ontvanger.',403,'WORKBOARD_RECIPIENT_SCOPE');
    const grants=await scope.db.prepare("SELECT project_id FROM cws_project_members WHERE company_id=? AND email=? COLLATE NOCASE AND active=1 AND scope_kind='project' AND (expires_at IS NULL OR julianday(expires_at)>julianday('now'))").bind(scope.tenantId,email).all();
    if(contract.projectIds.some(id=>!grants.results.some(g=>g.project_id===id)))throw httpError('Een ontvanger heeft geen actuele toegang tot alle gekozen projecten.',403,'WORKBOARD_RECIPIENT_SCOPE');
  }
}
