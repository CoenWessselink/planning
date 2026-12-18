/* One reviewable import transaction, reusing the bounded native XLSX reader. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s},t=s=>L.t(s),M=window.CWSSmartImportModel;
  if(!M)return;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const copy=v=>JSON.parse(JSON.stringify(v)),dict=()=>Object.create(null);
  const codes={OCR_REVIEW_REQUIRED:'Controleer de gemarkeerde waarde aan de hand van de bronafbeelding.',OCR_LAYOUT_REVIEW_REQUIRED:'Controleer de kolomindeling van deze afbeelding.',RESOURCE_TYPE_UNKNOWN:'Kies het soort resource: medewerker, middel, machine, voertuig of werkplek.',DUPLICATE_MAPPING:'Een CWS-veld is aan meerdere kolommen gekoppeld. Kies één bronkolom.',HOURS_DATES_REQUIRED:'Uren per dag vereisen een geldige start- en einddatum.',YEAR_REQUIRED:'Bevestig het jaar bij weeknummers en korte datums.',DATE_INVALID:'Ongeldige datum. Gebruik dag-maand-jaar of jaar-maand-dag.',HOURS_INVALID:'Uren moeten een geldig getal van nul of hoger zijn.',HOURS_UNIT_REQUIRED:'Kies of de uren per dag of een totaal zijn.',END_BEFORE_START:'Einddatum ligt vóór de startdatum.',GROUP_CONFIRM:'Bevestig de projectgroep boven deze taak.',DUPLICATE_SOURCE:'Dezelfde identiteit komt dubbel voor in de bron.',PROJECT_REQUIRED:'Projectnaam of projectnummer ontbreekt.',TASK_REQUIRED:'Taaknaam ontbreekt.',PERSON_REQUIRED:'Naam van medewerker of middel ontbreekt.',PROJECT_AMBIGUOUS:'Meerdere projecten komen overeen. Kies het bedoelde project.',PROJECT_MATCH_REQUIRED:'Koppel deze taak aan een bestaand project.',TASK_AMBIGUOUS:'Meerdere taken komen overeen. Gebruik een unieke taak-ID.',TASK_DATES_REQUIRED:'Vul voor een nieuwe geplande taak start en einde in.',NO_WORKDAYS:'Deze periode bevat geen werkbare dagen.',PREDECESSOR_INVALID:'Voorganger ontbreekt, is dubbelzinnig of verwijst naar de taak zelf.',DEPENDENCY_CYCLE:'De voorgangers vormen een kring.',PERSON_AMBIGUOUS:'Meerdere medewerkers of middelen komen overeen.',RESOURCE_CREATE_CONFIRM:'Bevestig het bewust aanmaken van nieuwe resources.',EMAIL_INVALID:'Het e-mailadres is ongeldig.',IMPORT_CONFLICT:'De betreffende gegevens zijn gewijzigd. Controleer het voorbeeld opnieuw.',PASTE_QUOTES:'Een aanhalingsteken in de geplakte cellen is niet afgesloten.',SOURCE_LIMIT:'De bron overschrijdt de importlimiet.',PLAN_INVALID:'Het importvoorstel bevat nog fouten.'};
  const message=e=>t(codes[e?.code||e?.message]||e?.message||String(e))+(e?.field?' · '+fieldLabel(e.field):'');
  Object.assign(codes,{PHASE_AMBIGUOUS:'Meerdere fasen komen overeen. Maak de fasenaam uniek.',TARGET_INVALID:'Kies een ondersteund importdoel.',UNSAFE_FIELD:'Deze veldkoppeling is niet toegestaan.',SOURCE_RANGE_INVALID:'Gebruik een geldig celbereik, bijvoorbeeld A1:H40.',SOURCE_ROW_REVIEW_REQUIRED:'Controleer deze totaalregel of aantekening en kies bewust of je deze overslaat.',TABLE_BLOCK_REQUIRED:'Hier begint een andere tabel. Kies het juiste bereik of bekijk de tabelblokken afzonderlijk.',UNMAPPED_COLUMNS:'Koppel de onbekende kolommen of bevestig dat je deze overslaat.',SOURCE_PREAMBLE_REVIEW:'Controleer de regels boven de koprij voordat je deze overslaat.'});
  Object.assign(codes,{FIELD_TARGET_UNSUPPORTED:'Dit veld past niet bij dit importdoel. Kies het juiste doel, sla de kolom bewust over of bewaar deze als eigen veld.',STATUS_UNRECOGNIZED:'Deze status is niet eenduidig. Kies een herkenbare status of bewaar de waarde als eigen veld.',COMPLETED_STATUS_REVIEW:'Afgerond werk wordt niet automatisch heropend. Sla de statuswijziging bewust over of pas de bron aan.'});
  Object.assign(codes,{DURATION_INVALID:'Duur moet een heel aantal dagen van nul tot 3660 zijn.',DURATION_UNIT_REQUIRED:'Kies of de duur werkdagen volgens de bedrijfskalender of kalenderdagen betekent.',DURATION_RANGE_CONFLICT:'De opgegeven duur past niet bij de start- en einddatum. Controleer de bron en de gekozen dagtelling.',DURATION_ANCHOR_CLOSED:'Het opgegeven begin of einde is gesloten in de bedrijfskalender. Kies bewust een werkbare datum of kalenderdagen.',MILESTONE_RANGE_CONFLICT:'Een mijlpaal van nul dagen moet op één datum liggen.',MILESTONE_HOURS_CONFLICT:'Een mijlpaal heeft geen benodigde werkuren. Controleer duur en uren afzonderlijk.',PERSON_COUNT_REQUIRED:'Vul een heel aantal personen van één of meer in.',PERSON_DAY_HOURS_REQUIRED:'Koppel uren per persoon per werkdag van nul tot 24, of kies die betekenis voor de urenbron.',UNIT_PERIOD_REQUIRED:'Koppel een geldige periode of een bevestigd aantal werkdagen voor de urenberekening.',HOURS_FORMULA_CONFLICT:'Het brontotaal wijkt af van personen × uren per werkdag × werkdagen. Kies de juiste bronwaarden; het totaal wordt niet stil overschreven.',DERIVED_VALUES_CONFIRM:'Controleer en bevestig de voorgestelde datums en berekende mensuren.'});
  const fieldLabel=id=>t(id==='customFields'?'Eigen velden':M.fields.find(f=>f.id===id)?.label||id);
  const steps=['Bron kiezen','Herkenning','Gegevens koppelen','Voorbeeld controleren','Import bevestigen'];
  const targets={projects:'Projecten',tasks:'Projecttaken',resources:'Medewerkers en middelen',board:'Vrij planbord',auto:'Laat CWS voorstellen'};
  let dialog,session,lastApplied,previewReader;
  const api=()=>window.CWS;
  const $=selector=>dialog.querySelector(selector);
  const canEditTarget=target=>{
    const user=api()?.getCurrentUser?.()||api()?.getState?.()?.user||{};
    if(user.accessScope==='projects'||window.CWSCompany?.get?.()?.supportSession)return false;
    return target==='resources'?api()?.hasPermission?.('admin_settings')||user.role==='admin':api()?.hasPermission?.(target==='projects'?'edit_projects':'edit_planning')||user.role==='admin';
  };
  const targetFor=sheet=>session.sheetTargets[sheet.name]||(session.target==='auto'?M.suggestTarget(sheet,analyze(sheet)):session.target);
  const selectedTargets=()=>[...new Set(selectedSheets().map(targetFor))];
  const canEdit=()=>selectedTargets().every(canEditTarget);
  const hasTarget=(plan,target)=>plan?.target===target||plan?.targets?.includes(target);
  function targetChoice(sheet){return '<label>'+esc(t('Doel voor dit werkblad of tabelblok'))+'<select data-si-sheet-target="'+esc(sheet.name)+'">'+Object.entries(targets).filter(([id])=>id!=='auto').map(([id,label])=>'<option value="'+id+'" '+(targetFor(sheet)===id?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label>';}
  function error(value=''){$('[data-si-error]').textContent=value;}
  function invalidateDerived(){session.derivedConfirmed=false;const input=dialog?.querySelector('[data-si-option="derivedConfirmed"]');if(input)input.checked=false;}
  function open(){
    if(dialog?.isConnected){dialog.focus();return;}
    session={step:1,workbook:null,sheets:[],fileName:'',target:'projects',year:new Date().getFullYear(),yearConfirmed:false,inheritGroups:false,createResources:false,mode:'both',mappings:dict(),sheetTargets:dict(),headers:dict(),selection:dict(),sourcePages:dict(),originals:dict(),ignoreRows:dict(),ignoreColumns:dict(),preambleConfirmed:dict(),resultPage:0,imageLayoutConfirmed:dict(),projectMatches:dict(),updateFields:[...M.fields.map(f=>f.id),'customFields'],clearFields:[],plan:null,busy:false,pending:false,profiles:copy(api()?.getState?.()?.settings?.excelImportProfiles||[])};
    const css=document.createElement('link');css.rel='stylesheet';css.href='/css/smart-import.css?v=20261217-complete-r08';if(!document.querySelector('[data-si-style]')){css.dataset.siStyle='';document.head.append(css);}
    dialog=document.createElement('dialog');dialog.className='cws-smart-import';dialog.setAttribute('aria-label',t('Slim importeren'));
    dialog.innerHTML='<header class="dialog-header"><h2>'+esc(t('Slim importeren'))+'</h2><button type="button" data-si-close aria-label="'+esc(t('Sluiten'))+'">×</button></header><ol></ol><main></main><div class="si-error" data-si-error role="alert"></div><footer><button type="button" data-si-back>'+esc(t('Vorige'))+'</button><button type="button" data-si-close>'+esc(t('Annuleren'))+'</button><button type="button" class="primary" data-si-next></button></footer>';
    document.body.append(dialog);dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelectorAll('[data-si-close]').forEach(b=>b.onclick=close);$('[data-si-back]').onclick=()=>{session.step=Math.max(1,session.step-1);render();};
    $('[data-si-next]').onclick=async()=>{error();if(session.busy)return;try{if(session.step===5){await commit();return;}if(session.step===1&&!session.workbook)throw Error(t('Kies een bestand of plak cellen.'));if(session.step===3&&!canEdit(session.target))throw Error(t('Je hebt geen rechten voor dit importdoel.'));session.step++;render();}catch(e){error(message(e));}};
    render();
  }
  function close(){if(session.busy)return;previewReader?.destroy();previewReader=null;void window.CWSSmartImportImages?.release();dialog?.close();dialog?.remove();dialog=null;}
  function selectedSheets(){return session.workbook?.sheets?.filter(sheet=>session.sheets.includes(sheet.name))||[];}
  function analyze(sheet){
    const a=M.recognize(sheet,{headerRow:session.headers[sheet.name]??null});
    if(session.mappings[sheet.name])a.mapping=session.mappings[sheet.name];return a;
  }
  function profileKey(sheet){return M.recognize(sheet).signature;}
  function allRecords(){
    const records=selectedSheets().flatMap(sheet=>{
      const a=analyze(sheet),result=M.records(sheet,a,sheetOptions(sheet,a));
      for(const row of result.records){row.target=targetFor(sheet);row.identityKey=row.key;row.key=sheet.name+':'+row.key;row.selected=session.selection[sheet.name+':'+row.source.row]!==false;row.issues=row.issues.filter(i=>i.code!=='DUPLICATE_SOURCE');if(row.source.imageId&&!session.imageLayoutConfirmed[row.source.imageId])row.issues.push({code:'OCR_LAYOUT_REVIEW_REQUIRED'});}
      return result.records;
    });
    const seen=new Set();for(const row of records.filter(r=>r.selected)){if(row.target!=='board'&&seen.has(row.identityKey))row.issues.push({code:'DUPLICATE_SOURCE'});seen.add(row.identityKey);}return records;
  }
  function sheetOptions(sheet,a=analyze(sheet)){return {...session,target:targetFor(sheet),requireCoverage:true,fileName:session.fileName,mapping:a.mapping,calendar:api().getState()?.settings?.calendar,ignoreRows:session.ignoreRows[sheet.name]||[],ignoreColumns:session.ignoreColumns[sheet.name]||[],preambleConfirmed:session.preambleConfirmed[sheet.name]===true};}
  function coverageView(sheet){
    const a=analyze(sheet),report=M.coverage(sheet,a,sheetOptions(sheet,a)),unmapped=a.proposals.filter(p=>!a.mapping[p.column]&&sheet.rows.some(row=>row.rowNo>a.headerRow&&String(row.values[p.column]??'').trim())),review=report.entries.filter(row=>['total','note','different-header'].includes(row.kind)),blocks=M.findBlocks(sheet);
    return '<details class="si-coverage" open><summary>'+esc(t('Dekkingsrapport'))+' · '+esc(sheet.name)+'</summary><p>'+esc(t('Koprij'))+': '+a.headerRow+' · '+report.repeatedHeaders+' '+esc(t('herhaalde koprijen'))+' · '+report.hidden+' '+esc(t('verborgen rijen overgeslagen'))+'</p>'+(report.preamble?'<label><input type="checkbox" data-si-preamble="'+esc(sheet.name)+'" '+(session.preambleConfirmed[sheet.name]?'checked':'')+'> '+report.preamble+' '+esc(t('regels boven de koprij gecontroleerd en bewust overslaan'))+'</label>':'')+unmapped.map(p=>'<label><input type="checkbox" data-si-ignore-column="'+p.column+'" data-sheet="'+esc(sheet.name)+'" '+((session.ignoreColumns[sheet.name]||[]).includes(p.column)?'checked':'')+'> '+esc(t('Kolom bewust overslaan'))+': '+esc(p.label||M.columnName(p.column))+'</label>').join('')+review.map(row=>'<label><input type="checkbox" data-si-ignore-row="'+row.row+'" data-sheet="'+esc(sheet.name)+'" '+((session.ignoreRows[sheet.name]||[]).includes(row.row)?'checked':'')+'> '+esc(t('Rij bewust overslaan'))+' '+row.row+': '+esc(row.label)+(row.kind==='different-header'?' · '+esc(t('Andere tabelkop')):'')+'</label>').join('')+'<div class="si-grid"><label>'+esc(t('Oriëntatie'))+'<select data-si-orientation="'+esc(sheet.name)+'"><option value="rows">'+esc(t('Regels onder elkaar'))+'</option><option value="columns" '+(sheet.sourceShape?.transpose?'selected':'')+'>'+esc(t('Regels naast elkaar (transponeren)'))+'</option></select></label><label>'+esc(t('Celbereik, optioneel'))+'<input data-si-range="'+esc(sheet.name)+'" value="'+esc(sheet.sourceShape?.range||'')+'" placeholder="A1:H40"></label></div><button type="button" data-si-shape="'+esc(sheet.name)+'">'+esc(t('Indeling toepassen'))+'</button>'+(blocks.length>1?'<p>'+blocks.length+' '+esc(t('mogelijke tabelblokken gevonden'))+'</p><button type="button" data-si-blocks="'+esc(sheet.name)+'">'+esc(t('Tabelblokken afzonderlijk bekijken'))+'</button>':'')+'</details>';
  }
  function boardPlan(){
    if(selectedSheets().length!==1)throw Error(t('Kies één werkblad voor een vrij planbord.'));
    const sheet=selectedSheets()[0],a=analyze(sheet),source=sheet.rows.filter(r=>r.rowNo>a.headerRow&&session.selection[sheet.name+':'+r.rowNo]!==false);
    if(source.length>5000||a.proposals.length>256)throw Error('SOURCE_LIMIT');
    const columns=a.proposals.map((p,i)=>({id:'c'+i,name:p.label||String(i+1)}));
    const rows=source.map(row=>({id:'r'+row.rowNo,cells:Object.fromEntries(columns.map((c,i)=>[c.id,String(row.values[i]??'')]))}));
    const records=allRecords().filter(row=>row.selected),errors=records.flatMap(row=>row.issues.map(issue=>({...issue,source:row.source})));
    return {ok:errors.length===0,target:'board',counts:{add:rows.length,update:0,skip:0},errors,items:records.map(row=>({key:row.key,source:row.source,action:'add',diff:[],issues:row.issues})),document:{view:'list',columns,rows,merges:[]}};
  }
  function preview(){
    if(!session.sheets.length)throw Error(t('Selecteer minstens één werkblad.'));
    const rows=allRecords();if(rows.filter(row=>row.selected).length>5000)throw Error('SOURCE_LIMIT');
    const targets=selectedTargets();if(targets.includes('board')&&targets.length>1)throw Error(t('Importeer een vrij bord afzonderlijk van projecten, taken en resources.'));
    const plan=targets[0]==='board'?boardPlan():M.buildCombinedPlan(api().getState(),rows,session);
    session.rows=rows;session.plan=plan;session.version=api().getRemoteVersion?.();return plan;
  }
  const readerScripts=new Map();
  function script(src){if(readerScripts.has(src))return readerScripts.get(src);const promise=new Promise((resolve,reject)=>{const node=document.createElement('script');node.src=src;node.onload=resolve;node.onerror=()=>{readerScripts.delete(src);node.remove();reject(Error(t('Het Ganttvoorbeeld kon niet worden geladen.')));};document.head.append(node);});readerScripts.set(src,promise);return promise;}
  async function ganttPreview(){
    const host=$('[data-si-gantt]'),plan=session.plan;if(!host||!plan?.ok||!hasTarget(plan,'tasks'))return;
    host.textContent=t('Ganttvoorbeeld laden…');
    try{
      if(!window.CWS_GanttSheet)await script('/js/core/gantt-r02-print.js?v=20261217-import-r04');
      if(!window.CWS_GanttReader)await script('/js/core/gantt-reader.js?v=20261217-import-r04');
      if(!document.querySelector('[data-si-reader-css]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/css/gantt-reader.css?v=20261217-import-r04';link.dataset.siReaderCss='';document.head.append(link);}
      if(!host.isConnected||session.plan!==plan)return;
      const draft=M.apply(api().getState(),plan),pids=[...new Set(plan.items.map(item=>item.projectId).filter(Boolean))];
      if(!pids.length){host.textContent=t('Geen projecttaken in dit voorbeeld.');return;}
      host.innerHTML='<p>'+esc(t('Dit is een voorbeeld. Er worden nog geen gegevens opgeslagen.'))+'</p><select data-si-gantt-project aria-label="'+esc(t('Project'))+'">'+pids.map(id=>'<option value="'+esc(id)+'">'+esc([draft.projects.byId[id].nr,draft.projects.byId[id].name].filter(Boolean).join(' · '))+'</option>').join('')+'</select><div data-si-reader></div>';
      const show=()=>{previewReader?.destroy();const pid=host.querySelector('select').value,model=draft.ganttV2.byProject[pid],rows=model.rows.map(row=>({...row,labels:{before:'',inside:row.name,after:''}}));
        const source={project:copy(draft.projects.byId[pid]),rows,schedules:copy(model.sched),calendar:copy(draft.settings.calendar||{}),companyName:'CWS Planning',dependencies:rows.flatMap(row=>window.CWS_GanttR02.parse(row.predecessor||'').map(link=>({from:link.id,to:row.id,type:link.type,lag:link.lag}))),meta:{filters:{},showDeps:true}};
        const snapshot=window.CWS_GanttSheet.prepareDelivery(source);previewReader=window.CWS_GanttReader.mount(host.querySelector('[data-si-reader]'),{model:snapshot,lang:L.get?.()||'nl',onPrint:()=>{throw Error(t('Importeer eerst om de definitieve planning af te drukken.'));}});
        host.querySelector('.reader-print')?.remove();
      };host.querySelector('select').onchange=show;show();
    }catch(cause){if(host.isConnected)host.textContent=message(cause);}
  }
  function sourceView(sheet){
    const a=analyze(sheet),source=sheet.rows.filter(row=>row.rowNo>a.headerRow),page=Math.min(session.sourcePages[sheet.name]||0,Math.max(0,Math.ceil(source.length/100)-1)),rows=source.slice(page*100,(page+1)*100),image=!!sheet.imageId;
    return '<details class="si-source-details" data-source-sheet="'+esc(sheet.name)+'"><summary>'+esc(t('Brongegevens aanpassen'))+' · '+esc(sheet.name)+' ('+source.length+' '+esc(t('regels'))+')</summary>'+
      (image?'<label><input type="checkbox" data-si-image-layout="'+esc(sheet.imageId)+'" '+(session.imageLayoutConfirmed[sheet.imageId]?'checked':'')+'> '+esc(t('Kolomindeling van deze afbeelding gecontroleerd'))+'</label>':'')+
      '<div class="'+(image?'si-image-review':'')+'"><div><div class="si-pages"><button type="button" data-si-source-page="-1" data-sheet="'+esc(sheet.name)+'" '+(page===0?'disabled':'')+'>'+esc(t('Vorige'))+'</button><span>'+(page+1)+' / '+Math.max(1,Math.ceil(source.length/100))+'</span><button type="button" data-si-source-page="1" data-sheet="'+esc(sheet.name)+'" '+((page+1)*100>=source.length?'disabled':'')+'>'+esc(t('Volgende'))+'</button></div><div class="si-scroll si-source"><table><thead><tr><th>'+esc(t('Rij'))+'</th>'+a.proposals.map(p=>'<th>'+esc(p.label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr><td>'+row.rowNo+'</td>'+a.proposals.map((p,i)=>{const uncertain=row.ocrConfidence?.[i]<75&&String(row.values[i]??'').trim(),reviewed=row.ocrReviewed?.includes(i);return '<td class="'+(uncertain&&!reviewed?'si-ocr-uncertain':'')+'"><input data-si-cell data-sheet="'+esc(sheet.name)+'" data-row="'+row.rowNo+'" data-column="'+i+'" aria-label="'+esc(sheet.name+' '+row.rowNo+' '+p.label)+'" value="'+esc(row.values[i])+'">'+(uncertain?'<label><input type="checkbox" data-si-reviewed data-sheet="'+esc(sheet.name)+'" data-row="'+row.rowNo+'" data-column="'+i+'" '+(reviewed?'checked':'')+'> '+esc(t('Bron gecontroleerd'))+'</label>':'')+'</td>';}).join('')+'</tr>').join('')+'</tbody></table></div></div>'+(image?'<aside data-si-image-source="'+esc(sheet.name)+'"></aside>':'')+'</div><button type="button" data-si-recheck>'+esc(t('Opnieuw controleren'))+'</button></details>';
  }
  async function filesChosen(files){
    const selected=Array.from(files||[]);if(!selected.length)return;if(selected.length>20)throw Error('SOURCE_LIMIT');
    const photos=selected.filter(file=>/\.(?:png|jpe?g|webp|heic|heif)$/i.test(file.name)||file.type.startsWith('image/'));
    if(photos.length>10)throw Error('SOURCE_LIMIT');
    session.busy=true;$('[data-si-next]').disabled=true;
    try{
      for(const file of selected.filter(file=>!photos.includes(file))){
        let book;if(/\.(?:csv|tsv|txt)$/i.test(file.name)){
          if(file.size>10*1024*1024)throw Error('SOURCE_LIMIT');const bytes=new Uint8Array(await file.arrayBuffer());let text;
          if(bytes[0]===255&&bytes[1]===254)text=new TextDecoder('utf-16le',{fatal:true}).decode(bytes);
          else if(bytes[0]===254&&bytes[1]===255)text=new TextDecoder('utf-16be',{fatal:true}).decode(bytes);
          else text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
          const sheet=M.paste(text.replace(/^\uFEFF/,''));sheet.name=file.name;sheet.sourceType='csv';sheet.sourceFile=file.name;book={fileName:file.name,sheets:[sheet]};
        }else book=await window.CWS_ExcelImport.parseWorkbook(file);
        load(book,{append:true});
      }
      if(photos.length)await window.CWSSmartImportImages.open(photos,{onRecognized:sheets=>{load({fileName:photos.map(file=>file.name).join(', '),sheets},{append:true});}});
    }finally{session.busy=false;if(dialog)$('[data-si-next]').disabled=false;}
  }
  function quantityOptions(){
    const mapped=new Set(selectedSheets().flatMap(sheet=>Object.values(analyze(sheet).mapping)));
    if(!['duration','personCount','hoursPerDay'].some(field=>mapped.has(field))&&session.hoursMeaning!=='person-day')return '';
    return '<details class="si-quantities" open><summary>'+esc(t('Duur en aantallen controleren'))+'</summary><p>'+esc(t('Duur is geen mensuur. Uren per persoon worden met het aantal personen en werkbare dagen vermenigvuldigd. Zonder datum blijft het werk ongepland.'))+'</p><label>'+esc(t('Duur interpreteren'))+'<select data-si-option="durationMeaning"><option value="">'+esc(t('Kies de dagtelling'))+'</option><option value="workdays" '+(session.durationMeaning==='workdays'?'selected':'')+'>'+esc(t('Werkdagen volgens de bedrijfskalender'))+'</option><option value="calendar" '+(session.durationMeaning==='calendar'?'selected':'')+'>'+esc(t('Kalenderdagen, inclusief weekend'))+'</option></select></label><label><input type="checkbox" data-si-option="derivedConfirmed" '+(session.derivedConfirmed?'checked':'')+'> '+esc(t('Ik heb de afgeleide datums en mensuren gecontroleerd. Nul dagen betekent een mijlpaal.'))+'</label></details>';
  }
  function derivedView(row){
    return (row.derived||[]).map(item=>'<p class="si-derived">'+esc(item.kind==='hours'?t('Afgeleide mensuren')+': '+item.people+' × '+item.hoursPerWorkday+' × '+item.workdays+' = '+item.total:item.kind==='dates'?t('Afgeleide periode')+': '+item.start+' — '+item.end+' · '+item.duration+' · '+t(item.unit==='workdays'?'Werkdagen volgens de bedrijfskalender':item.unit==='calendar'?'Kalenderdagen, inclusief weekend':'Mijlpaal'):t('Mijlpaal'))+'</p>').join('');
  }
  function options(){
    return '<div class="si-grid"><div><label>'+esc(t('Importdoel'))+'<select data-si-option="target">'+Object.entries(targets).map(([v,label])=>'<option value="'+v+'" '+(v===session.target?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label>'+esc(t('Toevoegen en bijwerken'))+'<select data-si-option="mode">'+[['both','Toevoegen en bijwerken'],['add','Alleen toevoegen'],['update','Alleen bijwerken']].map(([v,label])=>'<option value="'+v+'" '+(v===session.mode?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label></div><div><label>'+esc(t('Uren interpreteren'))+'<select data-si-option="hoursMeaning"><option value="">'+esc(t('Volgens kolomkop, anders controleren'))+'</option><option value="total" '+(session.hoursMeaning==='total'?'selected':'')+'>'+esc(t('Totaal uren'))+'</option><option value="day" '+(session.hoursMeaning==='day'?'selected':'')+'>'+esc(t('Uren per werkdag'))+'</option><option value="person-day" '+(session.hoursMeaning==='person-day'?'selected':'')+'>'+esc(t('Uren per persoon per werkdag'))+'</option></select></label><label>'+esc(t('Soort resource zonder bronkolom'))+'<select data-si-option="resourceType">'+[['employee','Medewerker'],['tool','Middel'],['machine','Machine'],['vehicle','Voertuig'],['workspace','Werkplek']].map(([value,label])=>'<option value="'+value+'" '+(session.resourceType===value?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label>'+esc(t('Jaar voor weeknummers en korte datums'))+'<input type="number" min="1900" max="9999" data-si-option="year" value="'+session.year+'"></label><label><input type="checkbox" data-si-option="yearConfirmed" '+(session.yearConfirmed?'checked':'')+'> '+esc(t('Dit jaar is juist'))+'</label><label><input type="checkbox" data-si-option="includeHidden" '+(session.includeHidden?'checked':'')+'> '+esc(t('Verborgen rijen bewust meenemen'))+'</label><label><input type="checkbox" data-si-option="inheritGroups" '+(session.inheritGroups?'checked':'')+'> '+esc(t('Projectkoppen boven taken als groep gebruiken'))+'</label><label><input type="checkbox" data-si-option="createResources" '+(session.createResources?'checked':'')+'> '+esc(t('Nieuwe resources bewust aanmaken, zonder account of uitnodiging'))+'</label></div></div>'+quantityOptions();
  }
  function render(){
    if(!dialog)return;
    const fields=dialog.querySelector('[data-si-update-fields]'),active=document.activeElement;
    if(fields)session.reviewFieldsOpen=fields.open;
    const focusAttribute=['data-si-update','data-si-clear'].find(attribute=>active?.hasAttribute(attribute)),focusValue=focusAttribute?active.getAttribute(focusAttribute):null;
    previewReader?.destroy();previewReader=null;error();
    dialog.querySelector('ol').innerHTML=steps.map((label,i)=>'<li '+(session.step===i+1?'aria-current="step"':'')+'>'+(i+1)+'. '+esc(t(label))+'</li>').join('');
    $('[data-si-back]').disabled=session.step===1||session.busy||session.done;
    $('[data-si-next]').textContent=t(session.step===5?(session.pending?'Opnieuw opslaan':'Importeren'):'Volgende');
    $('[data-si-next]').disabled=session.busy||session.done;
    const main=dialog.querySelector('main');
    if(session.step===1){
      main.innerHTML='<p>'+esc(t('Importeer Excel, CSV of een afbeelding, of plak cellen. Je controleert eerst het resultaat.'))+'</p><div class="si-grid"><div><label>'+esc(t('Bestanden toevoegen'))+'<input type="file" accept=".xlsx,.csv,.tsv,.txt,.png,.jpg,.jpeg,.webp,.heic,.heif" multiple data-si-file></label><p data-si-file-name>'+esc(session.fileName)+'</p><label>'+esc(t('Foto maken of kiezen'))+'<input type="file" accept="image/*" capture="environment" data-si-camera></label></div><div><label>'+esc(t('Cellen plakken'))+'<textarea data-si-paste placeholder="'+esc(t('Kopieer cellen inclusief kolomkoppen uit Excel'))+'"></textarea></label><button type="button" data-si-use-paste>'+esc(t('Geplakte cellen gebruiken'))+'</button></div></div><p>'+esc(t('Excel en CSV: maximaal 10 MB per bestand. Foto’s: maximaal 10 afbeeldingen, elk 12 MB en 20 megapixels.'))+'</p><p>'+esc(t('Macro’s worden niet uitgevoerd. Formules worden als opgeslagen waarde gelezen. Fotoherkenning gebeurt op dit apparaat. Je controleert onduidelijke tekst vóór de import.'))+'</p><div data-si-sheets>'+sheetChoices()+'</div>';
      for(const input of dialog.querySelectorAll('[data-si-file],[data-si-camera]'))input.onchange=async e=>{try{error(t('Bestand lezen…'));await filesChosen(e.target.files);error();}catch(cause){error(message(cause));}};
      $('[data-si-use-paste]').onclick=()=>{try{const sheet=M.paste($('[data-si-paste]').value);if(!sheet.rows.length)throw Error(t('Plak eerst cellen.'));load({fileName:'Geplakte cellen',sheets:[sheet]},{append:true});}catch(e){error(message(e));}};
    }else if(session.step===2||session.step===3){
      main.innerHTML=options()+selectedSheets().map(sheet=>{
        const a=analyze(sheet);return '<h3>'+esc(sheet.name)+'</h3>'+targetChoice(sheet)+'<label>'+esc(t('Koprij'))+'<input type="number" min="1" data-si-header="'+esc(sheet.name)+'" value="'+a.headerRow+'"></label><label>'+esc(t('Opgeslagen importprofiel'))+'<select data-si-load-profile="'+esc(sheet.name)+'"><option value="">'+esc(t('Kies een passend bedrijfsprofiel'))+'</option>'+session.profiles.map((profile,i)=>profile.signature===profileKey(sheet)?'<option value="'+i+'">'+esc(profile.name+' · '+t(targets[profile.target]||profile.target))+'</option>':'').join('')+'</select></label><div class="si-scroll"><table class="si-mapping"><thead><tr><th>'+esc(t('Bronkolom'))+'</th><th>'+esc(t('Voorbeeld'))+'</th><th>'+esc(t('CWS-veld'))+'</th><th>'+esc(t('Herkenning'))+'</th></tr></thead><tbody>'+a.proposals.map(p=>'<tr><td>'+esc(p.label)+'</td><td>'+esc(sheet.rows.find(row=>row.rowNo>a.headerRow&&String(row.values[p.column]??'').trim())?.values[p.column]??'')+'</td><td><select data-si-map data-sheet="'+esc(sheet.name)+'" data-column="'+p.column+'"><option value="">'+esc(t('Overslaan'))+'</option>'+M.fields.map(f=>'<option value="'+f.id+'" '+(a.mapping[p.column]===f.id?'selected':'')+'>'+esc(t(f.label))+'</option>').join('')+'<option value="custom:'+M.hash(p.label)+'" '+(String(a.mapping[p.column]).startsWith('custom:')?'selected':'')+'>'+esc(t('Eigen veld'))+' · '+esc(p.label)+'</option></select></td><td><span class="si-badge '+(p.confidence>=.8?'valid':'uncertain')+'">'+esc(t(p.confidence>=.8?'Herkend':'Controleren'))+'</span> '+esc(t(p.reason==='ORDER_NOT_PROJECT'?'Ordernummer is niet automatisch projectnummer':p.reason==='DATE_CONTENT'?'Datums in de bron':p.reason==='STATUS_CONTENT'?'Statuswaarden in de bron':'Kolomnaam en inhoud'))+'</td></tr>').join('')+'</tbody></table></div>'+coverageView(sheet)+sourceView(sheet);
      }).join('')+'<label>'+esc(t('Importprofiel bewaren als'))+(api().hasPermission?.('admin_settings')?'':' · '+esc(t('Alleen bedrijfsbeheerder')))+'<input '+(api().hasPermission?.('admin_settings')?'':'disabled')+' data-si-profile value="'+esc(session.profileName||'')+'" maxlength="80" placeholder="'+esc(t('Optioneel, voor dit bedrijf'))+'"></label>';
    }else{
      let plan;try{plan=preview();}catch(e){main.textContent='';error(message(e));return;}
      const labels={add:'Toevoegen',update:'Bijwerken',skip:'Overslaan'};session.resultPage=Math.min(session.resultPage,Math.max(0,Math.ceil(session.rows.length/100)-1));const pageRows=session.rows.slice(session.resultPage*100,(session.resultPage+1)*100);
      main.innerHTML='<div class="si-summary">'+esc(selectedTargets().map(target=>t(targets[target])).join(' · '))+': '+plan.counts.add+' '+esc(t('toevoegen'))+' · '+plan.counts.update+' '+esc(t('bijwerken'))+' · '+plan.counts.skip+' '+esc(t('overslaan'))+'</div>'+(plan.errors.length?'<p class="si-error">'+esc(t('Los de fouten op of deselecteer de betreffende regels.'))+'</p>':'')+(session.step===4?'<details data-si-update-fields><summary>'+esc(t('Kies welke velden worden bijgewerkt'))+'</summary><div class="si-fields">'+M.fields.filter(f=>!['projectId','taskId','duration','personCount','hoursPerDay'].includes(f.id)).concat([{id:'customFields',label:'Eigen velden'}]).map(f=>'<label><input type="checkbox" data-si-update="'+f.id+'" '+(session.updateFields.includes(f.id)?'checked':'')+'> '+esc(t(f.label))+' <input type="checkbox" data-si-clear="'+f.id+'" '+(session.clearFields.includes(f.id)?'checked':'')+'> '+esc(t('Lege bronwaarde wissen'))+'</label>').join('')+'</div><p>'+esc(t('Lege broncellen behouden bestaande waarden.'))+'</p></details>':'<p>'+esc(t('Controleer de wijzigingen hieronder. Importeren slaat de geselecteerde gegevens als één actie op.'))+'</p>')+'<div class="si-pages"><button type="button" data-si-result-page="-1" '+(session.resultPage===0?'disabled':'')+'>'+esc(t('Vorige'))+'</button><span>'+(session.resultPage+1)+' / '+Math.max(1,Math.ceil(session.rows.length/100))+'</span><button type="button" data-si-result-page="1" '+((session.resultPage+1)*100>=session.rows.length?'disabled':'')+'>'+esc(t('Volgende'))+'</button><button type="button" data-si-page-select="true">'+esc(t('Deze pagina selecteren'))+'</button><button type="button" data-si-page-select="false">'+esc(t('Deze pagina overslaan'))+'</button></div><div class="si-scroll"><table><thead><tr><th>'+esc(t('Selectie'))+'</th><th>'+esc(t('Bron'))+'</th><th>'+esc(t('Resultaat'))+'</th><th>'+esc(t('Wijzigingen / controle'))+'</th></tr></thead><tbody>'+pageRows.map(row=>{
        const item=plan.items.find(i=>i.key===row.key),key=row.source.sheet+':'+row.source.row;
        return '<tr><td><input type="checkbox" data-si-select="'+esc(key)+'" '+(row.selected?'checked':'')+' aria-label="'+esc(t('Rij')+' '+row.source.row)+'"></td><td>'+esc(row.source.sheet)+' · '+row.source.row+'<br>'+esc(row.values.task||row.values.name||row.values.person||row.values.nr)+'</td><td>'+esc(t(labels[item?.action||'skip']))+'</td><td>'+(item?.issues||row.issues).map(issue=>'<div class="si-badge error">'+esc(message(issue))+'</div>').join('')+derivedView(row)+(row.target==='tasks'&&item?.issues?.some(issue=>/PROJECT/.test(issue.code))?'<label>'+esc(t('Project koppelen'))+'<select data-si-project="'+esc(row.key)+'"><option value=""></option>'+Object.values(api().getState().projects?.byId||{}).map(p=>'<option value="'+esc(p.id)+'">'+esc([p.nr,p.name].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>':'')+(item?.diff?.length?'<details><summary>'+esc(t('Oud en nieuw'))+'</summary><table class="si-diff"><thead><tr><th>'+esc(t('Veld'))+'</th><th>'+esc(t('Bestaand'))+'</th><th>'+esc(t('Voorstel'))+'</th></tr></thead><tbody>'+item.diff.map(d=>'<tr><td>'+esc(fieldLabel(d.field))+'</td><td>'+esc(typeof d.before==='object'?JSON.stringify(d.before):d.before)+'</td><td>'+esc(typeof d.after==='object'?JSON.stringify(d.after):d.after)+'</td></tr>').join('')+'</tbody></table></details>':'')+'</td></tr>';
      }).join('')+'</tbody></table></div>'+(hasTarget(plan,'tasks')&&plan.ok?'<button type="button" data-si-gantt-show>'+esc(t('Ganttvoorbeeld bekijken'))+'</button><section data-si-gantt></section>':'')+selectedSheets().map(sheet=>coverageView(sheet)+sourceView(sheet)).join('');
      $('[data-si-next]').disabled=session.busy||session.step===5&&(!plan.ok||!plan.items.some(i=>i.action!=='skip'));
    }
    bindFields();
    const reviewFields=dialog.querySelector('[data-si-update-fields]');if(reviewFields)reviewFields.open=!!session.reviewFieldsOpen;
    if(focusAttribute)[...dialog.querySelectorAll('['+focusAttribute+']')].find(input=>input.getAttribute(focusAttribute)===focusValue)?.focus({preventScroll:true});
  }
  function sheetChoices(){return (session.workbook?.sheets||[]).map(sheet=>'<label><input type="checkbox" data-si-sheet="'+esc(sheet.name)+'" '+(session.sheets.includes(sheet.name)?'checked':'')+'> '+esc(sheet.name)+' · '+sheet.rows.length+' '+esc(t('regels'))+(sheet.warnings?.length?' · '+esc(sheet.warnings.join(' · ')):'')+'</label>').join('');}
  function load(book,{append=false,selectAll=false}={}){
    const previous=append?session.workbook:null,names=new Set(previous?.sheets?.map(s=>s.name)||[]),added=[];
    for(const input of book.sheets){const sheet=copy(input),original=sheet.name;let n=1;while(names.has(sheet.name))sheet.name=original+' ('+(++n)+')';names.add(sheet.name);sheet.sourceFile||=book.fileName;added.push(sheet);}
    if((previous?.sheets?.length||0)+added.length>80||[...(previous?.sheets||[]),...added].reduce((n,s)=>n+s.rows.reduce((m,r)=>m+r.values.length,0),0)>500000)throw Error('SOURCE_LIMIT');
    session.workbook={fileName:[previous?.fileName,book.fileName].filter(Boolean).join(', '),sheets:[...(previous?.sheets||[]),...added]};session.fileName=session.workbook.fileName;
    invalidateDerived();if(!previous){session.sheets=[];session.mappings=dict();session.headers=dict();session.selection=dict();session.sourcePages=dict();session.resultPage=0;}
    for(const sheet of added)session.originals[sheet.name]=copy(sheet);
    const chosen=selectAll?added.slice():added.filter(sheet=>sheet.sourceType==='image');if(!chosen.length&&added.length)chosen.push(added.slice().sort((a,b)=>M.recognize(b).score-M.recognize(a).score)[0]);
    session.sheets.push(...chosen.map(s=>s.name));render();
  }
  function bindFields(){
    dialog.querySelectorAll('[data-si-sheet-target]').forEach(input=>input.onchange=()=>{session.sheetTargets[input.dataset.siSheetTarget]=input.value;invalidateDerived();render();});
    for(const [attribute,key]of [['data-si-ignore-row','ignoreRows'],['data-si-ignore-column','ignoreColumns']])dialog.querySelectorAll('['+attribute+']').forEach(input=>input.onchange=()=>{const name=input.dataset.sheet,value=Number(input.getAttribute(attribute)),current=session[key][name]||[];session[key][name]=input.checked?[...new Set([...current,value])]:current.filter(id=>id!==value);if(session.step>=4)render();});
    dialog.querySelectorAll('[data-si-preamble]').forEach(input=>input.onchange=()=>{session.preambleConfirmed[input.dataset.siPreamble]=input.checked;if(session.step>=4)render();});
    dialog.querySelectorAll('[data-si-shape]').forEach(button=>button.onclick=()=>{try{const name=button.dataset.siShape,orientation=[...dialog.querySelectorAll('[data-si-orientation]')].find(input=>input.dataset.siOrientation===name).value,range=[...dialog.querySelectorAll('[data-si-range]')].find(input=>input.dataset.siRange===name).value.trim(),sheet=M.shapeSheet(session.originals[name],{range,transpose:orientation==='columns'});sheet.name=name;session.workbook.sheets=session.workbook.sheets.map(current=>current.name===name?sheet:current);delete session.mappings[name];delete session.headers[name];delete session.ignoreColumns[name];delete session.ignoreRows[name];delete session.preambleConfirmed[name];session.sourcePages[name]=0;session.resultPage=0;invalidateDerived();render();}catch(cause){error(message(cause));}});
    dialog.querySelectorAll('[data-si-blocks]').forEach(button=>button.onclick=()=>{try{const name=button.dataset.siBlocks,sheet=selectedSheets().find(input=>input.name===name),blocks=M.findBlocks(sheet),sheets=blocks.map(block=>({...M.shapeSheet(sheet,{range:block.range}),name:name+' · '+block.range}));session.sheets=session.sheets.filter(id=>id!==name);load({fileName:'',sheets},{append:true,selectAll:true});}catch(cause){error(message(cause));}});
    const ganttButton=$('[data-si-gantt-show]');if(ganttButton)ganttButton.onclick=ganttPreview;
    dialog.querySelectorAll('[data-si-load-profile]').forEach(input=>input.onchange=()=>{if(input.value==='')return;const sheet=selectedSheets().find(s=>s.name===input.dataset.siLoadProfile),profile=session.profiles[Number(input.value)];if(profile?.signature!==profileKey(sheet)){error(t('Dit profiel past niet bij de bronstructuur.'));return;}session.mappings[sheet.name]=copy(profile.mapping);session.sheetTargets[sheet.name]=profile.target;session.profileName=profile.name;session.hoursMeaning=['total','day','person-day'].includes(profile.interpretation?.hoursMeaning)?profile.interpretation.hoursMeaning:'';session.durationMeaning=['workdays','calendar'].includes(profile.interpretation?.durationMeaning)?profile.interpretation.durationMeaning:'';invalidateDerived();render();});
    dialog.querySelectorAll('[data-si-source-page]').forEach(button=>button.onclick=()=>{session.sourcePages[button.dataset.sheet]=Math.max(0,(session.sourcePages[button.dataset.sheet]||0)+Number(button.dataset.siSourcePage));render();const detail=[...dialog.querySelectorAll('[data-source-sheet]')].find(n=>n.dataset.sourceSheet===button.dataset.sheet);if(detail)detail.open=true;});
    dialog.querySelectorAll('[data-si-result-page]').forEach(button=>button.onclick=()=>{session.resultPage=Math.max(0,session.resultPage+Number(button.dataset.siResultPage));render();});
    dialog.querySelectorAll('[data-si-page-select]').forEach(button=>button.onclick=()=>{for(const row of session.rows.slice(session.resultPage*100,(session.resultPage+1)*100))session.selection[row.source.sheet+':'+row.source.row]=button.dataset.siPageSelect==='true';render();});
    dialog.querySelectorAll('[data-si-image-layout]').forEach(input=>input.onchange=()=>{session.imageLayoutConfirmed[input.dataset.siImageLayout]=input.checked;});
    dialog.querySelectorAll('[data-si-reviewed]').forEach(input=>input.onchange=()=>{const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet),row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row)),column=Number(input.dataset.column);row.ocrReviewed=input.checked?[...new Set([...(row.ocrReviewed||[]),column])]:(row.ocrReviewed||[]).filter(col=>col!==column);});
    dialog.querySelectorAll('[data-si-image-source]').forEach(host=>{const sheet=selectedSheets().find(s=>s.name===host.dataset.siImageSource);window.CWSSmartImportImages?.source(host,sheet?.imageId);});
    dialog.querySelectorAll('[data-si-cell]').forEach(input=>input.onfocus=()=>{const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet),row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row));if(sheet.imageId){const host=[...dialog.querySelectorAll('[data-si-image-source]')].find(n=>n.dataset.siImageSource===sheet.name);window.CWSSmartImportImages?.source(host,sheet.imageId,row.sourceBoxes?.[input.dataset.column]);}});
    dialog.querySelectorAll('[data-si-sheet]').forEach(input=>input.onchange=()=>{session.sheets=input.checked?[...new Set([...session.sheets,input.dataset.siSheet])]:session.sheets.filter(name=>name!==input.dataset.siSheet);});
    dialog.querySelectorAll('[data-si-option]').forEach(input=>input.onchange=()=>{session[input.dataset.siOption]=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;if(input.dataset.siOption!=='derivedConfirmed')invalidateDerived();if(['target','hoursMeaning'].includes(input.dataset.siOption))render();});
    dialog.querySelectorAll('[data-si-header]').forEach(input=>input.onchange=()=>{session.headers[input.dataset.siHeader]=Number(input.value);delete session.mappings[input.dataset.siHeader];invalidateDerived();render();});
    dialog.querySelectorAll('[data-si-map]').forEach(input=>input.onchange=()=>{const name=input.dataset.sheet;session.mappings[name]||=copy(analyze(selectedSheets().find(s=>s.name===name)).mapping);session.mappings[name][input.dataset.column]=input.value;invalidateDerived();});
    dialog.querySelectorAll('[data-si-cell]').forEach(input=>input.onchange=()=>{const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet),row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row));const col=Number(input.dataset.column);row.values[col]=input.value;invalidateDerived();const cell=row.sourceCells?.[col]||{row:row.rowNo,column:col},original=session.originals[sheet.name]?.rows.find(r=>r.rowNo===cell.row);if(original)original.values[cell.column]=input.value;if(row.imageId)row.ocrReviewed=[...new Set([...(row.ocrReviewed||[]),col])];});
    dialog.querySelectorAll('[data-si-recheck]').forEach(button=>button.onclick=render);
    dialog.querySelectorAll('[data-si-select]').forEach(input=>input.onchange=()=>{session.selection[input.dataset.siSelect]=input.checked;render();});
    dialog.querySelectorAll('[data-si-update]').forEach(input=>input.onchange=()=>{session.updateFields=input.checked?[...new Set([...session.updateFields,input.dataset.siUpdate])]:session.updateFields.filter(field=>field!==input.dataset.siUpdate);render();});
    dialog.querySelectorAll('[data-si-project]').forEach(input=>input.onchange=()=>{session.projectMatches[input.dataset.siProject]=input.value;render();});
    dialog.querySelectorAll('[data-si-clear]').forEach(input=>input.onchange=()=>{session.clearFields=input.checked?[...new Set([...session.clearFields,input.dataset.siClear])]:session.clearFields.filter(field=>field!==input.dataset.siClear);render();});
    const profile=$('[data-si-profile]');if(profile)profile.onchange=()=>{session.profileName=profile.value.trim();};
  }
  async function commit(){
    if(!canEdit(session.target))throw Error(t('Je hebt geen rechten voor dit importdoel.'));
    session.busy=true;$('[data-si-next]').disabled=true;
    try{
      if(!session.pending){
        if(session.version!==api().getRemoteVersion?.())throw Error('IMPORT_CONFLICT');
        const plan=session.plan;if(!plan?.ok)throw Error('PLAN_INVALID');
        if(selectedTargets()[0]==='board'){
          session.boardRequest||={action:'create',boardId:'imp-'+M.hash(M.stable(plan.document)),requestId:crypto.randomUUID(),version:0,name:session.boardName||session.fileName.slice(0,120),document:plan.document};
          const response=await window.CWSCompany.fetch('/api/planboards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(session.boardRequest)}),body=await response.json();
          if(!response.ok)throw Error(body.error||t('Opslaan is niet gelukt.'));lastApplied={board:body.board};
        }else{
          const result=api().mutate('smart_import',{target:session.target,file:session.fileName,counts:plan.counts},draft=>{
            const next=M.apply(draft,plan);
            if(session.profileName&&api().hasPermission?.('admin_settings')){
              next.settings.excelImportProfiles=next.settings.excelImportProfiles||[];
              for(const sheet of selectedSheets()){const profile={name:session.profileName,target:targetFor(sheet),signature:profileKey(sheet),mapping:copy(analyze(sheet).mapping),interpretation:{hoursMeaning:session.hoursMeaning||'',durationMeaning:session.durationMeaning||''}};next.settings.excelImportProfiles=next.settings.excelImportProfiles.filter(p=>!(p.signature===profile.signature&&p.target===profile.target&&p.name===profile.name));next.settings.excelImportProfiles.push(profile);}
              next.settings.excelImportProfiles=next.settings.excelImportProfiles.slice(-50);
            }
            return next;
          });
          if(result?.ok===false)throw Error(result.errors?.join('\n')||t('Importeren is niet gelukt.'));
          const current=api().getState();lastApplied={plan:{...plan,operations:plan.operations.map(op=>({...op,after:copy(op.path.reduce((v,k)=>v?.[k],current))}))}};
          session.pending=true;
        }
      }
      if(selectedTargets()[0]!=='board'){
        const saved=await api().persistNow('smart-import-confirmed');
        if(saved===false||api().hasPendingChanges?.())throw Error(t('De import is lokaal bewaard, maar nog niet centraal bevestigd. Kies Opnieuw opslaan.'));
      }
      session.pending=false;session.done=true;
      dialog.querySelector('main').innerHTML='<div class="si-summary">'+esc(t('Import centraal opgeslagen.'))+'</div><p>'+esc(session.fileName)+'</p><p>'+session.plan.counts.add+' '+esc(t('toegevoegd'))+' · '+session.plan.counts.update+' '+esc(t('bijgewerkt'))+'</p><button type="button" data-si-undo>'+esc(t('Deze import terugdraaien'))+'</button><button type="button" data-si-open>'+esc(t('Gegevens openen'))+'</button>';
      $('[data-si-undo]').onclick=async()=>{try{await undo();$('[data-si-undo]').disabled=true;error(t('Import teruggedraaid en centraal opgeslagen.'));}catch(e){error(message(e));}};
      $('[data-si-open]').onclick=()=>{
        const target=hasTarget(session.plan,'tasks')?'tasks':session.plan.target,item=session.plan.items.find(row=>row.projectId&&row.id&&row.action!=='skip')||session.plan.items.find(row=>row.projectId&&row.id);
        // Opening an import must select its actual project, including a completed
        // project which the ordinary picker intentionally hides by default.
        if(target==='tasks'&&item)api().setUi(ui=>{ui.globalSearchTarget={module:'gantt',projectId:item.projectId,taskId:item.id,openedAt:new Date().toISOString()};});
        close();window.Router?.loadApp?.(target==='tasks'?'gantt':target==='projects'?'projecten':target==='board'?'capaciteit-dagplanning':'instellingen');
      };
      $('[data-si-next]').hidden=true;$('[data-si-back]').disabled=true;
    }finally{session.busy=false;if(dialog?.isConnected){$('[data-si-next]').disabled=session.done;$('[data-si-next]').textContent=t(session.pending?'Opnieuw opslaan':'Importeren');}}
  }
  async function undo(){
    if(!lastApplied)throw Error('PLAN_INVALID');
    if(lastApplied.board){const board=lastApplied.board,response=await window.CWSCompany.fetch('/api/planboards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',boardId:board.boardId,version:board.version,requestId:crypto.randomUUID(),name:board.name,document:{view:'list',columns:[],rows:[],merges:[]}})});if(!response.ok)throw Error('IMPORT_CONFLICT');}
    else{const result=api().mutate('smart_import_undone',{target:lastApplied.plan.target},draft=>M.apply(draft,lastApplied.plan,{undo:true}));if(result?.ok===false)throw Error(result.errors?.[0]||'IMPORT_CONFLICT');if(!await api().persistNow('smart-import-undo')||api().hasPendingChanges?.())throw Error(t('Herstel is nog niet centraal bevestigd. Probeer opnieuw op te slaan.'));}
  }
  document.getElementById("workspaceImport")?.addEventListener("click",open);
  function startOnboarding(){
    const identity=window.CWSCompany?.get?.(),user=api()?.getCurrentUser?.();
    if(!identity?.companyId||!identity.email||identity.supportSession||user?.accessScope==='projects'||!['admin','planner'].includes(user?.role))return;
    const key='cws.start-import.r01:'+identity.companyId+':'+encodeURIComponent(identity.email.toLowerCase());
    let intent;try{intent=JSON.parse(localStorage.getItem(key)||'null');}catch{return;}
    if(!intent)return;try{localStorage.removeItem(key);}catch{}
    if(!Number.isFinite(intent.expiresAt)||Date.now()>intent.expiresAt||!api().hasPermission?.('edit_projects'))return;
    open();
  }
  window.CWSSmartImport={open,undo,startOnboarding};
})();
