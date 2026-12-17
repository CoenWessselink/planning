/* One reviewable import transaction, reusing the bounded native XLSX reader. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s},t=s=>L.t(s),M=window.CWSSmartImportModel;
  if(!M)return;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const copy=v=>JSON.parse(JSON.stringify(v));
  const codes={RESOURCE_TYPE_UNKNOWN:'Kies het soort resource: medewerker, middel, machine, voertuig of werkplek.',DUPLICATE_MAPPING:'Een CWS-veld is aan meerdere kolommen gekoppeld. Kies één bronkolom.',HOURS_DATES_REQUIRED:'Uren per dag vereisen een geldige start- en einddatum.',YEAR_REQUIRED:'Bevestig het jaar bij weeknummers en korte datums.',DATE_INVALID:'Ongeldige datum. Gebruik dag-maand-jaar of jaar-maand-dag.',HOURS_INVALID:'Uren moeten een geldig getal van nul of hoger zijn.',HOURS_UNIT_REQUIRED:'Kies of de uren per dag of een totaal zijn.',END_BEFORE_START:'Einddatum ligt vóór de startdatum.',GROUP_CONFIRM:'Bevestig de projectgroep boven deze taak.',DUPLICATE_SOURCE:'Dezelfde identiteit komt dubbel voor in de bron.',PROJECT_REQUIRED:'Projectnaam of projectnummer ontbreekt.',TASK_REQUIRED:'Taaknaam ontbreekt.',PERSON_REQUIRED:'Naam van medewerker of middel ontbreekt.',PROJECT_AMBIGUOUS:'Meerdere projecten komen overeen. Kies het bedoelde project.',PROJECT_MATCH_REQUIRED:'Koppel deze taak aan een bestaand project.',TASK_AMBIGUOUS:'Meerdere taken komen overeen. Gebruik een unieke taak-ID.',TASK_DATES_REQUIRED:'Vul voor een nieuwe geplande taak start en einde in.',NO_WORKDAYS:'Deze periode bevat geen werkbare dagen.',PREDECESSOR_INVALID:'Voorganger ontbreekt, is dubbelzinnig of verwijst naar de taak zelf.',DEPENDENCY_CYCLE:'De voorgangers vormen een kring.',PERSON_AMBIGUOUS:'Meerdere medewerkers of middelen komen overeen.',RESOURCE_CREATE_CONFIRM:'Bevestig het bewust aanmaken van nieuwe resources.',EMAIL_INVALID:'Het e-mailadres is ongeldig.',IMPORT_CONFLICT:'De betreffende gegevens zijn gewijzigd. Controleer het voorbeeld opnieuw.',PASTE_QUOTES:'Een aanhalingsteken in de geplakte cellen is niet afgesloten.',SOURCE_LIMIT:'De bron overschrijdt de importlimiet.',PLAN_INVALID:'Het importvoorstel bevat nog fouten.'};
  const message=e=>t(codes[e?.code||e?.message]||e?.message||String(e));
  const fieldLabel=id=>t(M.fields.find(f=>f.id===id)?.label||id);
  const steps=['Bron kiezen','Herkenning','Gegevens koppelen','Voorbeeld controleren','Import bevestigen'];
  const targets={projects:'Projecten',tasks:'Projecttaken',resources:'Medewerkers en middelen',board:'Vrij planbord'};
  let dialog,session,lastApplied;
  const api=()=>window.CWS;
  const $=selector=>dialog.querySelector(selector);
  const canEdit=target=>{
    const user=api()?.getCurrentUser?.()||api()?.getState?.()?.user||{};
    if(user.accessScope==='projects'||window.CWSCompany?.get?.()?.supportSession)return false;
    return target==='resources'?api()?.hasPermission?.('admin_settings')||user.role==='admin':api()?.hasPermission?.(target==='projects'?'edit_projects':'edit_planning')||user.role==='admin';
  };
  function error(value=''){$('[data-si-error]').textContent=value;}
  function open(){
    if(dialog?.isConnected){dialog.focus();return;}
    session={step:1,workbook:null,sheets:[],fileName:'',target:'projects',year:new Date().getFullYear(),yearConfirmed:false,inheritGroups:false,createResources:false,mode:'both',mappings:{},headers:{},selection:{},projectMatches:{},updateFields:M.fields.map(f=>f.id),clearFields:[],plan:null,busy:false,pending:false,profiles:copy(api()?.getState?.()?.settings?.excelImportProfiles||[])};
    const css=document.createElement('link');css.rel='stylesheet';css.href='/css/smart-import.css?v=20261217-complete';if(!document.querySelector('[data-si-style]')){css.dataset.siStyle='';document.head.append(css);}
    dialog=document.createElement('dialog');dialog.className='cws-smart-import';dialog.setAttribute('aria-label',t('Slim importeren'));
    dialog.innerHTML='<header class="dialog-header"><h2>'+esc(t('Slim importeren'))+'</h2><button type="button" data-si-close aria-label="'+esc(t('Sluiten'))+'">×</button></header><ol></ol><main></main><div class="si-error" data-si-error role="alert"></div><footer><button type="button" data-si-back>'+esc(t('Vorige'))+'</button><button type="button" data-si-close>'+esc(t('Annuleren'))+'</button><button type="button" class="primary" data-si-next></button></footer>';
    document.body.append(dialog);dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelectorAll('[data-si-close]').forEach(b=>b.onclick=close);$('[data-si-back]').onclick=()=>{session.step=Math.max(1,session.step-1);render();};
    $('[data-si-next]').onclick=async()=>{error();if(session.busy)return;try{if(session.step===5){await commit();return;}if(session.step===1&&!session.workbook)throw Error(t('Kies een bestand of plak cellen.'));if(session.step===3&&!canEdit(session.target))throw Error(t('Je hebt geen rechten voor dit importdoel.'));session.step++;render();}catch(e){error(message(e));}};
    render();
  }
  function close(){if(session.busy)return;dialog?.close();dialog?.remove();dialog=null;}
  function selectedSheets(){return session.workbook?.sheets?.filter(sheet=>session.sheets.includes(sheet.name))||[];}
  function analyze(sheet){
    const a=M.recognize(sheet,{headerRow:session.headers[sheet.name]??null});
    if(session.mappings[sheet.name])a.mapping=session.mappings[sheet.name];return a;
  }
  function profileKey(sheet){return M.recognize(sheet).signature;}
  function allRecords(){
    return selectedSheets().flatMap(sheet=>{
      const a=analyze(sheet),result=M.records(sheet,a,{...session,fileName:session.fileName,mapping:a.mapping,calendar:api().getState()?.settings?.calendar});
      for(const row of result.records){row.key=sheet.name+':'+row.key;row.selected=session.selection[sheet.name+':'+row.source.row]!==false;}
      return result.records;
    });
  }
  function boardPlan(){
    if(selectedSheets().length!==1)throw Error(t('Kies één werkblad voor een vrij planbord.'));
    const sheet=selectedSheets()[0],a=analyze(sheet),source=sheet.rows.filter(r=>r.rowNo>a.headerRow&&session.selection[sheet.name+':'+r.rowNo]!==false);
    if(source.length>5000||a.proposals.length>256)throw Error('SOURCE_LIMIT');
    const columns=a.proposals.map((p,i)=>({id:'c'+i,name:p.label||String(i+1)}));
    const rows=source.map(row=>({id:'r'+row.rowNo,cells:Object.fromEntries(columns.map((c,i)=>[c.id,String(row.values[i]??'')]))}));
    return {ok:true,target:'board',counts:{add:rows.length,update:0,skip:0},errors:[],items:allRecords().filter(row=>row.selected).map(row=>({key:row.key,source:row.source,action:'add',diff:[],issues:[]})),document:{view:'list',columns,rows,merges:[]}};
  }
  function preview(){
    if(!session.sheets.length)throw Error(t('Selecteer minstens één werkblad.'));
    const rows=allRecords();if(rows.filter(row=>row.selected).length>5000)throw Error('SOURCE_LIMIT');
    const plan=session.target==='board'?boardPlan():M.buildPlan(api().getState(),rows,session);
    session.rows=rows;session.plan=plan;session.version=api().getRemoteVersion?.();return plan;
  }
  function sourceView(sheet){
    const a=analyze(sheet),rows=sheet.rows.filter(row=>row.rowNo>a.headerRow).slice(0,100);
    return '<details><summary>'+esc(t('Brongegevens aanpassen'))+' · '+esc(sheet.name)+' ('+esc(t('eerste 100 regels'))+')</summary><div class="si-scroll si-source"><table><thead><tr><th>'+esc(t('Rij'))+'</th>'+a.proposals.map(p=>'<th>'+esc(p.label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr><td>'+row.rowNo+'</td>'+a.proposals.map((p,i)=>'<td><input data-si-cell data-sheet="'+esc(sheet.name)+'" data-row="'+row.rowNo+'" data-column="'+i+'" aria-label="'+esc(sheet.name+' '+row.rowNo+' '+p.label)+'" value="'+esc(row.values[i])+'"></td>').join('')+'</tr>').join('')+'</tbody></table></div><button type="button" data-si-recheck>'+esc(t('Opnieuw controleren'))+'</button></details>';
  }
  function options(){
    return '<div class="si-grid"><div><label>'+esc(t('Importdoel'))+'<select data-si-option="target">'+Object.entries(targets).map(([v,label])=>'<option value="'+v+'" '+(v===session.target?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label>'+esc(t('Toevoegen en bijwerken'))+'<select data-si-option="mode">'+[['both','Toevoegen en bijwerken'],['add','Alleen toevoegen'],['update','Alleen bijwerken']].map(([v,label])=>'<option value="'+v+'" '+(v===session.mode?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label></div><div><label>'+esc(t('Uren interpreteren'))+'<select data-si-option="hoursMeaning"><option value="">'+esc(t('Volgens kolomkop, anders controleren'))+'</option><option value="total" '+(session.hoursMeaning==='total'?'selected':'')+'>'+esc(t('Totaal uren'))+'</option><option value="day" '+(session.hoursMeaning==='day'?'selected':'')+'>'+esc(t('Uren per werkdag'))+'</option></select></label><label>'+esc(t('Soort resource zonder bronkolom'))+'<select data-si-option="resourceType">'+[['employee','Medewerker'],['tool','Middel'],['machine','Machine'],['vehicle','Voertuig'],['workspace','Werkplek']].map(([value,label])=>'<option value="'+value+'" '+(session.resourceType===value?'selected':'')+'>'+esc(t(label))+'</option>').join('')+'</select></label><label>'+esc(t('Jaar voor weeknummers en korte datums'))+'<input type="number" min="1900" max="9999" data-si-option="year" value="'+session.year+'"></label><label><input type="checkbox" data-si-option="yearConfirmed" '+(session.yearConfirmed?'checked':'')+'> '+esc(t('Dit jaar is juist'))+'</label><label><input type="checkbox" data-si-option="includeHidden" '+(session.includeHidden?'checked':'')+'> '+esc(t('Verborgen rijen bewust meenemen'))+'</label><label><input type="checkbox" data-si-option="inheritGroups" '+(session.inheritGroups?'checked':'')+'> '+esc(t('Projectkoppen boven taken als groep gebruiken'))+'</label><label><input type="checkbox" data-si-option="createResources" '+(session.createResources?'checked':'')+'> '+esc(t('Nieuwe resources bewust aanmaken, zonder account of uitnodiging'))+'</label></div></div>';
  }
  function render(){
    if(!dialog)return;error();
    dialog.querySelector('ol').innerHTML=steps.map((label,i)=>'<li '+(session.step===i+1?'aria-current="step"':'')+'>'+(i+1)+'. '+esc(t(label))+'</li>').join('');
    $('[data-si-back]').disabled=session.step===1||session.busy||session.done;
    $('[data-si-next]').textContent=t(session.step===5?(session.pending?'Opnieuw opslaan':'Importeren'):'Volgende');
    $('[data-si-next]').disabled=session.busy||session.done;
    const main=dialog.querySelector('main');
    if(session.step===1){
      main.innerHTML='<p>'+esc(t('Importeer een Excelbestand of plak geselecteerde cellen. Je controleert eerst het resultaat.'))+'</p><div class="si-grid"><div><label>'+esc(t('Excelbestand (.xlsx), maximaal 10 MB'))+'<input type="file" accept=".xlsx" data-si-file></label><p data-si-file-name>'+esc(session.fileName)+'</p></div><div><label>'+esc(t('Cellen plakken'))+'<textarea data-si-paste placeholder="'+esc(t('Kopieer cellen inclusief kolomkoppen uit Excel'))+'"></textarea></label><button type="button" data-si-use-paste>'+esc(t('Geplakte cellen gebruiken'))+'</button></div></div><p>'+esc(t('Macro’s worden niet uitgevoerd. Formules worden als opgeslagen waarde gelezen. Grafieken en afbeeldingen worden niet overgenomen. Verborgen gegevens en opmaak worden in het voorbeeld vermeld.'))+'</p><div data-si-sheets>'+sheetChoices()+'</div>';
      $('[data-si-file]').onchange=async e=>{if(!e.target.files[0])return;session.busy=true;$('[data-si-next]').disabled=true;error(t('Bestand lezen…'));try{const book=await window.CWS_ExcelImport.parseWorkbook(e.target.files[0]);load(book);}catch(cause){error(message(cause));}finally{session.busy=false;$('[data-si-next]').disabled=false;}};
      $('[data-si-use-paste]').onclick=()=>{try{const sheet=M.paste($('[data-si-paste]').value);if(!sheet.rows.length)throw Error(t('Plak eerst cellen.'));load({fileName:'Geplakte cellen '+new Date().toISOString(),sheets:[sheet]});}catch(e){error(message(e));}};
    }else if(session.step===2||session.step===3){
      main.innerHTML=options()+selectedSheets().map(sheet=>{
        const a=analyze(sheet);return '<h3>'+esc(sheet.name)+'</h3><label>'+esc(t('Koprij'))+'<input type="number" min="1" data-si-header="'+esc(sheet.name)+'" value="'+a.headerRow+'"></label><div class="si-scroll"><table class="si-mapping"><thead><tr><th>'+esc(t('Bronkolom'))+'</th><th>'+esc(t('Voorbeeld'))+'</th><th>'+esc(t('CWS-veld'))+'</th><th>'+esc(t('Herkenning'))+'</th></tr></thead><tbody>'+a.proposals.map(p=>'<tr><td>'+esc(p.label)+'</td><td>'+esc(sheet.rows.find(row=>row.rowNo>a.headerRow&&String(row.values[p.column]??'').trim())?.values[p.column]??'')+'</td><td><select data-si-map data-sheet="'+esc(sheet.name)+'" data-column="'+p.column+'"><option value="">'+esc(t('Overslaan'))+'</option>'+M.fields.map(f=>'<option value="'+f.id+'" '+(a.mapping[p.column]===f.id?'selected':'')+'>'+esc(t(f.label))+'</option>').join('')+'<option value="custom:'+M.hash(p.label)+'" '+(String(a.mapping[p.column]).startsWith('custom:')?'selected':'')+'>'+esc(t('Eigen veld'))+' · '+esc(p.label)+'</option></select></td><td><span class="si-badge '+(p.confidence>=.8?'valid':'uncertain')+'">'+esc(t(p.confidence>=.8?'Herkend':'Controleren'))+'</span> '+esc(t(p.reason==='ORDER_NOT_PROJECT'?'Ordernummer is niet automatisch projectnummer':p.reason==='DATE_CONTENT'?'Datums in de bron':p.reason==='STATUS_CONTENT'?'Statuswaarden in de bron':'Kolomnaam en inhoud'))+'</td></tr>').join('')+'</tbody></table></div>'+sourceView(sheet);
      }).join('')+'<label>'+esc(t('Importprofiel bewaren als'))+(api().hasPermission?.('admin_settings')?'':' · '+esc(t('Alleen bedrijfsbeheerder')))+'<input '+(api().hasPermission?.('admin_settings')?'':'disabled')+' data-si-profile value="'+esc(session.profileName||'')+'" maxlength="80" placeholder="'+esc(t('Optioneel, voor dit bedrijf'))+'"></label>';
    }else{
      let plan;try{plan=preview();}catch(e){main.textContent='';error(message(e));return;}
      const labels={add:'Toevoegen',update:'Bijwerken',skip:'Overslaan'};
      main.innerHTML='<div class="si-summary">'+esc(t(targets[session.target]))+': '+plan.counts.add+' '+esc(t('toevoegen'))+' · '+plan.counts.update+' '+esc(t('bijwerken'))+' · '+plan.counts.skip+' '+esc(t('overslaan'))+'</div>'+(plan.errors.length?'<p class="si-error">'+esc(t('Los de fouten op of deselecteer de betreffende regels.'))+'</p>':'')+(session.step===4?'<details><summary>'+esc(t('Kies welke velden worden bijgewerkt'))+'</summary><div class="si-fields">'+M.fields.filter(f=>!['projectId','taskId'].includes(f.id)).map(f=>'<label><input type="checkbox" data-si-update="'+f.id+'" '+(session.updateFields.includes(f.id)?'checked':'')+'> '+esc(t(f.label))+' <input type="checkbox" data-si-clear="'+f.id+'" '+(session.clearFields.includes(f.id)?'checked':'')+'> '+esc(t('Lege bronwaarde wissen'))+'</label>').join('')+'</div><p>'+esc(t('Lege broncellen behouden bestaande waarden.'))+'</p></details>':'<p>'+esc(t('Controleer de wijzigingen hieronder. Importeren slaat de geselecteerde gegevens als één actie op.'))+'</p>')+'<div class="si-scroll"><table><thead><tr><th>'+esc(t('Selectie'))+'</th><th>'+esc(t('Bron'))+'</th><th>'+esc(t('Resultaat'))+'</th><th>'+esc(t('Wijzigingen / controle'))+'</th></tr></thead><tbody>'+session.rows.slice(0,500).map(row=>{
        const item=plan.items.find(i=>i.key===row.key),key=row.source.sheet+':'+row.source.row;
        return '<tr><td><input type="checkbox" data-si-select="'+esc(key)+'" '+(row.selected?'checked':'')+' aria-label="'+esc(t('Rij')+' '+row.source.row)+'"></td><td>'+esc(row.source.sheet)+' · '+row.source.row+'<br>'+esc(row.values.task||row.values.name||row.values.person||row.values.nr)+'</td><td>'+esc(t(labels[item?.action||'skip']))+'</td><td>'+(item?.issues||row.issues).map(issue=>'<div class="si-badge error">'+esc(message(issue))+'</div>').join('')+(session.target==='tasks'&&item?.issues?.some(issue=>/PROJECT/.test(issue.code))?'<label>'+esc(t('Project koppelen'))+'<select data-si-project="'+esc(row.key)+'"><option value=""></option>'+Object.values(api().getState().projects?.byId||{}).map(p=>'<option value="'+esc(p.id)+'">'+esc([p.nr,p.name].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>':'')+(item?.diff?.length?'<details><summary>'+esc(t('Oud en nieuw'))+'</summary><table class="si-diff"><thead><tr><th>'+esc(t('Veld'))+'</th><th>'+esc(t('Bestaand'))+'</th><th>'+esc(t('Voorstel'))+'</th></tr></thead><tbody>'+item.diff.map(d=>'<tr><td>'+esc(fieldLabel(d.field))+'</td><td>'+esc(typeof d.before==='object'?JSON.stringify(d.before):d.before)+'</td><td>'+esc(typeof d.after==='object'?JSON.stringify(d.after):d.after)+'</td></tr>').join('')+'</tbody></table></details>':'')+'</td></tr>';
      }).join('')+'</tbody></table></div>'+selectedSheets().map(sourceView).join('');
      $('[data-si-next]').disabled=session.busy||session.step===5&&(!plan.ok||!plan.items.some(i=>i.action!=='skip'));
    }
    bindFields();
  }
  function sheetChoices(){return (session.workbook?.sheets||[]).map(sheet=>'<label><input type="checkbox" data-si-sheet="'+esc(sheet.name)+'" '+(session.sheets.includes(sheet.name)?'checked':'')+'> '+esc(sheet.name)+' · '+sheet.rows.length+' '+esc(t('regels'))+(sheet.warnings?.length?' · '+esc(sheet.warnings.join(' · ')):'')+'</label>').join('');}
  function load(book){
    session.workbook=book;session.fileName=book.fileName;session.sheets=book.sheets.length?[book.sheets.slice().sort((a,b)=>M.recognize(b).score-M.recognize(a).score)[0].name]:[];session.mappings={};session.headers={};session.selection={};
    for(const sheet of book.sheets){const profile=session.profiles.find(p=>p.signature===profileKey(sheet));if(profile){session.mappings[sheet.name]=copy(profile.mapping);session.target=profile.target;session.profileName=profile.name;}}
    render();
  }
  function bindFields(){
    dialog.querySelectorAll('[data-si-sheet]').forEach(input=>input.onchange=()=>{session.sheets=input.checked?[...new Set([...session.sheets,input.dataset.siSheet])]:session.sheets.filter(name=>name!==input.dataset.siSheet);});
    dialog.querySelectorAll('[data-si-option]').forEach(input=>input.onchange=()=>{session[input.dataset.siOption]=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;});
    dialog.querySelectorAll('[data-si-header]').forEach(input=>input.onchange=()=>{session.headers[input.dataset.siHeader]=Number(input.value);delete session.mappings[input.dataset.siHeader];render();});
    dialog.querySelectorAll('[data-si-map]').forEach(input=>input.onchange=()=>{const name=input.dataset.sheet;session.mappings[name]||=copy(analyze(selectedSheets().find(s=>s.name===name)).mapping);session.mappings[name][input.dataset.column]=input.value;});
    dialog.querySelectorAll('[data-si-cell]').forEach(input=>input.onchange=()=>{const sheet=selectedSheets().find(s=>s.name===input.dataset.sheet),row=sheet.rows.find(r=>r.rowNo===Number(input.dataset.row));row.values[Number(input.dataset.column)]=input.value;});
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
        if(session.target==='board'){
          session.boardRequest||={action:'create',boardId:'imp-'+M.hash(M.stable(plan.document)),requestId:crypto.randomUUID(),version:0,name:session.boardName||session.fileName.slice(0,120),document:plan.document};
          const response=await window.CWSCompany.fetch('/api/planboards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(session.boardRequest)}),body=await response.json();
          if(!response.ok)throw Error(body.error||t('Opslaan is niet gelukt.'));lastApplied={board:body.board};
        }else{
          const result=api().mutate('smart_import',{target:session.target,file:session.fileName,counts:plan.counts},draft=>{
            const next=M.apply(draft,plan);
            if(session.profileName&&api().hasPermission?.('admin_settings')){
              next.settings.excelImportProfiles=next.settings.excelImportProfiles||[];
              for(const sheet of selectedSheets()){const profile={name:session.profileName,target:session.target,signature:profileKey(sheet),mapping:copy(analyze(sheet).mapping)};next.settings.excelImportProfiles=next.settings.excelImportProfiles.filter(p=>p.signature!==profile.signature);next.settings.excelImportProfiles.push(profile);}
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
        if(saved===false||api().hasPendingChanges?.())throw Error(t('De import is lokaal bewaard, maar nog niet centraal bevestigd. Kies Opnieuw opslaan.'));
      }
      session.pending=false;session.done=true;
      dialog.querySelector('main').innerHTML='<div class="si-summary">'+esc(t('Import centraal opgeslagen.'))+'</div><p>'+esc(session.fileName)+'</p><p>'+session.plan.counts.add+' '+esc(t('toegevoegd'))+' · '+session.plan.counts.update+' '+esc(t('bijgewerkt'))+'</p><button type="button" data-si-undo>'+esc(t('Deze import terugdraaien'))+'</button><button type="button" data-si-open>'+esc(t('Gegevens openen'))+'</button>';
      $('[data-si-undo]').onclick=async()=>{try{await undo();$('[data-si-undo]').disabled=true;error(t('Import teruggedraaid en centraal opgeslagen.'));}catch(e){error(message(e));}};
      $('[data-si-open]').onclick=()=>{close();window.Router?.loadApp?.(session.target==='tasks'?'gantt':session.target==='projects'?'projecten':session.target==='board'?'capaciteit-dagplanning':'instellingen');};
      $('[data-si-next]').hidden=true;$('[data-si-back]').disabled=true;
    }finally{session.busy=false;if(dialog?.isConnected){$('[data-si-next]').disabled=session.done;$('[data-si-next]').textContent=t(session.pending?'Opnieuw opslaan':'Importeren');}}
  }
  async function undo(){
    if(!lastApplied)throw Error('PLAN_INVALID');
    if(lastApplied.board){const board=lastApplied.board,response=await window.CWSCompany.fetch('/api/planboards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',boardId:board.boardId,version:board.version,requestId:crypto.randomUUID(),name:board.name,document:{view:'list',columns:[],rows:[],merges:[]}})});if(!response.ok)throw Error('IMPORT_CONFLICT');}
    else{const result=api().mutate('smart_import_undone',{target:lastApplied.plan.target},draft=>M.apply(draft,lastApplied.plan,{undo:true}));if(result?.ok===false)throw Error(result.errors?.[0]||'IMPORT_CONFLICT');if(!await api().persistNow('smart-import-undo')||api().hasPendingChanges?.())throw Error(t('Herstel is nog niet centraal bevestigd. Probeer opnieuw op te slaan.'));}
  }
  document.getElementById("workspaceImport")?.addEventListener("click",open);
  window.CWSSmartImport={open,undo};
})();
