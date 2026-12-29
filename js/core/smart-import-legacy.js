/* Excel binary files only. Do not send text files or HTML disguised as Excel
   through SheetJS' general-purpose format detection. */
(() => {
  'use strict';
  const lines={
    invalid:['Ongeldig of beveiligd XLS- of XLSB-bestand. Sla een onbeveiligde kopie op als XLSX.',
      'Invalid or protected XLS or XLSB file. Save an unprotected copy as XLSX.',
      'Ungültige oder geschützte XLS- oder XLSB-Datei. Speichere eine ungeschützte Kopie als XLSX.'],
    timeout:['Het lezen duurt te lang. Splits de werkmap of gebruik XLSX.',
      'Reading took too long. Split the workbook or use XLSX.',
      'Das Einlesen dauert zu lange. Teile die Arbeitsmappe auf oder verwende XLSX.'],
    load:['De lokale Excel-lezer kon niet starten. Probeer het opnieuw.',
      'The local Excel reader could not start. Try again.',
      'Der lokale Excel-Import konnte nicht gestartet werden. Versuche es erneut.'],
    cached:['Controleer de opgeslagen Excel-waarden en datums. Macro’s en formules worden niet uitgevoerd. Kleuren, objecten en voorwaardelijke opmaak worden niet overgenomen.',
      'Check stored Excel values and dates. Macros and formulas are not executed. Colours, objects and conditional formatting are not imported.',
      'Prüfe die gespeicherten Excel-Werte und Datumsangaben. Makros und Formeln werden nicht ausgeführt. Farben, Objekte und bedingte Formatierungen werden nicht übernommen.'],
    error:['Herstel de foutwaarden in de spreadsheet en sla de berekende resultaten opnieuw op.',
      'Fix spreadsheet errors and save the calculated results again.',
      'Korrigiere die Fehler in der Tabelle und speichere die berechneten Ergebnisse erneut.'],
    hidden:['Controleer verborgen rijen, kolommen en bladen in de bron.',
      'Check hidden rows, columns and sheets in the source.',
      'Prüfe ausgeblendete Zeilen, Spalten und Tabellen in der Quelle.'],
    merged:['Controleer samengevoegde cellen. De waarde staat in de eerste cel.',
      'Check merged cells. The first cell holds the value.',
      'Prüfe verbundene Zellen. Der Wert steht in der ersten Zelle.'],
    time:['Controleer tijdstippen apart. CWS gebruikt de kalenderdatum.',
      'Review times separately. CWS uses the calendar date.',
      'Prüfe Uhrzeiten separat. CWS verwendet das Kalenderdatum.']
  };
  const msg=k=>k==='SOURCE_LIMIT'?k:(lines[k]||lines.invalid)[({en:1,de:2})[window.CWSLocale?.get?.()]||0];
  async function read(file){
    const bounds=window.CWS_ExcelImport.limits;
    if(!file?.size||!(/\.xlsb?$/i.test(file.name)))throw Error(msg('invalid'));
    if(file.size>bounds.maxFileBytes)throw Error('SOURCE_LIMIT');
    const type=file.name.toLowerCase().endsWith('.xlsb')?'xlsb':'xls';
    const buffer=await file.arrayBuffer(),bytes=new Uint8Array(buffer);
    const signature=type==='xls'?[208,207,17,224,161,177,26,225]:[80,75,3,4];
    if(!signature.every((n,i)=>bytes[i]===n))throw Error(msg('invalid'));
    if(type==='xlsb'){
      try{
        const zip=await window.CWS_ExcelImport.readZip(buffer);
        if(!zip.entries['xl/workbook.bin']||!zip.entries['[Content_Types].xml']||zip.entries['xl/workbook.xml'])throw Error();
        // Preflight expanded sizes in bounded streams before the binary reader.
        for(const name of Object.keys(zip.entries))await zip.getBytes(name);
      }catch(e){throw Error(msg(e.message==='SOURCE_LIMIT'?'SOURCE_LIMIT':'invalid'));}
    }
    const result=await new Promise((resolve,reject)=>{
      let worker;
      try{worker=new Worker('/assets/import-sheetjs/reader.js?v=1');}
      catch{reject(Error(msg('load')));return;}
      const done=(code,value)=>{
        clearTimeout(timer);
        worker.terminate();
        if(code)reject(Error(msg(code)));else resolve(value);
      };
      const timer=setTimeout(()=>done('timeout'),20000);
      worker.onerror=worker.onmessageerror=()=>done('load');
      worker.onmessage=({data})=>done(data.error,data);
      try{worker.postMessage({buffer,type,bounds},[buffer]);}catch{done('load');}
    });
    for(const sheet of result.sheets)sheet.sourceFile=file.name;
    return {fileName:file.name,sheets:result.sheets,notices:result.notes.map(msg)};
  }
  window.CWSImportLegacy=Object.freeze({read});
})();
