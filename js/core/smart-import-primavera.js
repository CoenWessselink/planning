/* Local P6 XER and PMXML import. Internal database IDs resolve references
   inside this export only. Project IDs, activity codes and WBS paths identify
   successive revisions. No calculation, booking or mutation happens here. */
(function(root){
  'use strict';
  const t=(nl,en,de)=>({en,de})[String(root.CWSLocale?.get?.()||'nl').slice(0,2)]||nl;
  const guard=ok=>{if(!ok)throw Error('SOURCE_LIMIT');};
  function invalid(){
    throw Error(t('Controleer de structuur van de Primavera P6-export, de projectcodes en de unieke activiteitcodes.',
      'Check the structure of the Primavera P6 export, project IDs and unique activity IDs.',
      'Struktur des Primavera-P6-Exports, Projekt-IDs und eindeutige Vorgangs-IDs prüfen.'));
  }
  const clean=x=>String(x??'').trim();
  const normalized=x=>clean(x).toLowerCase().replace(/[^a-z0-9]/g,'');
  const present=x=>clean(x)!=='';
  const asDate=value=>clean(value).replace(/^(\d{4}-\d{2}-\d{2})[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?$/,'$1');
  const num=value=>!present(value)?'':/^[+-]?\d+(?:[.,]\d+)?$/.test(value)&&Number.isFinite(Number(value.replace(',','.')))?Number(value.replace(',','.')):value;
  const unique=(rows,key)=>{
    const map=new Map();
    for(const row of rows){const id=row[key];if(!id||map.has(id)||id.length>256)invalid();map.set(id,row);}
    return map;
  };
  // Only projected fields are kept. PMXML's direct Project children and the
  // flat APIBusinessObjects form share this intermediate representation.
  const schema={
    PROJECT:['Project',{proj_id:'ObjectId',proj_short_name:'Id',proj_name:'Name',guid:'GUID',plan_start_date:'PlannedStartDate',scd_end_date:'ScheduledFinishDate',start_date:'StartDate',end_date:'FinishDate',clndr_id:'ActivityDefaultCalendarObjectId',lag_calendar:'RelationshipLagCalendar'}],
    PROJWBS:['WBS',{wbs_id:'ObjectId',proj_id:'ProjectObjectId',parent_wbs_id:'ParentObjectId',wbs_short_name:'Code',wbs_name:'Name',seq_num:'SequenceNumber'}],
    TASK:['Activity',{task_id:'ObjectId',proj_id:'ProjectObjectId',task_code:'Id',task_name:'Name',wbs_id:'WBSObjectId',task_type:'Type',status_code:'Status',clndr_id:'CalendarObjectId',target_start_date:'PlannedStartDate',target_end_date:'PlannedFinishDate',start_date:'StartDate',end_date:'FinishDate',early_start_date:'EarlyStartDate',early_end_date:'EarlyFinishDate',act_start_date:'ActualStartDate',act_end_date:'ActualFinishDate',target_work_qty:'PlannedLaborUnits',act_work_qty:'ActualLaborUnits',remain_work_qty:'RemainingLaborUnits',target_drtn_hr_cnt:'PlannedDuration',pct:'PercentComplete'}],
    TASKMEMO:['ActivityNote',{proj_id:'ProjectObjectId',task_id:'ActivityObjectId',task_memo:'Note'}],
    TASKPRED:['Relationship',{proj_id:'SuccessorProjectObjectId',pred_proj_id:'PredecessorProjectObjectId',task_id:'SuccessorActivityObjectId',pred_task_id:'PredecessorActivityObjectId',pred_type:'Type',lag_hr_cnt:'Lag'}],
    CALENDAR:['Calendar',{clndr_id:'ObjectId',day_hr_cnt:'HoursPerDay'}],
    RSRC:['Resource',{rsrc_id:'ObjectId',rsrc_name:'Name',rsrc_type:'ResourceType'}],
    TASKRSRC:['ResourceAssignment',{proj_id:'ProjectObjectId',task_id:'ActivityObjectId',rsrc_id:'ResourceObjectId',target_qty:'PlannedUnits',role_id:'RoleObjectId'}]
  };
  function parseXML(text,data){
    if(/<!\s*(DOCTYPE|ENTITY)\b|<\?xml-stylesheet\b/i.test(text))invalid();
    let tags=0;for(let i=text.indexOf('<');i!==-1;i=text.indexOf('<',i+1))guard(++tags<=750000);
    const tree=new DOMParser().parseFromString(text,'application/xml'),doc=tree.documentElement;
    if(tree.getElementsByTagNameNS('*','parsererror').length||doc?.localName!=='APIBusinessObjects')invalid();
    if(doc.namespaceURI&&!/^https?:\/\/(?:xmlns\.oracle\.com\/Primavera\/P6|(?:www\.)?primavera\.com)\//i.test(doc.namespaceURI))invalid();
    const types=new Map(Object.entries(schema).map(([table,[type,fields]])=>[type,{table,fields}]));
    function collect(parent,project=''){
      for(const node of parent.children){
        const mapped=types.get(node.localName);
        if(!mapped||mapped.table==='PROJECT'&&parent!==doc)continue;
        const {table,fields}=mapped,fieldsFound=new Map(),row=Object.create(null);
        for(const child of node.children)if(!child.childElementCount)fieldsFound.set(child.localName,clean(child.textContent));
        for(const [key,name]of Object.entries(fields))row[key]=fieldsFound.get(name)||clean(node.getAttribute(name));
        if(table==='PROJECT'){
          row.proj_id||=row.proj_short_name;
          collect(node,row.proj_id);
        }else if(project&&'proj_id' in row){
          if(row.proj_id&&row.proj_id!==project&&table!=='TASKPRED')invalid();
          row.proj_id||=project;
        }
        data[table].push(row);
      }
    }
    collect(doc);
  }
  function parseXER(text,data){
    const lines=text.split(/\r\n|\n|\r/);
    guard(lines.length<=160000);
    if(!/^ERMHDR\t/i.test(lines[0]))invalid();
    let table='',columns=null,done=false;
    for(const line of lines.slice(1)){
      if(!line.trim())continue;
      if(done)invalid();
      const [tag,...values]=line.split('\t');
      if(tag==='%E'){done=true;continue;}
      if(tag==='%T'){table=clean(values[0]).toUpperCase();columns=null;continue;}
      if(!Object.hasOwn(data,table))continue;
      if(tag==='%F'){
        columns=values.map(v=>clean(v).toLowerCase());guard(columns.length<=512);
        if(!columns.length||new Set(columns).size!==columns.length)invalid();
      }else if(tag==='%R'){
        if(!columns||values.slice(columns.length).some(present))invalid();
        const row=Object.create(null);
        columns.forEach((name,i)=>{
          if(Object.hasOwn(schema[table][1],name)||['proj_node_flag','phys_complete_pct','complete_pct_type','plan_end_date'].includes(name))row[name]=clean(values[i]);
        });
        data[table].push(row);
      }else invalid();
    }
    if(!done)invalid();
  }
  function projectSheet(p,data,file,notes,resources,calendars){
    const belongs=row=>row.proj_id===p.proj_id||(!row.proj_id&&data.PROJECT.length===1);
    const groups=data.PROJWBS.filter(belongs),tasks=data.TASK.filter(belongs);
    const wbs=unique(groups,'wbs_id'),byId=unique(tasks,'task_id'),codes=new Set();
    const rootWBS=groups.find(g=>g.proj_node_flag==='Y');
    const code=p.proj_short_name||'',title=p.proj_name||rootWBS?.wbs_name||code||p.proj_id;
    const projectKey=code?'p6:'+code:p.guid?'p6:guid:'+p.guid:'';
    guard(code.length<=256&&title.length<=2048&&projectKey.length<=512);
    if(!projectKey)notes.add(t('Geen vaste P6-projectcode of GUID. Controleer de projectkoppeling bij een revisie.',
      'No stable P6 project ID or GUID. Check the project match for revisions.',
      'Keine feste P6-Projekt-ID oder GUID. Projektzuordnung bei Revisionen prüfen.'));
    const sheet={name:'Primavera P6 · '+(code||p.proj_id),sourceFile:file.name,sourceType:'primavera',suggestedTarget:'hierarchy',
      ...(projectKey?{sourceProjectKey:projectKey}:{}),rows:[],warnings:[],styleCells:[]};
    const labels=['Row type','Project number','Project name','WBS','Task ID','Task','Phase','Start date','End date','Total hours','Milestone','Predecessors','Percent complete','Actual hours','Remaining hours','Actual finish','Notes','Status'];
    let expanded=0;
    function append(values){
      while(values.length<labels.length)values.push('');
      for(const value of values)expanded+=String(value).length;
      guard(expanded<=12*1024*1024);
      sheet.rows.push({rowNo:sheet.rows.length+1,values});
    }
    append(labels);
    append(['project',code,title,'','','','',asDate(p.plan_start_date||p.start_date),asDate(p.scd_end_date||p.end_date||p.plan_end_date)]);
    const warnWBS=()=>notes.add(t('Controleer ontbrekende WBS-koppelingen. Niet gekoppelde activiteiten staan direct onder het project.',
      'Check missing WBS links. Unassigned activities are shown directly under the project.',
      'Fehlende PSP-Zuordnungen prüfen. Nicht zugeordnete Vorgänge stehen direkt unter dem Projekt.'));
    // A P6 root WBS may refer to an EPS node not in this project export.
    function resolve(group,seen=new Set()){
      if(group.resolved)return;
      if(seen.has(group))invalid();
      seen.add(group);guard(seen.size<=64);
      const parent=group===rootWBS?null:wbs.get(group.parent_wbs_id);
      if(parent)resolve(parent,seen);
      else if(group!==rootWBS&&group.parent_wbs_id&&group.parent_wbs_id!=='0')warnWBS();
      const name=group.wbs_name||group.wbs_short_name||group.wbs_id;
      group.path=group===rootWBS?'':[parent?.path,group.wbs_short_name||name].filter(Boolean).join('.');
      group.label=group===rootWBS?'':[parent?.label,name].filter(Boolean).join(' / ');
      guard(group.path.length<=1024&&group.label.length<=1024);
      group.children=[];group.activities=[];group.resolved=true;
      if(parent)parent.children.push(group);
    }
    const names=new Set(),paths=new Set();
    for(const group of groups){
      resolve(group);
      if(group!==rootWBS){
        if(paths.has(group.path))invalid();
        paths.add(group.path);
        const key=root.CWSSmartImportModel?.norm||normalized;
        if(names.has(key(group.label)))group.label+=' ['+group.path+']';
        if(names.has(key(group.label)))invalid();
        names.add(key(group.label));
      }
    }
    const free=[],aliases=new Set(groups.map(g=>root.CWSSmartImportModel?.norm(g.label)||normalized(g.label)));
    for(const task of tasks){
      const id=task.task_code;
      if(!task.task_name||!id||id.length>256||task.task_name.length>2048||/[;,\n\r]/.test(id)||codes.has(id))invalid();
      codes.add(id);task.extra=[];task.predecessors=[];
      aliases.add(root.CWSSmartImportModel?.norm(task.task_name)||normalized(task.task_name));
      const group=wbs.get(task.wbs_id);
      if(!group&&task.wbs_id)warnWBS();
      (group?.activities||free).push(task);
    }
    // P6 notes are HTML fragments, including in XER. Decode text only;
    // never attach supplier markup to the DOM or fetch external resources.
    for(const memo of data.TASKMEMO.filter(belongs)){
      const task=byId.get(memo.task_id);
      if(!task||!memo.task_memo)continue;
      guard(memo.task_memo.length<=131072);
      const entities={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'",nbsp:' '};
      const value=memo.task_memo.replace(/<(?:br\s*\/?|\/p|\/div)>/gi,'\n').replace(/<[^<>]{0,1024}>/g,'')
        .replace(/&(lt|gt|amp|quot|apos|nbsp);/g,(_,name)=>entities[name]).trim();
      if(value)task.extra.push(value);
    }
    const relation={prff:'FF',ff:'FF',finishtofinish:'FF',prfs:'FS',fs:'FS',finishtostart:'FS',prss:'SS',ss:'SS',starttostart:'SS',prsf:'SF',sf:'SF',starttofinish:'SF'};
    const warnLink=()=>notes.add(t('Controleer externe of ontbrekende relaties en afwijkende tussenpozen. Niet-omzetbare koppelingen staan waar mogelijk in de taaknotities.',
      'Check external or missing links and unusual lags. Unsupported links are in the task notes where possible.',
      'Externe oder fehlende Verknüpfungen und abweichende Zeitabstände prüfen. Nicht umsetzbare Verknüpfungen stehen nach Möglichkeit in den Vorgangsnotizen.'));
    const rate=task=>num(calendars.get(task?.clndr_id||p.clndr_id)?.day_hr_cnt);
    for(const rel of data.TASKPRED.filter(belongs)){
      const task=byId.get(rel.task_id),pred=byId.get(rel.pred_task_id),kind=relation[normalized(rel.pred_type)];
      if(!task){warnLink();continue;}
      const lag=num(rel.lag_hr_cnt||'0'),calendar=normalized(p.lag_calendar);
      const day=calendar==='predecessoractivitycalendar'?rate(pred):calendar==='successoractivitycalendar'?rate(task):
        calendar==='projectdefaultcalendar'?rate({}):!calendar&&rate(pred)===rate(task)?rate(task):0;
      const days=lag===0?0:day>0&&day<=24?lag/day:NaN;
      const external=rel.pred_proj_id&&rel.pred_proj_id!==p.proj_id;
      const ref=external?rel.pred_task_id:pred?.task_code||rel.pred_task_id;
      const link=ref+kind+(days>0?'+'+days:days<0?String(days):'');
      // The Gantt engine resolves literal identifiers before relation suffixes.
      // A real activity named A010FS must never capture a link to A010.
      const collision=codes.has(link)||aliases.has(root.CWSSmartImportModel?.norm(link)||normalized(link));
      if(!pred||typeof kind!=='string'||!Number.isInteger(days)||Math.abs(days)>3660||external||collision){
        warnLink();task.extra.push('P6 · '+(rel.pred_proj_id||p.proj_id)+' / '+(ref||'?')+' · '+rel.pred_type+' · '+lag+' h');continue;
      }
      if(days)notes.add(t('Controleer tussenpozen die van kalenderuren naar hele werkdagen zijn omgerekend.',
        'Check lags converted from calendar hours to whole workdays.','Aus Kalenderstunden in ganze Arbeitstage umgerechnete Zeitabstände prüfen.'));
      task.predecessors.push(link);
    }
    let assignmentLength=0;
    for(const entry of data.TASKRSRC.filter(belongs)){
      const task=byId.get(entry.task_id),res=resources.get(entry.rsrc_id);
      assignmentLength+=res?.rsrc_name?.length||0;
      guard((res?.rsrc_name?.length||0)<=1024&&assignmentLength<=2*1024*1024);
      if(!task||!res)notes.add(t('Controleer ontbrekende resourcekoppelingen.','Review missing resource assignments.','Fehlende Ressourcenzuordnungen prüfen.'));
      if(task)task.extra.push('P6 · '+(res?.rsrc_name||'Resource ID '+(entry.rsrc_id||entry.role_id||'?'))+
        (present(entry.target_qty)?' ('+entry.target_qty+(['labor','rtlabor'].includes(normalized(res?.rsrc_type))?' h':'')+')':''));
    }
    function activity(task,group){
      const kind=normalized(task.task_type);
      const milestone=['ttmile','ttstartmile','ttfinmile','ttfinishmile','startmilestone','finishmilestone'].includes(kind);
      const start=asDate(task.target_start_date||task.start_date||task.act_start_date||task.early_start_date);
      const end=asDate(task.target_end_date||task.end_date||task.act_end_date||task.early_end_date);
      const statuses={tkcomplete:'Completed',completed:'Completed',tkactive:'In progress',inprogress:'In progress',tknotstart:'Not started',notstarted:'Not started'};
      const state=normalized(task.status_code),status=Object.hasOwn(statuses,state)?statuses[state]:'';
      if(state&&!status){
        task.extra.push('P6 · '+task.status_code);
        notes.add(t('Onbekende statussen staan in de notities.','Unknown statuses are recorded in notes.','Unbekannte Status stehen in den Notizen.'));
      }
      const frac=num(task.pct),physical=task.complete_pct_type==='CP_Phys'?num(task.phys_complete_pct):'';
      let percent='';
      if(typeof frac==='number'&&frac>=0&&frac<=1)percent=Number((frac*100).toFixed(6))+'%';
      else if(typeof physical==='number'&&physical>=0&&physical<=100)percent=physical+'%';
      else if(present(frac)||present(physical)){
        task.extra.push('P6 · % '+(present(frac)?frac:physical));
        notes.add(t('Controleer afwijkende voortgangspercentages in de notities.','Check irregular completion percentages in notes.','Abweichende Fortschrittswerte in den Notizen prüfen.'));
      }
      if(present(task.target_drtn_hr_cnt))task.extra.push('P6 · '+t('Duur','Duration','Dauer')+' '+task.target_drtn_hr_cnt+' h');
      if(task.task_type&&!milestone&&!['tttask','taskdependent','ttrsrc','resourcedependent'].includes(kind)){
        notes.add(t('Controleer bijzondere activiteittypen. Ze staan als gewone taken met het brontype in de notities.',
          'Review special activity types. They are regular tasks with source types in notes.',
          'Besondere Vorgangsarten prüfen. Sie stehen als normale Vorgänge mit Quelltyp in den Notizen.'));
        task.extra.push('P6 · '+task.task_type);
      }
      const text=task.extra.join('\n');guard(text.length<=10000);
      append(['task','','',group?.path||'',task.task_code,task.task_name,group?.label||'',start||milestone&&end||'',end||milestone&&start||'',
        num(task.target_work_qty),milestone?'1':kind?'0':'',task.predecessors.join(';'),percent,num(task.act_work_qty),num(task.remain_work_qty),asDate(task.act_end_date),text,status]);
    }
    function emit(group){
      if(group!==rootWBS)append(['phase','','',group.path,'WBS:'+group.path,group.label]);
      for(const task of group.activities)activity(task,group);
      for(const child of group.children.sort((a,b)=>Number(a.seq_num)-Number(b.seq_num)))emit(child);
    }
    for(const task of free)activity(task);
    for(const group of groups)if(group===rootWBS||!wbs.has(group.parent_wbs_id))emit(group);
    return sheet;
  }
  async function read(file){
    guard(file.size<=10*1024*1024);
    const bytes=new Uint8Array(await file.arrayBuffer());guard(bytes.length<=10*1024*1024);
    const xer=/\.xer$/i.test(file.name),notes=new Set();
    const codec=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
    let text;
    try{text=new TextDecoder(codec,{fatal:true}).decode(bytes);}catch{
      if(!xer||codec!=='utf-8')invalid();
      text=new TextDecoder('windows-1252').decode(bytes);
      notes.add(t('Windows-1252 gedetecteerd. Controleer accenten.','Windows-1252 detected. Review accents.','Windows-1252 erkannt. Akzente prüfen.'));
    }
    if(/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text))invalid();
    const data=Object.fromEntries(Object.keys(schema).map(key=>[key,[]]));
    (xer?parseXER:parseXML)(text,data);
    if(!data.PROJECT.length||!data.TASK.length)invalid();
    guard(data.PROJECT.length<=40&&data.TASK.length+data.PROJWBS.length<=5000&&data.TASKPRED.length<=30000&&data.TASKRSRC.length<=50000&&data.TASKMEMO.length<=50000&&data.RSRC.length<=50000);
    const projects=unique(data.PROJECT,'proj_id'),resources=unique(data.RSRC,'rsrc_id'),calendars=unique(data.CALENDAR,'clndr_id');
    if(data.TASK.some(task=>task.proj_id?!projects.has(task.proj_id):projects.size!==1))invalid();
    if([...data.TASKPRED,...data.TASKRSRC].some(row=>!projects.has(row.proj_id)&&!!(row.proj_id||projects.size>1)))
      notes.add(t('Relaties of toewijzingen buiten deze projecten zijn overgeslagen.','Links or assignments outside these projects were skipped.','Verknüpfungen oder Zuordnungen außerhalb dieser Projekte wurden übersprungen.'));
    notes.add(t('Controleer de geplande datums. Waar die ontbreken zijn beschikbare projectdatums gebruikt. WBS-paden worden fasen. Tijden, kalenders, kosten, beperkingen, basislijnen en vrije velden worden niet overgenomen.',
      'Check planned dates. Available schedule dates were used where missing. WBS paths become phases. Times, calendars, costs, constraints, baselines and custom fields are not imported.',
      'Geplante Daten prüfen. Fehlende Angaben wurden durch verfügbare Termine ersetzt. PSP-Pfade werden Phasen. Uhrzeiten, Kalender, Kosten, Einschränkungen, Basispläne und eigene Felder werden nicht übernommen.'));
    notes.add(t('Geplande arbeidsuren komen uit de activiteit. Duur en resourcetoewijzingen staan in de notities. Er is geen capaciteit geboekt.',
      'Planned labour hours come from the activity. Duration and resource assignments are notes only. No capacity has been booked.',
      'Geplante Arbeitsstunden stammen aus dem Vorgang. Dauer und Ressourcenzuordnungen stehen nur in den Notizen. Keine Kapazität gebucht.'));
    const sheets=data.PROJECT.map(p=>projectSheet(p,data,file,notes,resources,calendars));
    if(new Set(sheets.map(s=>s.name)).size!==sheets.length)invalid();
    return {fileName:file.name,sheets,notices:[...notes],suggestedTarget:'hierarchy'};
  }
  root.CWSImportPrimavera=Object.freeze({read});
})(window);
