/* Select a bounded, local reader. Imported strings stay data until review. */
(() => {
  'use strict';
  const lang=(nl,en,de)=>({en,de})[window.CWSLocale?.get?.()]||nl;
  const accepted='.xlsx,.xlsm,.xltx,.xltm,.xls,.xlsb,.csv,.tsv,.txt,.psv,.xml,.mpp,.xer,.pmxml,.pp,.gan,.ods,.fods,.pdf,.json,.jsonl,.ndjson,.png,.jpg,.jpeg,.webp,.heic,.heif';
  function jsonSheet(text,name,lines){
    const error=()=>Error(lang('Gebruik een JSON-lijst met platte regels of één object per regel.','Use a JSON array of flat records or one object per line.','Eine JSON-Liste mit flachen Datensätzen oder ein Objekt je Zeile verwenden.'));
    let records;
    try{records=lines?text.split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s)):JSON.parse(text);}
    catch{throw error();}
    if(!Array.isArray(records)||!records.length)throw error();
    if(records.length>5000)throw Error('SOURCE_LIMIT');
    const keys=new Set();
    for(const row of records){
      if(!row||Array.isArray(row)||typeof row!=='object'||!Object.keys(row).length)throw error();
      for(const [key,value] of Object.entries(row)){
        if(!key.trim()||key.length>512||key in Object.prototype||value!=null&&typeof value==='object'||typeof value==='number'&&(!Number.isFinite(value)||Number.isInteger(value)&&!Number.isSafeInteger(value)))throw error();
        keys.add(key);if(keys.size>500||keys.size*(records.length+1)>500000)throw Error('SOURCE_LIMIT');
      }
    }
    const header=Array.from(keys);
    return {name,sourceType:'json',sourceFile:name,rows:[{rowNo:1,values:header},...records.map((r,i)=>({rowNo:i+2,values:header.map(key=>Object.hasOwn(r,key)?r[key]??'':'')}))]};
  }
  async function textFile(file,ext){
    const bytes=new Uint8Array(await file.arrayBuffer()),notices=[];
    const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
    let text;
    try{text=new TextDecoder(encoding,{fatal:true}).decode(bytes);}catch{
      if(encoding!=='utf-8'||/json/.test(ext))throw Error(lang('Controleer de tekstcodering.','Check the text encoding.','Textkodierung prüfen.'));
      text=new TextDecoder('windows-1252').decode(bytes);
      notices.push(lang('Gelezen als Windows-1252. Controleer accenten en speciale tekens.','Read as Windows-1252. Review special characters.','Als Windows-1252 gelesen. Sonderzeichen prüfen.'));
    }
    if(/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text))throw Error(lang('Geen leesbaar tekstbestand.','Not a readable text file.','Keine lesbare Textdatei.'));
    const sheet= /json/.test(ext) ? jsonSheet(text,file.name,ext!=='json') :
      {...window.CWSSmartImportModel.paste(text.replace(/^\uFEFF/,'')),name:file.name,sourceType:'csv',sourceFile:file.name};
    if(!sheet.rows.length)throw Error(lang('Het bestand is leeg.','The file is empty.','Die Datei ist leer.'));
    return {fileName:file.name,sheets:[sheet],notices};
  }
  async function primavera(file){
    const book=await window.CWSImportPrimavera.read(file);
    return window.CWSExportKeys?window.CWSExportKeys.restore(book,file):book;
  }
  async function read(file){
    if(file.size>10*1024*1024)throw Error('SOURCE_LIMIT');
    const ext=file.name.split('.').pop().toLowerCase();
    if(['csv','tsv','txt','psv','json','jsonl','ndjson'].includes(ext))return textFile(file,ext);
    if(['ods','fods'].includes(ext))return window.CWSImportOpen.read(file);
    if(['xls','xlsb'].includes(ext))return window.CWSImportLegacy.read(file);
    if(ext==='pp'||ext==='gan'){
      const book=await window.CWSImportAsta.read(file);
      return ext==='gan'&&window.CWSExportKeys?window.CWSExportKeys.restore(book,file):book;
    }
    if(ext==='xer'||ext==='pmxml')return primavera(file);
    if(ext==='xml'){
      const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer());
      const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
      const source=new TextDecoder(encoding).decode(bytes).replace(/<!--[\s\S]*?-->/g,'');
      if(/<(?:[\w.-]+:)?APIBusinessObjects\b/.test(source))return primavera(file);
      const book=await window.CWSImportExchange.read(file);
      return window.CWSExportKeys?window.CWSExportKeys.restore(book,file):book;
    }
    if(ext==='mpp')return window.CWSImportMPP.read(file);
    if(ext==='pdf')return window.CWSImportPDF.read(file);
    if(ext==='xlsx')return window.CWS_ExcelImport.parseWorkbook(file);
    if(['xlsm','xltx','xltm'].includes(ext)){
      // The OOXML reader extracts cell data only. Never invoke Excel, VBA or calculations.
      const book=await window.CWS_ExcelImport.parseWorkbook(new File([file],file.name+'.xlsx'));
      book.fileName=file.name;
      for(const s of book.sheets)s.sourceFile=file.name;
      book.notices=[lang('Alleen opgeslagen celwaarden worden gelezen. Controleer formules en macrovelden.','Only cached cell values are read. Check formulas and macro fields.','Nur gespeicherte Zellwerte werden gelesen. Formeln und Makrofelder prüfen.')];
      return book;
    }
    throw Error(lang('Onbekend formaat. Exporteer als XLSX, CSV of Project XML.','Unknown format. Export as XLSX, CSV or Project XML.','Unbekanntes Format. Als XLSX, CSV oder Project XML exportieren.'));
  }
  window.CWSImportFormats=Object.freeze({read,accepted});
})();
