/* One machine-readable row contract across spreadsheet and plain text formats.
   The worker receives only the rows of the selected project, never the app state. */
(() => {
  'use strict';
  const columns=['Row type','Project number','Project name','Task ID','Task','Phase','Start date','End date',
    'Total hours','Milestone','Predecessors','Percent complete','Status','Department','Notes','Duration'];
  const mime={
    xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xls:'application/vnd.ms-excel',
    xlsb:'application/vnd.ms-excel.sheet.binary.macroEnabled.12',xlsm:'application/vnd.ms-excel.sheet.macroEnabled.12',
    xltx:'application/vnd.openxmlformats-officedocument.spreadsheetml.template',xltm:'application/vnd.ms-excel.template.macroEnabled.12',
    xml:'application/xml',ods:'application/vnd.oasis.opendocument.spreadsheet',fods:'application/vnd.oasis.opendocument.spreadsheet-flat-xml',
    csv:'text/csv',tsv:'text/tab-separated-values',psv:'text/plain',txt:'text/plain',
    json:'application/json',jsonl:'application/x-ndjson',ndjson:'application/x-ndjson'
  };
  const separators={csv:';',tsv:'\t',psv:'|',txt:'\t'};
  const matches=sheet=>sheet?.rows?.[0]?.values?.length===columns.length&&
    columns.every((name,i)=>sheet.rows[0].values[i]===name)&&sheet.rows?.[1]?.values?.[0]==='project';
  const msg=(data,nl,en,de)=>({en,de})[data.lang]||nl;
  const text=v=>String(v??'');
  const norm=s=>s.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const unsafe=/^[\s\u0000-\u001f\u200b-\u200f\ufeff]*[=+\-@＝＋－＠]/u;
  function rows(data){
    const p=data.project,labels=new Set(data.tasks.map(task=>norm(text(task.name))));
    const ids=new Map(),used=new Set();
    for(const task of data.tasks){
      const id=text(task.id),source=text(task.sourceId).trim();
      if(!id||ids.has(id))throw Error(msg(data,'Controleer de taaknummers.','Check task IDs.','Vorgangsnummern prüfen.'));
      let code=source||id;
      if(!norm(code)||unsafe.test(code)||/[,;\r\n]/.test(code)||used.has(norm(code))||labels.has(norm(code))){
        code='CWS-'+id;
        while(used.has(norm(code))||labels.has(norm(code)))code='CWS-'+code;
      }
      ids.set(id,code);used.add(norm(code));
    }
    const root=columns.map(()=>'');
    root[0]='project';root[1]=text(p.nr);root[2]=text(p.name);root[6]=text(p.start);root[7]=text(p.end);
    const result=[columns.slice(),root];
    for(const item of data.tasks){
      const phase=item.type==='phase';
      const predecessors=(item.links||[]).map(link=>{
        const code=ids.get(text(link.id)),relation=link.type||'FS',lag=Number(link.lag||0);
        if(!code||!['FS','SS','FF','SF'].includes(relation)||!Number.isInteger(lag))throw Error(msg(data,
          'Controleer de voorgangers.','Check the predecessor links.','Vorgänger prüfen.'));
        return code+relation+(lag>0?'+'+lag:lag?String(lag):'');
      }).join(';');
      result.push([phase?'phase':'task','','',ids.get(text(item.id)),text(item.name),phase?'':text(item.phase),
        phase?'':text(item.start),phase?'':text(item.end),phase?'':item.hours??'',phase?'':item.milestone?'1':'0',
        phase?'':predecessors,phase||item.progress==null||item.progress===''?'':item.progress+'%',
        phase?'':text(item.status),text(item.department),text(item.notes),phase?'':item.milestone?0:item.duration??'']);
    }
    let size=0;
    for(const row of result)for(const value of row){
      if(typeof value==='number'&&!Number.isFinite(value))throw Error(msg(data,'Controleer de getallen.','Check numeric values.','Zahlen prüfen.'));
      if(typeof value!=='string')continue;
      size+=value.length;
      if(size>24*1024*1024||value.length>32767||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(value))
        throw Error(msg(data,'Controleer de lengte en inhoud van de tekstvelden.','Check text field lengths and contents.','Länge und Inhalt der Textfelder prüfen.'));
    }
    return result;
  }
  function delimited(data,table,separator){
    let protectedText=false;
    const escape=value=>{
      let encoded=text(value);
      if(typeof value==='number'){
        // Three decimal places are otherwise indistinguishable from groups of thousands.
        if(/^[1-9]\d{0,2}\.\d{3}$/.test(encoded))encoded+='0';
        if(data.lang!=='en')encoded=encoded.replace('.',',');
      }else if(unsafe.test(encoded)||/^[\r\n\t]/.test(encoded)){
        protectedText=true;encoded="'"+encoded;
      }
      return '"'+encoded.replace(/"/g,'""')+'"';
    };
    const body=table.map(row=>row.map(escape).join(separator)).join('\r\n');
    if(protectedText)data.warnings?.push(msg(data,
      'Tekst die als formule kan starten heeft een apostrof gekregen. Kies XLSX voor ongewijzigde tekst.',
      'An apostrophe was added to potential formulas. Use XLSX to keep the original text.',
      'Mögliche Formeln wurden mit einem Apostroph geschützt. Für unveränderten Text XLSX wählen.'));
    return '\uFEFF'+body+'\r\n';
  }
  function workbook(format,table,data){
    return new Promise((resolve,reject)=>{
      const worker=new Worker('/assets/import-sheetjs/writer.js?v=20261229-1');
      function finish(result){
        clearTimeout(timer);worker.terminate();
        if(result instanceof ArrayBuffer&&result.byteLength)resolve(result);
        else reject(Error(msg(data,'Werkmap aanmaken mislukt. Controleer de grootte en kies zo nodig CSV.',
          'Could not create the workbook. Check its size or use CSV.',
          'Arbeitsmappe konnte nicht erstellt werden. Größe prüfen oder CSV wählen.')));
      }
      const timer=setTimeout(()=>finish(null),30000);
      worker.onerror=worker.onmessageerror=()=>finish(null);
      worker.onmessage=event=>finish(event.data);
      try{worker.postMessage({format,table});}catch{finish(null);}
    });
  }
  async function write(format,data){
    if(!Object.hasOwn(mime,format))throw Error(msg(data,'Onbekend formaat.','Unknown format.','Unbekanntes Format.'));
    const table=rows(data);
    if(format==='xls'&&table.some(row=>row.some(v=>typeof v==='string'&&v.length>4000)))throw Error(msg(data,
      'Een cel bevat meer dan 4.000 tekens. Kies XLSX om de volledige tekst mee te nemen.',
      'A cell contains more than 4,000 characters. Select XLSX to keep all text.',
      'Eine Zelle enthält mehr als 4.000 Zeichen. Für den vollständigen Text XLSX wählen.'));
    let bytes;
    if(Object.hasOwn(separators,format))bytes=delimited(data,table,separators[format]);
    else if(['json','jsonl','ndjson'].includes(format)){
      const records=table.slice(1).map(row=>Object.fromEntries(columns.map((key,i)=>[key,row[i]])));
      bytes=format==='json'?JSON.stringify(records,null,2):records.map(row=>JSON.stringify(row)).join('\n')+'\n';
    }else bytes=await workbook(format,table,data);
    const blob=new Blob([bytes],{type:mime[format]+(typeof bytes==='string'?';charset=utf-8':'')});
    if(blob.size>10485760||table.length>5001)data.warnings?.push(msg(data,
      'Splits grote planningen voor herimport in CWS op in maximaal 10 MB en 5.000 regels per bestand.',
      'For reimport into CWS, split larger schedules into files of up to 10 MB and 5,000 rows.',
      'Zur erneuten Einfuhr in CWS große Pläne in Dateien mit höchstens 10 MB und 5.000 Zeilen aufteilen.'));
    return blob;
  }
  window.CWSExportOffice=Object.freeze({write,matches});
})();
