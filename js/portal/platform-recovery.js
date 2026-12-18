/* Selective planning recovery uses the shared receipt/CAS engine. */
(() => {
 'use strict';
 const language=()=>window.CWSLocale?.get?.()||'nl',word=(nl,en,de)=>({en,de}[language()]||nl),label=()=>word('Bedrijfsplanning herstellen','Restore company planning','Firmenplanung wiederherstellen');
 const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const date=value=>new Date(String(value).replace(' ','T')+(String(value).includes('T')?'':'Z')).toLocaleString(window.CWSLocale?.locale?.()||'nl-NL');
 const shown=value=>value===null?'—':typeof value==='object'?JSON.stringify(value):String(value);
 function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 async function open(ctx,company){
  if(!ctx.session.isPlatformAdmin||ctx.session.supportSession)return;
  const target=company.id,dialog=node('dialog');dialog.dataset.platformRecovery='';dialog.setAttribute('aria-label',label()+' · '+company.name);dialog.style.cssText='width:min(1000px,95vw);max-height:92vh;overflow:auto;padding:22px;border:1px solid #cbd7e6;border-radius:12px;color:#102338';
  const heading=node('div'),title=node('h2',label()+' · '+company.name),close=node('button',word('Sluiten','Close','Schließen'));close.type='button';close.className='button secondary';heading.style.cssText='display:flex;justify-content:space-between;gap:12px;align-items:center';heading.append(title,close);
  const scope=node('p',word('Dit herstelt uitsluitend opgeslagen bedrijfsplanning: projecten, taken, resources en planninginstellingen. Gebruikersrechten, abonnementen en bestanden blijven in hun eigen beheer. De actuele auditgeschiedenis blijft behouden.','This restores saved company planning only: projects, tasks, resources and planning settings. User permissions, subscriptions and files remain in their own management. Current audit history is preserved.','Dies stellt ausschließlich gespeicherte Firmenplanung wieder her: Projekte, Aufgaben, Ressourcen und Planungseinstellungen. Benutzerrechte, Abonnements und Dateien bleiben in ihrer eigenen Verwaltung. Der aktuelle Prüfverlauf bleibt erhalten.'));
  const message=node('p',word('Herstelpunten laden…','Loading recovery points…','Wiederherstellungspunkte werden geladen…'));message.dataset.platformRecoveryMessage='';message.setAttribute('role','status');const list=node('div'),previewPanel=node('section');previewPanel.hidden=true;dialog.append(heading,scope,message,list,previewPanel);document.body.append(dialog);dialog.showModal();
  let busy=false,generation=0,preview=null,receipt=null;
  close.onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',()=>{generation++;dialog.remove();},{once:true});
  const current=ticket=>dialog.isConnected&&ticket===generation;
  function errorText(error){return ({STATE_VERSION_CONFLICT:word('De planning is gewijzigd. Vergelijk opnieuw en download een nieuwe export.','Planning has changed. Compare again and download a new export.','Die Planung wurde geändert. Erneut vergleichen und einen neuen Export herunterladen.'),RECOVERY_EXPORT_REQUIRED:word('Download eerst een nieuwe export uit dit herstelvenster.','Download a fresh export from this recovery dialog first.','Zuerst einen neuen Export aus diesem Wiederherstellungsfenster herunterladen.'),PLATFORM_RECOVERY_CONTEXT_CHANGED:word('De doelomgeving is gewijzigd. Open het bedrijfsdossier opnieuw.','The target workspace changed. Reopen the company dossier.','Die Zielumgebung wurde geändert. Firmenakte erneut öffnen.')})[error.code]||error.message;}
  async function api(body,version){
   if(new URL(location.href).searchParams.get('companyId')!==target)throw Error(word('Het bedrijfsdossier is gewijzigd. Open herstel opnieuw.','The company dossier changed. Reopen recovery.','Die Firmenakte wurde geändert. Wiederherstellung erneut öffnen.'));
   const path='/api/platform-recovery'+(body?'':'?'+new URLSearchParams({companyId:target,purpose:'planning-recovery',...(version===undefined?{}:{version:String(version)})}));
   const result=await ctx.api(path,body?{method:'POST',body:{...body,companyId:target,purpose:'planning-recovery'}}:{});if(result.companyId&&result.companyId!==target)throw Error('COMPANY_CONTEXT_CHANGED');return result;
  }
  function button(text,fn){const b=node('button',text);b.type='button';b.className='button secondary';b.onclick=fn;return b;}
  function enabled(){
   close.disabled=busy;list.querySelectorAll('button').forEach(b=>b.disabled=busy);previewPanel.querySelectorAll('button,input,textarea').forEach(e=>e.disabled=busy);
   const restore=previewPanel.querySelector('[data-platform-recovery-restore]'),reason=previewPanel.querySelector('[name=recoveryReason]'),exportButton=previewPanel.querySelector('[data-platform-recovery-export]');
   if(exportButton)exportButton.disabled=busy||!reason?.value.trim();
   if(restore)restore.disabled=busy||!preview||!receipt||!reason?.value.trim()||!previewPanel.querySelector('[name=recoveryReviewed]')?.checked||!previewPanel.querySelector('[name=recoveryDownloaded]')?.checked||previewPanel.querySelector('[name=recoveryConfirm]')?.value!==preview.confirmation;
  }
  async function load(){
   const ticket=++generation;preview=null;receipt=null;previewPanel.hidden=true;busy=true;enabled();
   try{const data=await api();if(!current(ticket))return;list.replaceChildren();const table=node('table');table.className='data-table';const head=table.createTHead().insertRow();for(const text of [word('Versie','Version','Version'),word('Opgeslagen','Saved','Gespeichert'),word('Gebruiker','User','Benutzer'),'kB',''])head.append(node('th',text));
    for(const item of data.items){const row=table.insertRow();for(const text of [item.version,date(item.createdAt),item.createdBy,Math.round(item.bytes/1024)])row.insertCell().textContent=String(text);const action=row.insertCell();if(item.current)action.textContent=word('Actuele versie','Current version','Aktuelle Version');else{const b=button(word('Verschillen bekijken','Review differences','Unterschiede prüfen'),()=>select(item.version));b.dataset.platformRecoveryPreview=String(item.version);action.append(b);}}
    const wrap=node('div');wrap.style.overflow='auto';wrap.append(table);list.append(wrap);message.textContent=word('Kies een opgeslagen versie om eerst te vergelijken. Er is nog niets hersteld.','Choose a saved version to compare first. Nothing has been restored.','Zuerst eine gespeicherte Version zum Vergleich auswählen. Es wurde noch nichts wiederhergestellt.');
   }catch(error){if(current(ticket))message.textContent=errorText(error);}finally{if(current(ticket)){busy=false;enabled();}}
  }
  async function select(version){
   if(busy)return;const ticket=++generation;preview=null;receipt=null;busy=true;enabled();previewPanel.hidden=false;previewPanel.replaceChildren(node('p',word('Verschillen laden…','Loading differences…','Unterschiede werden geladen…')));
   try{const data=await api(null,version);if(!current(ticket))return;preview=data;title.textContent=label()+' · '+data.companyName;previewPanel.replaceChildren(node('h3',word('Herstel voorbereiden','Prepare recovery','Wiederherstellung vorbereiten')));
    previewPanel.append(node('p',word('Gekozen versie ','Selected version ','Gewählte Version ')+data.chosenVersion+word(' · actueel ',' · current ',' · aktuell ')+data.currentVersion));
    const changes=node('details');changes.open=true;changes.append(node('summary',data.totalChanges+' '+word('gewijzigde velden','changed fields','geänderte Felder')+(data.changesTruncated?' · '+word('overzicht begrensd','limited preview','begrenzte Vorschau'):'')));
    const table=node('table');table.className='data-table';const head=table.createTHead().insertRow();for(const text of [word('Veld','Field','Feld'),word('Nu','Current','Aktuell'),word('Na herstel','After recovery','Nach Wiederherstellung')])head.append(node('th',text));for(const c of data.changes.slice(0,50)){const row=table.insertRow();for(const text of [c.path,c.oldMissing?'—':shown(c.oldValue),c.newMissing?'—':shown(c.newValue)])row.insertCell().textContent=text;}
    const overflow=node('div');overflow.style.cssText='overflow:auto;max-height:300px';overflow.append(table);changes.append(overflow);previewPanel.append(changes);
    const reasonLabel=node('label',word('Reden voor herstel','Reason for recovery','Grund der Wiederherstellung')),reason=node('textarea');reason.name='recoveryReason';reason.rows=3;reason.maxLength=2000;reason.required=true;reason.style.cssText='display:block;width:100%;margin:6px 0 12px';reasonLabel.append(reason);previewPanel.append(reasonLabel);
    const exportStatus=node('p',word('Maak een actuele export voordat je herstelt.','Create a current export before restoring.','Vor der Wiederherstellung einen aktuellen Export erstellen.'));exportStatus.dataset.platformRecoveryExportStatus='';
    const exporting=button(word('Actuele planningexport downloaden','Download current planning export','Aktuellen Planungsexport herunterladen'),async()=>{
     if(busy||!current(ticket)||!reason.value.trim())return;busy=true;receipt=null;downloaded.checked=false;enabled();let changed=false;
     try{const result=await api({action:'export',reason:reason.value.trim()});if(!current(ticket))return;if(result.version!==data.currentVersion||result.export.companyId!==target){changed=true;return;}download(result.filename,result.export);receipt=result.exportId;exportStatus.textContent=word('Actuele export aangeboden als download.','Current export offered as a download.','Aktueller Export als Download angeboten.');}
     catch(error){if(current(ticket))message.textContent=errorText(error);}finally{if(current(ticket)){busy=false;enabled();if(changed){await select(data.chosenVersion);message.textContent=word('De planning is gewijzigd. Bekijk opnieuw en download een nieuwe export.','Planning changed. Review again and download a new export.','Die Planung wurde geändert. Erneut prüfen und einen neuen Export herunterladen.');}}}
    });exporting.dataset.platformRecoveryExport='';const difference=button(word('Verschiloverzicht downloaden','Download differences','Unterschiede herunterladen'),()=>download('cws-'+target+'-verschillen-v'+data.currentVersion+'-naar-'+data.chosenVersion+'.json',data));previewPanel.append(exporting,difference,exportStatus);
    function check(name,text){const label=node('label'),input=node('input');input.type='checkbox';input.name=name;label.style.cssText='display:block;margin:12px 0';label.append(input,document.createTextNode(' '+text));previewPanel.append(label);return input;}
    const downloaded=check('recoveryDownloaded',word('Ik heb de actuele export gedownload.','I downloaded the current export.','Ich habe den aktuellen Export heruntergeladen.')),reviewed=check('recoveryReviewed',word('Ik heb het verschiloverzicht bekeken.','I reviewed the differences.','Ich habe die Unterschiede geprüft.'));
    const confirmationLabel=node('label',word('Typ ter bevestiging: ','Type to confirm: ','Zur Bestätigung eingeben: ')+data.confirmation),confirmation=node('input');confirmation.name='recoveryConfirm';confirmation.type='text';confirmation.autocomplete='off';confirmation.style.cssText='display:block;width:100%;margin:6px 0 12px';confirmationLabel.append(confirmation);previewPanel.append(confirmationLabel);
    const restore=button(word('Planningherstel uitvoeren','Restore planning','Planung wiederherstellen'),async()=>{
     if(busy||!current(ticket)||!receipt||!downloaded.checked||!reviewed.checked||confirmation.value!==data.confirmation||!reason.value.trim())return;busy=true;enabled();
     try{const result=await api({action:'restore',version:data.chosenVersion,baseVersion:data.currentVersion,exportId:receipt,confirm:confirmation.value,reviewed:true,reason:reason.value.trim()});if(!current(ticket))return;receipt=null;preview=null;previewPanel.hidden=true;list.replaceChildren();message.textContent=word('Bedrijfsplanning hersteld als nieuwe versie ','Company planning restored as new version ','Firmenplanung als neue Version wiederhergestellt: ')+result.version;await ctx.render();}
     catch(error){if(current(ticket)){receipt=null;message.textContent=errorText(error);}}finally{if(current(ticket)){busy=false;enabled();}}
    });restore.dataset.platformRecoveryRestore='';restore.className='button';previewPanel.append(restore);previewPanel.querySelectorAll('input,textarea').forEach(input=>input.addEventListener('input',enabled));message.textContent='';
   }catch(error){if(current(ticket))message.textContent=errorText(error);}finally{if(current(ticket)){busy=false;enabled();}}
  }
  await load();
 }
 window.CWSPlatformRecovery=Object.freeze({open,label});
})();
