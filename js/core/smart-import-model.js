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
    ['projectId','Project-ID',['project id','project uuid','cws id']],
    ['nr','Projectnummer',['projectnummer','project nummer','project nr','projectnr','project number','project no','projektnummer','projekt nr','job number','nr']],
    ['name','Projectnaam',['project','projectnaam','projectomschrijving','projectomschr','project description','project name','projektname','projektbeschreibung','omschrijving','naam','name','description']],
    ['taskId','Taak-ID',['taak id','task id','activity id','vorgangsnummer']],
    ['task','Taak',['taak','activiteit','werkzaamheid','task','activity','aufgabe','vorgang','taaknaam']],
    ['phase','Fase',['fase','phase','groep','group','etappe']],
    ['client','Opdrachtgever',['opdrachtgever','klant','customer','client','kunde','auftraggeber']],
    ['department','Afdeling',['afdeling','dept','department','abteilung']],
    ['start','Geplande start',['start','startdatum','geplande start','planned start','start date','beginn','anfang','von']],
    ['end','Gepland einde',['einde','einddatum','gepland einde','planned finish','end date','finish','ende','bis']],
    ['actualEnd','Werkelijk gereed',['gereed op','actual finish','actual end','completed on','fertig am']],
    ['deadline','Deadline',['deadline','uiterste datum','due date','frist']],
    ['deliveryDate','Gewenste leverdatum',['leverdatum','gewenste leverdatum','delivery date','desired delivery','liefertermin']],
    ['hours','Benodigde uren',['uren','uur','uren totaal','benodigde uren','begroot','hours','estimated hours','total hours','stunden','aufwand','80u']],
    ['duration','Duur in dagen',['duur','duur in dagen','duur dagen','duur werkdagen','duur in werkdagen','dagen','aantal dagen','duration','duration days','workdays','dauer','dauer tage']],
    ['personCount','Aantal personen',['aantal personen','aantal medewerkers','personen','number of people','crew size','people count','personenanzahl','mitarbeiteranzahl']],
    ['hoursPerDay','Uren per persoon per werkdag',['uren per persoon per werkdag','uren per persoon per dag','uren per medewerker per dag','uren p p per dag','hours per person per day','hours per person per working day','stunden pro person pro tag']],
    ['status','Status',['status','voortgang','progress','fortschritt']],
    ['predecessor','Voorgangers',['voorganger','voorgangers','predecessor','predecessors','afhankelijkheid','dependencies','vorganger','vorganger id']],
    ['person','Medewerker / middel',['medewerker','werknemer','employee','resource','medewerkersnaam','mittel','mitarbeiter','personeel']],
    ['email','E-mail',['email','e mail','email address','e mailadres']],
    ['kind','Soort resource',['soort','type resource','resource type','art']],
    ['notes','Notitie',['notitie','notities','opmerking','opmerkingen','note','notes','remark','remarks','bemerkung']],
    ['order','Volgorde',['volgorde','sequence','sort order','reihenfolge']]
  ];
  const fields=Object.freeze(definitions.map(([id,label,aliases])=>({id,label,aliases})));
  const ids=new Set(fields.map(f=>f.id));
  const supported=Object.freeze({
    projects:new Set(['projectId','nr','name','client','start','end','actualEnd','deadline','deliveryDate','hours','status','notes','customFields']),
    tasks:new Set(['projectId','nr','name','taskId','task','phase','department','start','end','actualEnd','deadline','deliveryDate','hours','duration','personCount','hoursPerDay','milestone','status','predecessor','notes','customFields']),
    resources:new Set(['person','name','email','kind','department','notes','customFields'])
  });
  const statusAliases={
    done:new Set(['gereed','klaar','done','completed','complete','finished','fertig','abgeschlossen','ja','yes']),
    planned:new Set(['ingepland','planned','scheduled','geplant','eingeplant','in uitvoering','in progress','bezig','lopende','lopend','in bearbeitung']),
    open:new Set(['in te plannen','nog in te plannen','to schedule','unscheduled','not planned','open','offen','noch einzuplanen','niet gestart','not started','nicht begonnen','nee','no'])
  };
  function statusValue(value,target){
    const key=norm(value);if(statusAliases.done.has(key))return 'Gereed';
    if(statusAliases.planned.has(key))return target==='tasks'?'In uitvoering':'Ingepland';
    if(statusAliases.open.has(key))return target==='tasks'?'Niet gestart':'In te plannen';
    if(target==='tasks')return ({aandacht:'Aandacht',attention:'Aandacht',achtung:'Aandacht',geblokkeerd:'Geblokkeerd',blocked:'Geblokkeerd',blockiert:'Geblokkeerd','n v t':'N.v.t.','not applicable':'N.v.t.','nicht zutreffend':'N.v.t.'})[key]||null;
    return null;
  }

  function hours(value){
    if(!nonempty(value))return {value:null};
    const raw=text(value).replace(/\s*(?:uur|uren|hours?|hrs?|stunden|std\.?|u|h)\s*$/i,'').replace(/\s/g,'');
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
  function date(value,{year=null,yearConfirmed=false,dateSystem='1900'}={}){
    if(!nonempty(value))return {value:null};
    if(typeof value==='number'){
      const start=dateSystem==='1904'?Date.UTC(1904,0,1):Date.UTC(1899,11,30),minimum=dateSystem==='1904'?0:61,maximum=dateSystem==='1904'?2957003:2958465;
      if(!Number.isFinite(value)||value<minimum||value>maximum)return {value:null,error:'DATE_INVALID'};
      return {value:iso(start+Math.floor(value)*86400000)};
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
  function workingDate(day,calendar={}){
    const weekday=(new Date(day+'T00:00:00Z').getUTCDay()+6)%7+1,override=calendar.overrides?.[day];
    return typeof override==='boolean'?!override:(calendar.workweek?.[weekday]??weekday<=5);
  }
  function periodDays(start,end,calendar){
    const first=Date.parse(start+'T00:00:00Z'),last=Date.parse(end+'T00:00:00Z');
    if(!validDate(start)||!validDate(end)||last<first)return null;
    if(last-first>3660*86400000)return null;
    let days=0;for(let value=first;value<=last;value+=86400000)if(workingDate(iso(value),calendar))days++;
    return days;
  }
  function deriveTaskValues(record,options){
    const v=record.values,calendar=options.calendar||{},add=(code,field)=>record.issues.push({code,field}),explain=[];
    const duration=v.duration,hasDuration=Number.isInteger(duration)&&duration>=0;
    if(hasDuration){
      const mode=options.durationMeaning;
      if(duration&&!['workdays','calendar'].includes(mode))add('DURATION_UNIT_REQUIRED','duration');
      else{
        const start=validDate(v.start||'')?v.start:'',end=validDate(v.end||'')?v.end:'';
        if(start||end){
          if(duration===0){
            if(start&&end&&start!==end)add('MILESTONE_RANGE_CONFLICT','duration');
            else{v.start=v.end=start||end;explain.push({kind:'dates',start:v.start,end:v.end,duration:0,unit:'milestone'});}
          }else if(start&&end){
            const count=mode==='calendar'?(Date.parse(end)-Date.parse(start))/86400000+1:periodDays(start,end,calendar);
            if(count!==duration)add('DURATION_RANGE_CONFLICT','duration');
          }else{
            const anchor=start||end,direction=start?1:-1;
            if(mode==='workdays'&&!workingDate(anchor,calendar))add('DURATION_ANCHOR_CLOSED',start?'start':'end');
            else{
              let count=0,boundary='';const first=Date.parse(anchor+'T00:00:00Z');
              for(let step=0;step<=3660;step++){
                const day=iso(first+direction*step*86400000);if(!validDate(day))break;
                if(mode==='calendar'||workingDate(day,calendar))count++;
                if(count===duration){boundary=day;break;}
              }
              if(!boundary)add('SOURCE_LIMIT','duration');
              else{v.start=start||boundary;v.end=end||boundary;explain.push({kind:'dates',start:v.start,end:v.end,duration,unit:mode});}
            }
          }
        }
        v.milestone=duration===0;
        if(v.milestone&&!start&&!end)explain.push({kind:'milestone',duration:0});
      }
    }
    const usesPeople=nonempty(v.personCount)||nonempty(v.hoursPerDay)||options.hoursMeaning==='person-day';
    if(usesPeople){
      const people=v.personCount,rate=v.hoursPerDay??(options.hoursMeaning==='person-day'?v.hours:null);
      if(!Number.isInteger(people)||people<1)add('PERSON_COUNT_REQUIRED','personCount');
      if(rate==null||!Number.isFinite(rate)||rate<0||rate>24)add('PERSON_DAY_HOURS_REQUIRED','hoursPerDay');
      const days=validDate(v.start||'')&&validDate(v.end||'')?periodDays(v.start,v.end,calendar):hasDuration&&(options.durationMeaning==='workdays'||duration===0)?duration:null;
      if(days===null)add('UNIT_PERIOD_REQUIRED','duration');
      if(Number.isInteger(people)&&people>0&&Number.isFinite(rate)&&rate>=0&&rate<=24&&days!==null){
        const total=Math.round(people*rate*days*1e6)/1e6;
        if(!Number.isFinite(total)||total>1e9)add('HOURS_INVALID','hours');
        else if(v.hours!=null&&options.hoursMeaning!=='person-day'&&Math.abs(v.hours-total)>.0000005)add('HOURS_FORMULA_CONFLICT','hours');
        else{v.hours=total;explain.push({kind:'hours',people,hoursPerWorkday:rate,workdays:days,total});}
      }
    }
    if(v.milestone===true&&v.hours>0)add('MILESTONE_HOURS_CONFLICT','hours');
    if(explain.length){
      record.derived=explain;
      if(!options.derivedConfirmed)add('DERIVED_VALUES_CONFIRM','duration');
      else record.source.interpretation=clone(explain);
    }
    return usesPeople;
  }
  function paste(source){
    if(typeof source!=='string'||source.length>10*1024*1024)throw Error('SOURCE_LIMIT');
    const sample=source.split(/\r?\n/).slice(0,20).join('\n');
    const delimiter=['\t',';',','].map(char=>[char,sample.split(char).length-1]).sort((a,b)=>b[1]-a[1])[0][0];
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
    return {name:'Geplakte cellen',rows,sourceType:'paste'};
  }
  function columnProposal(label,samples){
    const key=norm(label);if(!key)return {field:'',confidence:0,reason:'EMPTY_HEADER'};
    if(['gereed','klaar','done','fertig'].includes(key)){
      const nonblank=samples.filter(nonempty),dated=nonblank.filter(v=>date(v).value).length;
      return dated&&dated>=nonblank.length*.7?{field:'actualEnd',confidence:.85,reason:'DATE_CONTENT'}:{field:'status',confidence:.7,reason:'STATUS_CONTENT'};
    }
    if(/^(?:week|weeknummer|kw|kalenderweek|calendar week)$/.test(key))return {field:'start',confidence:.8,reason:'WEEK_COLUMN'};
    const result=fields.find(field=>field.aliases.includes(key));
    if(result)return {field:result.id,confidence:['naam','name','omschrijving','nr'].includes(key)?.65:.95,reason:'HEADER_ALIAS'};
    if(/^(?:uren|hours|stunden) (?:per|pro|a) (?:dag|day|tag)$/.test(key))return {field:'hours',confidence:.65,reason:'HOURS_UNIT_REQUIRED'};
    if(/^(?:order|bestel|opdracht|auftrag)(?:nummer| nr| number| no)?$/.test(key))return {field:'',confidence:0,reason:'ORDER_NOT_PROJECT'};
    const values=samples.filter(nonempty);
    if(values.length&&values.filter(v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(v))).length/values.length>.8)return {field:'email',confidence:.8,reason:'EMAIL_CONTENT'};
    if(values.length&&values.filter(v=>/^\d+[.,]?\d*\s*(?:u|uur|uren|h|hours|stunden)$/i.test(text(v))).length/values.length>.8)return {field:'hours',confidence:.75,reason:'HOURS_CONTENT'};
    return {field:'',confidence:0,reason:'UNKNOWN_COLUMN'};
  }
  function recognize(sheet,{headerRow=null}={}){
    const rows=sheet?.rows||[];let best=null;
    const candidates=headerRow===null?rows.slice(0,40):rows.filter(row=>row.rowNo===Number(headerRow));
    for(const row of candidates){
      const index=rows.indexOf(row),previous=rows[index-1]?.rowNo===row.rowNo-1?rows[index-1]:null,sampleRows=rows.slice(index+1,index+31);
      const proposals=row.values.map((label,column)=>{
        const samples=sampleRows.map(r=>r.values[column]);
        let proposed=columnProposal(label,samples);
        const combined=previous?.values[column]?columnProposal(text(previous.values[column])+' '+text(label),samples):null;
        if(combined?.confidence>proposed.confidence)proposed={...combined,reason:'MULTIROW_HEADER'};
        return {column,label:text(label),...proposed};
      });
      const score=proposals.reduce((n,p)=>n+p.confidence,0);
      if(!best||score>best.score)best={headerRow:row.rowNo,proposals,score};
    }
    best ||= {headerRow:rows[0]?.rowNo||1,proposals:[],score:0};
    const used=new Set();for(const p of best.proposals){if(p.field&&used.has(p.field)){p.reason='DUPLICATE_MAPPING';p.confidence=.3;p.field='';}else if(p.field)used.add(p.field);}
    best.signature=hash(stable(best.proposals.map(p=>norm(p.label))));
    best.mapping=Object.fromEntries(best.proposals.map(p=>[p.column,p.field]));return best;
  }
  function columnName(index){let out='';for(let n=index+1;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
  function cellRange(value){
    const match=/^\s*([A-Z]{1,3})([1-9]\d*)(?::([A-Z]{1,3})([1-9]\d*))?\s*$/i.exec(String(value||''));if(!match)return null;
    const column=key=>[...key.toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
    const first={row:Number(match[2]),column:column(match[1])},last={row:Number(match[4]||match[2]),column:column(match[3]||match[1])};
    return first.row<=last.row&&first.column<=last.column&&last.row<=100000&&last.column<500?{first,last}:null;
  }
  function shapeSheet(input,{range='',transpose=false}={}){
    const sheet=clone(input),bounds=range?cellRange(range):null;if(range&&!bounds)throw Error('SOURCE_RANGE_INVALID');
    let rows=(sheet.rows||[]).filter(row=>!bounds||row.rowNo>=bounds.first.row&&row.rowNo<=bounds.last.row).map(row=>{
      const start=bounds?.first.column||0,end=bounds?.last.column??row.values.length-1,columns=Array.from({length:Math.max(0,end-start+1)},(_,i)=>start+i);
      return {...row,values:columns.map(col=>row.values[col]??''),sourceCells:columns.map(col=>row.sourceCells?.[col]||{row:row.rowNo,column:col}),...(row.sourceBoxes?{sourceBoxes:columns.map(col=>row.sourceBoxes[col]),ocrConfidence:columns.map(col=>row.ocrConfidence?.[col]),ocrReviewed:columns.map((col,i)=>row.ocrReviewed?.includes(col)?i:null).filter(col=>col!==null)}:{})};
    });
    const oldColumns=bounds?bounds.last.column-bounds.first.column+1:rows.reduce((n,row)=>Math.max(n,row.values.length),0);
    sheet.styleCells=(sheet.styleCells||[]).filter(cell=>!bounds||cell.row>=bounds.first.row&&cell.row<=bounds.last.row&&cell.column>=bounds.first.column&&cell.column<=bounds.last.column).map(cell=>({...cell,column:cell.column-(bounds?.first.column||0)}));
    if(transpose){
      const prior=rows;rows=Array.from({length:oldColumns},(_,column)=>({rowNo:column+1,values:prior.map(row=>row.values[column]??''),sourceCells:prior.map(row=>row.sourceCells[column]),...(sheet.imageId?{imageId:sheet.imageId,sourceBoxes:prior.map(row=>row.sourceBoxes?.[column]),ocrConfidence:prior.map(row=>row.ocrConfidence?.[column]),ocrReviewed:prior.map((row,i)=>row.ocrReviewed?.includes(column)?i:null).filter(i=>i!==null)}:{})}));
      sheet.styleCells=sheet.styleCells.map(cell=>({row:cell.column+1,column:prior.findIndex(row=>row.rowNo===cell.row),fill:cell.fill})).filter(cell=>cell.column>=0);
    }
    if(rows.length>100000||rows.some(row=>row.values.length>500))throw Error('SOURCE_LIMIT');
    sheet.rows=rows;sheet.sourceSheet=input.sourceSheet||input.name;sheet.sourceShape={range:range||'',transpose:!!transpose};return sheet;
  }
  function findBlocks(sheet){
    const headers=[],rows=sheet.rows||[];
    for(const row of rows){
      const bands=[];let start=null;for(let column=0;column<=row.values.length;column++){if(column<row.values.length&&nonempty(row.values[column])){start??=column;}else if(start!==null){bands.push([start,column-1]);start=null;}}
      for(const [first,last]of bands){const proposals=row.values.slice(first,last+1).map(label=>columnProposal(label,[])),keys=new Set(proposals.map(p=>p.field).filter(Boolean));if(keys.size>=2&&['nr','name','task','person','projectId','taskId'].some(key=>keys.has(key)))headers.push({row:row.rowNo,first,last,signature:proposals.map(p=>p.field).join('|')});}
    }
    return headers.slice(0,200).map(header=>{const next=headers.find(row=>row.row>header.row&&row.first<=header.last&&row.last>=header.first),lastRow=next?next.row-1:rows.at(-1)?.rowNo||header.row;return {range:columnName(header.first)+header.row+':'+columnName(header.last)+lastRow,headerRow:header.row,columns:header.last-header.first+1,rows:rows.filter(row=>row.rowNo>header.row&&row.rowNo<=lastRow).length};}).filter(block=>block.rows);
  }
  function rowKind(row,recognition){
    const labels=recognition.proposals.filter(p=>nonempty(p.label)),same=labels.filter(p=>norm(row.values[p.column])===norm(p.label)).length;
    if(same>=2&&same>=labels.length*.75)return 'header';
    const values=row.values.filter(nonempty),first=norm(values[0]);
    if(/^(?:subtotaal|totaal|subtotal|total|summe|gesamt)$/.test(first))return 'total';
    if(/^(?:opmerking|notitie|note|voetnoot|hinweis)\s*:/.test(text(values[0]).toLowerCase()))return 'note';
    const keys=new Set(row.values.map(v=>columnProposal(v,[]).field).filter(Boolean));
    if(keys.size>=2&&['nr','name','task','person','projectId','taskId'].some(key=>keys.has(key)))return 'different-header';
    return 'data';
  }
  function coverage(sheet,recognition,options={}){
    const mapping=options.mapping||recognition.mapping,rows=sheet.rows||[],ignored=new Set((options.ignoreRows||[]).map(Number)),ignoredColumns=new Set((options.ignoreColumns||[]).map(Number));
    const candidates=recognition.proposals.filter(p=>!mapping[p.column]&&!ignoredColumns.has(p.column)),nonblank=new Set();
    const entries=rows.filter(row=>row.rowNo>recognition.headerRow).map(row=>{const kind=row.hidden&&!options.includeHidden?'hidden':rowKind(row,recognition);if(kind==='data')for(const column of candidates)if(nonempty(row.values[column.column]))nonblank.add(column.column);return {row:row.rowNo,kind,confirmed:ignored.has(row.rowNo),label:text(row.values.find(nonempty))};});
    const unmapped=candidates.filter(p=>nonblank.has(p.column)).map(p=>({column:p.column,label:p.label}));
    return {entries,unmapped,preamble:rows.filter(row=>row.rowNo<recognition.headerRow).length,hidden:entries.filter(row=>row.kind==='hidden').length,repeatedHeaders:entries.filter(row=>row.kind==='header').length,review:entries.filter(row=>['total','note','different-header'].includes(row.kind)&&!row.confirmed)};
  }
  function records(sheet,recognition,options={}){
    const mapping=options.mapping||recognition.mapping,issues=[],groups=[],result=[];
    const seen=new Set(),report=coverage(sheet,recognition,options),ignoreRows=new Set((options.ignoreRows||[]).map(Number));let group=null,priorRow=recognition.headerRow;
    const duplicateMapping=Object.values(mapping).filter(field=>ids.has(field)).filter((field,index,arr)=>arr.indexOf(field)!==index);
    const value=(row,id)=>row.values[Object.keys(mapping).find(col=>mapping[col]===id)]??'';
    for(const row of sheet.rows.filter(r=>r.rowNo>recognition.headerRow)){
      if(row.rowNo>priorRow+1)group=null;priorRow=row.rowNo;
      if(row.hidden&&!options.includeHidden)continue;
      if(row.values.every(v=>!nonempty(v))) {group=null;continue;}
      if(options.requireCoverage&&options.target!=='board'){
        const kind=rowKind(row,recognition);if(ignoreRows.has(row.rowNo))continue;
        if(kind==='header'){group=null;continue;}
        if(['total','note','different-header'].includes(kind)){const record={key:'review:'+sheet.name+':'+row.rowNo,source:{sheet:sheet.name,row:row.rowNo,file:sheet.sourceFile||options.fileName||''},values:{name:text(row.values.find(nonempty))},raw:{},selected:true,reviewOnly:true,issues:[{code:kind==='different-header'?'TABLE_BLOCK_REQUIRED':'SOURCE_ROW_REVIEW_REQUIRED'}]};result.push(record);issues.push({code:record.issues[0].code,row:row.rowNo});continue;}
      }
      const data={};for(const [column,field]of Object.entries(mapping)){
        if(ids.has(field))data[field]=row.values[Number(column)]??'';
        else if(/^custom:[a-zA-Z0-9_-]{1,60}$/.test(field)){data.customFields||={};data.customFields[field.slice(7)]=row.values[Number(column)]??'';}
      }
      if(row.values.filter(nonempty).length===1&&(nonempty(data.name)||nonempty(data.nr))&&options.target==='tasks'){
        group={nr:text(data.nr),name:text(data.name),sourceRow:row.rowNo};groups.push(group);continue;
      }
      const record={source:{sheet:sheet.name,row:row.rowNo,file:sheet.sourceFile||options.fileName||'',type:sheet.sourceType||'xlsx',...(row.sourceCells?{originalSheet:sheet.sourceSheet||sheet.name,cells:{},shape:sheet.sourceShape}:{}),...(row.imageId?{imageId:row.imageId,regions:{}}:{})},raw:clone(data),values:{},issues:[],selected:true};
      if(options.requireCoverage&&options.target!=='board'&&report.unmapped.length)record.issues.push({code:'UNMAPPED_COLUMNS'});
      if(options.requireCoverage&&options.target!=='board'&&report.preamble&&!options.preambleConfirmed)record.issues.push({code:'SOURCE_PREAMBLE_REVIEW'});
      for(const field of duplicateMapping)record.issues.push({code:'DUPLICATE_MAPPING',field});
      for(const [field,v]of Object.entries(data)){
        const column=Number(Object.keys(mapping).find(key=>mapping[key]===field));
        if(row.sourceCells?.[column])record.source.cells[field]=clone(row.sourceCells[column]);
        if(row.sourceBoxes?.[column])record.source.regions[field]={...row.sourceBoxes[column],confidence:row.ocrConfidence?.[column]??null,reviewed:row.ocrReviewed?.includes(column)||false};
        if(nonempty(v)&&row.ocrConfidence?.[column]<75&&!row.ocrReviewed?.includes(column))record.issues.push({code:'OCR_REVIEW_REQUIRED',field});
        if(['start','end','actualEnd','deadline','deliveryDate'].includes(field)){
          const proposal=recognition.proposals.find(p=>mapping[p.column]===field);
          const parsed=date(proposal?.reason==='WEEK_COLUMN'&&/^\d{1,2}$/.test(text(v))?'W'+v:v,{...options,dateSystem:sheet.dateSystem||'1900'});record.values[field]=parsed.value;if(parsed.error)record.issues.push({code:parsed.error,field});
        }else if(['hours','duration','personCount','hoursPerDay'].includes(field)){
          const parsed=hours(v);record.values[field]=parsed.value;
          if(field==='hours'&&nonempty(v)&&recognition.proposals.some(p=>mapping[p.column]==='hours'&&p.reason==='HOURS_UNIT_REQUIRED')&&!options.hoursMeaning)record.issues.push({code:'HOURS_UNIT_REQUIRED',field});
          if(parsed.error)record.issues.push({code:parsed.error,field});
          if(nonempty(v)&&!parsed.error&&(field==='duration'&&(!Number.isInteger(parsed.value)||parsed.value>3660)||field==='personCount'&&(!Number.isInteger(parsed.value)||parsed.value<1||parsed.value>100000)||field==='hoursPerDay'&&parsed.value>24))record.issues.push({code:field==='duration'?'DURATION_INVALID':'HOURS_INVALID',field});
        }else if(field==='customFields')record.values[field]=clone(v);
        else record.values[field]=text(v);
      }
      if(options.target==='tasks'&&!record.values.task&&record.values.name)record.values.task=record.values.name;
      if(group&&options.target==='tasks'&&!nonempty(record.values.nr)&&!nonempty(record.values.projectId)){
        record.group=clone(group);
        if(options.inheritGroups){record.values.nr=group.nr;record.values.name=group.name;}else record.issues.push({code:'GROUP_CONFIRM',field:'nr'});
      }
      if(options.target==='tasks'&&!record.values.task&&record.values.name)record.values.task=record.values.name;
      if(options.target==='resources'&&!record.values.person)record.values.person=record.values.name;
      const usesPeople=options.target==='tasks'&&deriveTaskValues(record,options);
      if(options.hoursMeaning==='day'&&!usesPeople&&record.values.hours!==null&&record.values.hours!==undefined){
        if(!record.values.start||!record.values.end)record.issues.push({code:'HOURS_DATES_REQUIRED',field:'hours'});
        else{
          let count=0;const first=Date.parse(record.values.start),last=Date.parse(record.values.end),cal=options.calendar||{};
          if(last-first>3660*86400000)record.issues.push({code:'SOURCE_LIMIT',field:'hours'});
          else for(let n=first;n<=last;n+=86400000){const d=iso(n),weekday=(new Date(n).getUTCDay()+6)%7+1;const override=cal.overrides?.[d];if(typeof override==='boolean'?!override:(cal.workweek?.[weekday]??weekday<=5))count++;}
          record.values.hours*=count;
        }
      }
      if(record.values.start&&record.values.end&&record.values.end<record.values.start)record.issues.push({code:'END_BEFORE_START',field:'end'});
      const identity=options.target==='tasks'?[record.values.projectId||record.values.nr||record.group?.name,record.values.taskId||record.values.task]:options.target==='resources'?[record.values.email||record.values.person]:[record.values.projectId||record.values.nr||record.values.name];
      record.key=hash(stable([options.target||'projects',...identity.map(norm)]));
      if(seen.has(record.key))record.issues.push({code:'DUPLICATE_SOURCE',field:'nr'});seen.add(record.key);
      if(options.target==='projects'&&!record.values.name&&!record.values.nr)record.issues.push({code:'PROJECT_REQUIRED',field:'name'});
      if(options.target==='tasks'&&!record.values.task)record.issues.push({code:'TASK_REQUIRED',field:'task'});
      if(options.target==='resources'&&!record.values.person)record.issues.push({code:'PERSON_REQUIRED',field:'person'});
      result.push(record);issues.push(...record.issues.map(issue=>({...issue,row:row.rowNo})));
    }
    return {records:result,issues,groups,coverage:report};
  }
  const get=(state,path)=>path.reduce((v,k)=>v?.[k],state);
  function set(state,path,value){let node=state;for(const part of path.slice(0,-1)){if(['__proto__','constructor','prototype'].includes(part))throw Error('UNSAFE_FIELD');node[part]||={};node=node[part];}if(value===undefined)delete node[path.at(-1)];else node[path.at(-1)]=clone(value);}
  function resolveProject(state,row,options){
    const projects=Object.values(state.projects?.byId||{}),v=row.values;
    const chosen=options.projectMatches?.[row.key]||v.projectId||options.projectId;
    if(chosen)return projects.filter(p=>p.id===chosen);
    if(v.nr)return projects.filter(p=>norm(p.nr)===norm(v.nr));
    if(v.name)return projects.filter(p=>norm(p.name)===norm(v.name));
    return [];
  }
  function buildPlan(state,rows,options={}){
    const target=options.target||'projects',draft=clone(state),touched=new Map(),items=[],errors=[];
    const touch=path=>{const key=stable(path);if(!touched.has(key))touched.set(key,{path,before:clone(get(state,path))});};
    const change=(path,value)=>{touch(path);set(draft,path,value);};
    const update=(old,v,allowed,rename={})=>{
      const next=clone(old);for(const field of allowed){if(!Object.hasOwn(v,field)||options.updateFields&&!options.updateFields.includes(field))continue;const key=rename[field]||field;
        if(field==='customFields'){
          const values={...next.customFields};
          for(const [name,value]of Object.entries(v.customFields||{})){
            if(['__proto__','constructor','prototype'].includes(name))throw Error('UNSAFE_FIELD');
            if(nonempty(value)||typeof value==='number'||typeof value==='boolean'||options.clearFields?.includes('customFields'))values[name]=value??'';
          }
          if(Object.keys(values).length||next.customFields)next.customFields=values;
        }else if(nonempty(v[field])||typeof v[field]==='number'||options.clearFields?.includes(field))next[key]=v[field]??'';
      }return next;
    };
    for(const row of rows.filter(r=>r.selected!==false)){
      const item={key:row.key,source:row.source,action:'skip',diff:[],issues:clone(row.issues||[])};items.push(item);
      if(item.issues.length){errors.push(...item.issues.map(issue=>({...issue,source:row.source})));continue;}
      const v=row.values,matches=resolveProject(draft,row,options),wants=field=>!options.updateFields||options.updateFields.includes(field);
      const omitted=Object.keys(v).filter(field=>nonempty(v[field])&&wants(field)&&supported[target]&&!supported[target].has(field));
      if(omitted.length){const issues=omitted.map(field=>({code:'FIELD_TARGET_UNSUPPORTED',field}));item.issues.push(...issues);errors.push(...issues.map(issue=>({...issue,source:row.source})));continue;}
      try{
        if(target==='projects'){
          if(matches.length>1)throw Error('PROJECT_AMBIGUOUS');
          const old=matches[0],id=old?.id||'IMP-'+row.key;
          if(options.mode==='add'&&old)continue;
          if(options.mode==='update'&&!old)continue;
          if(!old&&!v.name&&!v.nr)throw Error('PROJECT_REQUIRED');
          const next=update(old||{id,nr:v.nr||'',name:v.name||v.nr,status:'In te plannen'},v,['nr','name','client','start','end','actualEnd','deadline','deliveryDate','hours','notes','customFields'],{hours:'needHours'});
          // Status is validated explicitly; a blank source cannot reopen completed work.
          if(nonempty(v.status)&&wants('status')){
            const status=statusValue(v.status,target);if(!status)throw Object.assign(Error('STATUS_UNRECOGNIZED'),{field:'status'});
            if(statusAliases.done.has(norm(old?.status))&&status!=='Gereed')throw Object.assign(Error('COMPLETED_STATUS_REVIEW'),{field:'status'});
            next.status=status;
          }
          if(!old||stable(old)!==stable(next)){
            next.importSource={...row.source,key:row.key};change(['projects','byId',id],next);
            if(!old)change(['projects','order'],[...(draft.projects?.order||[]),id]);
            item.action=old?'update':'add';item.id=id;item.diff=Object.keys(next).filter(k=>k!=='importSource'&&stable(old?.[k])!==stable(next[k])).map(field=>({field,before:old?.[field]??null,after:next[field]}));
          }
        }else if(target==='tasks'){
          if(matches.length!==1)throw Error(matches.length?'PROJECT_AMBIGUOUS':'PROJECT_MATCH_REQUIRED');
          const pid=matches[0].id,model=clone(draft.ganttV2?.byProject?.[pid]||{rows:[],sched:{},revisions:[]});
          const candidates=model.rows.filter(t=>v.taskId?(String(t.id)===v.taskId||t.importSource?.taskId===v.taskId||t.importSource?.key===row.key):t.importSource?.key===row.key||norm(t.name)===norm(v.task));
          if(candidates.length>1)throw Error('TASK_AMBIGUOUS');const old=candidates[0],id=old?.id||'IMPT-'+row.key;
          if(options.mode==='add'&&old||options.mode==='update'&&!old)continue;
          const next=update(old||{id,type:'task',level:0,name:v.task,department:'(Geen)',hoursMode:'manual',manualHours:null,hours:null,status:'Niet gestart'},v,['task','department','hours','notes','customFields','actualEnd','deadline','deliveryDate'],{task:'name',hours:'manualHours'});
          if(!next.department)next.department='(Geen)';
          if(Object.hasOwn(v,'hours')&&wants('hours')&&(v.hours!==null&&v.hours!==undefined||options.clearFields?.includes('hours'))){next.manualHours=next.hours=v.hours==null?null:Number(v.hours);next.hoursMode='manual';next.hoursSource='manual';}
          if(nonempty(v.status)&&wants('status')){
            const status=statusValue(v.status,target);if(!status)throw Object.assign(Error('STATUS_UNRECOGNIZED'),{field:'status'});
            if((statusAliases.done.has(norm(old?.status))||Number(old?.progress)>=100)&&status!=='Gereed')throw Object.assign(Error('COMPLETED_STATUS_REVIEW'),{field:'status'});
            next.status=status;
          }
          const sc=clone(model.sched[id]||{});
          for(const field of ['start','end'])if(Object.hasOwn(v,field)&&wants(field)){
            if(v[field])sc[field]=v[field];else if(options.clearFields?.includes(field))delete sc[field];
          }
          const dated=validDate(sc.start)&&validDate(sc.end);
          if(dated&&sc.end<sc.start)throw Error('END_BEFORE_START');
          // Missing dates are deliberate work stock. Retain any known endpoint,
          // but never manufacture today, a duration or a capacity allocation.
          next.unscheduled=!dated;
          const weekdays=d=>{const day=(new Date(d+'T00:00:00Z').getUTCDay()+6)%7+1,cal=draft.settings?.calendar||{};return typeof cal.overrides?.[d]==='boolean'?!cal.overrides[d]:(cal.workweek?.[day]??(day<=5));};
          if(dated&&Date.parse(sc.end)-Date.parse(sc.start)>3660*86400000)throw Error('SOURCE_LIMIT');
          let workdays=0;if(dated)for(let n=Date.parse(sc.start+'T00:00:00Z'),end=Date.parse(sc.end+'T00:00:00Z');n<=end;n+=86400000)if(weekdays(iso(n)))workdays++;
          if(Object.hasOwn(v,'milestone')&&(!old||wants('start')&&wants('end'))){next.milestone=v.milestone;if(next.milestone&&next.manualHours>0)throw Error('MILESTONE_HOURS_CONFLICT');}
          if(Object.hasOwn(v,'duration')&&v.duration!==null&&(!old||wants('start')&&wants('end')))next.duration=next.milestone?0:dated?workdays:v.duration;
          sc.workdays=next.milestone?0:workdays;if(dated)sc.explicitRange=true;
          if(dated&&!workdays)throw Error('NO_WORKDAYS');
          const predecessorTouched=Object.hasOwn(v,'predecessor')&&wants('predecessor')&&(nonempty(v.predecessor)||options.clearFields?.includes('predecessor'));
          let phaseCreated=false;
          if(Object.hasOwn(v,'phase')&&wants('phase')){
            if(nonempty(v.phase)){
              const phases=model.rows.filter(t=>['summary','phase'].includes(t.type)&&norm(t.name)===norm(v.phase));
              if(phases.length>1)throw Error('PHASE_AMBIGUOUS');
              const phase=phases[0]||{id:'IMPF-'+hash(pid+'|'+norm(v.phase)),name:v.phase,type:'summary',level:0,department:next.department};
              if(!phases.length){model.rows.push(phase);phaseCreated=true;}next.parent=next.parentId=phase.id;next.level=1;
            }else if(options.clearFields?.includes('phase')){delete next.parent;delete next.parentId;next.level=0;}
          }
          if(!old||stable(old)!==stable(next)||stable(model.sched[id])!==stable(sc)||predecessorTouched||phaseCreated){
            next.importSource={...row.source,key:row.key,taskId:v.taskId||old?.importSource?.taskId||''};
            if(old)model.rows[model.rows.indexOf(old)]=next;else model.rows.push(next);
            if(sc.start||sc.end)model.sched[id]=sc;else delete model.sched[id];change(['ganttV2','byProject',pid],model);
            item.action=old?'update':'add';item.id=id;item.projectId=pid;item.predecessor=predecessorTouched?(v.predecessor||''):null;
            item.diff=[{field:'task',before:old||null,after:next},{field:'schedule',before:get(state,['ganttV2','byProject',pid,'sched',id])||null,after:model.sched[id]||null}];
          }
        }else if(target==='resources'){
          const kindMap={employee:'employee',medewerker:'employee',werknemer:'employee',mitarbeiter:'employee',machine:'machine',maschine:'machine',middel:'tool',equipment:'tool',tool:'tool',gereedschap:'tool',vehicle:'vehicle',voertuig:'vehicle',bus:'vehicle',workspace:'workspace',werkplek:'workspace'};
          const rawKind=norm(v.kind),kind=rawKind?kindMap[rawKind]:(options.resourceType||'employee');
          if(!['employee','machine','tool','vehicle','workspace'].includes(kind))throw Error('RESOURCE_TYPE_UNKNOWN');
          const people=kind==='employee'?(draft.settings?.tables?.employees||[]):Object.values(draft.resources?.byId||{}).filter(r=>r.type===kind);
          const email=norm(v.email),name=norm(v.person);
          const matches=people.filter(p=>email?norm(p.email)===email:norm(p.name)===name);
          if(matches.length>1)throw Error('PERSON_AMBIGUOUS');const old=matches[0];
          if(!old&&!options.createResources)throw Error('RESOURCE_CREATE_CONFIRM');
          if(options.mode==='add'&&old||options.mode==='update'&&!old)continue;
          const initial=kind==='employee'?{id:'IMPE-'+row.key,name:v.person,dept:'',active:true,ma:0,di:0,wo:0,do:0,vr:0,za:0,zo:0}:{id:'IMPR-'+row.key,name:v.person,type:kind,dept:'',active:true,planningMode:'unique',quantity:1,unit:'stuks'};
          const next=update(old||initial,v,['person','email','department','notes','customFields'],{person:'name',department:'dept'});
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
      }catch(error){const issue={code:error.message,...(error.field?{field:error.field}:{})};item.issues.push(issue);errors.push({...issue,source:row.source});}
    }
    // Resolve links only after every task has a stable ID. A missing or ambiguous
    // reference, self-link or cycle blocks the entire proposal.
    if(target==='tasks')for(const pid of new Set(items.map(item=>item.projectId).filter(Boolean))){
      const model=clone(draft.ganttV2.byProject[pid]);
      for(const item of items.filter(i=>i.projectId===pid&&i.predecessor!==null)){
        const task=model.rows.find(t=>t.id===item.id),refs=[];
        for(const raw of String(item.predecessor||'').split(/[;,]+/).map(text).filter(Boolean)){
          const relation=/^(.*?)(FS|SS|FF|SF)([+-]\d+)?$/i.exec(raw),key=relation?relation[1]:raw;
          const matches=model.rows.filter(t=>t.id===key||norm(t.name)===norm(key)||t.importSource?.taskId===key);
          if(matches.length!==1||matches[0].id===task.id){errors.push({code:'PREDECESSOR_INVALID',source:item.source});continue;}
          refs.push(matches[0].id+(relation?.[2]?.toUpperCase()||'FS')+(relation?.[3]||''));
        }
        task.predecessor=refs.join(';');
      }
      const engine=root.CWS_GanttR02;
      if(engine?.parse){const visited=new Set(),pending=new Set();const visit=id=>{if(pending.has(id))throw Error('DEPENDENCY_CYCLE');if(visited.has(id))return;pending.add(id);for(const ref of engine.parse(model.rows.find(t=>t.id===id)?.predecessor||''))visit(ref.id);pending.delete(id);visited.add(id);};try{model.rows.forEach(t=>visit(t.id));}catch(e){errors.push({code:e.message});}}
      change(['ganttV2','byProject',pid],model);
    }
    if(target==='tasks')for(const item of items.filter(i=>i.projectId&&i.id)){
      const a=state.ganttV2?.byProject?.[item.projectId],b=draft.ganttV2?.byProject?.[item.projectId];
      if(stable(a?.rows?.find(r=>r.id===item.id))===stable(b?.rows?.find(r=>r.id===item.id))&&stable(a?.sched?.[item.id])===stable(b?.sched?.[item.id])){item.action='skip';item.diff=[];}
      else item.diff=[{field:'task',before:a?.rows?.find(r=>r.id===item.id)||null,after:clone(b?.rows?.find(r=>r.id===item.id))},{field:'schedule',before:a?.sched?.[item.id]||null,after:clone(b?.sched?.[item.id])||null}];
    }
    const operations=[...touched.values()].map(item=>({...item,after:clone(get(draft,item.path))})).filter(item=>stable(item.before)!==stable(item.after));
    const counts={add:0,update:0,skip:0};items.forEach(item=>counts[item.action]++);
    return {version:1,target,items,operations,errors,counts,ok:errors.length===0};
  }
  function suggestTarget(sheet,recognition=recognize(sheet)){
    const mapped=new Set(Object.values(recognition.mapping));
    return mapped.has('task')||mapped.has('taskId')?'tasks':mapped.has('person')||mapped.has('email')||mapped.has('kind')?'resources':'projects';
  }
  function buildCombinedPlan(state,rows,options={}){
    const targets=[...new Set(rows.filter(row=>row.selected!==false).map(row=>row.target||options.target||'projects'))];
    if(targets.some(target=>!['projects','resources','tasks'].includes(target)))throw Error('TARGET_INVALID');
    let draft=clone(state);const touched=new Map(),items=[],errors=[],counts={add:0,update:0,skip:0};
    // Match task references against the projects and resources in the same
    // reviewed transaction. Never create partial records before confirmation.
    for(const target of ['projects','resources','tasks'].filter(target=>targets.includes(target))){
      const plan=buildPlan(draft,rows.filter(row=>(row.target||options.target||'projects')===target),{...options,target});
      items.push(...plan.items.map(item=>({...item,target})));errors.push(...plan.errors);for(const key of Object.keys(counts))counts[key]+=plan.counts[key];
      if(!plan.ok)continue;
      for(const op of plan.operations){const key=stable(op.path);if(!touched.has(key))touched.set(key,{path:op.path,before:clone(get(state,op.path))});}
      draft=apply(draft,plan);
    }
    const operations=[...touched.values()].map(op=>({...op,after:clone(get(draft,op.path))})).filter(op=>stable(op.before)!==stable(op.after));
    return {version:1,target:targets.length===1?targets[0]:'mixed',targets,items,errors,counts,operations,ok:!errors.length};
  }
  function apply(state,plan,{undo=false}={}){
    if(!plan?.ok||plan.version!==1)throw Error('PLAN_INVALID');
    for(const op of plan.operations)if(stable(get(state,op.path))!==stable(undo?op.after:op.before))throw Error('IMPORT_CONFLICT');
    const draft=clone(state);for(const op of plan.operations)set(draft,op.path,undo?op.before:op.after);return draft;
  }
  root.CWSSmartImportModel=Object.freeze({fields,norm,hash,stable,hours,date,validDate,weekStart,paste,recognize,columnName,cellRange,shapeSheet,findBlocks,coverage,records,suggestTarget,buildPlan,buildCombinedPlan,apply});
})(typeof window==='undefined'?globalThis:window);
