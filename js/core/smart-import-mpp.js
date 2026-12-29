(() => {
  'use strict';
  const t=(nl,en,de)=>({en,de})[window.CWSLocale?.get?.()]||nl;
  const fail=()=>Error(t('Geen leesbaar MPP14-project. Sla het in Microsoft Project op als XML en probeer opnieuw.',
    'Could not read this MPP14 file. Save it as XML in Microsoft Project and retry.',
    'MPP14-Datei nicht lesbar. In Microsoft Project als XML speichern und erneut versuchen.'));
  async function read(file){
    if(file.size>10*1024*1024)throw Error('SOURCE_LIMIT');
    const bytes=await file.arrayBuffer();
    const parser=new Worker('/js/core/smart-import-mpp-worker.js?v=20261229-1',{type:'module'});
    let timer, result;
    try{
      result=await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(fail()),25000);
        parser.onerror=()=>reject(fail());
        parser.onmessage=e=>resolve(e.data);
        parser.postMessage({bytes,name:file.name},[bytes]);
      });
    }finally{clearTimeout(timer);parser.terminate();}
    if(result.failure==='password_protected')throw Error(t('Dit project is beveiligd. Gebruik een onbeveiligde XML-export.','This project is protected. Use an unprotected XML export.','Geschütztes Projekt. Ungeschützten XML-Export verwenden.'));
    if(result.failure==='SOURCE_LIMIT')throw Error('SOURCE_LIMIT');
    if(!result.xml)throw fail();
    // Use identical date, phase, dependency, preview and write semantics for XML and MPP.
    const book=await window.CWSImportExchange.read(new File([result.xml],file.name,{type:'application/xml'}));
    book.notices.push(t('Controleer koppelingen met andere projecten. Externe taken kunnen als gewone regels verschijnen. CWS maakt geen verbinding met een ander project.',
      'Check cross-project links. External tasks may appear as ordinary rows. CWS does not connect to another project.',
      'Projektübergreifende Verknüpfungen prüfen. Externe Vorgänge können als normale Zeilen erscheinen. CWS verbindet sich nicht mit anderen Projekten.'));
    if(result.issues.length)book.notices.unshift(t('De MPP-lezer meldt afwijkingen. Controleer taken en relaties met het origineel.','The MPP reader reported issues. Check tasks and links against the original.','MPP-Lesemeldungen. Vorgänge und Abhängigkeiten mit dem Original vergleichen.')+' ('+result.issues.join(', ')+')');
    if(result.assignments)book.notices.push(t('Medewerkers en middelen staan als tekst in de taaknotities. Er is geen capaciteit geboekt.','Resource names are listed in task notes. No capacity has been booked.','Ressourcennamen stehen in Vorgangsnotizen. Keine Kapazität gebucht.'));
    if(result.unsupportedNotes)book.notices.push(t('Niet alle opgemaakte notities zijn leesbaar. Controleer de bron.','Some rich-text notes could not be read. Check the original.','Einige formatierte Notizen sind nicht lesbar. Quelle prüfen.'));
    return window.CWSPlanningExport?.restoreMpp?.(book,file)??book;
  }
  window.CWSImportMPP=Object.freeze({read});
})();
