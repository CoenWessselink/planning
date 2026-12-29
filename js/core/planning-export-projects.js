/* One project per file. The numeric row IDs are local to the exported plan.
   Preserve valid source IDs as external IDs, independently of row order. */
(function(root){
  'use strict';
  const text=v=>String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'');
  const xml=v=>text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const tags=values=>Object.entries(values).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'<'+k+'>'+xml(v)+'</'+k+'>').join('');
  const attr=values=>Object.entries(values).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>' '+k+'="'+xml(v).replace(/\r?\n/g,'&#10;')+'"').join('');
  const declaration='<?xml version="1.0" encoding="UTF-8"?>\n';
  const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const relations={FF:['Finish to Finish',0,3],FS:['Finish to Start',1,2],SF:['Start to Finish',2,4],SS:['Start to Start',3,1]};
  const iso=(date,end=false)=>date?date+'T'+(end?'17:00:00':'08:00:00'):'';
  const p6Date=(date,end=false)=>iso(date,end).replace('T',' ').slice(0,16);
  const number=v=>v==null||v===''||!Number.isFinite(Number(v))?null:Number(v);
  function workTime(value){
    const sec=Math.round(value*3600);
    return 'PT'+Math.floor(sec/3600)+'H'+Math.floor(sec%3600/60)+'M'+sec%60+'S';
  }
  function calculate(start,end,week){
    if(!start||!end)return null;
    const days=(Date.parse(end)-Date.parse(start))/86400000+1,first=new Date(start).getUTCDay();
    let result=Math.floor(days/7)*week.filter(Boolean).length;
    for(let i=0;i<days%7;i++)if(week[(first+i)%7])result++;
    return result;
  }
  function prepare(format,data){
    const tr=(nl,en,de)=>({en,de})[data.lang]||nl;
    const warnings=data.warnings||(data.warnings=[]);
    const warn=(...msg)=>{const s=tr(...msg);if(!warnings.includes(s))warnings.push(s);};
    const fail=()=>{throw Error(tr('Controleer de taaknummers, fasen, datums en koppelingen vóór export.','Check task IDs, phases, dates and links before export.','Vorgangsnummern, Phasen, Termine und Verknüpfungen vor dem Export prüfen.'));};
    const custom=data.workweek?.length===7&&data.workweek.every(d=>typeof d==='boolean');
    const week=custom?[data.workweek[6],...data.workweek.slice(0,6)]:[false,true,true,true,true,true,false];
    const weekHours=week.filter(Boolean).length*8;
    if(!weekHours)fail();
    const p6=['xer','pmxml'].includes(format);
    if(!data.project||!Array.isArray(data.tasks)||!data.tasks.some(t=>t.type!=='phase'))fail();
    if(data.tasks.length>4999)throw Error(tr('Deel het project op in maximaal 4.999 regels per bestand.','Split this project into files of at most 4,999 rows.','Projekt in Dateien mit maximal 4.999 Zeilen aufteilen.'));
    const tasks=data.tasks.map(t=>({...t,...(format==='mpp'?{notes:'',department:''}:{}),id:String(t.id),name:text(t.name).trim(),group:t.type==='phase',children:[],links:[],out:[]}));
    const ids=new Map(tasks.map(t=>[t.id,t])),groups=new Map(),used=new Set(),uids=new Set();
    if(ids.size!==tasks.length)fail();
    let first='',last='',sequence=0;
    for(const t of tasks){
      if(!/^[1-9]\d{0,8}$/.test(t.id)||!t.name)fail();
      if(t.group)groups.set(t.name,groups.has(t.name)?null:t);
      const ref=text(t.sourceId).trim();
      if(ref&&/^[1-9]\d{0,8}$/.test(ref)&&!uids.has(ref)){t.uid=ref;uids.add(ref);}
      if(t.group)continue;
      if(ref&&ref.length<=256&&!/[;,\x00-\x1f]/.test(ref)&&!used.has(ref.toLowerCase())){
        t.code=ref;used.add(ref.toLowerCase());
      }
    }
    const project=text(data.project.name).trim()||text(data.project.nr)||'CWS Planning';
    const nr=text(data.project.nr).trim(),short=nr||root.CWSExportKeys?.placeholder(project)||project.slice(0,128);
    if(p6&&(short.length>256||project.length>2048))fail();
    const roots=[];
    for(const t of tasks){
      const src=text(t.sourceId).trim();
      if(t.name.length>2048||text(t.notes).length>9500)throw Error(tr('Verkort lange taaknamen of notities voor dit formaat.','Shorten long task names or notes for this format.','Lange Vorgangsnamen oder Notizen für dieses Format kürzen.'));
      if(!t.uid){let n=Number(t.id);while(uids.has(String(n)))n=++sequence+tasks.length;t.uid=String(n);uids.add(t.uid);}
      if(!t.group&&!t.code){
        let ref='A'+t.id.padStart(4,'0');
        while(used.has(ref.toLowerCase()))ref+='X';
        used.add(ref.toLowerCase());t.code=ref;
        if(p6&&src)warn('Een ontbrekende of dubbele activiteitcode is vervangen. Controleer de codes.','A missing or duplicate activity ID was replaced. Check activity IDs.','Eine fehlende oder doppelte Vorgangs-ID wurde ersetzt. IDs prüfen.');
      }
      const parent=t.parentId?ids.get(String(t.parentId)):!t.group&&t.phase?groups.get(t.phase):null;
      if(t.parentId&&!parent||parent&&!parent.group)fail();
      t.parent=parent||null;(parent?.children||roots).push(t);
      t.statusKey=String(t.status||'').trim().toLowerCase();
      const done=/^(gereed|completed|done|fertig)$/.test(t.statusKey);
      t.pct=number(t.progress)??(done?100:null);
      if(t.pct!=null&&(t.pct<0||t.pct>100))fail();
      t.stage=t.pct===100?2:t.pct>0||/^(in uitvoering|in progress|in bearbeitung)$/.test(t.statusKey)?1:0;
      t.hours=number(t.hours);
      if(t.hours<0||number(t.duration)<0)fail();
      t.extra=[t.notes,t.department&&t.department!=='(Geen)'?tr('Afdeling','Department','Abteilung')+' · '+t.department:''];
      if(src&&(p6?src!==t.code:!root.CWSExportKeys&&src!==t.uid))t.extra.push('ID · '+src);
      if(!t.group){
        if(t.milestone){t.start||=t.end;t.end||=t.start;if(t.start!==t.end)fail();}
        for(const day of [t.start,t.end])if(day&&(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))fail();
        if(t.start&&t.end&&t.end<t.start)fail();
        if(!t.start||!t.end)warn('Taken zonder volledige datums kunnen in andere software automatisch worden ingepland.','Other applications may schedule tasks with missing dates automatically.','Andere Programme können Vorgänge mit fehlenden Terminen automatisch einplanen.');
        if(t.start&&(!first||t.start<first))first=t.start;
        if(t.end&&(!last||t.end>last))last=t.end;
        const span=calculate(t.start,t.end,week);
        t.days=t.milestone?0:number(t.duration)>0?Number(t.duration):span||null;
        if(format==='gan'&&(!t.start||(!t.milestone&&(!Number.isInteger(t.days)||t.days<1))))throw Error(tr('GanttProject vereist een startdatum en een duur in hele werkdagen per taak. Plan de open taken of kies Project XML.','GanttProject needs a start date and a duration in whole workdays per task. Schedule open tasks or choose Project XML.','GanttProject benötigt je Vorgang einen Starttermin und ganze Arbeitstage. Offene Vorgänge einplanen oder Project XML wählen.'));
        if(t.days>0&&span!=null&&span!==t.days)warn('Duur en datums verschillen bij een standaardwerkweek. Controleer de kalender in het doelprogramma.','Dates and duration differ under a standard workweek. Check the target calendar.','Dauer und Termine weichen bei einer Standardwoche ab. Zielkalender prüfen.');
        if(format==='gan'&&t.hours!=null)t.extra.push(tr('Arbeidsuren','Labour hours','Arbeitsstunden')+' · '+t.hours);
      }
      t.note=t.extra.filter(Boolean).join('\n');
    }
    const ordered=[];
    function append(nodes,outline='',level=1){
      if(level>64)fail();
      nodes.forEach((t,index)=>{
        t.line=ordered.push(t);t.level=level;t.wbs=outline+(index+1);
        if(t.group){
          append(t.children,t.wbs+'.',level+1);
          const starts=t.children.map(c=>c.start).filter(Boolean).sort(),ends=t.children.map(c=>c.end).filter(Boolean).sort();
          t.start=starts[0]||t.start;t.end=ends.at(-1)||t.end;t.days=calculate(t.start,t.end,week);
        }
      });
    }
    append(roots);if(ordered.length!==tasks.length)fail();
    const links=[];
    for(const row of data.tasks){
      const to=ids.get(String(row.id));
      for(const l of row.links||[]){
        const from=ids.get(String(l.id)),kind=String(l.type||'FS').toUpperCase(),lag=Number(l.lag??0);
        if(!from||from===to||!Object.hasOwn(relations,kind)||!Number.isInteger(lag)||Math.abs(lag)>3660)fail();
        if(from.group||to.group){
          if(format==='mpp')continue;
          warn('Koppelingen met fasen zijn als notitie opgenomen.','Links involving summary tasks are included as notes.','Verknüpfungen mit Sammelvorgängen stehen in den Notizen.');
          to.note+='\n'+from.name+' '+kind+(lag>0?'+':'')+(lag||'');continue;
        }
        const link={from,to,kind,lag};links.push(link);to.links.push(link);from.out.push(link);
      }
    }
    if(links.length>(format==='gan'?20000:30000))fail();
    // Do not export circular predecessor chains that would require the other
    // scheduler to discard links. Use a queue instead of deep recursion.
    const pending=tasks.filter(t=>{t.waiting=t.links.length;return !t.waiting;});
    for(let i=0;i<pending.length;i++)for(const l of pending[i].out)if(--l.to.waiting===0)pending.push(l.to);
    if(pending.length!==tasks.length)throw Error(tr('Los de cirkel in de taakvolgorde op vóór export.','Resolve the dependency cycle before exporting.','Zyklische Vorgangsverknüpfungen vor dem Export beheben.'));
    if(['gan','mspdi','mpp'].includes(format)&&tasks.some(t=>t.pct!=null&&!Number.isInteger(t.pct)))warn('Voortgang wordt afgerond op hele procenten.','Progress is rounded to whole percentages.','Der Fortschritt wird auf ganze Prozent gerundet.');
    if(custom)warn('Bedrijfswerkweek met acht uur per dag. Controleer uitzonderingen en feestdagen na het openen.','Company workweek, eight hours per day. Check exceptions and public holidays after opening.','Firmenarbeitswoche, acht Stunden täglich. Ausnahmen und Feiertage nach dem Öffnen prüfen.');
    else warn('Standaardkalender van maandag t/m vrijdag, acht uur per dag. Controleer afwijkende werkdagen na het openen.','Monday–Friday calendar, eight hours per day. Check nonstandard workdays after opening.','Montag bis Freitag, acht Stunden täglich. Abweichende Arbeitstage nach dem Öffnen prüfen.');
    if(format==='gan'&&tasks.some(t=>t.hours!=null))warn('GanttProject krijgt arbeidsuren in de taaknotities.','Labour hours are included in GanttProject task notes.','Arbeitsstunden stehen in den GanttProject-Vorgangsnotizen.');
    if(p6&&tasks.some(t=>t.group&&t.note))warn('Fasen worden WBS-onderdelen zonder fasenotities.','Phases are exported as WBS items without phase notes.','Phasen werden als PSP-Elemente ohne Phasennotizen exportiert.');
    return {project,nr,short,week,weekHours,start:data.project.start||first,end:data.project.end||last,roots,ordered,links,leaves:ordered.filter(t=>!t.group),groups:ordered.filter(t=>t.group),warn};
  }
  function mspdi(p){
    const week=weekdays.map((day,i)=>'<WeekDay>'+tags({DayType:i+1,DayWorking:p.week[i]?1:0})+(p.week[i]?
      '<WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime><WorkingTime><FromTime>13:00:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime></WorkingTimes>':'')+'</WeekDay>').join('');
    const body=p.ordered.map(t=>{
      const links=t.links.map(l=>'<PredecessorLink>'+tags({PredecessorUID:l.from.uid,Type:relations[l.kind][1],CrossProject:0,LinkLag:l.lag*4800,LagFormat:7})+'</PredecessorLink>').join('');
      return '<Task>'+tags({UID:t.uid,ID:t.line,Name:t.name,Active:1,Manual:t.start&&t.end?0:1,Type:1,IsNull:0,
        WBS:t.wbs,OutlineNumber:t.wbs,OutlineLevel:t.level,Start:iso(t.start,t.milestone),Finish:iso(t.end,true),
        Duration:t.days!=null?workTime(t.days*8):'',DurationFormat:7,Work:!t.group&&t.hours!=null?workTime(t.hours):'',
        Milestone:t.milestone?1:0,Summary:t.group?1:0,PercentComplete:t.pct!=null?Math.round(t.pct):null,Notes:t.note})+links+'</Task>';
    }).join('\n');
    return declaration+'<Project xmlns="http://schemas.microsoft.com/project">'+p.comment+tags({SaveVersion:14,Name:p.project,Title:p.project,
      ScheduleFromStart:1,StartDate:iso(p.start),FinishDate:iso(p.end,true),CalendarUID:1,DefaultStartTime:'08:00:00',DefaultFinishTime:'17:00:00',
      MinutesPerDay:480,MinutesPerWeek:p.weekHours*60,DaysPerMonth:20,DurationFormat:7,WorkFormat:2})+
      '<Calendars><Calendar><UID>1</UID><Name>CWS</Name><IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID><WeekDays>'+
      week+'</WeekDays></Calendar></Calendars><Tasks>'+body+'</Tasks></Project>';
  }
  function gan(p){
    const task=t=>'<task'+attr({id:t.uid,name:t.name,meeting:!!t.milestone,start:t.start,duration:t.days,complete:t.pct==null?null:Math.round(t.pct),expand:true})+'>'+
      tags({notes:t.note})+t.children.map(task).join('')+t.out.map(l=>'<depend'+attr({id:l.to.uid,type:relations[l.kind][2],difference:l.lag,hardness:'Strong'})+'/>').join('')+'</task>';
    return declaration+'<project company="" webLink=""'+attr({name:p.project,version:'3.3',viewDate:p.start})+'>'+p.comment+
      '<calendars><day-types><day-type id="0"/><day-type id="1"/><calendar id="1" name="CWS"><default-week '+weekdays.map((d,i)=>d.slice(0,3).toLowerCase()+'="'+(p.week[i]?0:1)+'"').join(' ')+'/></calendar></day-types></calendars>'+
      '<tasks><taskproperties/>'+p.roots.map(task).join('')+'</tasks><resources/><allocations/></project>';
  }
  function htmlNote(value){return '<html><body>'+xml(value).replace(/\r\n?|\n/g,'<br>')+'</body></html>';}
  function pmxml(p){
    const week=weekdays.map((day,i)=>'<StandardWorkHours>'+tags({DayOfWeek:day})+(p.week[i]?
      '<WorkTime><Start>08:00:00</Start><Finish>11:59:00</Finish></WorkTime><WorkTime><Start>13:00:00</Start><Finish>16:59:00</Finish></WorkTime>':'')+'</StandardWorkHours>').join('');
    const calendar='<Calendar>'+tags({HoursPerDay:8,HoursPerMonth:p.weekHours*4,HoursPerWeek:p.weekHours,HoursPerYear:p.weekHours*48,
      IsDefault:0,IsPersonal:0,Name:'CWS '+p.short,ObjectId:1,Type:'Global'})+'<StandardWorkWeek>'+week+'</StandardWorkWeek><HolidayOrExceptions/></Calendar>';
    const wbs=p.groups.map(g=>'<WBS>'+tags({Code:'W'+g.id,Name:g.name,ObjectId:g.id,ParentObjectId:g.parent?.id,ProjectObjectId:1,SequenceNumber:g.line,Status:'Active'})+'</WBS>').join('');
    const rows=p.leaves.map(t=>{
      const start=iso(t.start,t.milestone),finish=iso(t.end,true);
      return '<Activity>'+tags({CalendarObjectId:1,DurationType:'Fixed Duration and Units',FinishDate:finish,Id:t.code,
        Name:t.name,ObjectId:t.id,PercentComplete:t.pct!=null?t.pct/100:null,PercentCompleteType:'Physical',PhysicalPercentComplete:t.pct!=null?t.pct/100:null,
        PlannedDuration:t.days!=null?t.days*8:null,PlannedFinishDate:finish,PlannedLaborUnits:t.hours,PlannedStartDate:start,ProjectObjectId:1,
        RemainingDuration:t.stage===0&&t.days!=null?t.days*8:t.stage===2?0:null,RemainingLaborUnits:t.stage===0?t.hours:t.stage===2?0:null,
        StartDate:start,Status:['Not Started','In Progress','Completed'][t.stage],Type:t.milestone?'Finish Milestone':'Task Dependent',WBSObjectId:t.parent?.id})+'</Activity>';
    }).join('\n');
    const notes=p.leaves.filter(t=>t.note).map((t,index)=>'<ActivityNote>'+tags({ActivityObjectId:t.id,Note:htmlNote(t.note),NotebookTopicObjectId:1,
      ObjectId:index+1,ProjectObjectId:1})+'</ActivityNote>').join('');
    const links=p.links.map(l=>'<Relationship>'+tags({Lag:l.lag*8,PredecessorActivityObjectId:l.from.id,PredecessorProjectObjectId:1,
      SuccessorActivityObjectId:l.to.id,SuccessorProjectObjectId:1,Type:relations[l.kind][0]})+'</Relationship>').join('');
    const topic=notes?'<NotebookTopic>'+tags({AvailableForActivity:1,AvailableForEPS:0,AvailableForProject:0,AvailableForWBS:0,Name:'CWS',ObjectId:1,SequenceNumber:1})+'</NotebookTopic>':'';
    return declaration+'<APIBusinessObjects xmlns="http://xmlns.oracle.com/Primavera/P6/V23.12/API/BusinessObjects">'+topic+calendar+
      '<Project>'+tags({ActivityDefaultCalendarObjectId:1,Id:p.short,Name:p.project,ObjectId:1,PlannedStartDate:iso(p.start),RelationshipLagCalendar:'Predecessor Activity Calendar',
        ScheduledFinishDate:iso(p.end,true),StartDate:iso(p.start),Status:'Active',WBSCodeSeparator:'.'})+wbs+rows+notes+links+'</Project></APIBusinessObjects>';
  }
  function xer(p){
    const clean=v=>text(v).replace(/[\t\r\n]+/g,' ');
    const rows=[['ERMHDR','23.12',new Date().toISOString().slice(0,10),'Project','CWS','CWS','dbxDatabaseNoName','Project Management','EUR']];
    function table(name,records){
      if(!records.length)return;
      const fields=Object.keys(records[0]);rows.push(['%T',name],['%F',...fields]);
      for(const row of records)rows.push(['%R',...fields.map(key=>clean(row[key]))]);
    }
    const week=p.week.map((work,i)=>'(0||'+(i+1)+'()('+(work?'(0||0(f|12:00|s|08:00)())(0||1(f|17:00|s|13:00)())':'')+'))').join('');
    table('CURRTYPE',[{curr_id:1,decimal_digit_cnt:2,curr_symbol:'EUR',decimal_symbol:'.',digit_group_symbol:',',pos_curr_fmt_type:'#1.1',neg_curr_fmt_type:'(#1.1)',curr_type:'Euro',curr_short_name:'EUR',group_digit_cnt:3,base_exch_rate:1}]);
    if(p.leaves.some(t=>t.note))table('MEMOTYPE',[{memo_type_id:1,seq_num:1,eps_flag:'N',proj_flag:'N',wbs_flag:'N',task_flag:'Y',memo_type:'CWS'}]);
    table('PROJECT',[{proj_id:1,fy_start_month_num:1,project_flag:'Y',name_sep_char:'.',def_complete_pct_type:'CP_Phys',proj_short_name:p.short,
      clndr_id:1,task_code_base:1000,task_code_step:10,priority_num:10,plan_start_date:p6Date(p.start),scd_end_date:p6Date(p.end,true),
      def_duration_type:'DT_FixedDUR2',task_code_prefix:'A',def_qty_type:'QT_Hour',def_task_type:'TT_Task',export_flag:'Y'}]);
    table('CALENDAR',[{clndr_id:1,default_flag:'N',clndr_name:'CWS '+p.short,clndr_type:'CA_Base',day_hr_cnt:8,week_hr_cnt:p.weekHours,month_hr_cnt:p.weekHours*4,year_hr_cnt:p.weekHours*48,
      rsrc_private:'N',clndr_data:'(0||CalendarData()((0||DaysOfWeek()('+week+'))(0||Exceptions()())))'}]);
    table('SCHEDOPTIONS',[{schedoptions_id:1,proj_id:1,sched_calendar_on_relationship_lag:'rcal_Predecessor'}]);
    const rootId='1000000000';
    table('PROJWBS',[{wbs_id:rootId,proj_id:1,seq_num:1,proj_node_flag:'Y',status_code:'WS_Open',wbs_short_name:p.short,wbs_name:p.project,parent_wbs_id:''},
      ...p.groups.map(t=>({wbs_id:t.id,proj_id:1,seq_num:t.line+1,proj_node_flag:'N',status_code:'WS_Open',wbs_short_name:'W'+t.id,wbs_name:t.name,parent_wbs_id:t.parent?.id||rootId}))]);
    table('TASK',p.leaves.map(t=>({task_id:t.id,proj_id:1,wbs_id:t.parent?.id||rootId,clndr_id:1,phys_complete_pct:t.pct,
      rev_fdbk_flag:'N',est_wt:1,lock_plan_flag:'N',auto_compute_act_flag:'N',complete_pct_type:'CP_Phys',task_type:t.milestone?'TT_FinMile':'TT_Task',
      duration_type:'DT_FixedDUR2',status_code:['TK_NotStart','TK_Active','TK_Complete'][t.stage],task_code:t.code,task_name:t.name,
      remain_drtn_hr_cnt:t.stage===0&&t.days!=null?t.days*8:t.stage===2?0:null,remain_work_qty:t.stage===0?t.hours:t.stage===2?0:null,
      target_work_qty:t.hours,target_drtn_hr_cnt:t.days!=null?t.days*8:null,target_start_date:p6Date(t.start,t.milestone),target_end_date:p6Date(t.end,true)})));
    table('TASKMEMO',p.leaves.filter(t=>t.note).map((t,i)=>({memo_id:i+1,task_id:t.id,memo_type_id:1,proj_id:1,task_memo:htmlNote(t.note)})));
    table('TASKPRED',p.links.map((l,i)=>({task_pred_id:i+1,task_id:l.to.id,pred_task_id:l.from.id,proj_id:1,pred_proj_id:1,pred_type:'PR_'+l.kind,lag_hr_cnt:l.lag*8})));
    rows.push(['%E']);
    const content=rows.map(r=>r.join('\t')).join('\r\n')+'\r\n';
    return '\uFEFF'+content;
  }
  // Only identifiers of the current open tab can be used to recognise an
  // unchanged export. The file itself receives consecutive numbers, never
  // the original project, task, tenant or account identifiers.
  const localKeys=new WeakMap();
  function taskKeys(blob){return localKeys.get(blob);}
  async function mpp(data){
    const tr=(nl,en,de)=>({en,de})[data.lang]||nl;
    const p=prepare('mpp',data);
    const validName=s=>s.length<=255&&!/[\x00-\x1f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(s);
    if(!validName(p.project)||p.ordered.some(r=>!validName(r.name)))
      throw Error(tr('Gebruik project- en taaknamen van maximaal 255 tekens, zonder regelafbrekingen.','Use project and task names of up to 255 characters without line breaks.','Projekt- und Vorgangsnamen auf 255 Zeichen begrenzen und Zeilenumbrüche entfernen.'));
    const day=value=>value&&value>='1984-01-02'&&value<='2149-12-31';
    if(p.ordered.some(r=>!day(r.start)||!day(r.end)||r.group&&!r.children.length||!r.group&&!r.milestone&&!(r.days>0&&r.days<=61000)))
      throw Error(tr('Plan elke taak met een start- en einddatum en vul lege fasen. MPP ondersteunt hier 1984–2149.','Set dates on every task and fill empty phases. Supported MPP dates range from 1984 to 2149.','Alle Vorgänge terminieren und leere Phasen füllen. Unterstützter MPP-Zeitraum 1984–2149.'));
    if(data.tasks.some(r=>r.links?.length)&&data.tasks.reduce((n,r)=>n+(r.links?.length||0),0)!==p.links.length)
      throw Error(tr('Verbind de taken in plaats van fasen voordat je MPP maakt.','Link individual tasks before exporting MPP.','Vor dem MPP-Export einzelne Vorgänge statt Phasen verknüpfen.'));
    if(new Set(p.links.map(l=>l.from.line+'/'+l.to.line)).size!==p.links.length)
      throw Error(tr('Gebruik per takenpaar één koppeling in dezelfde richting.','Use one link per task pair in the same direction.','Je Vorgangspaar nur eine Verknüpfung in derselben Richtung verwenden.'));
    // The allowlist below is also the boundary of the dedicated worker.
    const rows=p.ordered.map(r=>({n:r.line,name:r.name,parent:r.parent?.line||0,level:r.level,
      start:r.start,end:r.end,hours:r.hours??0,days:r.days||0,pct:Math.round(r.pct??0),group:r.group,milestone:!!r.milestone}));
    const links=p.links.map(l=>({from:l.from.line,to:l.to.line,kind:l.kind,lag:l.lag}));
    const first=p.leaves.map(t=>t.start).sort()[0];
    const payload={title:p.project,first,week:[...p.week.slice(1),p.week[0]],rows,links};
    const fail=()=>Error(tr('De MPP-controle is mislukt. Controleer de planning of kies Project XML.','MPP verification failed. Check your schedule or choose Project XML.','MPP-Prüfung fehlgeschlagen. Terminplan prüfen oder Project XML wählen.'));
    let worker,timer;
    try{
      worker=new Worker('/assets/export-mpp/0.4.3/worker.js',{type:'module'});
      const result=await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(fail()),45000);
        worker.onmessage=e=>resolve(e.data);
        worker.onmessageerror=worker.onerror=()=>reject(fail());
        worker.postMessage(payload);
      });
      if(result.failure==='size')throw Error(tr('Deel de planning op in bestanden van maximaal 10 MB.','Split the schedule into files of up to 10 MB.','Terminplan in Dateien bis 10 MB aufteilen.'));
      if(!(result.bytes instanceof Uint8Array)||result.bytes.length<512)throw fail();
      if(result.review)p.warn('Microsoft Project kan taken verschuiven door werkdagen of koppelingen. Controleer de datums na het openen.','Microsoft Project may reschedule tasks based on workdays and links. Review dates after opening.','Microsoft Project kann Termine aufgrund von Arbeitstagen und Verknüpfungen verschieben. Termine nach dem Öffnen prüfen.');
      const blob=new Blob([result.bytes],{type:'application/vnd.ms-project'});
      localKeys.set(blob,[p.nr,p.leaves.map(t=>[String(t.line),String(t.sourceId||t.id)])]);
      return blob;
    }finally{clearTimeout(timer);worker?.terminate();}
  }
  function write(format,data){
    if(format==='mpp')return mpp(data);
    const writers={mspdi,pmxml,xer,gan};
    if(!Object.hasOwn(writers,format))throw Error('EXPORT_FORMAT');
    const p=prepare(format,data);
    p.comment='';
    if(format==='mspdi'||format==='gan'){
      if(root.CWSExportKeys)p.comment=root.CWSExportKeys.comment(p.nr,p.leaves);
      else p.warn('Controleer de taaknummers bij herimport.','Check task IDs upon re-import.','Vorgangsnummern beim erneuten Import prüfen.');
    }
    const content=writers[format](p);
    const blob=new Blob([content],{type:format==='xer'?'text/plain;charset=utf-8':'application/xml;charset=utf-8'});
    if(blob.size>10*1024*1024)throw Error(({en:'This project exceeds 10 MB. Split the file.',de:'Das Projekt überschreitet 10 MB. Datei aufteilen.'})[data.lang]||'Dit project is groter dan 10 MB. Splits het bestand.');
    return blob;
  }
  root.CWSExportProjects=Object.freeze({write,taskKeys});
})(window);
