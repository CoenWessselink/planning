/* Deterministic import proposals. No DOM, network, formula evaluation or writes. */
(function(root){
  'use strict';
  const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
  const text=value=>String(value??'').trim();
  const norm=value=>text(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const nonempty=value=>value!==null&&value!==undefined&&text(value)!=='';
  const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  function hash(value){let n=2166136261;for(const c of String(value)){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}return(n>>>0).toString(36);}
  const definitions=[
    ['hierarchyType','Project / subproject / fase / taak',['regeltype','onderdeeltype','zeilentyp','row type','record type','hierarchy type']],
    ['hierarchyCode','Hiërarchiecode',['hierarchiecode','wbs','wbs code','outline code']],
    ['parentProject','Bovenliggend project',['bovenliggend project','hoofdproject','parent project','parent project id','parent project number']],
    ['projectId','Project-ID',['project id','project uuid','cws id']],
    ['nr','Projectnummer',['projectnummer','project nummer','project nr','projectnr','project number','project no','projektnummer','projekt nr','job number','nr']],
    ['name','Projectnaam',['project','projectnaam','projectomschrijving','projectomschr','project description','project name','projekt','projektname','projektbeschreibung','omschrijving','naam','name','description']],
    ['taskId','Taak-ID',['taak id','task id','activity id','vorgangsnummer']],
    ['task','Taak',['taak','activiteit','werkzaamheid','task','activity','aufgabe','vorgang','taaknaam']],
    ['phase','Fase',['fase','phase','groep','group','etappe']],
    ['client','Opdrachtgever',['opdrachtgever','klant','customer','client','kunde','auftraggeber']],
    ['department','Afdeling',['afdeling','dept','department','abteilung']],
    ['isWorking','Werkbaar / beschikbaar',['werkbaar','beschikbaar','is working','available','arbeitstag','verfugbar']],
    ['nonWorking','Niet werkbaar / verlof',['niet werkbaar','verlof','afwezig','non working','leave','holiday','abwesend','urlaub']],
    ['start','Geplande start',['datum','date','start','startdatum','geplande start','planned start','start date','beginn','anfang','von']],
    ['end','Gepland einde',['einde','einddatum','gepland einde','planned finish','end date','end','finish','ende','bis']],
    ['actualStart','Werkelijke start',['werkelijke start','actual start','actual start date','tatsachlicher anfang','ist start']],
    ['actualEnd','Werkelijk gereed',['gereed op','actual finish','actual end','completed on','fertig am','werkelijk gereed','tatsachliches ende']],
    ['deadline','Deadline',['deadline','uiterste datum','due date','frist']],
    ['deliveryDate','Gewenste leverdatum',['leverdatum','gewenste leverdatum','delivery date','desired delivery','liefertermin']],
    ['hours','Benodigde uren',['uren','uur','uren totaal','benodigde uren','begroot','hours','estimated hours','total hours','stunden','aufwand','80u']],
    ['status','Status',['status','voortgang','progress','fortschritt']],
    ['predecessor','Voorgangers',['voorganger','voorgangers','predecessor','predecessors','afhankelijkheid','dependencies','vorganger','vorganger id']],
    ['team','Ploeg / team',['ploeg','ploegen','team','teams','ploegnaam','teamnaam','team id','team name','crew','crews','crew name','mannschaft','kolonne','kolonnen']],
    ['machine','Machine',['machine','machines','maschine','maschinen']],
    ['equipment','Middelen',['middel','middelen','materieel','gereedschap','equipment','tools','betriebsmittel','werkzeug','werkzeuge']],
    ['person','Medewerker / middel',['medewerkers','employees','people','personen','medewerker','werknemer','employee','resource','medewerkersnaam','mittel','mitarbeiter','personeel','person','verantwoordelijke','verantwortlicher','owner']],
    ['email','E-mail',['email','e mail','email address','e mailadres']],
    ['kind','Soort resource',['soort','type resource','resource type','art']],
    ['notes','Notitie',['notitie','notities','opmerking','opmerkingen','note','notes','remark','remarks','bemerkung']],
    ['order','Volgorde',['volgorde','sequence','sort order','reihenfolge']]
  ];
  const weekdayHours=[['mondayHours','Maandag',['maandag','ma','monday','montag'],'ma'],['tuesdayHours','Dinsdag',['dinsdag','di','tuesday','dienstag'],'di'],['wednesdayHours','Woensdag',['woensdag','wo','wednesday','mittwoch'],'wo'],['thursdayHours','Donderdag',['donderdag','do','thursday','donnerstag'],'do'],['fridayHours','Vrijdag',['vrijdag','vr','friday','freitag'],'vr'],['saturdayHours','Zaterdag',['zaterdag','za','saturday','samstag'],'za'],['sundayHours','Zondag',['zondag','zo','sunday','sonntag'],'zo']];
  definitions.push(...weekdayHours.map(([id,label,aliases])=>[id,label,aliases]),...(root.CWSSmartImportDerived?.definitions||[]));
  const variants={
    nr:['proj nr','projektnr','project code','projectcode','projectnummer extern','job no','job nr','werknummer','werk nr','werknr','project n','projekt nummer','projectnumber','projectno'],
    name:['project titel','projectnaam omschrijving','project title','projectname','project name','projektbezeichnung','bauvorhaben'],
    task:['werkzaamheden','activiteitsnaam','taakomschrijving','taak omschrijving','activiteit omschrijving','task name','taskname','task description','activity name','activityname','operation name','vorgangsname','tatigkeit','bezeichnung vorgang'],
    taskId:['taskid','activityid','taaknr','taak nr','activiteit id','activity code','vorgangs id','vorgang id','vorgangsnr'],
    phase:['projectfase','bouwfase','werkpakket','bauphase','stage','work package'],
    start:['aanvang','aanvangsdatum','start datum','start date planned','gepland begin','geplande startdatum','startdate','plannedstart','planned start date','begin date','start time','anfangsdatum','geplanter anfang','starttermin','beginndatum'],
    end:['eind','eind datum','geplande einddatum','eind gepland','finish date','planned finish date','enddate','finishdate','plannedfinish','planned end','planned end date','enddatum','endtermin','geplantes ende'],
    hours:['begrote uren','totaal uren','totaaluren','manuren','mensuren','aantal uren','arbeidsuren','totalhours','work hours','estimatedhours','sollstunden','arbeitsstunden'],
    person:['resource name','resource names','resourcenamen','ressourcennamen','assigned to','toegewezen aan','monteur'],
    notes:['toelichting','memo','comments','comment','notiz','bemerkungen'],
    predecessor:['voorgaande taak','voorgaande taken','afhankelijk van','predecessor ids','depends on','vorgangernummer'],
    duration:['doorlooptijd in werkdagen','duur in werkdagen','duration in days','durationdays','dauer in tagen'],
    progress:['gereed percentage','percentcomplete','completion percentage','prozent abgeschlossen'],
    client:['klantnaam','customer name','client name','kundenname']
  };
  for(let i=0;i<definitions.length;i++){const [id,label,aliases]=definitions[i];if(variants[id])definitions[i]=[id,label,[...new Set([...aliases,...variants[id]])]];}
  const fields=Object.freeze(definitions.map(([id,label,aliases])=>({id,label,aliases})));
  const ids=new Set(fields.map(f=>f.id));
  const derivedHours=new Set(['hoursPerPersonDay','actualHours','remainingHours','plannedHours','machineHours']);
  function hours(value){
    if(!nonempty(value))return {value:null};
    // A native numeric XLSX cell is unambiguous. Only text can use a
    // single separator for either grouping or the decimal point.
    if(typeof value==='number')return Number.isFinite(value)&&value>=0&&value<=1e9?{value}:{value:null,error:'HOURS_INVALID'};
    const raw=text(value).replace(/\s*(?:uur|uren|hours?|hrs?|stunden|std\.?|u|h)\s*$/i,'').replace(/\s/g,'');
    if(/^[1-9]\d{0,2}[.,]\d{3}$/.test(raw)){
      return {value:null,error:'HOURS_AMBIGUOUS',choices:{decimal:Number(raw.replace(',','.')),thousands:Number(raw.replace(/[.,]/,''))}};
    }
    let v=raw;
    if(/^\d{1,3}(?:\.\d{3})+,\d+$/.test(v))v=v.replace(/\./g,'').replace(',','.');
    else if(/^\d{1,3}(?:,\d{3})+\.\d+$/.test(v))v=v.replace(/,/g,'');
    else if(/^\d+(?:[.,]\d+)?$/.test(v))v=v.replace(',','.');
    else return {value:null,error:'HOURS_INVALID'};
    const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=1e9?{value:n}:{value:null,error:'HOURS_INVALID'};
  }
  const iso=n=>new Date(n).toISOString().slice(0,10);
  function validDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&iso(Date.parse(value+'T00:00:00Z'))===value;}
  function weekStart(year,week){
    const d=new Date(Date.UTC(year,0,4));d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7+(week-1)*7);
    const check=new Date(d);check.setUTCDate(check.getUTCDate()+3);
    return week>=1&&week<=53&&check.getUTCFullYear()===year?iso(d.getTime()):'';
  }
  function date(value,{year=null,yearConfirmed=false}={}){
    if(!nonempty(value))return {value:null};
    if(typeof value==='number'){
      if(!Number.isFinite(value)||value<1||value>2958465)return {value:null,error:'DATE_INVALID'};
      if(Math.floor(value)===60)return {value:null,error:'DATE_INVALID'};
      return {value:iso((Math.floor(value)<60?Date.UTC(1899,11,31):Date.UTC(1899,11,30))+Math.floor(value)*86400000)};
    }
    let raw=text(value),m=/^(?:(\d{4})[ /-]*)?(?:w|wk|week|kw|woche)\s*(\d{1,2})(?:[ /-]+(\d{4}))?$/i.exec(raw);
    if(m){
      const y=Number(m[1]||m[3]||(yearConfirmed?year:0));
      if(!y)return {value:null,error:'YEAR_REQUIRED'};
      const result=weekStart(y,Number(m[2]));return result?{value:result,week:true}:{value:null,error:'DATE_INVALID'};
    }
    if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return validDate(raw)?{value:raw}:{value:null,error:'DATE_INVALID'};
    m=/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}))?$/.exec(raw);
    if(m){
      const y=m[3]||(yearConfirmed?year:null);if(!y)return {value:null,error:'YEAR_REQUIRED'};
      raw=`${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
      return validDate(raw)?{value:raw}:{value:null,error:'DATE_INVALID'};
    }
    return {value:null,error:'DATE_INVALID'};
  }
  function paste(source){
    if(typeof source!=='string'||source.length>10*1024*1024)throw Error('SOURCE_LIMIT');
    // Choose the repeated row structure, rather than punctuation volume in
    // notes or decimal values. Quoted newlines belong to the same source row.
    const explicit=/^sep=([;,|\t])\r?\n/i.exec(source);
    if(explicit)source=source.slice(explicit[0].length);
    const separators=explicit?[explicit[1]]:['\t',';',',','|'],samples=[],counts=()=>Object.fromEntries(separators.map(value=>[value,0]));
    let tally=counts(),inside=false,nonblank=false;
    for(let i=0;i<source.length&&samples.length<40;i++){
      const c=source[i];
      if(c==='\"'){nonblank=true;if(inside&&source[i+1]==='\"')i++;else inside=!inside;}
      else if(!inside&&(c==='\n'||c==='\r')){if(c==='\r'&&source[i+1]==='\n')i++;if(nonblank)samples.push(tally);tally=counts();nonblank=false;}
      else{if(!inside&&separators.includes(c))tally[c]++;if(c.trim())nonblank=true;}
    }
    if(nonblank&&samples.length<40)samples.push(tally);
    const rank=separators.map(value=>{const values=samples.map(row=>row[value]).filter(Boolean),frequency=new Map();for(const n of values)frequency.set(n,(frequency.get(n)||0)+1);return {value,consistent:Math.max(0,...frequency.values()),present:values.length,total:values.reduce((sum,n)=>sum+n,0)};});
    const delimiter=rank.sort((a,b)=>b.consistent-a.consistent||b.present-a.present||b.total-a.total)[0].value;
    const rows=[];let values=[],part='',quoted=false;
    for(let i=0;i<source.length;i++){
      const c=source[i];
      if(c==='"'){if(quoted&&source[i+1]==='"'){part+='"';i++;}else if(quoted||part==='')quoted=!quoted;else part+=c;}
      else if(c===delimiter&&!quoted){values.push(part);part='';}
      else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&source[i+1]==='\n')i++;values.push(part);rows.push({rowNo:rows.length+1,values});values=[];part='';}
      else part+=c;
      if(rows.length>100000||values.length>500)throw Error('SOURCE_LIMIT');
    }
    if(quoted)throw Error('PASTE_QUOTES');
    if(part||values.length){values.push(part);rows.push({rowNo:rows.length+1,values});}
    return {name:'Geplakte cellen',rows,sourceType:'paste',delimiter};
  }
  function columnProposal(label,samples){
    const key=norm(label);if(!key)return {field:'',confidence:0,reason:'EMPTY_HEADER'};
    if(['gereed','klaar','done','fertig'].includes(key)){
      const nonblank=samples.filter(nonempty),dated=nonblank.filter(v=>date(v).value).length;
      // A completion week is not a yes/no status or proof that work is finished.
      if(nonblank.length&&nonblank.every(v=>{const parsed=date(v);return parsed.week||parsed.error==='YEAR_REQUIRED';}))
        return {field:'end',confidence:.65,reason:'FINISH_WEEK_REVIEW'};
      return dated&&dated>=nonblank.length*.7?{field:'actualEnd',confidence:.85,reason:'DATE_CONTENT'}:{field:'status',confidence:.7,reason:'STATUS_CONTENT'};
    }
    if(/^(?:week|weeknummer|kw|kalenderweek|calendar week)$/.test(key))return {field:'start',confidence:.8,reason:'WEEK_COLUMN'};
    if(['voortgang','progress','fortschritt'].includes(key)&&samples.filter(nonempty).length&&samples.filter(nonempty).every(value=>/^\d+(?:[.,]\d+)?\s*%?$/.test(text(value))))return {field:'progress',confidence:.85,reason:'PROGRESS_CONTENT'};
    const result=fields.find(field=>field.aliases.includes(key));
    if(result)return {field:result.id,confidence:['naam','name','omschrijving','nr'].includes(key)?.65:.95,reason:'HEADER_ALIAS'};
    if(/^(?:uren|hours|stunden) (?:per|pro|a) (?:dag|day|tag)$/.test(key))return {field:'hours',confidence:.65,reason:'HOURS_UNIT_REQUIRED'};
    if(/^(?:order|bestel|opdracht|auftrag)(?:nummer| nr| number| no)?$/.test(key))return {field:'',confidence:0,reason:'ORDER_NOT_PROJECT'};
    const values=samples.filter(nonempty);
    if(values.length&&values.filter(v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(v))).length/values.length>.8)return {field:'email',confidence:.8,reason:'EMAIL_CONTENT'};
    if(values.length&&values.filter(v=>/^\d+[.,]?\d*\s*(?:u|uur|uren|h|hours|stunden)$/i.test(text(v))).length/values.length>.8)return {field:'hours',confidence:.75,reason:'HOURS_CONTENT'};
    return {field:'',confidence:0,reason:'UNKNOWN_COLUMN'};
  }
  // Printed Gantt row numbers, resources and days are not project IDs,
  // employees or hours. Only propose a single corroborated task column.
  function timelineColumn(row,rows){
    const keys=row.values.map(norm);
    const companion=keys.some(key=>/^(regel|nr|nr regel|duur|dagen|resource|start|eind|einde|row|no|days|duration|end|zeile|tage|dauer|ende)$/.test(key));
    const candidates=keys.flatMap((key,i)=>/^(werkzaamheden|werkzaamheid|taak|activiteit|taaknaam|task|task name|activity|aufgabe|vorgang)$/.test(key)||
      companion&&/^(omschrijving|naam|description|name|beschreibung)$/.test(key)?[i]:[]);
    if(candidates.length!==1)return -1;
    const column=candidates[0];
    const sample=rows.filter(r=>r.rowNo>row.rowNo).slice(0,30);
    return sample.filter(r=>/[a-z]{3}/.test(norm(r.values[column]))).length>=2?column:-1;
  }
  function recognize(sheet,{headerRow=null}={}){
    const rows=sheet?.rows||[];let best=null;
    for(const row of headerRow===null?rows.slice(0,40):rows){
      if(headerRow!==null&&row.rowNo!==Number(headerRow))continue;
      const timeline=sheet.sourceType==='image'&&sheet.timelineTable===true;
      const taskColumn=timeline?timelineColumn(row,rows):-1;
      const previous=rows.find(prior=>prior.rowNo===row.rowNo-1);
      const following=rows.filter(r=>r.rowNo>row.rowNo).slice(0,30);
      const proposals=row.values.map((label,column)=>{
        if(timeline)return {column,label:text(label),field:column===taskColumn?'task':'',confidence:column===taskColumn?.65:0,reason:column===taskColumn?'OCR_STRUCTURE_REVIEW':'UNKNOWN_COLUMN'};
        const samples=following.map(r=>r.values[column]);
        let proposed=columnProposal(label,samples);
        const combined=previous?.values[column]?columnProposal(text(previous.values[column])+' '+text(label),samples):null;
        if(combined?.confidence>proposed.confidence)proposed={...combined,reason:'MULTIROW_HEADER'};
        return {column,label:text(label),...proposed};
      });
      const score=proposals.reduce((n,p)=>n+p.confidence,0);
      if(!best||score>best.score)best={headerRow:row.rowNo,proposals,score};
    }
    best ||= {headerRow:rows[0]?.rowNo||1,proposals:[],score:0};
    if(best.proposals.some(p=>p.field==='name')&&!best.proposals.some(p=>p.field==='nr'||p.field==='projectId')){
      const work=best.proposals.find(p=>norm(p.label)==='werk');
      if(work){
        const samples=rows.filter(r=>r.rowNo>best.headerRow).map(r=>r.values[work.column]).filter(nonempty);
        if(samples.length&&samples.every(v=>/^\d+$/.test(text(v))))Object.assign(work,{field:'nr',confidence:.65,reason:'WORK_NUMBER_REVIEW'});
      }
    }
    const used=new Set();for(const p of best.proposals){if(p.field&&used.has(p.field)){p.reason='DUPLICATE_MAPPING';p.confidence=.3;p.field='';}else if(p.field)used.add(p.field);}
    best.signature=hash(stable(best.proposals.map(p=>norm(p.label))));
    best.mapping=Object.fromEntries(best.proposals.map(p=>[p.column,p.field]));return best;
  }
  function departmentSplit(name){
    const parts=text(name).split(/\s+·\s+/);
    return parts.length===2&&parts.every(nonempty)?{name:parts[0],department:parts[1]}:null;
  }
  function records(sheet,recognition,options={}){
    const issues=[],groups=[],result=[],rawMapping=options.mapping||recognition.mapping;
    const timeline=sheet.sourceType==='image'&&sheet.timelineTable===true;
    let invalidMapping=false;
    const mapping=Object.fromEntries(Object.entries(rawMapping).filter(([column,field])=>{
      if(field==='')return false;
      const valid=typeof field==='string'&&(ids.has(field)||/^custom:[a-zA-Z0-9_-]{1,60}$/.test(field))&&
        (!timeline||recognition.proposals.some(p=>String(p.column)===column));
      if(!valid)invalidMapping=true;
      return valid;
    }));
    const review=options.sourceReview||{},projectList=options.target==='projects'||!options.target;
    const projectDescription=projectList&&recognition.proposals.some(p=>norm(p.label)==='omschrijving'&&mapping[p.column]==='name');
    const workNumber=recognition.proposals.some(p=>p.reason==='WORK_NUMBER_REVIEW'&&mapping[p.column]==='nr');
    const seen=new Set();let group=null;
    const vision=sheet.sourceType==='image'&&sheet.visionHierarchy===true;
    const ancestors=[],occurrences=new Map();let visionProject='';
    const duplicateMapping=Object.values(mapping).filter(field=>ids.has(field)||/^custom:[a-zA-Z0-9_-]{1,60}$/.test(field)).filter((field,index,arr)=>arr.indexOf(field)!==index);
    const value=(row,id)=>row.values[Object.keys(mapping).find(col=>mapping[col]===id)]??'';
    for(const row of sheet.rows.filter(r=>r.rowNo>recognition.headerRow)){
      if(row.hidden&&!options.includeHidden)continue;
      if(row.values.every(v=>!nonempty(v))) {group=null;continue;}
      const data={};for(const [column,field]of Object.entries(mapping)){
        if(ids.has(field))data[field]=row.values[Number(column)]??'';
        else if(/^custom:[a-zA-Z0-9_-]{1,60}$/.test(field)){data.customFields||={};data.customFields[field.slice(7)]=row.values[Number(column)]??'';}
      }
      if(row.values.filter(nonempty).length===1&&(nonempty(data.name)||nonempty(data.nr))&&options.target==='tasks'&&!nonempty(data.hierarchyType)){
        group={nr:text(data.nr),name:text(data.name),sourceRow:row.rowNo};groups.push(group);continue;
      }
      const record={source:{sheet:sheet.name,row:row.rowNo,file:sheet.sourceFile||options.fileName||'',type:sheet.sourceType||'xlsx',...(sheet.pastedAt?{pastedAt:sheet.pastedAt}:{}),...(row.imageId?{imageId:row.imageId,regions:{}}:{})},raw:clone(data),values:{},issues:[],selected:true};
      for(const [column,field]of Object.entries(mapping))if(field.startsWith('custom:')){record.source.customCells||={};record.source.customCells[field.slice(7)]=clone(row.sourceCellRefs?.[column]||{file:record.source.file,sheet:sheet.originalName||sheet.name,row:row.rowNo,column:Number(column)});}
      // A decimal comma without CSV quotes must never silently drop its fraction.
      if(row.values.slice(recognition.proposals.length).some(nonempty))
        record.issues.push({code:sheet.delimiter===','?'CSV_EXTRA_CELLS':'SOURCE_EXTRA_CELLS'});
      if(invalidMapping)record.issues.push({code:'INVALID_MAPPING'});
      for(const field of duplicateMapping)record.issues.push({code:'DUPLICATE_MAPPING',field});
      for(const [field,v]of Object.entries(data)){
        const column=Number(Object.keys(mapping).find(key=>mapping[key]===field));
        record.source.cells||={};record.source.cells[field]=clone(row.sourceCellRefs?.[column]||{file:record.source.file,sheet:sheet.originalName||sheet.name,row:row.rowNo,column});
        if(row.sourceBoxes?.[column])record.source.regions[field]={...row.sourceBoxes[column],confidence:row.ocrConfidence?.[column]??null,reviewed:row.ocrReviewed?.includes(column)||false};
        if(nonempty(v)&&(row.ocrConfidence?.[column]<75||row.ocrReviewRequired?.includes(column))&&!row.ocrReviewed?.includes(column))record.issues.push({code:'OCR_REVIEW_REQUIRED',field});
        if(field==='nr'&&workNumber&&nonempty(v)&&options.target!=='board'&&!review.workNumber)
          record.issues.push({code:'WORK_NUMBER_REVIEW',field});
        if(['start','end','actualStart','actualEnd','deadline','deliveryDate'].includes(field)){
          const proposal=recognition.proposals.find(p=>mapping[p.column]===field);
          const parsed=date(proposal?.reason==='WEEK_COLUMN'&&/^\d{1,2}$/.test(text(v))?'W'+v:v,options);record.values[field]=parsed.value;if(parsed.error)record.issues.push({code:parsed.error,field});
          if(parsed.week&&proposal?.reason==='FINISH_WEEK_REVIEW'&&options.target!=='board'){
            const day=Number(review.weekday);
            if(!Number.isInteger(day)||day<1||day>7){
              record.values[field]=null;
              record.issues.push({code:'FINISH_WEEK_REVIEW',field});
            }else{
              record.values[field]=iso(Date.parse(parsed.value+'T00:00:00Z')+(day-1)*86400000);
              if(projectList&&review.replaceDates!==true)record.keepExistingDate=field;
            }
          }
        }else if(field==='hours'||weekdayHours.some(([id])=>id===field)||derivedHours.has(field)){
          if(timeline&&nonempty(v)&&/^(regel|nr|duur|dagen|weken|start|eind|einde|row|no|days|weeks|duration|end|zeile|tage|wochen|dauer|ende)$/.test(norm(recognition.proposals.find(p=>p.column===column)?.label))){
            record.issues.push({code:'INVALID_MAPPING',field});
            continue;
          }
          const parsed=hours(v);
          let value=parsed.value;
          if(parsed.choices&&options.target!=='board'){
            // Never reuse an interpretation for another source cell, value or mapping.
            const saved=options.hourReviews?.get(row)?.[column];
            const selected=saved?.raw===v&&saved.field===field&&Object.hasOwn(parsed.choices,saved.choice)?saved.choice:'';
            record.hourChoices||=[];
            record.hourChoices.push({column,field,raw:v,choices:parsed.choices,selected});
            if(selected)value=parsed.choices[selected];
            else record.issues.push({code:parsed.error,field});
          }else if(derivedHours.has(field)){
            // Keep the cell type until the derived field rules validate units and limits.
            record.values[field]=v;
            continue;
          }else if(parsed.error&&options.target!=='board')record.issues.push({code:parsed.error,field});
          record.values[field]=value;
          if(weekdayHours.some(([id])=>id===field)&&value>24)record.issues.push({code:'RESOURCE_DAY_HOURS_INVALID',field});
          if(field==='hours'&&nonempty(v)&&recognition.proposals.some(p=>mapping[p.column]==='hours'&&p.reason==='HOURS_UNIT_REQUIRED')&&!options.hoursMeaning)record.issues.push({code:'HOURS_UNIT_REQUIRED',field});
        }else if(field==='customFields')record.values[field]=clone(v);
        else record.values[field]=text(v);
      }
      if(projectDescription&&review.splitDepartments){
        const split=departmentSplit(record.values.name);
        if(split)record.projectSplit=split;
      }
      if(options.target==='hierarchy'){
        const labelColumn=Object.keys(mapping).find(column=>['task','name'].includes(mapping[column])&&nonempty(row.values[Number(column)])),label=String(row.values[labelColumn]??'');
        const indented=sheet.styleCells?.some(cell=>cell.indent>0)||sheet.rows.some(item=>/^\s+\S/.test(String(item.values[labelColumn]??'')));
        if(indented&&labelColumn!==undefined){const style=sheet.styleCells?.find(cell=>cell.row===row.rowNo&&cell.column===Number(labelColumn));record.values.hierarchyIndent=style?.indent??Math.floor((label.match(/^ */)?.[0].length||0)/2);}
      }
      if(options.target==='tasks'&&!record.values.task&&record.values.name)record.values.task=record.values.name;
      if(['projects','tasks'].includes(options.target)&&/^(totaal|total|subtotal|subtotaal|grand total|summe|notitie|note|opmerking|voetnoot)(?:\s|$)/.test(norm(record.values.task||record.values.name)))record.issues.push({code:'SOURCE_SUMMARY_REVIEW'});
      if(group&&options.target==='tasks'&&!nonempty(record.values.nr)&&!nonempty(record.values.projectId)){
        record.group=clone(group);
        if(options.inheritGroups){record.values.nr=group.nr;record.values.name=group.name;}else record.issues.push({code:'GROUP_CONFIRM',field:'nr'});
      }
      if(options.target==='tasks'&&!record.values.task&&record.values.name)record.values.task=record.values.name;
      if(options.target==='resources'&&!record.values.person)record.values.person=record.values.name;
      if(options.hoursMeaning==='day'&&record.values.hours!==null&&record.values.hours!==undefined){
        if(!record.values.start||!record.values.end)record.issues.push({code:'HOURS_DATES_REQUIRED',field:'hours'});
        else{
          let count=0;const first=Date.parse(record.values.start),last=Date.parse(record.values.end),cal=options.calendar||{};
          if(last-first>3660*86400000)record.issues.push({code:'SOURCE_LIMIT',field:'hours'});
          else for(let n=first;n<=last;n+=86400000){const d=iso(n),weekday=(new Date(n).getUTCDay()+6)%7+1;const override=cal.overrides?.[d];if(typeof override==='boolean'?!override:(cal.workweek?.[weekday]??weekday<=5))count++;}
          record.values.hours*=count;
        }
      }
      if(record.values.start&&record.values.end&&record.values.end<record.values.start)record.issues.push({code:'END_BEFORE_START',field:'end'});
      const identity=options.target==='hierarchy'?[(['mspdi','primavera','asta','ganttproject','cws-office'].includes(sheet.sourceType)&&record.values.taskId)||record.values.hierarchyCode||record.values.taskId||record.values.nr||record.values.name||record.values.task,record.values.hierarchyType]:options.target==='tasks'?[record.values.projectId||record.values.nr||record.group?.name,record.values.taskId||record.values.task]:options.target==='resources'?[record.values.email||record.values.person]:options.target==='calendar'?[record.values.email||record.values.person||'company',record.values.start,record.values.end,record.values.isWorking,record.values.nonWorking]:[record.values.projectId||record.values.nr||record.values.name];
      if(sheet.sourceProjectKey)record.source.projectKey=String(sheet.sourceProjectKey);
      if(vision){
        // The image has no trustworthy external IDs. Match a repeated label
        // only within the same project and ancestry, never by its row number.
        const v=record.values,level=row.visionLevel;
        record.source.vision=true;
        if(options.target!=='hierarchy')record.issues.push({code:'HIERARCHY_CONFIRM_REQUIRED'});
        if(row.rowNo===2){
          visionProject='image:'+hash(stable([v.nr?'nr':'name',businessKey(v.nr||v.name)]));
          if(v.hierarchyType!=='project'||!v.name)record.issues.push({code:'PROJECT_REQUIRED'});
        }else{
          if(!visionProject||!Number.isInteger(level)||level<0||level>20||level>ancestors.length)record.issues.push({code:'HIERARCHY_PARENT_REQUIRED'});
          else{
            ancestors.length=level;
            record.source.visionParent=ancestors[level-1]||'';
            const token=stable([record.source.visionParent,v.hierarchyType,businessKey(v.task)]);
            const count=(occurrences.get(token)||0)+1;occurrences.set(token,count);
            ancestors.push(hash(stable([token,count])));
            identity[0]=ancestors[level];
          }
        }
        record.source.projectKey=visionProject;
      }
      if(sheet.sourceType==='cws-office'){
        const first=sheet.rows[1]?.values||[];
        record.source.projectKey='table:'+stable([first[1]?'nr':'name',businessKey(first[1]||first[2])]);
      }
      record.key=hash(stable([options.target||'projects',...(record.source.projectKey?[record.source.projectKey]:[]),...identity.map((v,i)=>i===0&&(record.values.nr||record.values.projectId||record.values.taskId)||i===1&&options.target==='tasks'&&record.values.taskId?businessKey(v):norm(v)||businessKey(v))]));
      record.source.identity=record.key;
      if(vision&&row.rowNo!==2&&ancestors.length)ancestors[ancestors.length-1]=record.key;
      if(seen.has(record.key))record.issues.push({code:'DUPLICATE_SOURCE',field:'nr'});seen.add(record.key);
      if(options.target==='projects'&&!record.values.name&&!record.values.nr)record.issues.push({code:'PROJECT_REQUIRED',field:'name'});
      if(options.target==='tasks'&&!record.values.task)record.issues.push({code:'TASK_REQUIRED',field:'task'});
      if(options.target==='resources'&&!record.values.person)record.issues.push({code:'PERSON_REQUIRED',field:'person'});
      result.push(record);issues.push(...record.issues.map(issue=>({...issue,row:row.rowNo})));
    }
    return {records:result,issues,groups};
  }
  function gridDate(value,options={},unit='day'){
    const parsed=date(value,options);if(unit!=='month')return parsed;
    if(parsed.value)return {value:parsed.value.slice(0,7)+'-01'};
    const raw=norm(value),months=[['januari','january','januar','jan'],['februari','february','februar','feb'],['maart','march','marz','mar'],['april','apr'],['mei','may','mai'],['juni','june','jun'],['juli','july','jul'],['augustus','august','aug'],['september','sep','sept'],['oktober','october','okt','oct'],['november','nov'],['december','dezember','dec','dez']];
    let match=/^(\d{4}) (\d{1,2})$/.exec(raw);if(match){const result=match[1]+'-'+match[2].padStart(2,'0')+'-01';return validDate(result)?{value:result}:{value:null,error:'DATE_INVALID'};}
    match=/^([a-z]+)(?: (\d{4}))?$/.exec(raw);const month=match?months.findIndex(names=>names.includes(match[1])):-1;
    if(month<0)return parsed;const year=Number(match[2]||(options.yearConfirmed?options.year:0));if(!year)return {value:null,error:'YEAR_REQUIRED',month:true};
    const result=year+'-'+String(month+1).padStart(2,'0')+'-01';return validDate(result)?{value:result,month:true}:{value:null,error:'DATE_INVALID'};
  }
  // The field labels stay on the original header. Only consider adjacent, purely
  // calendrical bands below grouped week numbers, never search through data.
  function dailyHeader(sheet,header,recognition){
    if(!header||sheet.imageId||sheet.sourceType==='image')return null;
    const fields=recognition.proposals.filter(p=>p.field&&p.confidence>=.6);
    if(fields.length<2||!fields.some(p=>['task','name','nr','projectId'].includes(p.field)))return null;
    const after=fields.at(-1).column+1;
    const filled=(row,start)=>row.values.flatMap((v,i)=>i>=start&&nonempty(v)?[i]:[]);
    const labels=filled(header,after).filter(i=>/^(?:(?:w|wk|week|kw|woche)\s*)?(?:0?[1-9]|[1-4]\d|5[0-3])$/i.test(text(header.values[i])));
    const from=labels.find((col,i)=>[5,7].includes(labels[i+1]-col));
    if(from===undefined)return null;
    const weeks=labels.slice(labels.indexOf(from));
    if(!weeks.every((col,i)=>!i||[5,7].includes(col-weeks[i-1])))return null;
    let best=null,longest=0;
    for(let offset=1;offset<=2;offset++){
      const row=sheet.rows.find(r=>r.rowNo===header.rowNo+offset);
      if(!row||row.hidden||row.values.slice(0,after).some(nonempty))break;
      const cols=filled(row,from);
      if(cols.length<2||cols[0]!==from)break;
      const days=cols.map(i=>{
        const v=row.values[i],parsed=date(v);
        if(!parsed.value||parsed.week||typeof v==='number'&&(!Number.isInteger(v)||v<20000||v>100000))return NaN;
        return Date.parse(parsed.value+'T00:00:00Z')/86400000;
      });
      if(!days.every((d,i)=>Number.isFinite(d)&&(!i||d>days[i-1])))break;
      if(cols.every((c,i)=>c===weeks[i]))continue;
      // Calendar days or working days (Friday to Monday), with no missing cells.
      if(cols.at(-1)-from+1!==cols.length||cols.length<7||!days.every((d,i)=>!i||d-days[i-1]===1||
        d-days[i-1]===3&&new Date(d*86400000).getUTCDay()===1))break;
      if(cols.length>longest&&cols.at(-1)>=weeks.at(-1)){best={row,from};longest=cols.length;}
    }
    return best;
  }
  function gridProposal(sheet,options={}){
    const recognition=recognize(sheet,{headerRow:options.headerRow??null}),labels=sheet.rows.find(row=>row.rowNo===recognition.headerRow),dates=[];
    const daily=options.dateRow===recognition.headerRow?null:dailyHeader(sheet,labels,recognition);
    const header=daily?.row||labels,dateRow=header?.rowNo??recognition.headerRow;
    for(const [column,value]of (header?.values||[]).entries()){
      if(daily&&column<daily.from)continue;
      let parsed=date(value,options);if(!parsed.value&&parsed.error!=='YEAR_REQUIRED')parsed=gridDate(value,options,'month');if(parsed.value||parsed.error==='YEAR_REQUIRED')dates.push({column,value:parsed.value,week:!!parsed.week,month:!!parsed.month,error:parsed.error});
    }
    const from=Number.isInteger(options.from)?options.from:dates[0]?.column,to=Number.isInteger(options.to)?options.to:dates.at(-1)?.column;
    const colors=new Set((sheet.styleCells||[]).filter(cell=>cell.fill&&cell.row>dateRow&&cell.column>=from&&cell.column<=to).map(cell=>cell.fill));
    if(sheet.rows.some(row=>row.rowNo>dateRow&&row.values.some((value,column)=>column>=from&&column<=to&&nonempty(value)&&!(sheet.styleCells||[]).some(cell=>cell.row===row.rowNo&&cell.column===column&&cell.fill))))colors.add('text-marker');
    return {headerRow:recognition.headerRow,dateRow,from,to,dates,colors:[...colors],suggested:dates.length>=2};
  }
  function gridRecords(sheet,recognition,options={}){
    const config=options.grid||{},proposal=gridProposal(sheet,{...options,...config,headerRow:recognition.headerRow}),header=sheet.rows.find(row=>row.rowNo===proposal.dateRow),from=Number(config.from),to=Number(config.to),issues=[];
    if(!config.confirmed||config.dateRow!=null&&config.dateRow!==proposal.dateRow)issues.push({code:'GRID_CONFIRM_REQUIRED'});
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<from||to>=Math.max(...sheet.rows.map(row=>row.values.length)))issues.push({code:'GRID_RANGE_INVALID'});
    if(!['day','week','month'].includes(config.unit))issues.push({code:'GRID_UNIT_REQUIRED'});
    const dates=[];
    if(!issues.some(issue=>issue.code==='GRID_RANGE_INVALID'))for(let column=from;column<=to;column++){
      const parsed=gridDate(header?.values[column],options,config.unit);if(!parsed.value)issues.push({code:parsed.error||'DATE_INVALID',column});
      dates.push({column,start:parsed.value,end:parsed.value?(config.unit==='month'?iso(Date.UTC(Number(parsed.value.slice(0,4)),Number(parsed.value.slice(5,7)),0)):iso(Date.parse(parsed.value+'T00:00:00Z')+(config.unit==='week'?6:0)*86400000)):null});
      if(parsed.value&&dates.length>1&&dates.at(-2).end>=parsed.value)issues.push({code:'GRID_DATE_ORDER',column});
    }
    const mapping=Object.fromEntries(Object.entries(options.mapping||recognition.mapping).filter(([column])=>Number(column)<from||Number(column)>to));
    const base=records(sheet,{...recognition,headerRow:proposal.dateRow},{...options,mapping}),result=[];
    const fills=new Map((sheet.styleCells||[]).map(cell=>[cell.row+':'+cell.column,cell.fill]));
    for(const row of base.records){
      const original=sheet.rows.find(source=>source.rowNo===row.source.row),periods=[];let current=null;const metadata={};
      const rowIssues=issues.map(issue=>({...issue}));
      for(const dateColumn of dates){
        const color=fills.get(row.source.row+':'+dateColumn.column)|| (nonempty(original?.values[dateColumn.column])?'text-marker':null);
        if(!color){current=null;continue;}const meaning=config.meanings?.[color];
        if(!meaning||!['ignore','planning','status','department'].includes(meaning.role)){rowIssues.push({code:'GRID_COLOR_REQUIRED',color});current=null;continue;}
        if(meaning.role==='planning'&&dateColumn.start){
          if(current&&Date.parse(dateColumn.start+'T00:00:00Z')-Date.parse(current.end+'T00:00:00Z')===86400000){current.end=dateColumn.end;current.columns.push(dateColumn.column);}
          else{current={start:dateColumn.start,end:dateColumn.end,columns:[dateColumn.column]};periods.push(current);}
        }else{
          current=null;
          if(['status','department'].includes(meaning.role)){
            if(!text(meaning.value))rowIssues.push({code:'GRID_VALUE_REQUIRED',color});
            else if(metadata[meaning.role]&&metadata[meaning.role]!==text(meaning.value))rowIssues.push({code:'GRID_VALUES_CONFLICT',field:meaning.role});
            else metadata[meaning.role]=text(meaning.value);
          }
        }
      }
      if(periods.length>1&&nonempty(row.values.predecessor))rowIssues.push({code:'GRID_SPLIT_DEPENDENCY'});
      if(periods.length>1&&typeof row.values.hours==='number'&&!config.splitHoursConfirmed)rowIssues.push({code:'GRID_SPLIT_HOURS_REQUIRED'});
      const totalDays=periods.reduce((sum,period)=>sum+1+(Date.parse(period.end)-Date.parse(period.start))/86400000,0);let allocated=0;
      for(const [index,period]of (periods.length?periods:[null]).entries()){
        const record=clone(row);record.values={...record.values,...metadata};record.issues.push(...rowIssues);record.source.grid={from,to,...(proposal.dateRow!==recognition.headerRow?{dateRow:proposal.dateRow}:{}),unit:config.unit,period:index+1,periods:periods.length,columns:period?.columns||[],regions:(period?.columns||[]).flatMap(column=>(original?.rasterBoxes?.[column]||original?.sourceBoxes?.[column])?[{column,...(original.rasterBoxes?.[column]||original.sourceBoxes[column])}]:[]),meanings:clone(config.meanings||{})};
        if(period){record.values.start=period.start;record.values.end=period.end;}
        if(periods.length>1){
          record.values.task=(row.values.task||row.values.name||'')+' · '+(index+1)+'/'+periods.length;
          record.values.taskId=(row.values.taskId||row.key)+'@'+period.start;
          record.key=hash(stable([row.key,period.start]));
          if(typeof row.values.hours==='number'&&config.splitHoursConfirmed){const days=1+(Date.parse(period.end)-Date.parse(period.start))/86400000;record.values.hours=index===periods.length-1?Math.round((row.values.hours-allocated)*1e8)/1e8:Math.round(row.values.hours*days/totalDays*1e8)/1e8;allocated+=record.values.hours;}
        }
        result.push(record);
      }
    }
    return {records:result,issues:result.flatMap(row=>row.issues.map(issue=>({...issue,row:row.source.row}))),groups:base.groups,proposal};
  }
  const get=(state,path)=>path.reduce((v,k)=>v?.[k],state);
  function set(state,path,value){let node=state;for(const part of path.slice(0,-1)){if(['__proto__','constructor','prototype'].includes(part))throw Error('UNSAFE_FIELD');node[part]||={};node=node[part];}if(value===undefined)delete node[path.at(-1)];else node[path.at(-1)]=clone(value);}
  // Business identifiers preserve punctuation and letters from all scripts.
  const businessKey=v=>text(v).normalize('NFC').toLowerCase();
  function resolveProject(state,row,options){
    const projects=Object.values(state.projects?.byId||{}),v=row.values;
    const chosen=options.projectMatches?.[row.key]||v.projectId||(!row.source?.vision&&options.projectId);
    if(chosen)return projects.filter(p=>p.id===chosen);
    if(row.source?.projectKey&&row.source.type==='primavera'&&v.hierarchyType==='project'&&(!v.nr||row.source.projectKey==='p6:'+v.nr)){
      const linked=projects.filter(p=>p.importSource?.projectKey===row.source.projectKey);
      if(linked.length)return linked;
    }
    if(v.nr)return projects.filter(p=>businessKey(p.nr)===businessKey(v.nr));
    if(v.name)return projects.filter(p=>businessKey(p.name)===businessKey(v.name));
    // The first import of a flat task list created its own parent. Reuse an
    // unambiguous source only when a stable task ID also exists in that project.
    if(v.taskId&&row.source?.file&&row.source.type!=='paste'&&(row.target||options.target)==='tasks'){
      const candidates=projects.filter(p=>p.importSource?.type==='first-project'&&
        family(p.importSource.file)===family(row.source.file)&&family(p.importSource.sheet)===family(row.source.sheet));
      if(candidates.length===1&&state.ganttV2?.byProject?.[candidates[0].id]?.rows?.some(r=>r.importSource?.taskId===v.taskId))return candidates;
    }
    return [];
  }
  function joinTaskRecords(rows){
    const groups=new Map(),output=[];
    for(const input of rows){const row=clone(input),v=row.values||{};if(row.selected===false||row.target!=='tasks'||!v.taskId||!(v.projectId||v.nr)){output.push(row);continue;}const key=stable([v.projectId||v.nr,v.taskId]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
    for(const group of groups.values()){
      if(group.length===1){output.push(group[0]);continue;}
      const parts=new Set(group.map(row=>stable([row.source?.file,row.source?.sheet])));
      if(parts.size!==group.length){output.push(...group);continue;}
      const merged=group[0];merged.joinedKeys=group.map(row=>row.key);merged.source.parts=group.map(row=>clone(row.source));merged.issues=group.flatMap(row=>(row.issues||[]).filter(issue=>!['DUPLICATE_SOURCE','TASK_REQUIRED'].includes(issue.code)));
      for(const row of group.slice(1))for(const [field,value]of Object.entries(row.values)){
        if(!nonempty(value)&&typeof value!=='number'&&typeof value!=='boolean')continue;
        if(nonempty(merged.values[field])&&stable(merged.values[field])!==stable(value))merged.issues.push({code:'JOIN_FIELD_CONFLICT',field,parts:group.map(row=>row.source)});
        else{merged.values[field]=clone(value);if(row.source.cells?.[field]){merged.source.cells||={};merged.source.cells[field]=clone(row.source.cells[field]);}}
      }
      if(!merged.values.task)merged.issues.push({code:'TASK_REQUIRED',field:'task'});output.push(merged);
    }
    return output;
  }
  // Recognise revision suffixes without stripping unlabelled job numbers.
  function family(value){
    return text(value).toLowerCase().replace(/[\s._-]+(?:r|rev(?:isie|ision)?|v(?:ersie|ersion)?)[\s._-]*\d{1,6}(?=\.[^.]+$|$)/i,'');
  }
  function missingSourceRows(state,rows,options){
    const missing=[],scopes=new Map();
    const scope=(source,target,pid)=>stable([target,pid,source?.projectKey||[family(source?.file),family(source?.sheet)]]);
    for(const row of rows){
      const target=row.target||options.target||'projects';
      let pid='';
      if(target==='tasks'){
        const matches=resolveProject(state,row,options);
        if(matches.length!==1)continue;
        pid=matches[0].id;
      }
      const key=scope(row.source,target,pid);
      if(!scopes.has(key))scopes.set(key,new Set());
      const seen=scopes.get(key);
      seen.add(row.key);
      if(row.source?.identity)seen.add('key:'+row.source.identity);
      if(row.values?.taskId)seen.add('id:'+row.values.taskId);
      if(row.values?.nr)seen.add('nr:'+businessKey(row.values.nr));
    }
    function inspect(target,id,name,source,pid='',nr=''){
      if(!source?.key||source.type==='first-project')return;
      const seen=scopes.get(scope(source,target,pid));
      if(!seen||seen.has(source.key)||seen.has('key:'+source.identity)||source.taskId&&seen.has('id:'+source.taskId)||nr&&seen.has('nr:'+businessKey(nr)))return;
      missing.push({target,id,name,source:clone(source)});
    }
    for(const p of Object.values(state.projects?.byId||{}))inspect('projects',p.id,p.name,p.importSource,'',p.nr);
    for(const [pid,model] of Object.entries(state.ganttV2?.byProject||{}))for(const task of model.rows||[])inspect('tasks',task.id,task.name,task.importSource,pid);
    for(const person of state.settings?.tables?.employees||[])inspect('resources',person.id,person.name,person.importSource);
    for(const resource of Object.values(state.resources?.byId||{}))inspect('resources',resource.id,resource.name,resource.importSource);
    return missing;
  }
  // Snapshot only the scheduling fields affected by the import. Keep digests
  // of long values, never a second copy of the workbook, notes or attachments.
  function facts(record,schedule){
    const out={};
    for(const field of ['name','nr','client','status','actualStart','actualEnd','deadline','deliveryDate','progress','department','duration','milestone','predecessor','parentId','notes','customFields','actualHours','remainingHours','plannedHours','machineHours','quantity','deptHours','person','team','machine','equipment','resourceIds','employeeIds','teamIds','resourceBookings']){
      if(nonempty(record?.[field]))out[field]=record[field];
    }
    out.start=schedule?.start||record?.start||null;out.end=schedule?.end||record?.end||null;
    out.hours=record?.manualHours??record?.hours??record?.needHours??null;
    return out;
  }
  function compareItem(item,old,next,first,last){
    if(!next?.importSource)return;
    const before=facts(old,first),after=facts(next,last),prior=old?.importSource?.baseline;
    const changes=[],conflicts=[],baseline={};
    for(const field of new Set([...Object.keys(before),...Object.keys(after),...Object.keys(prior||{})])){
      const a=stable(before[field]??null),b=stable(after[field]??null);
      // A local edit to an untouched field must remain detectable on a later import.
      const changed=a!==b;
      if(old&&changed){
        changes.push({field,before:before[field]??null,after:after[field]??null});
        if(prior&&hash(a)!==(prior[field]||hash('null')))conflicts.push(field);
      }
      if(!changed&&prior){if(Object.hasOwn(prior,field))baseline[field]=prior[field];}
      else if(b!=='null')baseline[field]=hash(b);
    }
    next.importSource.baseline=baseline;
    if(old)item.revision={name:after.name||before.name||item.id,changes,conflicts};
  }
  const hierarchyKinds={project:'project',projekt:'project',subproject:'subproject',deelproject:'subproject',teilprojekt:'subproject',phase:'phase',fase:'phase',summary:'phase',task:'task',taak:'task',aufgabe:'task',vorgang:'task'};
  function hierarchyProposal(values){
    if(nonempty(values.hierarchyType))return hierarchyKinds[norm(values.hierarchyType)]||'';
    const code=text(values.hierarchyCode);if(/^\d+(?:[.\/-]\d+){0,3}$/.test(code))return ['project','subproject','phase','task'][code.split(/[.\/-]/).length-1];
    if(Number.isInteger(values.hierarchyIndent)&&values.hierarchyIndent>=0&&values.hierarchyIndent<=3)return ['project','subproject','phase','task'][values.hierarchyIndent];
    return '';
  }
  function hierarchyRows(state,rows,options){
    const output=clone(rows),known=new Map(),remember=project=>{for(const key of [project.id,project.nr])if(nonempty(key)){const normalized=businessKey(key);known.set(normalized,[...(known.get(normalized)||[]).filter(p=>p.id!==project.id),project]);}};
    for(const project of Object.values(state.projects?.byId||{}))remember(project);
    let rootId='',currentId='',phase='';
    const visionPhases=new Set();
    for(const row of output){
      const v=row.values,kind=hierarchyProposal(v);
      if(row.source.vision&&row.source.row===2){rootId='';currentId='';phase='';visionPhases.clear();}
      if(row.selected===false){if(kind==='project'){rootId='';currentId='';phase='';}else if(kind==='subproject'){currentId='';phase='';}else if(kind==='phase')phase='';continue;}
      row.hierarchyProposal=kind;row.source.hierarchy={kind,code:v.hierarchyCode||'',...(Number.isInteger(v.hierarchyIndent)?{indent:v.hierarchyIndent}:{}),parentProjectId:''};
      const issue=code=>row.issues.push({code});
      if(!kind){issue('HIERARCHY_TYPE_REQUIRED');continue;}
      if(!options.hierarchyConfirmed)issue('HIERARCHY_CONFIRM_REQUIRED');
      if(row.source.vision){
        if(row.source.row===2?kind!=='project':!['phase','task'].includes(kind))issue('HIERARCHY_TYPE_REQUIRED');
        if(row.source.visionParent&&!visionPhases.has(row.source.visionParent))issue('HIERARCHY_PARENT_REQUIRED');
        if(kind==='phase')visionPhases.add(row.source.identity);
      }
      v.hierarchyType=kind;
      if(['project','subproject'].includes(kind)){
        row.target='projects';v.name=v.name||v.task;const matches=resolveProject(state,row,options);let id=matches[0]?.id||'IMP-'+row.key;
        if(matches.length>1)issue('PROJECT_AMBIGUOUS');
        if(!v.name&&!v.nr)issue('PROJECT_REQUIRED');
        if(kind==='subproject'){
          const parents=v.parentProject?known.get(businessKey(v.parentProject))||[]:rootId?[{id:rootId}]:[];
          if(parents.length!==1||parents[0].id===id)issue('HIERARCHY_PARENT_REQUIRED');
          else{v.parentProjectId=parents[0].id;row.source.hierarchy.parentProjectId=parents[0].id;}
        }else{rootId=id;v.parentProjectId='';}
        currentId=id;phase='';remember({id,nr:v.nr});
      }else{
        row.target='tasks';v.task=v.task||v.name;
        const explicit=v.projectId||v.nr,projects=explicit?known.get(businessKey(explicit))||[]:currentId?[{id:currentId}]:[];
        if(projects.length!==1)issue('PROJECT_MATCH_REQUIRED');else{v.projectId=projects[0].id;if(explicit&&currentId!==v.projectId){currentId=v.projectId;phase='';}}
        if(kind==='phase'){phase=v.task;v.phase='';}else if(!row.source.vision&&phase&&!v.phase&&!['mspdi','primavera','asta','ganttproject','cws-office'].includes(row.source?.type))v.phase=phase;
        row.source.hierarchy.parentProjectId=v.projectId||'';
      }
    }
    return output;
  }
  // A project total is derived from its department rows. Never add a second
  // total or replace an existing allocation across multiple departments.
  function projectAllocation(draft,id,row,selected){
    const split=row.projectSplit;
    if(!split)return null;
    const hours=row.values.hours;
    if(!['hours','name','department'].every(selected)||!Number.isFinite(hours)||hours<0)throw Error('PROJECT_DEPARTMENT_REVIEW');
    const ids=(draft.departments?.order||[]).filter(key=>{
      const department=draft.departments.byId?.[key];
      return department&&department.active!==false&&text(department.name||key).toLowerCase()===split.department.toLowerCase();
    });
    const all=draft.projects.deptHours||[],prior=all.filter(r=>(r.projectId||r.project)===id);
    if(ids.length!==1||prior.length>1)throw Error('PROJECT_DEPARTMENT_REVIEW');
    const dept=ids[0],previous=prior[0];
    if(previous&&![dept,split.department].includes(previous.deptId||previous.department||previous.dept))throw Error('PROJECT_DEPARTMENT_REVIEW');
    const entry=previous?{...previous,hours}:{projectId:id,deptId:dept,dept,hours};
    return {dept,hours,changed:!previous||stable(previous)!==stable(entry),rows:previous?all.map(r=>r===previous?entry:r):[...all,entry]};
  }
  // Match a source identifier within this company's roster only. A shared
  // name never silently selects the first team or resource.
  const linkLabel=value=>text(value).normalize('NFC').replace(/\s+/g,' ').toLowerCase();
  const linkList=value=>[...new Set(text(value).split(/[;|]/).map(text).filter(Boolean))];
  function matchingTeamSnapshots(state,input){
    const teams=state.settings?.datasets?.teams?.byId||{},matches=new Map();
    if(nonempty(input)&&!linkList(input).length)throw Error('TEAM_MATCH_REQUIRED');
    for(const entry of linkList(input)){
      const ids=Object.keys(teams).filter(id=>id===entry||linkLabel(teams[id]?.name)===linkLabel(entry));
      if(ids.length!==1)throw Error(ids.length?'TEAM_AMBIGUOUS':'TEAM_MATCH_REQUIRED');
      const id=ids[0];
      try{matches.set(id,root.CWSPlanboardTeams.capture(state,id));}
      catch{throw Error('TEAM_INACTIVE');}
    }
    const result=[...matches.values()];
    if(result.length&&root.CWSPlanboardTeams.shape({teamSnapshots:result}))throw Error('TEAM_INACTIVE');
    return result;
  }
  function taskResources(state,task,values,incoming,item){
    const fields=['person','machine','equipment'];
    if(!incoming('team')&&!fields.some(incoming))return;
    const source=root.CWS_DayPlanningModel?.resources(state)||[
      ...Object.values(state.resources?.byId||{}),
      ...(state.settings?.tables?.employees||[]).map(row=>({...row,type:'employee'}))
    ];
    const catalog=new Map(source.filter(row=>row.id).map(row=>[row.id,row]));
    const identify=(value,field)=>{
      const matches=[...catalog.values()].filter(r=>(r.id===value||linkLabel(r.name)===linkLabel(value)||linkLabel(r.email)===linkLabel(value))&&
        (field==='machine'?r.type==='machine':field!=='equipment'||r.type!=='employee'));
      if(matches.length>1)throw Error('PERSON_AMBIGUOUS');
      const r=matches[0];
      if(!r||r.active===false||r.deleted||r.archived||r.deletedAt)throw Error('PERSON_MATCH_REQUIRED');
      return r.id;
    };
    // Keep independently linked people and equipment when changing a team.
    // Store their column of origin, including when a person is also in a team.
    const columns=clone(task.importResourceColumns||{});
    if(!task.importResourceColumns){
      columns.person=[...new Set([...(task.resourceIds||[]),...(task.employeeIds||[]),
        ...(task.resourceBookings||[]).map(b=>b.resourceId),task.resourceId].filter(Boolean))];
    }
    for(const field of fields){
      if(incoming(field)){
        const labels=linkList(values[field]);
        if(nonempty(values[field])&&!labels.length)throw Error('PERSON_MATCH_REQUIRED');
        columns[field]=[...new Set(labels.map(value=>identify(value,field)))];
      }else if(columns[field]?.length)columns[field]=columns[field].map(id=>catalog.has(id)?id:identify(id,field));
    }
    if(incoming('team')){
      task.teamSnapshots=matchingTeamSnapshots(state,values.team);
      task.teamIds=task.teamSnapshots.map(team=>team.teamId);
      item.teamCheck={input:values.team,snapshots:clone(task.teamSnapshots)};
    }
    const employees=new Set(),bookings=new Map(),saved=new Map((task.resourceBookings||[]).map(b=>[b.resourceId,b]));
    for(const id of fields.flatMap(field=>columns[field]||[])){
      if(catalog.get(id)?.type==='employee')employees.add(id);
      else bookings.set(id,saved.get(id)||{resourceId:id,quantity:1});
    }
    for(const team of task.teamSnapshots||[]){
      if(!task.teamIds?.includes(team.teamId))continue;
      for(const id of team.employeeIds)employees.add(id);
      for(const b of team.resourceBookings){
        const previous=bookings.get(b.resourceId);
        if(previous&&previous.quantity!==b.quantity)throw Error('TEAM_QUANTITY_CONFLICT');
        bookings.set(b.resourceId,clone(b));
      }
    }
    task.importResourceColumns=columns;
    task.employeeIds=[...employees];
    task.resourceBookings=[...bookings.values()];
    task.resourceIds=[...employees,...bookings.keys()];
    task.resourceId=task.resourceIds[0]||'';
    item.allocation={
      teams:(task.teamSnapshots||[]).map(s=>s.name),
      members:task.employeeIds.map(id=>catalog.get(id)?.name||id),
      equipment:task.resourceBookings.map(b=>(catalog.get(b.resourceId)?.name||b.resourceId)+' × '+b.quantity)
    };
  }

  function buildPlan(state,rows,options={}){
    if(options.target==='hierarchy')rows=hierarchyRows(state,rows,options);
    const vanished=missingSourceRows(state,rows,options);
    if(options.joinMatchingTasks)rows=joinTaskRecords(rows.map(row=>({...row,target:row.target||options.target||'projects'})));
    const resolvedCalendar=options.calendar||{...(state.settings?.calendar||{}),workweek:root.CWS?.calendar?.workweek?.(state)||state.settings?.calendar?.workweek};
    if(root.CWSSmartImportDerived)rows=root.CWSSmartImportDerived.deriveRecords(rows,{state,calendar:resolvedCalendar,derivedConfirmed:!!options.derivedConfirmed});
    const target=options.target||'projects',draft=clone(state),touched=new Map(),items=[],errors=[];
    const touch=path=>{const key=stable(path);if(!touched.has(key))touched.set(key,{path,before:clone(get(state,path))});};
    const change=(path,value)=>{touch(path);set(draft,path,value);};
    const selected=field=>!options.updateFields||options.updateFields.includes(field), clearing=field=>options.clearFields?.includes(field);
    const update=(old,v,allowed,rename={})=>{
      const next=clone(old);for(const field of allowed){if(!Object.hasOwn(v,field))continue;const key=rename[field]||field;
        if(field==='customFields'&&v[field]&&typeof v[field]==='object'){for(const [id,value]of Object.entries(v[field]))if((selected(field)||selected('custom:'+id))&&(nonempty(value)||clearing(field)||clearing('custom:'+id))){next[key]||={};next[key][id]=clone(value);}continue;}
        if(selected(field)&&(nonempty(v[field])||typeof v[field]==='number'||clearing(field)))next[key]=clone(v[field]);
      }return next;
    };
    const contextFields=['projectId','nr','name','hierarchyType','hierarchyCode','hierarchyIndent','parentProject','parentProjectId'];
    const targetFields={projects:[...contextFields,'client','start','end','actualEnd','deadline','deliveryDate','hours','notes','customFields','status'],tasks:[...contextFields,'taskId','task','phase','department','hours','notes','customFields','actualStart','actualEnd','deadline','deliveryDate','progress','actualHours','remainingHours','plannedHours','machineHours','quantity','duration','milestone','person','team','machine','equipment','status','start','end','predecessor','peopleCount','hoursPerPersonDay','effortFormula','deriveFrom'],resources:['name','person','email','kind','department','notes','customFields','hours',...weekdayHours.map(([id])=>id)],calendar:['person','email','start','end','isWorking','nonWorking','duration']};
    const done=value=>/^(gereed|klaar|done|completed|fertig|ja|yes)$/.test(norm(value));
    const projectStatus=value=>done(value)?'Gereed':/^(ingepland|planned|geplant|in uitvoering|in progress|in bearbeitung)$/.test(norm(value))?'Ingepland':/^(in te plannen|te plannen|not planned|not started|niet gestart|nicht geplant|nee|no)$/.test(norm(value))?'In te plannen':null;

    const priority={projects:0,resources:1,tasks:2,calendar:3};
    for(const row of rows.filter(r=>r.selected!==false).slice().sort((a,b)=>(priority[a.target||target]??9)-(priority[b.target||target]??9))){
      const target=row.target||options.target||'projects';
      const item={key:row.key,joinedKeys:row.joinedKeys,source:row.source,target,action:'skip',diff:[],issues:clone(row.issues||[])};items.push(item);
      if(item.issues.length){errors.push(...item.issues.map(issue=>({...issue,source:row.source})));continue;}
      const v=row.values,matches=resolveProject(draft,row,options);
      const unsupported=Object.keys(v).filter(field=>selected(field)&&(nonempty(v[field])||clearing(field))&&!targetFields[target]?.includes(field));
      if(unsupported.length){for(const field of unsupported){const issue={code:'FIELD_TARGET_UNSUPPORTED',field,source:row.source};item.issues.push(issue);errors.push(issue);}continue;}
      const incoming=field=>Object.hasOwn(v,field)&&selected(field)&&(nonempty(v[field])||typeof v[field]==='number'||clearing(field));
      try{
        if(['projects','tasks'].includes(target)&&incoming('status')&&!nonempty(v.status))throw Error('STATUS_UNKNOWN');
        if(target==='projects'){
          if(matches.length>1)throw Error('PROJECT_AMBIGUOUS');
          const old=matches[0],id=old?.id||'IMP-'+row.key;
          if(old)item.existing=true;
          if(options.mode==='add'&&old)continue;
          if(options.mode==='update'&&!old)continue;
          if(!old&&draft.projects?.byId?.[id])throw Error('PROJECT_AMBIGUOUS');
          if(!old&&!v.name&&!v.nr)throw Error('PROJECT_REQUIRED');
          const values={...v},allocation=projectAllocation(draft,id,row,selected);
          if(row.keepExistingDate&&nonempty(old?.[row.keepExistingDate]))delete values[row.keepExistingDate];
          if(allocation)values.name=row.projectSplit.name;
          const next=update(old||{id,nr:v.nr||'',name:v.name||v.nr,status:'In te plannen'},values,['nr','name','client','start','end','actualEnd','deadline','deliveryDate','hours','notes','customFields'],{hours:'needHours'});
          if(row.keepExistingDate&&next.start&&next.end&&next.start>next.end)throw Error('END_BEFORE_START');
          if(allocation)next.deptHours={...next.deptHours,[allocation.dept]:allocation.hours};
          if(v.hierarchyType==='subproject'&&(!old||selected('hierarchyType')||selected('parentProject'))){if(!draft.projects?.byId?.[v.parentProjectId]||v.parentProjectId===id)throw Error('HIERARCHY_PARENT_REQUIRED');next.parentProjectId=v.parentProjectId;next.projectKind='subproject';}
          // A single-project exchange file carries no evidence of a change to the parent.
          const standalone=row.source.vision||['mspdi','primavera','asta','ganttproject','cws-office','mpp'].includes(row.source?.type);
          if(v.hierarchyType==='project'&&(!old||!standalone&&selected('hierarchyType'))){next.parentProjectId='';next.projectKind='project';}
          if(incoming('status')&&nonempty(v.status)){
            const status=projectStatus(v.status);if(!status)throw Error('STATUS_UNKNOWN');
            if(done(old?.status)&&status!=='Gereed'&&!options.reopenCompleted)throw Error('COMPLETED_STATUS_REVIEW');next.status=status;
          }
          const allocationChanged=allocation?.changed;
          if(!old||stable(old)!==stable(next)||allocationChanged){
            if(allocationChanged)change(['projects','deptHours'],allocation.rows);
            next.importSource={...row.source,key:row.key};compareItem(item,old,next);change(['projects','byId',id],next);
            if(!old)change(['projects','order'],[...(draft.projects?.order||[]),id]);
            item.action=old?'update':'add';item.id=id;item.diff=Object.keys(next).filter(k=>k!=='importSource'&&stable(old?.[k])!==stable(next[k])).map(field=>({field,before:old?.[field]??null,after:next[field]}));
          }
        }else if(target==='tasks'){
          if(matches.length!==1)throw Error(matches.length?'PROJECT_AMBIGUOUS':'PROJECT_MATCH_REQUIRED');
          const pid=matches[0].id,model=clone(draft.ganttV2?.byProject?.[pid]||{rows:[],sched:{},revisions:[]});
          const vision=row.source.vision===true;
          const sameImageRow=r=>r.importSource?.vision===true&&r.importSource?.identity===row.source.identity&&r.importSource?.projectKey===row.source.projectKey;
          const storeRow=(next,old)=>{
            if(old){model.rows[model.rows.indexOf(old)]=next;return;}
            if(!vision||!next.parentId){model.rows.push(next);return;}
            // Gantt calculates phase totals over consecutive descendants.
            // A new child on a revision belongs before the next sibling phase.
            let i=model.rows.findIndex(t=>t.id===next.parentId)+1;
            while(i<model.rows.length&&model.rows[i].level>=next.level)i++;
            model.rows.splice(i,0,next);
          };
          const placeImageRow=(next,old)=>{
            if((incoming('actualStart')||incoming('actualEnd'))&&next.actualStart&&next.actualEnd&&next.actualStart>next.actualEnd)throw Error('END_BEFORE_START');
            if(!vision||old&&!selected('hierarchyCode'))return;
            const key=row.source.visionParent;
            if(!key){delete next.parent;delete next.parentId;next.level=0;return;}
            const parents=model.rows.filter(t=>t.type==='summary'&&t.importSource?.vision&&t.importSource.identity===key&&t.importSource.projectKey===row.source.projectKey);
            if(parents.length!==1||parents[0].id===next.id)throw Error('HIERARCHY_PARENT_REQUIRED');
            next.parent=next.parentId=parents[0].id;next.level=(parents[0].level||0)+1;
          };
          if(v.hierarchyType==='phase'){
            if(!v.task)throw Error('TASK_REQUIRED');
            if(nonempty(v.hours)||v.start||v.end)throw Error('HIERARCHY_PHASE_VALUES');
            const candidates=model.rows.filter(r=>vision?sameImageRow(r)&&r.type==='summary':r.importSource?.key===row.key||['summary','phase'].includes(r.type)&&businessKey(r.name)===businessKey(v.task));if(candidates.length>1)throw Error('PHASE_AMBIGUOUS');const old=candidates[0],id=old?.id||'IMPF-'+row.key;
            if(old)item.existing=true;
            if(options.mode==='add'&&old||options.mode==='update'&&!old)continue;
            const next=update(old||{id,type:'summary',level:0,name:v.task,department:'(Geen)'},v,['task','department','notes','customFields',...(vision?['actualStart','actualEnd','progress']:[])],{task:'name'});
            placeImageRow(next,old);
            if(stable(old)!==stable(next)){next.importSource={...row.source,key:row.key};storeRow(next,old);change(['ganttV2','byProject',pid],model);item.action=old?'update':'add';item.id=id;item.projectId=pid;item.diff=[{field:'phase',before:old||null,after:next}];}continue;
          }
          const candidates=model.rows.filter(t=>vision?sameImageRow(t)&&t.type==='task':v.taskId?(String(t.id)===v.taskId||t.importSource?.taskId===v.taskId||!t.importSource?.taskId&&t.importSource?.key===row.key):t.importSource?.key===row.key||businessKey(t.name)===businessKey(v.task));
          if(candidates.length>1)throw Error('TASK_AMBIGUOUS');const old=candidates[0],id=old?.id||'IMPT-'+row.key;
          if(old)item.existing=true;
            if(options.mode==='add'&&old||options.mode==='update'&&!old)continue;
          if(!old&&model.rows.some(r=>r.id===id))throw Error('TASK_AMBIGUOUS');
          const next=update(old||{id,type:'task',level:0,name:v.task,department:'(Geen)',hoursMode:'manual',manualHours:null,hours:null,status:'Niet gestart'},v,['task','department','hours','notes','customFields','actualStart','actualEnd','deadline','deliveryDate','progress','actualHours','remainingHours','plannedHours','machineHours','quantity','duration','milestone'],{task:'name',hours:'manualHours'});
          if(!next.department)next.department='(Geen)';
          taskResources(draft,next,v,incoming,item);
          if(nonempty(v.status)&&(!options.updateFields||options.updateFields.includes('status'))){const status=norm(v.status);if(/^(gereed|klaar|done|completed|fertig|ja|yes)$/.test(status))next.status='Gereed';else if(/^(in uitvoering|in progress|started|bezig|in bearbeitung)$/.test(status))next.status='In uitvoering';else if(/^(niet gestart|not started|gepland|planned|geplant|nee|no)$/.test(status))next.status='Niet gestart';else throw Error('STATUS_UNKNOWN');}
          if(typeof v.progress==='number'&&(!options.updateFields||options.updateFields.includes('progress'))){if(nonempty(v.status)&&((v.progress<100&&next.status==='Gereed')||(v.progress===100&&next.status!=='Gereed')))throw Error('PROGRESS_STATUS_CONFLICT');if(!nonempty(v.status))next.status=v.progress>=100?'Gereed':v.progress>0?'In uitvoering':'Niet gestart';}
          if(incoming('hours')){next.hours=v.hours===null||v.hours===''?null:Number(v.hours);next.manualHours=next.hours;next.hoursMode='manual';next.hoursSource='manual';}
          if(done(old?.status)&&next.status!=='Gereed'&&!options.reopenCompleted)throw Error('COMPLETED_STATUS_REVIEW');
          const sc=clone(model.sched[id]||{}),scheduleChanged=!old||['start','end','milestone','duration'].some(incoming);
          for(const field of ['start','end'])if(incoming(field)){if(v[field])sc[field]=v[field];else delete sc[field];}
          if(next.milestone&&(incoming('milestone')||incoming('hours'))&&(Number(next.hours)>0||Number(next.manualHours)>0))throw Error('MILESTONE_HOURS_CONFLICT');
          if(scheduleChanged&&next.milestone){if(validDate(sc.start)&&!sc.end)sc.end=sc.start;if(validDate(sc.end)&&!sc.start)sc.start=sc.end;if(sc.start!==sc.end)throw Error('MILESTONE_DATES_CONFLICT');next.duration=0;}
          const dated=validDate(sc.start)&&validDate(sc.end);
          if(dated&&sc.end<sc.start)throw Error('END_BEFORE_START');
          // Missing dates are deliberate work stock. Retain any known endpoint,
          // but never manufacture today, a duration or a capacity allocation.
          if(scheduleChanged)next.unscheduled=!dated;
          const weekdays=d=>{const day=(new Date(d+'T00:00:00Z').getUTCDay()+6)%7+1,cal=draft.settings?.calendar||{};return typeof cal.overrides?.[d]==='boolean'?!cal.overrides[d]:(cal.workweek?.[day]??(day<=5));};
          if(dated&&Date.parse(sc.end)-Date.parse(sc.start)>3660*86400000)throw Error('SOURCE_LIMIT');
          let workdays=0;if(scheduleChanged&&dated)for(let n=Date.parse(sc.start+'T00:00:00Z'),end=Date.parse(sc.end+'T00:00:00Z');n<=end;n+=86400000)if(weekdays(iso(n)))workdays++;
          if(scheduleChanged){if(dated){sc.workdays=next.milestone?0:workdays;sc.explicitRange=true;}else{delete sc.workdays;delete sc.explicitRange;}if(dated&&!workdays&&!next.milestone)throw Error('NO_WORKDAYS');}
          if(vision&&scheduleChanged&&selected('duration')&&dated)next.duration=sc.workdays;
          placeImageRow(next,old);
          if(!vision&&incoming('phase')){
            if(nonempty(v.phase)){
              const phases=model.rows.filter(t=>['summary','phase'].includes(t.type)&&norm(t.name)===norm(v.phase));if(phases.length>1)throw Error('PHASE_AMBIGUOUS');
              const phase=phases[0]||{id:'IMPF-'+hash(pid+'|'+norm(v.phase)),name:v.phase,type:'summary',level:0,department:next.department};if(!phases.length)model.rows.push(phase);next.parent=phase.id;next.parentId=phase.id;next.level=1;
            }else{delete next.parent;delete next.parentId;next.level=0;}
          }
          if(!old||stable(old)!==stable(next)||stable(model.sched[id])!==stable(sc)||incoming('predecessor')){
            next.importSource={...row.source,key:row.key,taskId:v.taskId||old?.importSource?.taskId||''};
            storeRow(next,old);
            if(sc.start||sc.end)model.sched[id]=sc;else delete model.sched[id];change(['ganttV2','byProject',pid],model);
            item.action=old?'update':'add';item.id=id;item.projectId=pid;item.predecessor=incoming('predecessor')?v.predecessor||'':null;
            item.diff=[{field:'task',before:old||null,after:next},{field:'schedule',before:get(state,['ganttV2','byProject',pid,'sched',id])||null,after:model.sched[id]||null}];
          }
        }else if(target==='calendar'){
          if(!options.calendarConfirmed)throw Error('CALENDAR_CONFIRM_REQUIRED');
          const start=v.start,end=v.end||v.start;if(!validDate(start)||!validDate(end)||end<start)throw Error('CALENDAR_DATES_REQUIRED');
          if(Date.parse(end)-Date.parse(start)>366*86400000)throw Error('SOURCE_LIMIT');
          let nonWorking;
          const yes=value=>/^(ja|yes|true|1|waar|oui)$/.test(norm(value)),no=value=>/^(nee|no|false|0|onwaar|nein)$/.test(norm(value));
          if(nonempty(v.nonWorking)){if(yes(v.nonWorking))nonWorking=true;else if(no(v.nonWorking))nonWorking=false;}
          if(nonempty(v.isWorking)){const value=yes(v.isWorking)?false:no(v.isWorking)?true:undefined;if(value===undefined||nonWorking!==undefined&&value!==nonWorking)throw Error('CALENDAR_MEANING_REQUIRED');nonWorking=value;}
          if(nonWorking===undefined)throw Error('CALENDAR_MEANING_REQUIRED');
          const personal=options.calendarScope==='personal';let employee;
          if(personal){const people=draft.settings?.tables?.employees||[],matches=people.filter(person=>v.email?norm(person.email)===norm(v.email):norm(person.name)===norm(v.person));if(matches.length!==1)throw Error(matches.length?'PERSON_AMBIGUOUS':'PERSON_MATCH_REQUIRED');employee=matches[0];}
          else if(v.person||v.email)throw Error('CALENDAR_SCOPE_CONFLICT');
          const before=clone(personal?employee.overrides||{}:draft.settings?.calendar?.overrides||{}),overrides=clone(before);
          for(let day=Date.parse(start+'T00:00:00Z');day<=Date.parse(end+'T00:00:00Z');day+=86400000)overrides[iso(day)]=nonWorking;
          if(stable(before)!==stable(overrides)){
            if(personal){const people=draft.settings.tables.employees;change(['settings','tables','employees'],people.map(person=>person.id===employee.id?{...person,overrides}:person));}
            else if(draft.settings?.calendar)change(['settings','calendar','overrides'],overrides);else change(['settings','calendar'],{overrides});
            item.action=Object.keys(before).some(day=>day>=start&&day<=end)?'update':'add';item.id=employee?.id||'company-calendar';item.diff=[{field:'calendar',before:{scope:employee?.name||'company',overrides:before},after:{scope:employee?.name||'company',overrides}}];
          }
        }else if(target==='resources'){
          const kindMap={employee:'employee',medewerker:'employee',werknemer:'employee',mitarbeiter:'employee',machine:'machine',maschine:'machine',middel:'tool',equipment:'tool',tool:'tool',gereedschap:'tool',vehicle:'vehicle',voertuig:'vehicle',bus:'vehicle',workspace:'workspace',werkplek:'workspace'};
          if(nonempty(v.hours))throw Error('RESOURCE_HOURS_MEANING_REQUIRED');
          const rawKind=norm(v.kind),kind=rawKind?kindMap[rawKind]:(options.resourceType||'employee');
          if(kind!=='employee'&&weekdayHours.some(([id])=>nonempty(v[id])))throw Error('RESOURCE_DAY_HOURS_INVALID');
          if(!['employee','machine','tool','vehicle','workspace'].includes(kind))throw Error('RESOURCE_TYPE_UNKNOWN');
          const people=kind==='employee'?(draft.settings?.tables?.employees||[]):Object.values(draft.resources?.byId||{}).filter(r=>r.type===kind);
          const email=norm(v.email),name=norm(v.person);
          const matches=people.filter(p=>email?norm(p.email)===email:norm(p.name)===name);
          if(matches.length>1)throw Error('PERSON_AMBIGUOUS');const old=matches[0];
          if(!old&&!options.createResources)throw Error('RESOURCE_CREATE_CONFIRM');
          if(options.mode==='add'&&old||options.mode==='update'&&!old)continue;
          const initial=kind==='employee'?{id:'IMPE-'+row.key,name:v.person,dept:'',active:true,ma:0,di:0,wo:0,do:0,vr:0,za:0,zo:0}:{id:'IMPR-'+row.key,name:v.person,type:kind,dept:'',active:true,planningMode:'unique',quantity:1,unit:'stuks'};
          const next=update(old||initial,v,['person','email','department','notes','customFields',...weekdayHours.map(([id])=>id)],{person:'name',department:'dept',...Object.fromEntries(weekdayHours.map(([id,,,day])=>[id,day]))});
          if(v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))throw Error('EMAIL_INVALID');
          if(!old||stable(old)!==stable(next)){
            next.importSource={...row.source,key:row.key};
            if(kind==='employee'){
              change(['settings','tables','employees'],old?people.map(p=>p.id===old.id?next:p):[...people,next]);
              if(draft.resources?.byId?.[next.id])change(['resources','byId',next.id],{...draft.resources.byId[next.id],...next});
            }else{
              change(['resources','byId',next.id],next);
              if(!old)change(['resources','order'],[...(draft.resources?.order||[]),next.id]);
            }
            item.action=old?'update':'add';item.id=next.id;item.diff=[{field:'person',before:old||null,after:next}];
          }
        }else throw Error('TARGET_INVALID');
      }catch(error){item.issues.push({code:error.message});errors.push({code:error.message,source:row.source});}
    }
    // Resolve links only after every task has a stable ID. A missing or ambiguous
    // reference, self-link or cycle blocks the entire proposal.
    if(['tasks','mixed','hierarchy'].includes(target))for(const pid of new Set(items.map(item=>item.projectId).filter(Boolean))){
      const model=clone(draft.ganttV2.byProject[pid]);
      for(const item of items.filter(i=>i.projectId===pid&&i.predecessor!==null&&i.predecessor!==undefined)){
        const task=model.rows.find(t=>t.id===item.id),refs=[];
        for(const raw of String(item.predecessor||'').split(/[;,]+/).map(text).filter(Boolean)){
          const identify=key=>{
            const ids=model.rows.filter(t=>String(t.id)===key||t.importSource?.taskId===key);
            return ids.length?ids:model.rows.filter(t=>businessKey(t.name)===businessKey(key));
          };
          const exact=identify(raw),relation=exact.length?null:/^(.*?)(FS|SS|FF|SF)([+-]\d+)?$/i.exec(raw),key=relation?relation[1]:raw;
          const matches=exact.length?exact:identify(key);
          if(matches.length!==1||matches[0].id===task.id){errors.push({code:'PREDECESSOR_INVALID',source:item.source});continue;}
          refs.push(matches[0].id+(relation?.[2]?.toUpperCase()||'FS')+(relation?.[3]||''));
        }
        task.predecessor=refs.join(';');
      }
      const engine=root.CWS_GanttR02;
      if(engine?.parse){const visited=new Set(),pending=new Set();const visit=id=>{if(pending.has(id))throw Error('DEPENDENCY_CYCLE');if(visited.has(id))return;pending.add(id);for(const ref of engine.parse(model.rows.find(t=>t.id===id)?.predecessor||''))visit(ref.id);pending.delete(id);visited.add(id);};try{model.rows.forEach(t=>visit(t.id));}catch(e){errors.push({code:e.message});}}
      change(['ganttV2','byProject',pid],model);
    }
    if(['tasks','mixed','hierarchy'].includes(target))for(const item of items.filter(i=>i.projectId&&i.id)){
      const a=state.ganttV2?.byProject?.[item.projectId],b=draft.ganttV2?.byProject?.[item.projectId];
      const old=a?.rows?.find(r=>r.id===item.id),next=b?.rows?.find(r=>r.id===item.id);
      if(!next)continue;
      if(old&&stable({...old,importSource:null})===stable({...next,importSource:null})&&stable(a?.sched?.[item.id])===stable(b?.sched?.[item.id])){
        if(old.importSource)next.importSource=clone(old.importSource);else delete next.importSource;
        item.action='skip';item.diff=[];
      }else{
        compareItem(item,old,next,a?.sched?.[item.id],b?.sched?.[item.id]);
        const diff=item.diff.find(diff=>['task','phase'].includes(diff.field));if(diff)diff.after=clone(next);
      }
    }
    if(target==='hierarchy')for(const project of Object.values(draft.projects?.byId||{})){const seen=new Set([project.id]);let parent=project.parentProjectId;while(parent){if(seen.has(parent)){errors.push({code:'HIERARCHY_CYCLE'});break;}seen.add(parent);parent=draft.projects?.byId?.[parent]?.parentProjectId;}}
    const operations=[...touched.values()].map(item=>({...item,after:clone(get(draft,item.path))})).filter(item=>stable(item.before)!==stable(item.after));
    // The calendar is read when deriving dates, daily effort and workdays,
    // although importing tasks does not write it. A changed calendar makes
    // that preview stale just as a changed task does.
    const calendarUsed=rows.some(row=>row.selected!==false&&(
      row.source?.derived?.basis?.calendar&&Object.keys(row.source.derived.proposal||{}).some(selected)||
      (row.target||target)==='tasks'&&['start','end','duration','milestone'].some(field=>selected(field)&&nonempty(row.values?.[field]))||
      options.hoursMeaning==='day'&&selected('hours')&&typeof row.values?.hours==='number'));
    const checks=calendarUsed?[{path:['settings','calendar'],before:clone(state.settings?.calendar)}]:[];
    const counts={add:0,update:0,skip:0};items.forEach(item=>counts[item.action]++);
    return {version:1,target,items,operations,checks,errors,counts,vanished,ok:errors.length===0};
  }
  function apply(state,plan,{undo=false}={}){
    if(!plan?.ok||plan.version!==1)throw Error('PLAN_INVALID');
    if(!undo)for(const check of plan.checks||[])if(stable(get(state,check.path))!==stable(check.before))throw Error('IMPORT_CONFLICT');
    for(const op of plan.operations)if(stable(get(state,op.path))!==stable(undo?op.after:op.before))throw Error('IMPORT_CONFLICT');
    const draft=clone(state);for(const op of plan.operations)set(draft,op.path,undo?op.before:op.after);
    if(!undo)for(const item of plan.items||[]){
      if(!item.teamCheck)continue;
      let current;
      try{current=matchingTeamSnapshots(draft,item.teamCheck.input);}catch{throw Error('IMPORT_CONFLICT');}
      if(stable(current)!==stable(item.teamCheck.snapshots))throw Error('IMPORT_CONFLICT');
    }
    return draft;
  }
  root.CWSSmartImportModel=Object.freeze({fields,norm,hash,stable,hours,date,validDate,weekStart,paste,recognize,departmentSplit,records,gridProposal,gridRecords,hierarchyProposal,buildPlan,apply});
})(typeof window==='undefined'?globalThis:window);
