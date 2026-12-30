/* One reviewable import transaction, reusing the bounded native XLSX reader. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s},t=s=>L.t(s),M=window.CWSSmartImportModel;
  if(!M)return;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const copy=v=>JSON.parse(JSON.stringify(v));
  const codes={INVALID_MAPPING:'Controleer de kolomkoppeling. Kies een geldig veld en koppel alleen een urenlijst aan uren.',SOURCE_EXTRA_CELLS:'Deze bronrij bevat waarden buiten de gekoppelde kolommen. Vul de ontbrekende kolomkoppen in de bron aan of selecteer een passend bronbereik.',CSV_EXTRA_CELLS:'Meer waarden dan kolommen. Zet getallen met een komma tussen aanhalingstekens of gebruik een puntkomma als scheidingsteken.',HOURS_AMBIGUOUS:'Dit aantal uren heeft twee mogelijke betekenissen. Kies de juiste waarde.',TEAM_MATCH_REQUIRED:'Koppel de ploeg aan één bestaande ploeg uit dit bedrijf.',TEAM_AMBIGUOUS:'Meerdere ploegen hebben deze naam. Vul de unieke ploeg-ID in.',TEAM_INACTIVE:'Controleer de ploeg. De ploeg, een medewerker of een middel is niet beschikbaar.',TEAM_QUANTITY_CONFLICT:'De aantallen voor hetzelfde middel verschillen. Controleer de gekozen ploegen en middelen.',PERSON_MATCH_REQUIRED:'Koppel elke naam aan één actieve medewerker of één actief middel.',WORK_NUMBER_REVIEW:'Controleer of Werk het projectnummer is.',FINISH_WEEK_REVIEW:'Kies de dag die de week van gereedmelding bedoelt.',PROJECT_DEPARTMENT_REVIEW:'Controleer de afdelingsnaam, uren en bestaande verdeling of zet splitsen uit.',FIELD_TARGET_UNSUPPORTED:'Een gekoppeld veld past niet bij dit importdoel. Kies een ander doel, Eigen veld of Overslaan.',COMPLETED_STATUS_REVIEW:'Deze wijziging zou gereed werk heropenen. Bevestig dit bewust of sla status en voortgang over.',MILESTONE_HOURS_CONFLICT:'Een mijlpaal kan geen positieve werkuren bevatten. Splits het werk of corrigeer de bron.',HIERARCHY_TYPE_REQUIRED:'Kies voor iedere regel Project, Subproject, Fase of Taak.',HIERARCHY_CONFIRM_REQUIRED:'Bevestig het aanmaken en koppelen van echte projecten en subprojecten.',HIERARCHY_PARENT_REQUIRED:'Koppel het subproject aan precies één bestaand of eerder gekozen hoofdproject.',HIERARCHY_PHASE_VALUES:'Een faseregel is een groepering. Koppel uren en datums aan de onderliggende taken.',HIERARCHY_CYCLE:'De bovenliggende projecten vormen een kring.',RESOURCE_DAY_HOURS_INVALID:'Werkweekuren horen bij een medewerker en moeten tussen 0 en 24 per dag liggen.',RESOURCE_HOURS_MEANING_REQUIRED:'Koppel de uren aan een expliciete werkdag. Een totaal is niet automatisch dagelijkse beschikbaarheid.',PROGRESS_STATUS_CONFLICT:'Percentage gereed en taakstatus spreken elkaar tegen. Corrigeer de bron of de koppeling.',DERIVED_CALENDAR_REQUIRED:"Controleer eerst de werkweek van de bedrijfskalender.",DERIVED_CONFIRM_REQUIRED:"Bevestig de afgeleide datums of berekening van mensuren.",DERIVED_DATE_INVALID:"De afgeleide datum kan niet betrouwbaar worden bepaald.",DERIVED_DATE_LIMIT:"De afgeleide periode is te groot. Kies een kleiner bereik.",DERIVED_DURATION_CONFLICT:"De opgegeven duur past niet bij start, einde en de bedrijfskalender.",DERIVED_EFFORT_INCOMPLETE:"Voor mensuren zijn het aantal personen, uren per persoon per werkdag en het aantal werkdagen nodig.",DERIVED_FACTOR_CONFLICT:"De bron bevat verschillende aantallen voor dezelfde berekening.",DERIVED_FORMULA_INVALID:"Gebruik voor mensuren een expliciete berekening zoals 3 × 8 × 2.",DERIVED_HOURS_CONFLICT:"De berekende mensuren verschillen van de opgegeven totaaluren.",DERIVED_NONWORKING_ANCHOR:"De opgegeven begindatum of einddatum is niet werkbaar volgens de bedrijfskalender.",DERIVED_NUMBER_AMBIGUOUS:"Dit getal kan een decimaal of een duizendtal zijn. Corrigeer de notatie expliciet.",DERIVED_NUMBER_INVALID:"Vul een geldig getal in met de juiste eenheid en schaal.",DERIVED_PREDECESSOR_AMBIGUOUS:"Koppel precies één ondubbelzinnige voorganger voor deze datumafleiding.",DERIVED_PREDECESSOR_MISSING:"De voorganger voor deze datumafleiding ontbreekt.",DERIVED_PREDECESSOR_UNDATED:"De voorganger heeft nog geen bevestigde datum.",MILESTONE_CONFIRM_REQUIRED:"Een duur van nul vraagt om een bewuste keuze voor Mijlpaal.",MILESTONE_DATES_CONFLICT:"Een mijlpaal moet één datum hebben. Start en einde verschillen.",MILESTONE_DURATION_CONFLICT:"Een mijlpaal heeft geen doorlopende duur.",MILESTONE_VALUE_REQUIRED:"Bevestig Mijlpaal met ja of nee.",PROGRESS_SCALE_REQUIRED:"Controleer of de bron een percentage bedoelt. Gebruik bijvoorbeeld 50% in plaats van 0,5.",OCR_RASTER_REVIEW:"Rasterkleuren zijn een voorstel. Bevestig het datumgebied en de betekenis van iedere kleur.",OCR_RASTER_UNCERTAIN:"Sommige rasterkleuren zijn niet duidelijk te onderscheiden. Controleer de originele afbeelding.",OCR_OVERLAP_REVIEW:"Deze bronregel lijkt op een regel uit een andere afbeelding. Controleer mogelijke overlap.",IMAGE_LOW_CONTRAST:"Weinig contrast: controleer lichte tekst, donkere rasters en mogelijke reflecties.",IMAGE_BLUR:"Mogelijk onscherp: maak zo nodig een scherpere foto.",IMAGE_MOSTLY_BLANK:"Bijna geen beeldinformatie: controleer de uitsnede en de leesbaarheid.",IMAGE_SMALL:"Klein beeld: tekst kan te klein zijn om betrouwbaar te herkennen.",OCR_SMALL_TEXT:"Kleine herkende tekst: controleer de waarden naast de bron.",OCR_CROPPED_TEXT:"Tekst raakt de beeldrand: controleer of kolomkoppen en waarden compleet zijn.",SOURCE_REGION_REVIEW:"Het bronbereik is aangepast. Originele celcoördinaten blijven bij de velden bewaard.",SOURCE_SUMMARY_REVIEW:'Deze regel lijkt een subtotaal of aantekening. Controleer en corrigeer de betekenis of sla de regel bewust over.',JOIN_FIELD_CONFLICT:'Brononderdelen geven verschillende waarden voor hetzelfde taakveld. Corrigeer de bron of kies één regel.',COMBINED_KEYS_REQUIRED:'Controleer en bevestig de project- en resource-identiteiten tussen de brononderdelen.',SOURCE_REGION_CONFIRM:'Bevestig het gekozen bronbereik en de richting.',SOURCE_REGION_INVALID:'Dit bronbereik ligt buiten het werkblad. Controleer eerste en laatste rij en kolom.',CALENDAR_CONFIRM_REQUIRED:'Bevestig de doelkalender en de betekenis van ja/nee.',CALENDAR_DATES_REQUIRED:'Vul een geldige datum of start- en einddatum voor de kalender in.',CALENDAR_MEANING_REQUIRED:'Koppel Werkbaar/beschikbaar of Niet werkbaar/verlof met ondubbelzinnige ja/nee-waarden.',CALENDAR_SCOPE_CONFLICT:'De bron noemt een medewerker. Kies de persoonlijke kalender om de bedrijfskalender niet onbedoeld te wijzigen.',STATUS_UNKNOWN:'Deze taakstatus is niet herkend. Koppel of corrigeer de bronwaarde expliciet.',GRID_CONFIRM_REQUIRED:'Bevestig het datumgebied en de betekenis van het raster.',GRID_RANGE_INVALID:'Kies een geldig bereik van datumkolommen.',GRID_UNIT_REQUIRED:'Kies dag, week of maand voor de datumkolommen.',GRID_DATE_ORDER:'Datumkoppen moeten oplopend zijn en mogen niet overlappen.',GRID_COLOR_REQUIRED:'Kies voor iedere rasterkleur of celtekst de betekenis.',GRID_VALUE_REQUIRED:'Vul de bedoelde status of afdeling in.',GRID_VALUES_CONFLICT:'De kleuren stellen verschillende waarden voor hetzelfde veld voor. Splits de bron of corrigeer de betekenis.',GRID_SPLIT_HOURS_REQUIRED:'Bevestig hoe de totaaluren over onderbroken perioden worden verdeeld.',GRID_SPLIT_DEPENDENCY:'Een onderbroken taak met voorgangers moet eerst expliciet in deeltaken worden gekoppeld.',GRID_TARGET_REQUIRED:'Kies Projecttaken voor een planningraster.',COLUMN_REVIEW_REQUIRED:'Controleer de niet gekoppelde kolommen in het dekkingsrapport.',OCR_REVIEW_REQUIRED:'Controleer de gemarkeerde waarde aan de hand van de bronafbeelding.',OCR_LAYOUT_REVIEW_REQUIRED:'Controleer de kolomindeling van deze afbeelding.',RESOURCE_TYPE_UNKNOWN:'Kies het soort resource: medewerker, middel, machine, voertuig of werkplek.',DUPLICATE_MAPPING:'Een CWS-veld is aan meerdere kolommen gekoppeld. Kies één bronkolom.',HOURS_DATES_REQUIRED:'Uren per dag vereisen een geldige start- en einddatum.',YEAR_REQUIRED:'Bevestig het jaar bij weeknummers en korte datums.',DATE_INVALID:'Ongeldige datum. Gebruik dag-maand-jaar of jaar-maand-dag.',HOURS_INVALID:'Uren moeten een geldig getal van nul of hoger zijn.',HOURS_UNIT_REQUIRED:'Kies of de uren per dag of een totaal zijn.',END_BEFORE_START:'Einddatum ligt vóór de startdatum.',GROUP_CONFIRM:'Bevestig de projectgroep boven deze taak.',DUPLICATE_SOURCE:'Dezelfde identiteit komt dubbel voor in de bron.',PROJECT_REQUIRED:'Projectnaam of projectnummer ontbreekt.',TASK_REQUIRED:'Taaknaam ontbreekt.',PERSON_REQUIRED:'Naam van medewerker of middel ontbreekt.',PROJECT_AMBIGUOUS:'Meerdere projecten komen overeen. Kies het bedoelde project.',PROJECT_MATCH_REQUIRED:'Koppel deze taak aan een bestaand project.',TASK_AMBIGUOUS:'Meerdere taken komen overeen. Gebruik een unieke taak-ID.',TASK_DATES_REQUIRED:'Vul voor een nieuwe geplande taak start en einde in.',NO_WORKDAYS:'Deze periode bevat geen werkbare dagen.',PREDECESSOR_INVALID:'Voorganger ontbreekt, is dubbelzinnig of verwijst naar de taak zelf.',DEPENDENCY_CYCLE:'De voorgangers vormen een kring.',PERSON_AMBIGUOUS:'Meerdere medewerkers of middelen komen overeen.',RESOURCE_CREATE_CONFIRM:'Bevestig het bewust aanmaken van nieuwe resources.',EMAIL_INVALID:'Het e-mailadres is ongeldig.',IMPORT_CONFLICT:'De betreffende gegevens zijn gewijzigd. Controleer het voorbeeld opnieuw.',PASTE_QUOTES:'Een aanhalingsteken in de geplakte cellen is niet afgesloten.',SOURCE_LIMIT:'De bron overschrijdt de importlimiet.',PLAN_INVALID:'Het importvoorstel bevat nog fouten.'};
  const message=e=>t(codes[e?.code||e?.message]||e?.message||String(e));
  const fieldLabel=id=>t(M.fields.find(f=>f.id===id)?.label||id);
  const steps=['Bron kiezen','Herkenning','Gegevens koppelen','Voorbeeld controleren','Import bevestigen'];
  const targets={hierarchy:'Projecten met onderliggende onderdelen',projects:'Projecten',tasks:'Projecttaken',resources:'Medewerkers en middelen',calendar:'Beschikbaarheid / kalenders',mixed:'Onderdelen combineren',auto:'Laat CWS voorstellen',board:'Vrij planbord'};
  let dialog,session,lastApplied,previewReader;
  const api=()=>window.CWS;
  const browserOnly=()=>api()?.recovery?.isLocalTestMode?.()===true;
  const $=selector=>dialog.querySelector(selector);
  const targetAvailable=target=>{
    if(target==='board')return window.CWSCompany?.moduleAllowed?.('capaciteit-dagplanning')!==false;
    if(target==='resources')return window.CWSCompany?.resourcesAllowed?.()!==false;
    if(target==='calendar')return window.CWSCompany?.moduleAllowed?.('capaciteit')!==false;
    return true;
  };
  const canEdit=target=>{
    if(!targetAvailable(target))return false;
    const user=api()?.getCurrentUser?.()||api()?.getState?.()?.user||{};
    if(user.accessScope==='projects'||window.CWSCompany?.get?.()?.supportSession)return false;
    if(target==='hierarchy')return (api()?.hasPermission?.('edit_projects')&&api()?.hasPermission?.('edit_planning'))||user.role==='admin';
    return ['resources','calendar'].includes(target)?api()?.hasPermission?.('admin_settings')||user.role==='admin':api()?.hasPermission?.(target==='projects'?'edit_projects':'edit_planning')||user.role==='admin';
  };
  // Construction workbooks share the public export schema. A template is just
  // a proposed source. The regular review, permission checks, save and undo
  // are the only paths from this assistant to company data.
  const cw=(nl,en,de)=>({en,de}[L.get?.()]||nl);
  function canUseConstruction(){
    const ctx=window.CWSCompany?.get?.();
    return !!(session&&ctx?.companyId&&ctx.companyId===session.companyId&&
      !ctx.supportSession&&!ctx.company?.supportReadOnly&&ctx.company?.accessScope!=='projects'&&
      !api()?.getCurrentUser?.()?.supportReadOnly&&document.body?.dataset.companyBlocked!=='true'&&
      !api()?.getState?.()?.meta?.fictitious&&canEdit('hierarchy'));
  }
  async function getConstructionCatalog(){
    if(!window.CWSBuild15||!Array.isArray(window.CWSBuildProjects))await script('/js/core/construction-catalog15.js');
    if(!window.CWSBuild15||!Array.isArray(window.CWSBuildProjects))throw Error(cw('Bouwtemplates niet beschikbaar.','Construction templates unavailable.','Bauvorlagen nicht verfügbar.'));
  }
  function constructionProposal(sheet){
    const C=window.CWSBuild15;
    if(!C?.sheetStart||sheet?.name!=='CWS Planning'||!Array.isArray(sheet.rows)||
       sheet.rows.length<3||sheet.rows.length>102||sheet.rows[0].rowNo!==1)return null;
    const [header,root,...body]=sheet.rows.map(row=>row.values);
    if(!C.sheetStart(header,root,body))return null;
    const projectNumber=root[1];
    // Keep sample crew labels and week allocations as reference data. Never
    // assign actual employees, reserve tools or change company calendars here.
    const fields=['hierarchyType','nr','name','taskId','task',null,'start','end','hours','predecessor'];
    const mapping=Object.fromEntries(header.map((label,column)=>[column,fields[column]||'custom:'+M.hash(label)]));
    return {mapping,sourceKey:'CWS'+M.hash(projectNumber)};
  }
  function constructionBook(project,start,language){
    const C=window.CWSBuild15,i=['nl','en','de'].indexOf(language);
    if(!project||i<0||!M.validDate(start)||start<'1900-01-01'||start>'9998-12-31'||new Date(start+'T00:00:00Z').getUTCDay()!==1)
      throw Error(cw('Kies een maandag als startdatum.','Choose a Monday as the start date.','Wählen Sie als Startdatum einen Montag.'));
    const d=C.init({...project,project:project.project[i],tasks:project.tasks.map(v=>({...v,name:v.name[i]})),crews:project.crews.map(v=>({...v,name:v.name[i]}))},start);
    const rows=C.sheet(d,language).map((values,index)=>({rowNo:index+1,values}));
    return {fileName:'CWS-'+project.id+'-'+start+'.xlsx',sheets:[{name:'CWS Planning',rows}]};
  }
  function constructionNotice(){
    return session.construction&&session.target==='hierarchy'?'<p class="si-summary" data-si-construction-note>'+esc(cw(
      'Taakuren en voorgangers gaan mee naar Gantt. De voorbeeldploeg, weekuren en beschikbaarheid blijven als eigen velden bewaard. Koppel je eigen ploegen pas na controle.',
      'Task hours and dependencies go to Gantt. Example crews, hours per week and availability are saved as custom fields. Assign your own crews after review.',
      'Stunden und Vorgänger werden ins Gantt-Diagramm übernommen. Beispielteams, Wochenstunden und Verfügbarkeit bleiben als eigene Felder erhalten. Weisen Sie Ihre Teams nach der Prüfung zu.'
    ))+'</p>':'';
  }
  async function mountConstruction(main){
    if(session.workbook||!canUseConstruction())return;
    const current=session,host=document.createElement('fieldset');
    host.dataset.siConstruction='';
    host.style.minWidth='0';
    main.prepend(host);
    const valid=()=>current===session&&host.isConnected&&session.step===1&&!session.workbook&&canUseConstruction();
    try{
      await getConstructionCatalog();
      if(!valid()){host.remove();return;}
      const lang=['nl','en','de'].includes(L.get?.())?L.get():'nl',i=['nl','en','de'].indexOf(lang);
      const catalog=window.CWSBuildProjects,C=window.CWSBuild15;
      const sector=window.CWSCompany?.get?.()?.company?.trialStart?.sector;
      const choice=catalog.find(p=>p.sector===sector)||catalog[0];
      host.innerHTML='<legend>'+cw('Start met een bouwtemplate','Start with a construction template','Mit einer Bauvorlage beginnen')+'</legend>'+
        '<div class="si-grid"><div><label>'+cw('Branche zoeken','Filter by trade','Branche suchen')+'<input type="search" data-si-branch-filter autocomplete="off"></label>'+
        '<label>'+cw('Bouwproject','Construction project','Bauprojekt')+'<select data-si-building></select></label></div>'+
        '<div><label>'+cw('Start op maandag','Starting Monday','Start am Montag')+'<input required type="date" min="1900-01-01" max="9998-12-31" step="7" data-si-monday></label>'+
        '<p data-si-building-info aria-live="polite"></p></div></div>'+
        '<button type="button" class="primary" data-si-use-building>'+cw('Gebruik bouwtemplate','Use construction template','Bauvorlage verwenden')+'</button>';
      const find=q=>host.querySelector(q);
      const filter=find('[data-si-branch-filter]'),select=find('[data-si-building]'),date=find('[data-si-monday]'),info=find('[data-si-building-info]'),use=find('[data-si-use-building]');
      date.value=C.monday();
      const selected=()=>catalog.find(p=>p.id===select.value);
      function describe(){
        const p=selected();use.disabled=!p;
        info.textContent=p?[p.tasks.length+' '+cw('taken','tasks','Aufgaben'),p.weeks+' '+cw('weken','weeks','Wochen'),C.total(C.init(p)).toLocaleString(lang)+' '+cw('uur','hours','Stunden')].join(' · '):
          cw('Geen resultaat. Pas je zoekterm aan.','No match. Change your search.','Kein Treffer. Suchbegriff ändern.');
      }
      function options(){
        const prior=select.value||choice.id,q=M.norm(filter.value);
        const shown=catalog.filter(p=>M.norm([p.label[i],p.project[i],p.sector,window.CWSTrialStart?.sectorLabel?.(p.sector)].join(' ')).includes(q));
        select.replaceChildren(...shown.map(p=>new Option(p.label[i]+' · '+p.project[i],p.id)));
        if(shown.some(p=>p.id===prior))select.value=prior;
        describe();
      }
      filter.oninput=options;select.onchange=describe;options();
      use.onclick=()=>{
        if(!valid()||session.busy||!selected())return;
        try{
          const book=constructionBook(selected(),date.value,lang);
          if(!constructionProposal(book.sheets[0]))throw Error('INVALID_MAPPING');
          load(book);
          session.step=2;render();
          dialog.querySelector('main').scrollTop=0;
          $('[data-si-option="hierarchyConfirmed"]')?.focus();
        }catch(e){error(message(e));}
      };
    }catch{if(valid())host.textContent=cw('Bouwtemplates konden niet laden. Bestandsimport blijft beschikbaar.','Templates could not load. File import is still available.','Bauvorlagen konnten nicht geladen werden. Der Dateiimport bleibt verfügbar.');}
  }
  function partTarget(sheet){if(session.target!=='mixed')return session.target;return session.sheetTargets[sheet.name]||'projects';}
  function canEditSession(){if(session.plan?.items?.some(item=>item.source?.type==='first-project')&&!canEdit('hierarchy'))return false;if(session.construction&&!canUseConstruction())return false;if(session.companyId!==window.CWSCompany?.get?.()?.companyId)return false;return selectedSheets().every(sheet=>canEdit(partTarget(sheet)));}
  function allocationView(allocation){
    if(!allocation)return '';
    const parts=[['Ploeg / team',allocation.teams],['Medewerkers',allocation.members],['Middelen',allocation.equipment]];
    return '<div data-si-allocation>'+parts.filter(([,values])=>values.length).map(([label,values])=>
      '<p><strong>'+esc(t(label))+'</strong> · '+esc(values.join(', '))+'</p>').join('')+'</div>';
  }
  function componentOptions(sheet){return session.target==='mixed'?'<label>'+esc(t('Doel voor dit brononderdeel'))+'<select data-si-part-target="'+esc(sheet.name)+'">'+Object.entries(targets).filter(([id])=>targetAvailable(id)&&!['mixed','board','auto','hierarchy'].includes(id)).map(([id,label])=>'<option value="'+id+'" '+(partTarget(sheet)===id?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label>':'';}
  function invalidateDerived(){session.derivedConfirmed=false;dialog?.querySelectorAll('[data-si-option=derivedConfirmed]').forEach(input=>{input.checked=false;});}
  function error(value=''){$('[data-si-error]').textContent=value;}
  function open(){
    if(dialog?.isConnected){dialog.focus();return;}
    session={companyId:window.CWSCompany?.get?.()?.companyId,step:1,sourceReviews:new WeakMap(),hourReviews:new WeakMap(),workbook:null,sheets:[],fileName:'',target:'projects',year:new Date().getFullYear(),yearConfirmed:false,inheritGroups:false,createResources:false,mode:'both',mappings:{},headers:{},sheetTargets:{},layouts:{},coverageConfirmed:{},selection:{},sourcePages:{},resultPage:0,imageLayoutConfirmed:{},projectMatches:{},updateFields:[...M.fields.map(f=>f.id),'customFields'],clearFields:[],plan:null,busy:false,pending:false,profiles:copy(api()?.getState?.()?.settings?.excelImportProfiles||[])};
    const css=document.createElement('link');css.rel='stylesheet';css.href='/css/smart-import.css?v=20261229-vision1';if(!document.querySelector('[data-si-style]')){css.dataset.siStyle='';document.head.append(css);}
    dialog=document.createElement('dialog');dialog.className='cws-smart-import';dialog.setAttribute('aria-label',t('Slim importeren'));
    dialog.innerHTML='<header class="dialog-header"><h2>'+esc(t('Slim importeren'))+'</h2><button type="button" data-si-close aria-label="'+esc(t('Sluiten'))+'">×</button></header><ol></ol><main></main><div class="si-error" data-si-error role="alert"></div><footer><button type="button" data-si-back>'+esc(t('Vorige'))+'</button><button type="button" data-si-close>'+esc(t('Annuleren'))+'</button><button type="button" class="primary" data-si-next></button></footer>';
    dialog.addEventListener('change',event=>{
      if(event.target.matches('[data-si-map],[data-si-cell],[data-si-header],[data-si-load-profile],[data-si-part-target],[data-si-option=target],[data-si-option=includeHidden],[data-si-layout]'))resetSourceReview();
    },true);
    document.body.append(dialog);dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelectorAll('[data-si-close]').forEach(b=>b.onclick=close);$('[data-si-back]').onclick=()=>{session.step=Math.max(1,session.step-1);render();};
    $('[data-si-next]').onclick=async()=>{error();if(session.busy)return;try{if(session.step===5){await commit();return;}if(session.step===1&&!session.workbook)throw Error(t('Kies een bestand of plak cellen.'));if(session.step===3&&session.target==='tasks'&&session.newParent&&!session.newParent.name.trim())throw Error(cw('Vul de projectnaam in.','Enter a project name.','Projektnamen eingeben.'));if(session.step===3&&!canEditSession())throw Error(t('Je hebt geen rechten voor dit importdoel.'));session.step++;render();}catch(e){error(message(e));}};
    render();
  }
  function resetSourceReview(){
    session.sourceReviews=new WeakMap();
    dialog.querySelectorAll('[data-si-review]').forEach(input=>{if(input.type==='checkbox')input.checked=false;else input.value='';});
  }
  function close(){if(session.busy)return;previewReader?.destroy();previewReader=null;void window.CWSSmartImportImages?.release();dialog?.close();dialog?.remove();dialog=null;}
  function selectedSheets(){return session.workbook?.sheets?.filter(sheet=>session.sheets.includes(sheet.name))||[];}
  function analyze(sheet){
    const a=M.recognize(sheet,{headerRow:session.headers[sheet.name]??null});
    a.dataHeader=session.layouts[sheet.name]?.dateRow??a.headerRow;
    if(session.mappings[sheet.name])a.mapping=session.mappings[sheet.name];return a;
  }
  function profileKey(sheet){return M.recognize(sheet).signature;}
  // An empty workspace has no project for a flat list of tasks. Offer one
  // explicit parent in the very same preview, transaction and undo operation.
  function firstProjectCandidate(){
    const sheets=selectedSheets();
    if(session.target!=='tasks'||session.mode==='update'||sheets.length!==1||
      !canEdit('hierarchy')||Object.keys(api().getState()?.projects?.byId||{}).length)return null;
    const s=sheets[0],a=analyze(s);
    if(!Object.values(a.mapping).includes('task')||Object.values(a.mapping).some(f=>['hierarchyType','projectId'].includes(f)))return null;
    const listed=s.rows.filter(r=>r.rowNo>a.dataHeader&&(!r.hidden||session.includeHidden));
    const values=f=>{
      const col=Object.keys(a.mapping).find(i=>a.mapping[i]===f);
      return col==null?[]:[...new Set(listed.map(r=>String(r.values[col]??'').trim()).filter(Boolean))];
    };
    const numbers=values('nr'),names=values('name');
    if(numbers.length>1||names.length>1)return null;
    const nr=numbers[0]||'',base=names[0]||s.sourceFile?.replace(/\.[^.]+$/,'')||'';
    const name=base==='Geplakte cellen'?'':base.slice(0,140);
    return {sheet:s,nr,name,signature:M.stable([s.name,nr,name,a.headerRow,a.mapping])};
  }
  function firstProjectChoice(){
    const c=firstProjectCandidate();if(!c)return '';
    const chosen=session.newParent?.signature===c.signature;
    return '<fieldset><legend>'+esc(cw('Je eerste project','Your first project','Ihr erstes Projekt'))+'</legend>'+
      '<label><input type="checkbox" data-si-create-project '+(chosen?'checked':'')+'> '+
      esc(cw('Deze taken samen in één nieuw project zetten','Add these tasks to one new project','Diese Vorgänge in einem neuen Projekt zusammenfassen'))+'</label>'+
      '<label>'+esc(t('Projectnaam'))+'<input maxlength="140" data-si-first-name value="'+esc(chosen?session.newParent.name:c.name)+'"></label>'+
      (c.nr?'<p>'+esc(t('Projectnummer'))+' · '+esc(c.nr)+'</p>':'')+'</fieldset>';
  }
  function attachFirstProject(rows){
    if(!session.newParent||session.target!=='tasks')return;
    const c=firstProjectCandidate();if(!c||session.newParent.signature!==c.signature)return;
    const name=session.newParent.name.trim(),nr=c.nr;
    if(!name)throw Error(cw('Vul de naam van het nieuwe project in.','Enter the new project name.','Namen des neuen Projekts eingeben.'));
    if(!rows.some(r=>r.selected))return;
    const key='P-'+M.hash(M.stable([name,nr,c.sheet.name]));
    for(const row of rows)row.values.projectId='IMP-'+key;
    rows.unshift({source:{sheet:c.sheet.name,row:0,file:c.sheet.sourceFile,type:'first-project'},values:{name,nr},raw:{name,nr},
      target:'projects',key,identityKey:key,selected:true,issues:[]});
  }
  function allRecords(){
    const records=selectedSheets().flatMap(sheet=>{
      const a=analyze(sheet),grid=session.layouts[sheet.name];
      const result=(grid?M.gridRecords:M.records)(sheet,a,{...session,grid,sourceReview:session.sourceReviews.get(sheet),fileName:session.fileName,mapping:a.mapping,target:partTarget(sheet),calendar:api().getState()?.settings?.calendar});
      if(grid&&partTarget(sheet)!=='tasks')for(const row of result.records)row.issues.push({code:'GRID_TARGET_REQUIRED'});
      if(partTarget(sheet)!=='board'&&coverage(sheet).unmapped.length&&!session.coverageConfirmed[sheet.name])for(const row of result.records)row.issues.push({code:'COLUMN_REVIEW_REQUIRED'});
      for(const row of result.records){row.target=partTarget(sheet);if(session.rowTypes?.[sheet.name+':'+row.source.row])row.values.hierarchyType=session.rowTypes[sheet.name+':'+row.source.row];if(session.target==='mixed'&&!session.combinedKeysConfirmed)row.issues.push({code:'COMBINED_KEYS_REQUIRED'});row.identityKey=row.key;row.key=(sheet===session.construction?.sheet?session.construction.sourceKey+'-':sheet.name+':')+row.key;row.selected=session.selection[sheet.name+':'+row.source.row]!==false;row.issues=row.issues.filter(i=>i.code!=='DUPLICATE_SOURCE');if(row.source.imageId&&!session.imageLayoutConfirmed[row.source.imageId])row.issues.push({code:'OCR_LAYOUT_REVIEW_REQUIRED'});}
      return result.records;
    });
    attachFirstProject(records);
    const seen=new Set();for(const row of records.filter(r=>r.selected)){if(session.target!=='board'&&seen.has(row.identityKey))row.issues.push({code:'DUPLICATE_SOURCE'});seen.add(row.identityKey);}return records;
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
    const plan=session.target==='board'?boardPlan():M.buildPlan(api().getState(),rows,session);
    session.comparison=null;
    if(session.target!=='board'){
      if(session.mode==='add'&&plan.items.some(i=>i.existing)){
        session.comparison=M.buildPlan(api().getState(),rows,{...session,mode:'both'});
      }
      const learning=window.CWSImportLearning;
      if(learning&&api().hasPermission?.('admin_settings')){
        learning.stage(plan,session,api().getState().settings,learning.changes(session,selectedSheets().filter(s=>!s.visionHierarchy),analyze,partTarget));
      }
    }
    session.rows=rows;session.plan=plan;session.version=api().getRemoteVersion?.();return plan;
  }
  const readerScripts=new Map();
  function script(src){if(readerScripts.has(src))return readerScripts.get(src);const promise=new Promise((resolve,reject)=>{const node=document.createElement('script');node.src=src;node.onload=resolve;node.onerror=()=>{readerScripts.delete(src);node.remove();reject(Error(t('Het Ganttvoorbeeld kon niet worden geladen.')));};document.head.append(node);});readerScripts.set(src,promise);return promise;}
  async function ganttPreview(){
    const host=$('[data-si-gantt]'),plan=session.plan;if(!host||!plan?.ok||!['tasks','mixed','hierarchy'].includes(session.target))return;
    host.textContent=t('Ganttvoorbeeld laden…');
    try{
      if(!window.CWS_GanttSheet)await script('/js/core/gantt-r02-print.js?v=20261230-print2');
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
    const a=analyze(sheet),source=sheet.rows.filter(row=>row.rowNo>a.dataHeader),page=Math.min(session.sourcePages[sheet.name]||0,Math.max(0,Math.ceil(source.length/100)-1)),rows=source.slice(page*100,(page+1)*100),image=!!sheet.imageId;
    return '<details class="si-source-details" data-source-sheet="'+esc(sheet.name)+'"><summary>'+esc(t('Brongegevens aanpassen'))+' · '+esc(sheet.name)+' ('+source.length+' '+esc(t('regels'))+')</summary>'+
      (image?'<label><input type="checkbox" data-si-image-layout="'+esc(sheet.imageId)+'" '+(session.imageLayoutConfirmed[sheet.imageId]?'checked':'')+'> '+esc(sheet.pdfTimeline?cw('Taaknamen, balken en datums gecontroleerd','Task names, bars and dates checked','Aufgaben, Balken und Termine geprüft'):t('Kolomindeling van deze afbeelding gecontroleerd'))+'</label>':'')+
      '<div class="'+(image?'si-image-review':'')+'"><div><div class="si-pages"><button type="button" data-si-source-page="-1" data-sheet="'+esc(sheet.name)+'" '+(page===0?'disabled':'')+'>'+esc(t('Vorige'))+'</button><span>'+(page+1)+' / '+Math.max(1,Math.ceil(source.length/100))+'</span><button type="button" data-si-source-page="1" data-sheet="'+esc(sheet.name)+'" '+((page+1)*100>=source.length?'disabled':'')+'>'+esc(t('Volgende'))+'</button></div><div class="si-scroll si-source"><table><thead><tr><th>'+esc(t('Rij'))+'</th>'+a.proposals.map(p=>'<th>'+esc(p.label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr><td>'+row.rowNo+'</td>'+a.proposals.map((p,i)=>{const uncertain=(row.ocrConfidence?.[i]<75||row.ocrReviewRequired?.includes(i))&&String(row.values[i]??'').trim(),reviewed=row.ocrReviewed?.includes(i);return '<td class="'+(uncertain&&!reviewed?'si-ocr-uncertain':'')+'"><input data-si-cell data-sheet="'+esc(sheet.name)+'" data-row="'+row.rowNo+'" data-column="'+i+'" aria-label="'+esc(sheet.name+' '+row.rowNo+' '+p.label)+'" value="'+esc(row.values[i])+'">'+(uncertain?'<label><input type="checkbox" data-si-reviewed data-sheet="'+esc(sheet.name)+'" data-row="'+row.rowNo+'" data-column="'+i+'" '+(reviewed?'checked':'')+'> '+esc(t('Bron gecontroleerd'))+'</label>':'')+'</td>';}).join('')+'</tr>').join('')+'</tbody></table></div></div>'+(image?'<aside data-si-image-source="'+esc(sheet.name)+'"></aside>':'')+'</div><button type="button" data-si-recheck>'+esc(t('Opnieuw controleren'))+'</button></details>';
  }
  async function filesChosen(files){
    const selected=Array.from(files||[]);if(!selected.length)return;if(selected.length>20)throw Error('SOURCE_LIMIT');
    const photos=selected.filter(file=>/\.(?:png|jpe?g|webp|heic|heif)$/i.test(file.name)||file.type.startsWith('image/'));
    if(photos.length>10)throw Error('SOURCE_LIMIT');
    session.busy=true;$('[data-si-next]').disabled=true;
    try{
      const workbooks=[],photoNotices=[];
      let cells=(session.workbook?.sheets||[]).reduce((n,s)=>n+s.rows.reduce((m,r)=>m+r.values.length,0),0),count=session.workbook?.sheets?.length||0;
      for(const file of selected.filter(file=>!photos.includes(file))){
        let book;
        try{book=await window.CWSImportFormats.read(file);}
        catch(e){throw Error(file.name+' · '+message(e));}
        if(book.photos?.length){
          photos.push(...book.photos);photoNotices.push(...(book.notices||[]));
          if(photos.length>10)throw Error('SOURCE_LIMIT');
          continue;
        }
        count+=book.sheets.length;
        for(const sheet of book.sheets)cells+=sheet.rows.reduce((n,r)=>n+r.values.length,0);
        if(cells>500000||count>80)throw Error('SOURCE_LIMIT');
        if(!session.workbook&&book.sheets.length===1&&book.sheets[0].name==='CWS Planning'&&canUseConstruction()){
          try{await getConstructionCatalog();}catch{} // Ordinary manual mapping is always available.
        }
        workbooks.push(book);
      }
      const attach=()=>{for(const book of workbooks)load(book,{append:true});};
      if(photos.length){
        const scanner=await window.CWSSmartImportImages.open(photos,{onRecognized:sheets=>{
          attach();
          load({fileName:photos.map(file=>file.name).join(', '),notices:[...photoNotices,...sheets.flatMap(s=>s.notices||[])],
            suggestedTarget:sheets.every(s=>s.visionHierarchy)?'hierarchy':undefined,sheets},{append:true});
        }});
        if(photoNotices.length&&scanner?.isConnected){
          const help=document.createElement('p');help.className='si-summary';help.textContent=photoNotices.join(' ');scanner.querySelector('main')?.prepend(help);
        }
      }else attach();
    }finally{session.busy=false;if(dialog)$('[data-si-next]').disabled=false;}
  }
  function resetGrid(sheet,dateRow){
    const proposal=M.gridProposal(sheet,{...session,headerRow:analyze(sheet).headerRow,dateRow});
    session.layouts[sheet.name]={dateRow:proposal.dateRow,from:proposal.from??1,to:proposal.to??1,unit:'day',meanings:{},confirmed:false};
    delete session.coverageConfirmed[sheet.name];
  }
  function invalidateGrid(name){
    if(!session.layouts[name])return;
    session.layouts[name].confirmed=false;
    for(const input of dialog.querySelectorAll('[data-si-grid=confirmed]'))if(input.dataset.sheet===name)input.checked=false;
  }
  function gridControls(sheet){
    const a=analyze(sheet),suggestion=M.gridProposal(sheet,{...session,headerRow:a.headerRow}),grid=session.layouts[sheet.name],enabled=!!grid;
    const head='<label>'+esc(t('Bronindeling'))+'<select data-si-layout="'+esc(sheet.name)+'"><option value="list" '+(!enabled?'selected':'')+'>'+esc(t('Gewone kolommen'))+'</option><option value="grid" '+(enabled?'selected':'')+'>'+esc(t('Datumraster met kleuren of tekens'))+'</option></select></label>';
    if(!enabled)return head+(suggestion.suggested?'<p class="si-badge uncertain">'+esc(t('Datumkoppen gevonden. Controleer of dit een planningraster is.'))+'</p>':'');
    const found=M.gridProposal(sheet,{...session,headerRow:a.headerRow,...grid});
    const rowChoice=suggestion.dateRow===a.headerRow?'':'<label>'+esc(t('Datumrij'))+'<select data-si-date-row="'+esc(sheet.name)+'">'+[a.headerRow,suggestion.dateRow].map(n=>'<option value="'+n+'" '+(n===found.dateRow?'selected':'')+'>'+n+(n===suggestion.dateRow?' · '+esc(suggestion.dates[0].value)+' – '+esc(suggestion.dates.at(-1).value):'')+'</option>').join('')+'</select></label>';
    return head+rowChoice+'<fieldset class="si-grid-options"><legend>'+esc(t('Rasterbetekenis bevestigen'))+'</legend><p>'+esc(t('Alleen bevestigde planningkleuren maken datums. Status- en afdelingskleuren wijzigen alleen die velden. Lege uren blijven onbekend. Onderbroken perioden blijven afzonderlijke taken.'))+'</p><div class="si-grid">'+[['from','Eerste datumkolom'],['to','Laatste datumkolom']].map(([key,label])=>'<label>'+esc(t(label))+'<input type="number" min="1" data-si-grid="'+key+'" data-sheet="'+esc(sheet.name)+'" value="'+(Number(grid[key])+1)+'"></label>').join('')+'<label>'+esc(t('Elke datumkolom betekent'))+'<select data-si-grid="unit" data-sheet="'+esc(sheet.name)+'"><option value="day" '+(grid.unit==='day'?'selected':'')+'>'+esc(t('Eén kalenderdag'))+'</option><option value="week" '+(grid.unit==='week'?'selected':'')+'>'+esc(t('Een week vanaf de datumkop'))+'</option><option value="month" '+(grid.unit==='month'?'selected':'')+'>'+esc(t('Een kalendermaand'))+'</option></select></label></div>'+found.colors.map(color=>{const meaning=grid.meanings?.[color]||{};return '<div class="si-grid-color"><strong>'+(/^(?:#?[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)?'<span class="si-color-swatch" aria-hidden="true" style="background:#'+color.replace('#','').slice(-6)+'"></span>':'')+esc(color==='text-marker'?t('Celtekst zonder kleur'):color)+'</strong><label>'+esc(t('Betekenis'))+'<select data-si-color="'+esc(color)+'" data-sheet="'+esc(sheet.name)+'"><option value="">'+esc(t('Kies de betekenis'))+'</option>'+[['ignore','Bewust overslaan'],['planning','Geplande periode'],['status','Status'],['department','Afdeling']].map(([value,label])=>'<option value="'+value+'" '+(meaning.role===value?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label>'+esc(t('Waarde voor status of afdeling'))+'<input data-si-color-value="'+esc(color)+'" data-sheet="'+esc(sheet.name)+'" value="'+esc(meaning.value||'')+'"></label></div>';}).join('')+'<label><input type="checkbox" data-si-grid="splitHoursConfirmed" data-sheet="'+esc(sheet.name)+'" '+(grid.splitHoursConfirmed?'checked':'')+'> '+esc(t('Bij onderbroken perioden de opgegeven totaaluren naar kalenderdagen verdelen. Het totaal blijft gelijk.'))+'</label><label><input type="checkbox" data-si-grid="confirmed" data-sheet="'+esc(sheet.name)+'" '+(grid.confirmed?'checked':'')+'> '+esc(t('Datumgebied, dag/week/maand en de betekenis van alle kleuren gecontroleerd'))+'</label></fieldset>';
  }
  // Source decisions belong to this sheet only. A reusable profile must
  // never imply consent to reinterpret a new workbook or overwrite dates.
  function sourceReview(sheet,a){
    if(partTarget(sheet)==='board')return '';
    const review=session.sourceReviews.get(sheet)||{},isProject=partTarget(sheet)==='projects';
    const checkbox=(key,label)=>'<label><input type="checkbox" data-si-review="'+key+'" data-sheet="'+esc(sheet.name)+'" '+(review[key]?'checked':'')+'> '+esc(label)+'</label>';
    let fields='';
    if(a.proposals.some(p=>p.reason==='WORK_NUMBER_REVIEW'&&a.mapping[p.column]==='nr'))
      fields+=checkbox('workNumber',t('Werk bevat de projectnummers'));
    if(a.proposals.some(p=>p.reason==='FINISH_WEEK_REVIEW'&&['start','end','actualEnd','deadline','deliveryDate'].includes(a.mapping[p.column]))){
      const days=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'];
      fields+='<label>'+esc(t('Welke dag bedoelt de bron met de week van gereedmelding?'))+'<select data-si-review="weekday" data-sheet="'+esc(sheet.name)+'"><option value="">'+esc(t('Kies een weekdag'))+'</option>'+days.map((day,i)=>'<option value="'+(i+1)+'" '+(Number(review.weekday)===i+1?'selected':'')+'>'+esc(t(day))+'</option>').join('')+'</select></label>';
      if(isProject)fields+=checkbox('replaceDates',t('Bestaande datums ook vervangen door de gekozen weekdag'));
    }
    const description=a.proposals.find(p=>M.norm(p.label)==='omschrijving'&&a.mapping[p.column]==='name');
    if(isProject&&description&&Object.values(a.mapping).includes('hours')){
      const matches=sheet.rows.filter(r=>r.rowNo>a.dataHeader&&(!r.hidden||session.includeHidden)).map(r=>M.departmentSplit(r.values[description.column])).filter(Boolean);
      if(matches.length){
        fields+=checkbox('splitDepartments',t('Splits de omschrijving bij · en wijs de uren toe aan de genoemde bestaande afdeling'));
        fields+='<p>'+matches.slice(0,4).map(s=>esc(s.name)+' → '+esc(s.department)).join(' · ')+'</p>';
      }
    }
    return fields?'<fieldset><legend>'+esc(t('Voorstellen controleren'))+'</legend>'+fields+'</fieldset>':'';
  }
  function coverage(sheet){
    const a=analyze(sheet),grid=session.layouts[sheet.name];
    const unmapped=a.proposals.filter(p=>!a.mapping[p.column]&&!(grid&&p.column>=grid.from&&p.column<=grid.to)&&sheet.rows.some(row=>row.rowNo>a.dataHeader&&String(row.values[p.column]??'').trim()));
    return {unmapped,rows:sheet.rows.filter(row=>row.rowNo>a.dataHeader&&row.values.some(value=>String(value??'').trim())).length,hidden:sheet.rows.filter(row=>row.hidden).length};
  }
  function derivedView(derived){
    const proposal=derived.proposal||{},basis=derived.basis||{},effort=basis.effort,calendar=basis.calendar,days=['','Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'];
    return '<details><summary>'+esc(t('Berekening en kalender controleren'))+'</summary>'+(effort?'<p>'+effort.people+' × '+effort.hoursPerPersonDay+' × '+effort.workdays+' = '+(proposal.hours??'—')+' '+esc(t('mensuren'))+'</p>':'')+(basis.duration!==undefined?'<p>'+esc(t('Duur in werkdagen'))+': '+basis.duration+'</p>':'')+(calendar?'<p>'+esc(t('Werkbare dagen'))+': '+Object.entries(calendar.workweek||{}).filter(([,working])=>working).map(([day])=>esc(t(days[Number(day)]))).join(', ')+'</p>'+Object.entries(calendar.overrides||{}).map(([day,closed])=>'<p>'+esc(day)+' · '+esc(t(closed?'Niet werkbaar':'Werkbaar'))+'</p>').join(''):'')+(basis.predecessor?'<p>'+esc(t('Voorganger'))+': '+esc(basis.predecessor.id)+' · '+esc(basis.predecessor.relation)+' '+basis.predecessor.lag+' · '+esc(basis.predecessor.anchor)+'</p>':'')+'<ul>'+Object.entries(proposal).map(([field,value])=>'<li>'+esc(fieldLabel(field))+': '+esc(value)+'</li>').join('')+'</ul></details>';
  }
  function coverageView(){
    return '<section class="si-coverage"><h3>'+esc(t('Dekkingsrapport'))+'</h3>'+selectedSheets().map(sheet=>{const c=coverage(sheet);return '<article><strong>'+esc(sheet.name)+'</strong><p>'+c.rows+' '+esc(t('bronregels'))+' · '+c.hidden+' '+esc(t('verborgen regels'))+'</p>'+(partTarget(sheet)==='board'?'<p class="si-badge valid">'+esc(t('Alle bronkolommen blijven in het vrije bord behouden.'))+'</p>':c.unmapped.length?'<p class="si-badge uncertain">'+esc(t('Niet gekoppelde kolommen'))+': '+esc(c.unmapped.map(p=>p.label||('#'+(p.column+1))).join(', '))+'</p><label><input type="checkbox" data-si-coverage="'+esc(sheet.name)+'" '+(session.coverageConfirmed[sheet.name]?'checked':'')+'> '+esc(t('Deze kolommen bewust overslaan; gewenste gegevens zijn gekoppeld of als eigen veld behouden'))+'</label>':'<p class="si-badge valid">'+esc(t('Alle gevulde bronkolommen zijn gekoppeld'))+'</p>')+(sheet.warnings?.length?'<p>'+esc(sheet.warnings.map(message).join(' · '))+'</p>':'')+'</article>';}).join('')+'</section>';
  }
  function hierarchyOptions(){return session.target==='hierarchy'?'<fieldset><legend>'+esc(t('Projecthiërarchie controleren'))+'</legend><p>'+esc(t('Een subproject wordt een echt project met een eigen identiteit. Controleer de bovenliggende koppeling; fasen groeperen alleen taken. Er worden geen capaciteitsboekingen aangemaakt.'))+'</p><label><input type=checkbox data-si-option=hierarchyConfirmed '+(session.hierarchyConfirmed?'checked':'')+'> '+esc(t('Projecten, subprojecten en hun bovenliggende koppelingen bewust aanmaken of bijwerken'))+'</label></fieldset>':'';}
  function calendarOptions(){return (session.target==='calendar'||session.target==='mixed'&&selectedSheets().some(sheet=>partTarget(sheet)==='calendar'))?'<fieldset><legend>'+esc(t('Kalenderwijzigingen'))+'</legend><label>'+esc(t('Kalenderdoel'))+'<select data-si-option=calendarScope><option value=company '+(session.calendarScope!=='personal'?'selected':'')+'>'+esc(t('Bedrijfskalender'))+'</option><option value=personal '+(session.calendarScope==='personal'?'selected':'')+'>'+esc(t('Bestaande medewerker'))+'</option></select></label><p>'+esc(t('Koppel Datum of Start/Einde en Werkbaar/beschikbaar of Niet werkbaar/verlof. Ja/nee zijn expliciete daguitzonderingen, geen uren. Nieuwe medewerkers worden hier niet aangemaakt.'))+'</p><label><input type=checkbox data-si-option=calendarConfirmed '+(session.calendarConfirmed?'checked':'')+'> '+esc(t('Doelkalender en de betekenis van ja/nee gecontroleerd'))+'</label></fieldset>':'';}
  function options(){
    return '<label><input type=checkbox data-si-option=reopenCompleted '+(session.reopenCompleted?'checked':'')+'> '+esc(t('Gereed werk bewust heropenen wanneer status of voortgang dat vraagt'))+'</label><label><input type=checkbox data-si-option=derivedConfirmed '+(session.derivedConfirmed?'checked':'')+'> '+esc(t('Afgeleide datums volgens de bedrijfskalender en personen × uren per persoon per werkdag gecontroleerd'))+'</label><label><input type=checkbox data-si-option=joinMatchingTasks '+(session.joinMatchingTasks?'checked':'')+'> '+esc(t('Complementaire taakregels met dezelfde bevestigde project- en taak-ID samenvoegen'))+'</label><div class="si-grid"><div><label>'+esc(t('Wat wil je meenemen?'))+'<select data-si-option="target">'+Object.entries(targets).filter(([id])=>targetAvailable(id)).map(([v,label])=>'<option value="'+v+'" '+(v===session.target?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label>'+esc(t('Toevoegen en bijwerken'))+'<select data-si-option="mode">'+[['both','Toevoegen en bijwerken'],['add','Alleen toevoegen'],['update','Alleen bijwerken']].map(([v,label])=>'<option value="'+v+'" '+(v===session.mode?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label></div><div><label>'+esc(t('Uren interpreteren'))+'<select data-si-option="hoursMeaning"><option value="">'+esc(t('Volgens kolomkop, anders controleren'))+'</option><option value="total" '+(session.hoursMeaning==='total'?'selected':'')+'>'+esc(t('Totaal uren'))+'</option><option value="day" '+(session.hoursMeaning==='day'?'selected':'')+'>'+esc(t('Uren per werkdag'))+'</option></select></label><label>'+esc(t('Soort resource zonder bronkolom'))+'<select data-si-option="resourceType">'+[['employee','Medewerker'],['tool','Middel'],['machine','Machine'],['vehicle','Voertuig'],['workspace','Werkplek']].map(([value,label])=>'<option value="'+value+'" '+(session.resourceType===value?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label>'+esc(t('Jaar voor weeknummers en korte datums'))+'<input type="number" min="1900" max="9999" data-si-option="year" value="'+session.year+'"></label><label><input type="checkbox" data-si-option="yearConfirmed" '+(session.yearConfirmed?'checked':'')+'> '+esc(t('Dit jaar is juist'))+'</label><label><input type="checkbox" data-si-option="includeHidden" '+(session.includeHidden?'checked':'')+'> '+esc(t('Verborgen rijen bewust meenemen'))+'</label><label><input type="checkbox" data-si-option="inheritGroups" '+(session.inheritGroups?'checked':'')+'> '+esc(t('Projectkoppen boven taken als groep gebruiken'))+'</label><label><input type="checkbox" data-si-option="createResources" '+(session.createResources?'checked':'')+'> '+esc(t('Nieuwe resources bewust aanmaken, zonder account of uitnodiging'))+'</label></div></div>';
  }
  function hourChoiceView(row){
    if(!row.selected||!row.hourChoices?.length)return '';
    const format=new Intl.NumberFormat(L.get?.()||'nl',{useGrouping:false,maximumFractionDigits:3});
    return row.hourChoices.map(({column,field,raw,choices,selected})=>{
      const option=(id,label)=>'<option value="'+id+'" '+(selected===id?'selected':'')+'>'+esc(label)+' · '+esc(format.format(choices[id]))+' h</option>';
      return '<label>'+esc(fieldLabel(field))+' · '+esc(raw)+
        '<select data-si-hours="'+column+'" data-sheet="'+esc(row.source.sheet)+'" data-row="'+row.source.row+'" data-field="'+esc(field)+'">'+
        '<option value="">'+esc(t('Kies het aantal uren'))+'</option>'+
        option('decimal',t('Decimaal getal'))+option('thousands',t('Duizendtallen'))+'</select></label>';
    }).join('');
  }
  function render(){
    if(!dialog)return;const fieldSelectionOpen=!!$('[data-si-field-updates]')?.open;previewReader?.destroy();previewReader=null;error();
    dialog.querySelector('ol').innerHTML=steps.map((label,i)=>'<li '+(session.step===i+1?'aria-current="step"':'')+'>'+(i+1)+'. '+esc(t(label))+'</li>').join('');
    $('[data-si-back]').disabled=session.step===1||session.busy||session.done;
    $('[data-si-next]').textContent=t(session.step===5?(session.pending?'Opnieuw opslaan':'Importeren'):'Volgende');
    $('[data-si-next]').disabled=session.busy||session.done;
    const main=dialog.querySelector('main');
    if(session.step===1){
      main.innerHTML='<p>'+esc(cw('Kies je planning of plak cellen. Controleer daarna wat CWS heeft herkend.','Choose a schedule or paste cells. Check what CWS recognized.','Terminplan auswählen oder Zellen einfügen. Anschließend die Erkennung prüfen.'))+ '</p><p data-si-formats>'+esc(cw('Excel, Microsoft Project (MPP14 of XML), Primavera P6 (XER, XML), Asta Powerproject (PP SQLite), GanttProject (GAN), OpenDocument, PDF, foto of schermafbeelding, CSV, TSV, TXT, PSV en JSON.','Excel, Microsoft Project (MPP14 or XML), Primavera P6 (XER, XML), Asta Powerproject (PP SQLite), GanttProject (GAN), OpenDocument, PDF, photo or screenshot, CSV, TSV, TXT, PSV and JSON.','Excel, Microsoft Project (MPP14 oder XML), Primavera P6 (XER, XML), Asta Powerproject (PP SQLite), GanttProject (GAN), OpenDocument, PDF, Foto oder Bildschirmfoto, CSV, TSV, TXT, PSV und JSON.'))+'</p><div class="si-grid"><div><label>'+esc(t('Bestanden toevoegen'))+'<input type="file" accept="'+window.CWSImportFormats.accepted+'"  multiple data-si-file></label><p data-si-file-name>'+esc(session.fileName)+'</p><label>'+esc(t('Foto maken of kiezen'))+'<input type="file" accept="image/*" capture="environment" data-si-camera></label></div><div><label>'+esc(t('Cellen plakken'))+'<textarea data-si-paste placeholder="'+esc(t('Kopieer cellen inclusief kolomkoppen uit Excel'))+'"></textarea></label><button type="button" data-si-use-paste>'+esc(t('Geplakte cellen gebruiken'))+'</button></div></div><p>'+esc(cw('Tot 10 MB per bestand, maximaal 10 PDF-pagina’s per bestand. Tot 10 beelden van 12 MB en 20 megapixels per stuk. Gebruik PNG, JPEG of WebP.','Up to 10 MB per file and 10 pages per PDF. Up to 10 images of 12 MB and 20 megapixels each. Use PNG, JPEG or WebP.','Bis 10 MB pro Datei und 10 Seiten je PDF. Bis 10 Bilder mit je 12 MB und 20 Megapixeln. PNG, JPEG oder WebP verwenden.'))+'</p><p>'+esc(t('Macro’s worden niet uitgevoerd. Formules worden als opgeslagen waarde gelezen. Fotoherkenning gebeurt op dit apparaat. Je controleert onduidelijke tekst vóór de import.'))+'</p><div data-si-sheets>'+sheetChoices()+'</div>'+sourceLayouts();
      void mountConstruction(main);
      for(const input of dialog.querySelectorAll('[data-si-file],[data-si-camera]'))input.onchange=async e=>{try{error(t('Bestand lezen…'));await filesChosen(e.target.files);error();}catch(cause){error(message(cause));}};
      $('[data-si-use-paste]').onclick=()=>{try{const sheet=M.paste($('[data-si-paste]').value);sheet.pastedAt=new Date().toISOString();if(!sheet.rows.length)throw Error(t('Plak eerst cellen.'));load({fileName:'Geplakte cellen',sheets:[sheet]},{append:true});}catch(e){error(message(e));}};
    }else if(session.step===2||session.step===3){
      main.innerHTML=constructionNotice()+firstProjectChoice()+options()+hierarchyOptions()+calendarOptions()+(session.target==='mixed'?'<p>'+esc(t('Projecten, taken, resources en kalenders blijven afzonderlijke onderdelen van één controleerbare import. Projecten en resources worden vóór hun verwijzingen verwerkt. Vrije borden importeer je afzonderlijk.'))+'</p><label><input type=checkbox data-si-option=combinedKeysConfirmed '+(session.combinedKeysConfirmed?'checked':'')+'> '+esc(t('Project- en resource-identiteiten tussen de brononderdelen gecontroleerd'))+'</label>':'')+selectedSheets().map(sheet=>{
        const a=analyze(sheet);
        const notice=sheet.timelineTable?'<p role="status">'+esc(t('Alleen de tabel links van de tijdlijn is gelezen. Controleer de koprij en elke taak. Koppel datums en uren alleen als ze duidelijk in de tabel staan.'))+'</p>'+(!Object.values(a.mapping).includes('task')?'<p class="si-error">'+esc(t('Geen betrouwbare taakkolom gevonden. Kies de koprij en koppel de taak handmatig of probeer een scherpere uitsnede.'))+'</p>':''):'';
        return '<h3>'+esc(sheet.name)+'</h3>'+notice+componentOptions(sheet)+gridControls(sheet)+'<label>'+esc(t('Koprij'))+'<input type="number" min="1" data-si-header="'+esc(sheet.name)+'" value="'+a.headerRow+'"></label><label>'+esc(t('Opgeslagen importprofiel'))+'<select data-si-load-profile="'+esc(sheet.name)+'"><option value="">'+esc(t('Kies een passend bedrijfsprofiel'))+'</option>'+session.profiles.map((profile,i)=>profile.signature===profileKey(sheet)?'<option value="'+i+'">'+esc(profile.name+' · '+t(targets[profile.target]||profile.target))+'</option>':'').join('')+'</select></label><div class="si-scroll"><table class="si-mapping"><thead><tr><th>'+esc(t('Bronkolom'))+'</th><th>'+esc(t('Voorbeeld'))+'</th><th>'+esc(t('CWS-veld'))+'</th><th>'+esc(t('Herkenning'))+'</th></tr></thead><tbody>'+a.proposals.map(p=>'<tr><td>'+esc(p.label)+'</td><td>'+esc(sheet.rows.find(row=>row.rowNo>a.dataHeader&&String(row.values[p.column]??'').trim())?.values[p.column]??'')+'</td><td><select data-si-map data-sheet="'+esc(sheet.name)+'" data-column="'+p.column+'"><option value="">'+esc(t('Overslaan'))+'</option>'+M.fields.map(f=>'<option value="'+f.id+'" '+(a.mapping[p.column]===f.id?'selected':'')+'>'+esc(t(f.label))+'</option>').join('')+'<option value="custom:'+M.hash(p.label)+'" '+(String(a.mapping[p.column]).startsWith('custom:')?'selected':'')+'>'+esc(t('Eigen veld'))+' · '+esc(p.label)+'</option></select></td><td><span class="si-badge '+(p.confidence>=.8?'valid':'uncertain')+'">'+esc(t(p.confidence>=.8?'Herkend':'Controleren'))+'</span> '+esc(t(p.reason==='ORDER_NOT_PROJECT'?'Ordernummer is niet automatisch projectnummer':p.reason==='DATE_CONTENT'?'Datums in de bron':p.reason==='STATUS_CONTENT'?'Statuswaarden in de bron':'Kolomnaam en inhoud'))+'</td></tr>').join('')+'</tbody></table></div>'+sourceReview(sheet,a)+sourceView(sheet);
      }).join('')+'<label>'+esc(t('Importprofiel bewaren als'))+(api().hasPermission?.('admin_settings')?'':' · '+esc(t('Alleen bedrijfsbeheerder')))+'<input '+(api().hasPermission?.('admin_settings')?'':'disabled')+' data-si-profile value="'+esc(session.profileName||'')+'" maxlength="80" placeholder="'+esc(t('Optioneel, voor dit bedrijf'))+'"></label>';
    }else{
      let plan;try{plan=preview();}catch(e){main.textContent='';error(message(e));return;}
      const labels={add:'Toevoegen',update:'Bijwerken',skip:'Overslaan'};session.resultPage=Math.min(session.resultPage,Math.max(0,Math.ceil(session.rows.length/100)-1));const pageRows=session.rows.slice(session.resultPage*100,(session.resultPage+1)*100);
      main.innerHTML='<div class="si-summary">'+esc(t(targets[session.target]))+': '+plan.counts.add+' '+esc(t('toevoegen'))+' · '+plan.counts.update+' '+esc(t('bijwerken'))+' · '+plan.counts.skip+' '+esc(t('overslaan'))+'</div>'+(plan.vanished?.length?'<section class="si-summary"><strong>'+esc(t('Niet meer in deze bron aangetroffen; bestaande gegevens blijven behouden'))+'</strong><ul>'+plan.vanished.map(row=>'<li>'+esc(row.name||row.id)+'</li>').join('')+'</ul></section>':'')+(plan.errors.length?'<p class="si-error">'+esc(t('Los de fouten op of deselecteer de betreffende regels.'))+'</p>':'')+(session.step===4?'<details data-si-field-updates '+(fieldSelectionOpen?'open':'')+'><summary>'+esc(t('Kies welke velden worden bijgewerkt'))+'</summary><div class="si-fields">'+[...M.fields,{id:'customFields',label:'Eigen velden'}].filter(f=>!['projectId','taskId'].includes(f.id)).map(f=>'<label><input type="checkbox" data-si-update="'+f.id+'" '+(session.updateFields.includes(f.id)?'checked':'')+'> '+esc(t(f.label))+' <input type="checkbox" data-si-clear="'+f.id+'" '+(session.clearFields.includes(f.id)?'checked':'')+'> '+esc(t('Lege bronwaarde wissen'))+'</label>').join('')+'</div><p>'+esc(t('Lege broncellen behouden bestaande waarden.'))+'</p></details>':'<p>'+esc(t('Controleer de wijzigingen hieronder. Importeren slaat de geselecteerde gegevens als één actie op.'))+'</p>')+'<div class="si-pages"><button type="button" data-si-result-page="-1" '+(session.resultPage===0?'disabled':'')+'>'+esc(t('Vorige'))+'</button><span>'+(session.resultPage+1)+' / '+Math.max(1,Math.ceil(session.rows.length/100))+'</span><button type="button" data-si-result-page="1" '+((session.resultPage+1)*100>=session.rows.length?'disabled':'')+'>'+esc(t('Volgende'))+'</button><button type="button" data-si-page-select="true">'+esc(t('Deze pagina selecteren'))+'</button><button type="button" data-si-page-select="false">'+esc(t('Deze pagina overslaan'))+'</button></div><div class="si-scroll"><table><thead><tr><th>'+esc(t('Selectie'))+'</th><th>'+esc(t('Bron'))+'</th><th>'+esc(t('Resultaat'))+'</th><th>'+esc(t('Wijzigingen / controle'))+'</th></tr></thead><tbody>'+pageRows.map(row=>{
        // Duplicate source records have the same business key. Show only the
        // result for this source line, including confirmed joins across sheets.
        const sameLine=source=>source?.sheet===row.source.sheet&&source.row===row.source.row;
        const item=row.selected?plan.items.find(i=>(i.key===row.key&&sameLine(i.source))||
          (i.joinedKeys?.includes(row.key)&&i.source?.parts?.some(sameLine))):null;
        const key=row.source.sheet+':'+row.source.row;
        if(row.source.type==='first-project')return '<tr data-si-parent-preview><td>+</td><td>'+esc(cw('Nieuw project','New project','Neues Projekt'))+'<br>'+esc(row.values.name)+'</td><td>'+esc(t(labels[item?.action||'skip']))+'</td><td>'+esc((item?.issues||[]).map(message).join(' · '))+'</td></tr>';
        return '<tr><td><input type="checkbox" data-si-select="'+esc(key)+'" '+(row.selected?'checked':'')+' aria-label="'+esc(t('Rij')+' '+row.source.row)+'"></td><td>'+esc(row.source.sheet)+' · '+row.source.row+'<br>'+esc(row.values.task||row.values.name||row.values.person||row.values.nr)+(session.target==='hierarchy'?'<label>'+esc(t('Onderdeeltype'))+'<select data-si-hierarchy="'+esc(key)+'"><option value="">'+esc(t('Kies een type'))+'</option>'+[['project','Project'],['subproject','Subproject'],['phase','Fase'],['task','Taak']].map(([id,label])=>'<option value="'+id+'" '+((session.rowTypes?.[key]||M.hierarchyProposal(row.values))===id?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label>':'')+'</td><td>'+esc(t(labels[item?.action||'skip']))+'</td><td>'+(row.selected?(item?.issues||row.issues):[]).map(issue=>'<div class="si-badge error">'+esc(message(issue))+'</div>').join('')+hourChoiceView(row)+(session.target==='tasks'&&item?.issues?.some(issue=>/PROJECT/.test(issue.code))?'<label>'+esc(t('Project koppelen'))+'<select data-si-project="'+esc(row.key)+'"><option value=""></option>'+Object.values(api().getState().projects?.byId||{}).map(p=>'<option value="'+esc(p.id)+'">'+esc([p.nr,p.name].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>':'')+allocationView(item?.allocation)+(item?.source?.derived?derivedView(item.source.derived):'')+(item?.diff?.length?'<details><summary>'+esc(t('Oud en nieuw'))+'</summary><table class="si-diff"><thead><tr><th>'+esc(t('Veld'))+'</th><th>'+esc(t('Bestaand'))+'</th><th>'+esc(t('Voorstel'))+'</th></tr></thead><tbody>'+item.diff.map(d=>'<tr><td>'+esc(fieldLabel(d.field))+'</td><td>'+esc(typeof d.before==='object'?JSON.stringify(d.before):d.before)+'</td><td>'+esc(typeof d.after==='object'?JSON.stringify(d.after):d.after)+'</td></tr>').join('')+'</tbody></table></details>':'')+'</td></tr>';
      }).join('')+'</tbody></table></div>'+(['tasks','mixed','hierarchy'].includes(session.target)&&plan.items.some(item=>item.projectId)&&plan.ok?'<button type="button" data-si-gantt-show>'+esc(t('Ganttvoorbeeld bekijken'))+'</button><section data-si-gantt></section>':'')+hierarchyOptions()+coverageView()+selectedSheets().map(sourceView).join('');
      $('[data-si-next]').disabled=session.busy||session.step===5&&(!plan.ok||!plan.items.some(i=>i.action!=='skip'));
    }
    if(session.step>=4&&session.plan?.errors?.some(i=>i.code==='NO_WORKDAYS')){
      const alert=document.createElement('p');alert.className='si-summary';alert.dataset.siCalendarConflict='';
      alert.textContent=cw('Een taak valt buiten de werkweek van dit bedrijf. Controleer de werkbare dagen of pas de brondata aan. CWS verschuift niets automatisch.','A task falls outside the company workweek. Check working days or correct the dates. Nothing moves automatically.','Ein Vorgang liegt außerhalb der Arbeitswoche. Arbeitstage oder Quelldaten prüfen. Es wird nichts automatisch verschoben.');main.prepend(alert);
    }
    if(session.notices?.length){
      const box=document.createElement('section');box.dataset.siNotices='';box.className='si-summary';box.setAttribute('role','status');
      const heading=document.createElement('strong');heading.textContent=cw('Controleer deze punten','Review these details','Diese Hinweise prüfen');box.append(heading);
      for(const note of session.notices){const line=document.createElement('p');line.textContent=note;box.append(line);}
      main.prepend(box);
    }
    bindFields();
    if(session.step===1&&session.workbook&&canEditSession()){
      const learning=window.CWSImportLearning;
      learning?.mountLayout({dialog,session,sheets:selectedSheets().filter(s=>!s.visionHierarchy),cw,saved:api().getState()?.settings?.[learning.property]});
    }
    if([2,3].includes(session.step)&&canEditSession()){
      const learning=window.CWSImportLearning;
      learning?.mount({dialog,session,sheets:selectedSheets().filter(s=>!s.visionHierarchy),analyze,partTarget,cw,fieldLabel,render,
        admin:api().hasPermission?.('admin_settings'),saved:api().getState()?.settings?.[learning.property]});
    }
    if(session.step>=4)window.CWSImportRevisions?.mount({dialog,session,cw,fieldLabel,render});
  }
  function sourceLayouts(){
    const layout=window.CWSSmartImportLayout;if(!layout)return '';
    return (session.workbook?.sheets||[]).map(sheet=>{const size=layout.dimensions(sheet),regions=layout.regions(sheet);return '<details class="si-source-region" data-si-region-sheet="'+esc(sheet.name)+'"><summary>'+esc(t('Bereik, tabelblokken en richting kiezen'))+' · '+esc(sheet.name)+'</summary><p>'+esc(t('Een voorstel verandert de bron niet. Bevestig het exacte bereik en controleer de broncoördinaten voordat je dit onderdeel gebruikt. Het oorspronkelijke werkblad blijft beschikbaar.'))+'</p><label>'+esc(t('Voorgesteld tabelblok'))+'<select data-si-region-proposal="'+esc(sheet.name)+'"><option value="">'+esc(t('Zelf een bereik kiezen'))+'</option>'+regions.map((region,i)=>'<option value="'+i+'">'+region.rowStart+'–'+region.rowEnd+' · '+(region.columnStart+1)+'–'+(region.columnEnd+1)+'</option>').join('')+'</select></label><div class="si-grid">'+[['rowStart','Eerste bronrij',1],['rowEnd','Laatste bronrij',size.rows],['columnStart','Eerste bronkolom',1],['columnEnd','Laatste bronkolom',size.columns]].map(([key,label,value])=>'<label>'+esc(t(label))+'<input type="number" min="1" data-si-region="'+key+'" value="'+value+'"></label>').join('')+'</div><label><input type="checkbox" data-si-region-transpose> '+esc(t('Rijen en kolommen omwisselen'))+'</label><label><input type="checkbox" data-si-region-confirm> '+esc(t('Bereik, richting en eventuele verborgen brongegevens gecontroleerd'))+'</label><button type="button" data-si-region-apply="'+esc(sheet.name)+'">'+esc(t('Dit brononderdeel gebruiken'))+'</button></details>';}).join('');
  }
  function sheetChoices(){return (session.workbook?.sheets||[]).map(sheet=>'<label><input type="checkbox" data-si-sheet="'+esc(sheet.name)+'" '+(session.sheets.includes(sheet.name)?'checked':'')+'> '+esc(sheet.name)+' · '+sheet.rows.length+' '+esc(t('regels'))+(sheet.warnings?.length?' · '+esc(sheet.warnings.map(message).join(' · ')):'')+'</label>').join('');}
  function load(book,{append=false}={}){
    // Recognise a full CWS table even when the export writer has never loaded.
    const header='Row type|Project number|Project name|Task ID|Task|Phase|Start date|End date|Total hours|Milestone|Predecessors|Percent complete|Status|Department|Notes|Duration'.split('|');
    const only=book.sheets.length===1&&book.sheets[0];
    if(only&&only.rows?.[1]?.values?.[0]==='project'&&only.rows[0].values.length===header.length&&header.every((key,i)=>only.rows[0].values[i]===key)){
      only.sourceType='cws-office';book.suggestedTarget='hierarchy';
    }
    session.newParent=null;invalidateDerived();
    const previous=append?session.workbook:null,names=new Set(previous?.sheets?.map(s=>s.name)||[]),added=[];
    for(const input of book.sheets){const sheet=copy(input);if(sheet.name in Object.prototype)sheet.name='CWS '+sheet.name;const original=sheet.name;let n=1;while(names.has(sheet.name))sheet.name=original+' ('+(++n)+')';names.add(sheet.name);sheet.sourceFile||=book.fileName;added.push(sheet);}
    if((previous?.sheets?.length||0)+added.length>80||[...(previous?.sheets||[]),...added].reduce((n,s)=>n+s.rows.reduce((m,r)=>m+r.values.length,0),0)>500000)throw Error('SOURCE_LIMIT');
    session.workbook={fileName:[previous?.fileName,book.fileName].filter(Boolean).join(', '),sheets:[...(previous?.sheets||[]),...added]};session.fileName=session.workbook.fileName;
    session.notices=[...new Set([...(previous?session.notices||[]:[]),...(book.notices||[]).map(n=>book.fileName+' · '+n)])];
    if(!previous){session.sheets=[];session.mappings={};session.headers={};session.selection={};session.sourcePages={};session.resultPage=0;}
    const chosen=added.filter(sheet=>sheet.sourceType==='image');if(!chosen.length&&added.length)chosen.push(added.slice().sort((a,b)=>M.recognize(b).score-M.recognize(a).score)[0]);
    if(!previous&&added.length&&added.every(sheet=>sheet.timelineTable||sheet.pdfTimeline)&&canEdit('tasks'))session.target='tasks';
    if(!previous){
      session.construction=null;
      const proposal=added.length===1&&!added[0].visionHierarchy&&canUseConstruction()&&constructionProposal(added[0]);
      if(proposal){
        const sheet=added[0];
        session.construction={sheet,sourceKey:proposal.sourceKey};
        session.mappings[sheet.name]=proposal.mapping;
        session.headers[sheet.name]=1;session.target='hierarchy';session.hierarchyConfirmed=false;
        session.mode='add';session.hoursMeaning='total';
      }
    }
    if(!previous&&book.suggestedTarget==='hierarchy'&&canEdit('hierarchy')){
      session.target='hierarchy';session.mode='add';session.hoursMeaning='total';session.hierarchyConfirmed=false;
      for(const sheet of added)if(['mspdi','primavera','asta','ganttproject','cws-office'].includes(sheet.sourceType))session.headers[sheet.name]=1;
    }else if(!previous&&!session.construction&&chosen.length===1&&canEdit('tasks')){
      const fields=Object.values(analyze(chosen[0]).mapping);
      if(fields.includes('task')&&!fields.includes('hierarchyType')&&!fields.includes('hierarchyCode'))session.target='tasks';
    }
    for(const sheet of added)if(sheet.visionHierarchy){
      session.headers[sheet.name]=1;session.mappings[sheet.name]={...sheet.visionMapping};
    }
    session.sheets.push(...chosen.map(s=>s.name));render();
  }
  function bindFields(){
    const create=$('[data-si-create-project]'),firstName=$('[data-si-first-name]');
    if(create&&firstName){
      const updateNewParent=()=>{
        const c=firstProjectCandidate();
        session.newParent=create.checked&&c?{signature:c.signature,name:firstName.value}:null;
        invalidateDerived();session.plan=null;
      };
      create.onchange=updateNewParent;firstName.oninput=updateNewParent;
    }
    dialog.querySelectorAll('[data-si-review]').forEach(input=>input.onchange=()=>{
      const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet);
      invalidateDerived();
      session.sourceReviews.set(sheet,{...session.sourceReviews.get(sheet),[input.dataset.siReview]:input.type==='checkbox'?input.checked:input.value});
    });
    dialog.querySelectorAll('[data-si-part-target]').forEach(input=>input.onchange=()=>{invalidateDerived();session.sheetTargets[input.dataset.siPartTarget]=input.value;session.combinedKeysConfirmed=false;render();});
    dialog.querySelectorAll('[data-si-region-proposal]').forEach(input=>input.onchange=()=>{const sheet=session.workbook.sheets.find(sheet=>sheet.name===input.dataset.siRegionProposal),region=window.CWSSmartImportLayout.regions(sheet)[Number(input.value)],host=input.closest('[data-si-region-sheet]');if(!region||input.value==='')return;for(const [key,value]of Object.entries(region)){const field=host.querySelector('[data-si-region='+key+']');if(field)field.value=value+(key.startsWith('column')?1:0);}host.querySelector('[data-si-region-confirm]').checked=false;});
    dialog.querySelectorAll('[data-si-region-apply]').forEach(button=>button.onclick=()=>{try{const host=button.closest('[data-si-region-sheet]');if(!host.querySelector('[data-si-region-confirm]').checked)throw Error('SOURCE_REGION_CONFIRM');const sheet=session.workbook.sheets.find(sheet=>sheet.name===button.dataset.siRegionApply),range={};for(const input of host.querySelectorAll('[data-si-region]'))range[input.dataset.siRegion]=Number(input.value)-(input.dataset.siRegion.startsWith('column')?1:0);range.transpose=host.querySelector('[data-si-region-transpose]').checked;range.name=sheet.name+' · '+range.rowStart+'-'+range.rowEnd+' / '+(range.columnStart+1)+'-'+(range.columnEnd+1)+(range.transpose?' T':'');invalidateDerived();const transformed=window.CWSSmartImportLayout.transform(sheet,range);session.sheets=session.sheets.filter(name=>name!==sheet.name);load({fileName:sheet.sourceFile||session.fileName,sheets:[transformed]},{append:true});error();}catch(cause){error(message(cause));}});

    dialog.querySelectorAll('[data-si-layout]').forEach(input=>input.onchange=()=>{invalidateDerived();const name=input.dataset.siLayout,sheet=selectedSheets().find(s=>s.name===name);if(input.value==='grid'){resetGrid(sheet);if(session.target==='mixed')session.sheetTargets[name]='tasks';else session.target='tasks';}else delete session.layouts[name];delete session.coverageConfirmed[name];render();});
    dialog.querySelectorAll('[data-si-date-row]').forEach(input=>input.onchange=()=>{invalidateDerived();resetGrid(selectedSheets().find(s=>s.name===input.dataset.siDateRow),Number(input.value));render();});
    dialog.querySelectorAll('[data-si-grid]').forEach(input=>input.onchange=()=>{invalidateDerived();const grid=session.layouts[input.dataset.sheet],key=input.dataset.siGrid;grid[key]=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value)-1:input.value;if(key!=='confirmed')invalidateGrid(input.dataset.sheet);if(['from','to'].includes(key)){delete session.coverageConfirmed[input.dataset.sheet];render();}});
    dialog.querySelectorAll('[data-si-color],[data-si-color-value]').forEach(input=>input.onchange=()=>{invalidateDerived();const grid=session.layouts[input.dataset.sheet],color=input.dataset.siColor||input.dataset.siColorValue;grid.meanings[color]||={role:'',value:''};grid.meanings[color][input.hasAttribute('data-si-color')?'role':'value']=input.value;invalidateGrid(input.dataset.sheet);});
    dialog.querySelectorAll('[data-si-coverage]').forEach(input=>input.onchange=()=>{session.coverageConfirmed[input.dataset.siCoverage]=input.checked;render();});
    const ganttButton=$('[data-si-gantt-show]');if(ganttButton)ganttButton.onclick=ganttPreview;
    dialog.querySelectorAll('[data-si-load-profile]').forEach(input=>input.onchange=()=>{if(input.value==='')return;const sheet=selectedSheets().find(s=>s.name===input.dataset.siLoadProfile),profile=session.profiles[Number(input.value)];invalidateDerived();if(profile?.signature!==profileKey(sheet)){error(t('Dit profiel past niet bij de bronstructuur.'));return;}session.mappings[sheet.name]=copy(profile.mapping);session.target=profile.target;if(profile.grid)session.layouts[sheet.name]={...copy(profile.grid),confirmed:false};else delete session.layouts[sheet.name];if(profile.headerRow)session.headers[sheet.name]=profile.headerRow;if(profile.grid){const a=analyze(sheet);session.layouts[sheet.name].dateRow=M.gridProposal(sheet,{headerRow:a.headerRow,dateRow:profile.grid.dateRow}).dateRow;}session.profileName=profile.name;render();});
    dialog.querySelectorAll('[data-si-source-page]').forEach(button=>button.onclick=()=>{session.sourcePages[button.dataset.sheet]=Math.max(0,(session.sourcePages[button.dataset.sheet]||0)+Number(button.dataset.siSourcePage));render();const detail=[...dialog.querySelectorAll('[data-source-sheet]')].find(n=>n.dataset.sourceSheet===button.dataset.sheet);if(detail)detail.open=true;});
    dialog.querySelectorAll('[data-si-result-page]').forEach(button=>button.onclick=()=>{session.resultPage=Math.max(0,session.resultPage+Number(button.dataset.siResultPage));render();});
    dialog.querySelectorAll('[data-si-page-select]').forEach(button=>button.onclick=()=>{invalidateDerived();for(const row of session.rows.slice(session.resultPage*100,(session.resultPage+1)*100))session.selection[row.source.sheet+':'+row.source.row]=button.dataset.siPageSelect==='true';render();});
    dialog.querySelectorAll('[data-si-image-layout]').forEach(input=>input.onchange=()=>{session.imageLayoutConfirmed[input.dataset.siImageLayout]=input.checked;});
    dialog.querySelectorAll('[data-si-reviewed]').forEach(input=>input.onchange=()=>{const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet),row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row)),column=Number(input.dataset.column);row.ocrReviewed=input.checked?[...new Set([...(row.ocrReviewed||[]),column])]:(row.ocrReviewed||[]).filter(col=>col!==column);});
    dialog.querySelectorAll('[data-si-image-source]').forEach(host=>{const sheet=selectedSheets().find(s=>s.name===host.dataset.siImageSource);window.CWSSmartImportImages?.source(host,sheet?.imageId);});
    dialog.querySelectorAll('[data-si-cell]').forEach(input=>input.onfocus=()=>{const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet),row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row));if(sheet.imageId){const host=[...dialog.querySelectorAll('[data-si-image-source]')].find(n=>n.dataset.siImageSource===sheet.name);window.CWSSmartImportImages?.source(host,sheet.imageId,row.sourceBoxes?.[input.dataset.column]);}});
    dialog.querySelectorAll('[data-si-sheet]').forEach(input=>input.onchange=()=>{invalidateDerived();session.sheets=input.checked?[...new Set([...session.sheets,input.dataset.siSheet])]:session.sheets.filter(name=>name!==input.dataset.siSheet);});
    if(!targetAvailable('resources')){
      session.createResources=false;
      for(const field of dialog.querySelectorAll('[data-si-option=createResources],[data-si-option=resourceType]'))field.closest('label')?.remove();
    }
    dialog.querySelectorAll('[data-si-option]').forEach(input=>input.onchange=()=>{if(input.dataset.siOption!=='derivedConfirmed')invalidateDerived();if(['year','yearConfirmed','includeHidden'].includes(input.dataset.siOption))Object.keys(session.layouts).forEach(invalidateGrid);session[input.dataset.siOption]=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;if(input.dataset.siOption==='target'){if(input.value==='auto'){session.target='mixed';for(const sheet of selectedSheets()){const fields=Object.values(analyze(sheet).mapping);session.sheetTargets[sheet.name]=fields.some(field=>['isWorking','nonWorking'].includes(field))?'calendar':fields.some(field=>['task','taskId'].includes(field))?'tasks':fields.some(field=>['person','email','mondayHours','tuesdayHours','wednesdayHours','thursdayHours','fridayHours','saturdayHours','sundayHours'].includes(field))?'resources':'projects';}session.combinedKeysConfirmed=false;}render();}if(input.dataset.siOption==='calendarScope')session.calendarConfirmed=false;if(input.dataset.siOption==='derivedConfirmed'&&session.step>=4)render();});
    dialog.querySelectorAll('[data-si-header]').forEach(input=>input.onchange=()=>{invalidateDerived();session.headers[input.dataset.siHeader]=Number(input.value);delete session.mappings[input.dataset.siHeader];if(session.layouts[input.dataset.siHeader])resetGrid(selectedSheets().find(s=>s.name===input.dataset.siHeader));render();});
    dialog.querySelectorAll('[data-si-map]').forEach(input=>input.onchange=()=>{invalidateDerived();const name=input.dataset.sheet;invalidateGrid(name);session.mappings[name]||=copy(analyze(selectedSheets().find(s=>s.name===name)).mapping);session.mappings[name][input.dataset.column]=input.value;
      const sheet=selectedSheets().find(s=>s.name===name);
      window.CWSImportLearning?.remember(session,sheet,partTarget(sheet),analyze(sheet),input.dataset.column,input.value);
      input.closest('tr').querySelector('[data-si-suggestion]')?.remove();delete session.coverageConfirmed[name];});
    dialog.querySelectorAll('[data-si-hours]').forEach(input=>{
      const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet);
      const row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row)),column=Number(input.dataset.siHours);
      const raw=row.values[column];
      input.onchange=()=>{
        // Only accept the two values shown for this particular source value.
        const reviews=session.hourReviews.get(row)||{};
        reviews[column]={raw,field:input.dataset.field,choice:input.value};
        session.hourReviews.set(row,reviews);
        invalidateDerived();
        render();
      };
    });
    dialog.querySelectorAll('[data-si-cell]').forEach(input=>input.onchange=()=>{invalidateDerived();const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet),row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row));const col=Number(input.dataset.column);row.values[col]=input.value;
      const reviews=session.hourReviews.get(row);if(reviews)delete reviews[col];
      if(session.step===5&&!session.pending){
        session.plan=null;$('[data-si-next]').disabled=true;
        error(t('Opnieuw controleren'));
      }
      invalidateGrid(sheet.name);if(row.imageId)row.ocrReviewed=[...new Set([...(row.ocrReviewed||[]),col])];});
    dialog.querySelectorAll('[data-si-recheck]').forEach(button=>button.onclick=render);
    dialog.querySelectorAll('[data-si-hierarchy]').forEach(input=>input.onchange=()=>{invalidateDerived();session.rowTypes||={};session.rowTypes[input.dataset.siHierarchy]=input.value;session.hierarchyConfirmed=false;render();});
    dialog.querySelectorAll('[data-si-select]').forEach(input=>input.onchange=()=>{invalidateDerived();session.selection[input.dataset.siSelect]=input.checked;render();});
    dialog.querySelectorAll('[data-si-update]').forEach(input=>input.onchange=()=>{invalidateDerived();session.updateFields=input.checked?[...new Set([...session.updateFields,input.dataset.siUpdate])]:session.updateFields.filter(field=>field!==input.dataset.siUpdate);render();});
    dialog.querySelectorAll('[data-si-project]').forEach(input=>input.onchange=()=>{invalidateDerived();const row=session.rows.find(row=>row.key===input.dataset.siProject),group=[...dialog.querySelectorAll('[data-si-project-group]')].find(node=>node.dataset.siProjectGroup===input.dataset.siProject);session.projectMatches[input.dataset.siProject]=input.value;if(group?.checked&&row){const identity=M.norm(row.values.projectId||row.values.nr||row.group?.name||row.values.name);if(identity)for(const other of session.rows.filter(row=>row.selected&&M.norm(row.values.projectId||row.values.nr||row.group?.name||row.values.name)===identity))session.projectMatches[other.key]=input.value;}render();});
    dialog.querySelectorAll('[data-si-clear]').forEach(input=>input.onchange=()=>{invalidateDerived();session.clearFields=input.checked?[...new Set([...session.clearFields,input.dataset.siClear])]:session.clearFields.filter(field=>field!==input.dataset.siClear);render();});
    const profile=$('[data-si-profile]');if(profile)profile.onchange=()=>{session.profileName=profile.value.trim();};
  }
  async function commit(){
    if(!canEditSession())throw Error(t('Je hebt geen rechten voor dit importdoel.'));
    session.busy=true;$('[data-si-next]').disabled=true;
    try{
      if(!session.pending){
        if(session.version!==api().getRemoteVersion?.())throw Error('IMPORT_CONFLICT');
        const plan=session.plan;if(!plan?.ok)throw Error('PLAN_INVALID');
        if(plan.items.some(item=>item.revision?.conflicts?.length)&&!$('[data-si-conflicts]')?.checked)throw Error('IMPORT_CONFLICT');
        if(plan.operations?.some(op=>op.path[1]==='smartImportLearningV1')&&!api().hasPermission?.('admin_settings'))throw Error('IMPORT_CONFLICT');
        if(session.target==='board'){
          session.boardRequest||={action:'create',boardId:'imp-'+M.hash(M.stable(plan.document)),requestId:crypto.randomUUID(),version:0,name:session.boardName||session.fileName.slice(0,120),document:plan.document};
          const response=await window.CWSCompany.fetch('/api/planboards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(session.boardRequest)}),body=await response.json();
          if(!response.ok)throw Error(body.error||t('Opslaan is niet gelukt.'));lastApplied={board:body.board};
        }else{
          const result=api().mutate('smart_import',{target:session.target,file:session.fileName,counts:plan.counts},draft=>{
            const next=M.apply(draft,plan);
            if(session.profileName&&api().hasPermission?.('admin_settings')){
              next.settings.excelImportProfiles=next.settings.excelImportProfiles||[];
              for(const sheet of selectedSheets()){const profile={name:session.profileName,target:partTarget(sheet),signature:profileKey(sheet),mapping:copy(analyze(sheet).mapping),headerRow:analyze(sheet).headerRow,grid:copy(session.layouts[sheet.name]||null)};next.settings.excelImportProfiles=next.settings.excelImportProfiles.filter(p=>!(p.signature===profile.signature&&p.target===profile.target&&p.name===profile.name));next.settings.excelImportProfiles.push(profile);}
              next.settings.excelImportProfiles=next.settings.excelImportProfiles.slice(-50);
            }
            return next;
          });
          if(result?.ok===false)throw Error(result.errors?.join('\n')||t('Importeren is niet gelukt.'));
          const current=api().getState();lastApplied={plan:{...plan,operations:plan.operations.map(op=>({...op,after:copy(op.path.reduce((v,k)=>v?.[k],current))}))}};
          session.pending=true;
        }
      }
      if(session.target!=='board'){
        const saved=await api().persistNow('smart-import-confirmed');
        if(saved===false||api().hasPendingChanges?.())throw Error(browserOnly()
          ?t('Opslaan in deze browser is niet gelukt. Kies Opnieuw opslaan.')
          :t('De import is lokaal bewaard, maar nog niet centraal bevestigd. Kies Opnieuw opslaan.'));
      }
      session.pending=false;session.done=true;
      const confirmation=browserOnly()?t('Import alleen in deze browser opgeslagen.'):t('Import centraal opgeslagen.');
      dialog.querySelector('main').innerHTML='<div class="si-summary" role="status">'+esc(confirmation)+'</div><p>'+esc(session.fileName)+'</p><p data-si-counts>'+session.plan.counts.add+' '+esc(t('toegevoegd'))+' · '+session.plan.counts.update+' '+esc(t('bijgewerkt'))+'</p><button type="button" data-si-undo>'+esc(t('Deze import terugdraaien'))+'</button><button type="button" data-si-open>'+esc(t('Gegevens openen'))+'</button>';
      $('[data-si-undo]').onclick=async()=>{
        try{
          await undo();
          dialog.querySelector('[data-si-partners]')?.remove();
          $('[data-si-undo]').disabled=true;
          if(browserOnly()){
            error();
            $('.si-summary').textContent=t('Import teruggedraaid. De wijziging is alleen in deze browser opgeslagen.');
            $('[data-si-counts]').hidden=true;
            $('[data-si-open]').hidden=true;
          }else error(t('Import teruggedraaid en centraal opgeslagen.'));
        }catch(e){error(message(e));}
      };
      $('[data-si-open]').onclick=()=>{
        const target=session.target,item=session.plan.items.find(row=>row.projectId&&row.id&&row.action!=='skip')||session.plan.items.find(row=>row.projectId&&row.id);
        // Opening an import must select its actual project, including a completed
        // project which the ordinary picker intentionally hides by default.
        if(['tasks','mixed','hierarchy'].includes(target)&&item)api().setUi(ui=>{ui.globalSearchTarget={module:'gantt',projectId:item.projectId,taskId:item.id,openedAt:new Date().toISOString()};});
        close();window.Router?.loadApp?.(['tasks','mixed','hierarchy'].includes(target)&&item?'gantt':target==='projects'?'projecten':target==='board'?'capaciteit-dagplanning':'instellingen');
      };
      if(!browserOnly()&&session.target!=='board'){
        try{window.CWSImportPartners?.mount({dialog,plan:session.plan,companyId:session.companyId,close});}
        catch{error(cw('Opgeslagen. Open de Gantt om partners uit te nodigen.','Saved. Open Gantt to invite partners.','Gespeichert. Partner über das Gantt-Diagramm einladen.'));}
      }
      $('[data-si-next]').hidden=true;$('[data-si-back]').disabled=true;
    }finally{session.busy=false;if(dialog?.isConnected){$('[data-si-next]').disabled=session.done;$('[data-si-next]').textContent=t(session.pending?'Opnieuw opslaan':'Importeren');}}
  }
  async function undo(){
    if(!lastApplied)throw Error('PLAN_INVALID');
    if(lastApplied.board){const board=lastApplied.board,response=await window.CWSCompany.fetch('/api/planboards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',boardId:board.boardId,version:board.version,requestId:crypto.randomUUID(),name:board.name,document:{view:'list',columns:[],rows:[],merges:[]}})});if(!response.ok)throw Error('IMPORT_CONFLICT');}
    else{
      if(!lastApplied.localUndoPending){
        const result=api().mutate('smart_import_undone',{target:lastApplied.plan.target},draft=>M.apply(draft,lastApplied.plan,{undo:true}));
        if(result?.ok===false)throw Error(result.errors?.[0]||'IMPORT_CONFLICT');
        // Retry only the browser save if the inverse operation has already succeeded.
        lastApplied.localUndoPending=browserOnly();
      }
      if(!await api().persistNow('smart-import-undo')||api().hasPendingChanges?.())throw Error(browserOnly()
        ?t('Opslaan in deze browser is mislukt. Kies nogmaals ‘Deze import terugdraaien’.')
        :t('Herstel is nog niet centraal bevestigd. Probeer opnieuw op te slaan.'));
      lastApplied.localUndoPending=false;
    }
  }
  document.getElementById("workspaceImport")?.addEventListener("click",open);
  window.CWSSmartImport={open,undo,constructionBook,constructionProposal};
})();
