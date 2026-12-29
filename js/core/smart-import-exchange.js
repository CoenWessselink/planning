/* Local XML exchange readers. The existing smart-import model handles mapping,
   review, matching, dependency checks and the user's final confirmation. */
(function(root){
  'use strict';
  const SS='urn:schemas-microsoft-com:office:spreadsheet';
  const MSP='http://schemas.microsoft.com/project';
  const t=(nl,en,de)=>({en,de})[String(root.CWSLocale?.get?.()||'nl').slice(0,2)]||nl;
  const guard=ok=>{if(!ok)throw Error('SOURCE_LIMIT');};
  function invalid(){
    throw Error(t('Ongeldige XML. Exporteer opnieuw als Microsoft Project XML of Excel 2003 XML.',
      'Invalid XML. Export again as Microsoft Project XML or Excel 2003 XML.',
      'Ungültiges XML. Erneut als Microsoft Project XML oder Excel 2003 XML exportieren.'));
  }
  const children=(node,key)=>Array.from(node?.children||[]).filter(n=>n.localName===key&&n.namespaceURI===node.namespaceURI);
  const first=(node,key)=>children(node,key)[0];
  const val=(node,key)=>first(node,key)?.textContent.trim()||'';
  const yes=s=>/^(1|true)$/i.test(s);
  function date(raw,notes){
    const stamp=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?$/.exec(raw);
    if(!stamp)return raw;
    if(!/T00:00(?::00(?:\.0+)?)?$/.test(raw))notes.add(t(
      'Alleen de kalenderdatum uit de bron wordt gebruikt. Controleer tijdstippen en tijdzones.',
      'Only source calendar dates are used. Check times and time zones.',
      'Nur das Kalenderdatum der Quelle wird verwendet. Uhrzeiten und Zeitzonen prüfen.'));
    return stamp[1];
  }
  function hours(raw,notes){
    if(!raw)return '';
    const m=/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(raw);
    if(m&&raw!=='PT'){
      const value=Number(m[1]||0)+Number(m[2]||0)/60+Number(m[3]||0)/3600;
      if(Number.isFinite(value))return value;
    }
    notes.add(t('Controleer de eenheden van niet-herkende werkuren.','Review the units of unrecognized work values.','Einheiten nicht erkannter Arbeitszeiten prüfen.'));
    return 'Work: '+raw; // Invalid hours must block the proposal until reviewed.
  }
  // Assignment work is informational. Adding it to Task.Work would count the
  // same effort twice. Never infer employees, accounts or capacity from names.
  function resourceNotes(doc,taskIds,notes){
    const resources=new Map(),assignments=new Map();
    const records=children(first(doc,'Resources'),'Resource'),links=children(first(doc,'Assignments'),'Assignment');
    guard(records.length<=50000&&links.length<=50000);
    for(const node of records){
      const uid=val(node,'UID'),name=val(node,'Name'),type=val(node,'Type');
      guard(name.length<=1024);
      if(!uid||uid==='0')continue;
      resources.set(uid,resources.has(uid)?null:{name,type});
    }
    let bytes=0,unresolved=false;
    for(const node of links){
      const task=val(node,'TaskUID'),uid=val(node,'ResourceUID');
      if(uid==='0'||uid==='-65535')continue; // Project's unassigned resource.
      if(!taskIds.has(task)){unresolved=true;continue;}
      const resource=resources.get(uid);
      if(!resource?.name)unresolved=true;
      const name=resource?.name||'ResourceUID='+(uid||'?');
      const raw=val(node,'Work'),value=raw&&resource?.type==='1'?hours(raw,notes):'';
      const detail=typeof value==='number'?Number(value.toFixed(3))+' h':raw?'Work='+raw:'';
      const label=name+(detail?' ('+detail+')':'');
      bytes+=label.length;
      guard(bytes<=2*1024*1024);
      if(!assignments.has(task))assignments.set(task,[]);
      assignments.get(task).push(label);
    }
    if(assignments.size)notes.add(t(
      'Medewerkers en middelen staan als tekst in de taaknotities. Er is geen capaciteit geboekt.',
      'Resource names are listed in task notes. No capacity has been booked.',
      'Ressourcennamen stehen in Vorgangsnotizen. Keine Kapazität gebucht.'));
    if(unresolved)notes.add(t(
      'Niet alle resourcetoewijzingen verwijzen naar een herkenbare taak of een unieke resource. Controleer de oorspronkelijke toewijzingen.',
      'Some assignments lack a known task or unique resource. Check the original assignments.',
      'Einigen Zuordnungen fehlt ein bekannter Vorgang oder eine eindeutige Ressource. Ursprüngliche Zuordnungen prüfen.'));
    return assignments;
  }
  function project(doc,file,notes){
    if(children(doc,'Tasks').length!==1)invalid();
    const source=children(first(doc,'Tasks'),'Task');
    guard(source.length<=5000);
    const tasks=[],uids=new Set(),phases=[],phaseNames=new Set(),leaf=new Set();
    let summary;
    for(const node of source){
      if(yes(val(node,'IsNull')))continue;
      const uid=val(node,'UID');
      if(!/^\d{1,12}$/.test(uid)||uids.has(uid))throw Error(t('Taak-UID ontbreekt, is ongeldig of komt dubbel voor.','A task UID is missing, invalid or duplicated.','Eine Vorgangs-UID fehlt, ist ungültig oder doppelt.'));
      uids.add(uid);
      if(uid==='0'||(val(node,'OutlineLevel')==='0'&&yes(val(node,'Summary')))){
        if(summary)invalid();
        summary=node;continue;
      }
      const outline=val(node,'OutlineNumber'),code=val(node,'WBS')||outline;
      const depth=Number(val(node,'OutlineLevel')||(outline||code).split('.').length);
      guard(Number.isInteger(depth)&&depth>=1&&depth<=128);
      const name=val(node,'Name');
      if(!name)throw Error(t('Taaknaam ontbreekt bij UID ','Missing task name for UID ','Vorgangsname fehlt bei UID ')+uid);
      guard(name.length<=2048&&code.length<=2048);
      tasks.push({node,uid,depth,code,name});
      if(!yes(val(node,'Summary')))leaf.add(uid);
    }
    if(!tasks.length)invalid();
    if(!val(doc,'Title')&&!val(summary,'Name')&&!val(doc,'Name'))notes.add(t(
      'De bestandsnaam is als projectnaam voorgesteld. Controleer deze naam.',
      'The file name was proposed as the project name. Check this name.',
      'Der Dateiname wurde als Projektname vorgeschlagen. Diesen Namen prüfen.'));
    notes.add(t('Controleer de projecthiërarchie. Fasen groeperen taken zonder dubbeltelling van uren. Projectkalenders, beperkingen, kosten, basislijnen, resourceboekingen en vrije velden worden niet overgenomen.',
      'Review the project hierarchy. Phases group tasks without counting hours twice. Project calendars, constraints, costs, baselines, resource bookings and custom fields are not imported.',
      'Projekthierarchie prüfen. Phasen gruppieren Vorgänge ohne doppelte Stunden. Projektkalender, Einschränkungen, Kosten, Basispläne, Ressourcenbuchungen und eigene Felder werden nicht übernommen.'));
    const assignments=resourceNotes(doc,new Set(tasks.map(task=>task.uid)),notes);
    const title=val(doc,'Title')||val(summary,'Name')||val(doc,'Name')||file.name.replace(/\.xml$/i,'');
    const sheet={name:'Microsoft Project',sourceFile:file.name,sourceType:'mspdi',suggestedTarget:'hierarchy',rows:[],styleCells:[],warnings:[]};
    const labels=['Row type','Project name','WBS','Task ID','Task','Phase','Start date','End date','Total hours','Milestone','Predecessors','Percent complete','Actual hours','Remaining hours','Deadline','Actual finish','Notes','Duration'];
    const push=values=>{while(values.length<labels.length)values.push('');sheet.rows.push({rowNo:sheet.rows.length+1,values});};
    push(labels);
    push(['project',title,'','','','',date(val(doc,'StartDate')||val(summary,'Start'),notes),date(val(doc,'FinishDate')||val(summary,'Finish'),notes)]);
    const minutes=Number(val(doc,'MinutesPerDay'));
    const workingFormat=s=>['3','5','7','9','11'].includes(s);
    function linkText(link,extra){
      const id=val(link,'PredecessorUID'),type=val(link,'Type'),lag=val(link,'LinkLag'),format=val(link,'LagFormat');
      const kind=['FF','FS','SF','SS'][type||'1'];
      const days=lag&&Number(lag)!==0?Number(lag)/(10*minutes):0;
      if(!leaf.has(id)||!/^[0-3]?$/.test(type)||yes(val(link,'CrossProject'))||val(link,'CrossProjectName')||
         !Number.isInteger(days)||Math.abs(days)>3660||(days&&(!workingFormat(format)||minutes<1||minutes>1440))){
        notes.add(t('Niet-omzetbare voorgangers en tussenpozen staan in de notities. Controleer die koppelingen handmatig.',
          'Unsupported predecessors and lags are listed in notes. Review these links manually.',
          'Nicht umsetzbare Vorgänger und Zeitabstände stehen in den Notizen. Verknüpfungen manuell prüfen.'));
        extra.push('MS Project: PredecessorUID='+id+', Type='+type+', LinkLag='+lag+', LagFormat='+format+', CrossProjectName='+val(link,'CrossProjectName'));
        return '';
      }
      if(!type)notes.add(t('Voorganger zonder type als FS voorgesteld.','Predecessor without a type proposed as FS.','Vorgänger ohne Typ als FS vorgeschlagen.'));
      return id+kind+(days>0?'+'+days:days<0?String(days):'');
    }
    for(const {node,name,uid,code,depth} of tasks){
      while(phases.length&&phases.at(-1).depth>=depth)phases.pop();
      if(depth!==(phases.at(-1)?.depth||0)+1||depth>2)notes.add(t(
        'Controleer de fase-indeling. Geneste fasen worden op één niveau getoond met de oorspronkelijke WBS-code.',
        'Check phase assignments. Nested phases are shown on one level with the original WBS code.',
        'Phasenzuordnung prüfen. Verschachtelte Phasen werden mit dem ursprünglichen PSP-Code auf einer Ebene angezeigt.'));
      const extra=[val(node,'Notes')].filter(Boolean),links=children(node,'PredecessorLink');
      if(assignments.has(uid))extra.push('MS Project · resources: '+assignments.get(uid).join(', '));
      if(/^(0|false)$/i.test(val(node,'Active'))||yes(val(node,'ExternalTask'))||yes(val(node,'IsSubproject'))){
        notes.add(t('Controleer inactieve, externe en gekoppelde taken. Ze worden als gewone regels getoond.','Review inactive, external and linked tasks. They appear as standard rows.','Inaktive, externe und verknüpfte Vorgänge prüfen. Sie erscheinen als normale Zeilen.'));
        extra.push('MS Project: Active='+val(node,'Active')+', ExternalTask='+val(node,'ExternalTask')+', IsSubproject='+val(node,'IsSubproject'));
      }
      if(!leaf.has(uid)){
        let label=name;
        const key=root.CWSSmartImportModel?.norm||((s)=>s.toLowerCase());
        if(phaseNames.has(key(label))){
          label+=' [UID '+uid+']';
          notes.add(t('Gelijknamige fasen zijn onderscheiden met hun UID.','Repeated phase names are distinguished by UID.','Gleichnamige Phasen werden durch ihre UID unterschieden.'));
        }
        if(phaseNames.has(key(label)))invalid();
        phaseNames.add(key(label));phases.push({depth,label});
        if(links.length){
          notes.add(t('Voorgangers van fasen staan alleen in de notities.','Phase predecessors are recorded only in notes.','Vorgänger von Phasen stehen nur in den Notizen.'));
          for(const link of links){const ref=linkText(link,extra);if(ref)extra.push('MS Project: '+ref);}
        }
        push(['phase','',code,uid,label,'','','','','','','','','','','',extra.join('\n')]);
        continue;
      }
      const predecessors=links.map(link=>linkText(link,extra)).filter(Boolean).join(';');
      const progress=val(node,'PercentComplete'),rawDuration=val(node,'Duration'),milestone=val(node,'Milestone');
      const start=date(val(node,'Start'),notes),end=date(val(node,'Finish'),notes);
      let duration='';
      if(rawDuration){
        const h=hours(rawDuration,new Set()),days=typeof h==='number'&&minutes>0&&minutes<=1440?h*60/minutes:NaN;
        if(!start||!end){
          if(Number.isInteger(days)&&workingFormat(val(node,'DurationFormat')))duration=days;
          else if(!yes(milestone))notes.add(t('Controleer ontbrekende datums. De oorspronkelijke duur staat in de notities.','Check missing dates. Original durations are in the notes.','Fehlende Datumsangaben prüfen. Die ursprüngliche Dauer steht in den Notizen.'));
        }
        if(duration==='')extra.push('MS Project: Duration='+rawDuration);
      }
      push(['task','',code,uid,name,phases.at(-1)?.label||'',start,end,hours(val(node,'Work'),notes),milestone,predecessors,
        progress?progress+'%':'',hours(val(node,'ActualWork'),notes),hours(val(node,'RemainingWork'),notes),
        date(val(node,'Deadline'),notes),date(val(node,'ActualFinish'),notes),extra.join('\n'),duration]);
    }
    return {sheets:[sheet],suggestedTarget:'hierarchy'};
  }

  function spreadsheet(doc,file,notes,limits){
    const sheets=[],styles=new Map();
    const attr=(node,key)=>node?.getAttributeNS(SS,key)??node?.getAttribute(key)??'';
    const index=(str,next,max)=>{const n=str===''?next:Number(str);guard(Number.isInteger(n)&&n>=next&&n<=max);return n;};
    let total=0;
    for(const style of children(first(doc,'Styles'),'Style')){
      const fill=attr(first(style,'Interior'),'Color'),indent=Number(attr(first(style,'Alignment'),'Indent'));
      styles.set(attr(style,'ID'),{fill:/^#[0-9a-f]{6}$/i.test(fill)?fill:'',indent:Number.isInteger(indent)&&indent>0&&indent<=128?indent:0,format:attr(first(style,'NumberFormat'),'Format')});
    }
    const worksheets=children(doc,'Worksheet');
    guard(worksheets.length<=limits.maxSheets);
    for(const ws of worksheets){
      if(children(ws,'Table').length>1)invalid();
      const table=first(ws,'Table');
      if(!table)continue;
      let name=attr(ws,'Name')||'XML '+(sheets.length+1);
      if(name in Object.prototype)name='XML '+name;
      const sheet={name,sourceFile:file.name,sourceType:'spreadsheetml',rows:[],styleCells:[],warnings:[]};
      if(children(table,'Column').some(c=>yes(attr(c,'Hidden')))||ws.getElementsByTagNameNS('*','Visible').length)
        notes.add(t('Controleer verborgen kolommen en werkbladen.','Check hidden columns and worksheets.','Ausgeblendete Spalten und Tabellenblätter prüfen.'));
      let nextRow=1;
      const top=index(attr(table,'TopCell'),1,limits.maxRowsPerSheet)-1;
      const left=index(attr(table,'LeftCell'),1,limits.maxColumns)-1;
      for(const row of children(table,'Row')){
        const rowNo=top+index(attr(row,'Index'),nextRow,limits.maxRowsPerSheet-top),hidden=yes(attr(row,'Hidden')),values=Array(left).fill('');
        nextRow=rowNo-top+1;
        if(hidden)notes.add(t('Verborgen rijen zijn standaard uitgesloten.','Hidden rows are excluded by default.','Ausgeblendete Zeilen sind standardmäßig ausgeschlossen.'));
        for(const cell of children(row,'Cell')){
          const column=left+index(attr(cell,'Index'),values.length-left+1,limits.maxColumns-left)-1;
          const across=index(attr(cell,'MergeAcross'),0,limits.maxColumns-column-1);
          const down=index(attr(cell,'MergeDown'),0,limits.maxRowsPerSheet-rowNo);
          if(across||down)notes.add(t('Samengevoegde cellen behouden alleen hun eerste waarde.','Only the top-left value of merged cells is used.','Bei verbundenen Zellen wird nur der Wert oben links übernommen.'));
          const data=first(cell,'Data'),type=attr(data,'Type'),style=styles.get(attr(cell,'StyleID')||attr(row,'StyleID'));
          if(attr(cell,'Formula'))notes.add(t('Alleen opgeslagen formulewaarden worden gelezen. Controleer lege cellen.','Only cached formula results are read. Check blank cells.','Nur gespeicherte Formelergebnisse werden gelesen. Leere Zellen prüfen.'));
          if(type==='Error')notes.add(t('Controleer cellen met Excel-fouten.','Check cells containing Excel errors.','Zellen mit Excel-Fehlern prüfen.'));
          let value=data?.textContent||'';
          if(type==='Number'&&value.trim()&&Number.isFinite(Number(value))){
            value=Number(value);
            if(/^0{2,30}$/.test(style?.format)&&Number.isInteger(value)&&value>=0)value=String(value).padStart(style.format.length,'0');
          }else if(type==='DateTime')value=date(value.trim(),notes);
          else if(type==='Boolean'&&/^[01]$/.test(value))value=yes(value);
          if(style?.fill||style?.indent)sheet.styleCells.push({row:rowNo,column,fill:style.fill,indent:style.indent});
          while(values.length<=column+across)values.push('');
          values[column]=value;
        }
        total+=Math.max(1,values.length);guard(total<=limits.maxCells);
        sheet.rows.push({rowNo,values,hidden});
      }
      if(sheet.rows.length)sheets.push(sheet);
    }
    if(!sheets.length)invalid();
    return {sheets};
  }
  async function read(file){
    const limits=root.CWS_ExcelImport?.limits||{maxFileBytes:10*1024*1024,maxSheets:40,maxRowsPerSheet:100000,maxColumns:500,maxCells:500000};
    guard(file.size<=limits.maxFileBytes);
    const bytes=new Uint8Array(await file.arrayBuffer());guard(bytes.length<=limits.maxFileBytes);
    const codec=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
    let xml;
    try{xml=new TextDecoder(codec,{fatal:true}).decode(bytes);}catch{invalid();}
    if(/<!\s*(?:DOCTYPE|ENTITY)\b|<\?xml-stylesheet\b/i.test(xml))invalid();
    let count=0;for(let i=xml.indexOf('<');i!==-1;i=xml.indexOf('<',i+1))guard(++count<=1000000);
    const tree=new DOMParser().parseFromString(xml,'application/xml'),doc=tree.documentElement,notes=new Set();
    if(!doc||tree.getElementsByTagNameNS('*','parsererror').length)invalid();
    let book;
    if(doc.localName==='Project'&&(!doc.namespaceURI||doc.namespaceURI===MSP))book=project(doc,file,notes);
    else if(doc.localName==='Workbook'&&(!doc.namespaceURI||doc.namespaceURI===SS))book=spreadsheet(doc,file,notes,limits);
    else invalid();
    return {...book,fileName:file.name,notices:Array.from(notes)};
  }
  root.CWSImportExchange=Object.freeze({read});
})(window);
