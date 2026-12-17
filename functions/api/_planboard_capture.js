/* A source capture is an immutable publication document, never another set of
 * projects or bookings. The client chooses IDs/columns; all values come from
 * the server's current canonical state under an exact version guard. */
import '../../js/core/dayplanning_model.js';
import '../../js/core/planboard-work-model.js';
import {calculateProjectSources} from './_gantt_sources.js';
import {httpError} from './_shared.js';
const D=globalThis.CWS_DayPlanningModel,W=globalThis.CWSPlanboardWorkModel;
const bad=()=>{throw httpError('Controleer de bordselectie en de gekozen kolommen.',400,'BOARD_CAPTURE_INVALID');};
const changed=()=>{throw httpError('De bronplanning is gewijzigd. Open de actuele planning en maak opnieuw een momentopname.',409,'BOARD_CAPTURE_CHANGED');};
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>v==null?'':typeof v==='object'?'':String(v);
const titles={
  title:['Project / werkitem','Project / work item','Projekt / Arbeitspaket'],client:['Opdrachtgever','Client','Auftraggeber'],owners:['Behandelaar','Responsible','Verantwortlich'],workStatus:['Werkstatus','Work status','Arbeitsstatus'],action:['Actie','Action','Aktion'],hours:['Benodigd','Required','Benötigt'],assignedHours:['Toegewezen','Assigned','Zugewiesen'],remainingHours:['Nog te verdelen','Still to allocate','Noch zu verteilen'],planningStatus:['Planning','Planning','Planung'],
  project:['Project','Project','Projekt'],phase:['Fase','Phase','Phase'],activity:['Activiteit','Activity','Tätigkeit'],department:['Afdeling','Department','Abteilung'],people:['Mensen','People','Personen'],resources:['Middelen','Resources','Ressourcen'],date:['Datum','Date','Datum'],time:['Tijd','Time','Zeit'],status:['Status','Status','Status'],notes:['Opmerking','Note','Anmerkung'],location:['Locatie','Location','Ort'],vehicles:['Voertuigen','Vehicles','Fahrzeuge'],supplies:['Benodigdheden','Requirements','Bedarf'],resource:['Resource','Resource','Ressource'],position:['Volgorde','Sequence','Reihenfolge']
};
const words={
  Open:['Open','Open','Offen'],'In behandeling':['In behandeling','In progress','In Bearbeitung'],'Wacht op informatie':['Wacht op informatie','Awaiting information','Wartet auf Informationen'],Geblokkeerd:['Geblokkeerd','Blocked','Blockiert'],Gereed:['Gereed','Done','Erledigt'],
  'Uren niet ingesteld':['Uren niet ingesteld','Hours not set','Stunden nicht festgelegt'],'Nog in te plannen':['Nog in te plannen','To be scheduled','Noch einzuplanen'],'Gedeeltelijk ingepland':['Gedeeltelijk ingepland','Partly scheduled','Teilweise eingeplant'],'Volledig ingepland':['Volledig ingepland','Fully scheduled','Vollständig eingeplant'],
  concept:['Concept','Draft','Entwurf'],ingepland:['Ingepland','Scheduled','Eingeplant'],vrijgegeven:['Vrijgegeven','Released','Freigegeben'],gestart:['Gestart','Started','Gestartet'],gereed:['Gereed','Done','Erledigt'],geannuleerd:['Geannuleerd','Cancelled','Storniert']
};
const workKeys=new Set(['title','client','owners','workStatus','action','hours','assignedHours','remainingHours','planningStatus']);
const datedKeys=new Set(['project','phase','activity','department','people','resources','date','time','hours','status','notes','location','vehicles','supplies']);
function unique(values,max,{empty=false,nullable=false}={}){
  if(!Array.isArray(values)||values.length>max||!empty&&!values.length||new Set(values).size!==values.length||values.some(v=>!(nullable&&v===null)&&(typeof v!=='string'||!v||v.length>500||['__proto__','constructor','prototype'].includes(v))))bad();
  return values;
}
const alive=project=>project&&!project.deleted&&!project.deletedAt&&!project.isDeleted;
export function captureDocument(state,source,stateVersion){
  if(!plain(source)||Object.keys(source).some(key=>!['kind','version','rows','columns','resources','lang','period','axis'].includes(key))||!['work-stock','work-sequence','dated'].includes(source.kind)||!Number.isSafeInteger(source.version)||source.version<1)bad();
  if(source.version!==stateVersion)changed();
  const ids=unique(source.rows,2000),keys=unique(source.columns,100),lang=['nl','en','de'].indexOf(source.lang),language=lang<0?0:lang;
  if(source.lang!==undefined&&lang<0||source.axis!==undefined&&!['top','left'].includes(source.axis))bad();
  const period=source.period;
  if(period!==undefined&&(!plain(period)||Object.keys(period).some(key=>!['start','end'].includes(key))||!D.validDate(period.start)||!D.validDate(period.end)||period.start>period.end))bad();
  if(source.resources!==undefined&&source.kind!=='work-sequence')bad();
  const catalogue=D.resources(state),resources=new Map(catalogue.map(row=>[row.id,row])),projects=state.projects?.byId||{},defs=state.projects?.planboardFields||[],fields=new Map(defs.filter(field=>!field.archived).map(field=>[field.id,field]));
  const tr=value=>words[value]?.[language]??text(value),label=key=>titles[key][language],num=value=>value===null||value===undefined?'—':Number(value).toLocaleString(['nl-NL','en-GB','de-DE'][language],{maximumFractionDigits:2});
  const names=ids=>[...new Set(ids||[])].map(id=>text(resources.get(id)?.name||id)).join(', ');
  const fieldKey=key=>source.kind==='dated'?(key.startsWith('work:')?key.slice(5):null):(key.startsWith('field:')?key.slice(6):null);
  const columns=keys.map((key,i)=>{const fid=fieldKey(key),field=fid&&fields.get(fid);if(fid?!field:!(source.kind==='dated'?datedKeys:workKeys).has(key))bad();return {id:'c'+i,name:field?field.label:label(key),width:key==='title'||key==='action'?240:140};});
  const selectedProjects=new Set();
  if(source.kind==='dated'){
    // Rebuild selected Gantt projects with the established allocator; never
    // accept a browser-supplied derived cache as publication authority.
    const explicit=new Map((state.planningAssignments||[]).map(row=>[row.id,row]));
    for(const id of ids){const a=explicit.get(id);if(a)selectedProjects.add(a.projectId);}
    if(ids.some(id=>!explicit.has(id)))for(const pid of state.projects?.order||[])selectedProjects.add(pid);
  }else for(const pid of state.projects?.order||[])selectedProjects.add(pid);
  const projected=structuredClone(state);projected.gantt={...projected.gantt,sourcesByDay:{}};
  const totals=new Map();
  for(const pid of selectedProjects){
    if(!alive(projects[pid]))continue;
    const {sources}=calculateProjectSources(state,pid),sum=Object.fromEntries((state.ganttV2?.byProject?.[pid]?.rows||[]).map(row=>[row.id,0]));
    for(const [day,byDept]of Object.entries(sources))for(const [dept,rows]of Object.entries(byDept)){
      const group=((projected.gantt.sourcesByDay[day]||={})[dept]||=[]);group.push(...rows);
      for(const row of rows)sum[row.taskId]=(sum[row.taskId]||0)+row.hours;
    }
    totals.set(pid,sum);
  }
  let output=[];
  const add=(row,values,provenance)=>output.push({id:'r'+output.length,cells:Object.fromEntries(values.map((v,i)=>['c'+i,{text:text(v)}])),source:provenance});
  if(source.kind==='dated'){
    const all=new Map(D.list(projected).filter(row=>alive(projects[row.projectId])&&!row.deleted&&!row.deletedAt).map(row=>[row.id,row]));
    const workRows=keys.some(key=>key.startsWith('work:'))?W.list(projected,{taskHoursTotals:(_,{projectId})=>totals.get(projectId)}):[];
    const depts=new Map((state.settings?.tables?.departments||[]).map(row=>[row.id,row.name]));
    for(const id of ids){const row=all.get(id);if(!row||period&&(row.date<period.start||row.date>period.end))changed();const p=projects[row.projectId],work=workRows.find(item=>row.workItemId?row.workItemId===item.id:item.projectId===row.projectId&&item.ganttTaskId===row.ganttTaskId);
      const data={project:[p.nr,p.name].filter(Boolean).join(' · '),phase:row.phase||row.phaseName||'',activity:row.title,department:depts.get(row.departmentId)||row.departmentId,people:names(row.employeeIds),resources:(row.resourceBookings||[]).map(r=>names([r.resourceId])+(r.quantity!==1?' × '+num(r.quantity):'')).join(', '),date:row.date,time:row.startTime&&row.endTime?row.startTime+'–'+row.endTime:'',hours:num(row.hours),status:tr(row.status||'concept'),notes:row.notes||row.note||'',location:row.location||'',vehicles:names(row.vehicleIds),supplies:(row.requirements||[]).map(r=>text(r.label)).join(', ')};
      add(row,keys.map(key=>key.startsWith('work:')?(work?W.fieldValue(projected,work,fields.get(fieldKey(key))):''):data[key]),{projectId:row.projectId,workItemId:row.workItemId||W.identity(row.projectId,row.ganttTaskId),assignmentId:row.id});
    }
  }else{
    const rows=new Map(W.list(projected,{taskHoursTotals:(_,{projectId})=>totals.get(projectId)}).filter(row=>alive(projects[row.projectId])).map(row=>[row.id,row]));
    const selected=ids.map(id=>{const row=rows.get(id);if(!row)changed();return row;});
    const values=row=>keys.map(key=>key.startsWith('field:')?W.fieldValue(projected,row,fields.get(fieldKey(key))):key==='title'?[row.title,row.projectNumber+' · '+row.projectName].join('\n'):key==='owners'?names(row.ownerIds):['hours','assignedHours','remainingHours'].includes(key)?num(row[key]):['workStatus','planningStatus'].includes(key)?tr(row[key]):row[key]);
    if(source.kind==='work-sequence'){
      const groupIds=unique(source.resources||[],1000,{empty:true,nullable:true});
      if(groupIds.some(id=>id!==null&&!resources.has(id)))bad();
      columns.unshift({id:'resource',name:label('resource'),width:160},{id:'position',name:label('position'),width:80});
      for(const rid of groupIds){const group=selected.filter(row=>rid===null?!row.resourceIds.length:row.resourceIds.includes(rid)).sort((a,b)=>(a.rankByResource[rid]??1e8)-(b.rankByResource[rid]??1e8));
        group.forEach((row,index)=>{const values_=values(row),r={id:'r'+output.length,cells:{resource:{text:rid===null?['Nog toewijzen','Unassigned','Noch zuweisen'][language]:names([rid])},position:{text:String(index+1)},...Object.fromEntries(values_.map((v,i)=>['c'+i,{text:text(v)}]))},source:{projectId:row.projectId,workItemId:row.id,assignmentIds:row.bookingIds,resourceId:rid}};output.push(r);});
      }
      if(new Set(output.map(row=>row.source.workItemId)).size!==selected.length)bad();
    }else for(const row of selected)add(row,values(row),{projectId:row.projectId,workItemId:row.id,assignmentIds:row.bookingIds});
  }
  if(!output.length||output.length>5000)bad();
  return {view:'list',columns,rows:output,capture:{format:1,kind:source.kind,stateVersion,lang:source.lang||'nl',axis:source.axis||'top',...(period?{period}:{})}};
}
