import {listModels,loadModel,saveModel,deleteModel} from './cloud.js';
import {readModel} from './reader.js';
// WebKit can lose the first file reference when the second picker opens.
// Materialize a bounded, local File on change. Never mix revisions during a read.
export function pickedFile(input, list=false){
  let selected,copy;
  function remember(){
    const file=selected=input.files[0];
    const ext=file?.name.split('.').pop().toLowerCase();
    const limit=list?(ext==='csv'?12:0):({ifc:100,rvt:100,step:60,stp:60,json:64})[ext];
    if(!file||!Number.isFinite(limit)||!limit||!file.size||file.size>limit*1048576){
      copy=Promise.resolve(file);return;
    }
    copy=file.arrayBuffer().then(bytes=>{
      if(bytes.byteLength!==file.size)throw Error();
      return new File([bytes],file.name,{type:file.type,lastModified:file.lastModified});
    }).catch(()=>null);
  }
  input.addEventListener('change',remember);
  return async()=>{
    if(selected!==input.files[0])remember();
    const current=selected;
    const value=await copy;
    if(current!==input.files[0]||value===null)throw Error('Kies het bestand opnieuw. De lokale bestandskeuze is gewijzigd of niet meer beschikbaar.');
    return value;
  };
}
export async function decode(file,csv,report,signal){
  if(/\.json$/i.test(file.name)){
    if(csv)throw Error('CSV · IFC / RVT / STEP');
    return (await import('./revit.js')).readRevit(file);
  }
  return readModel(file,csv,report,signal);
}
export function library(env,compare){
  const {t,modal,node,btn,check,ctx,data}=env;
  const {body,foot,d,error}=modal(t('Projectmodellen','Project models','Projektmodelle'));
  const scope=ctx.scope;
  const heading=node('b',body,ctx.project),progress=node('progress',body);
  const notice=node('p',body),list=node('div',body,null,'fs-list');
  const current=()=>d.open&&env.ctx.scope===scope&&env.alive();
  let busy=false;
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  const run=async job=>{
    if(busy||!current())return;
    busy=true;progress.hidden=false;progress.value=0;error.textContent='';
    const controls=[...d.querySelectorAll('button:not(:disabled)')];
    controls.forEach(b=>b.disabled=true);
    try{await job(v=>progress.value=v);}
    catch(e){if(current())error.textContent=e.message;}
    finally{busy=false;progress.hidden=true;controls.forEach(b=>b.disabled=false);}
  };
  async function refresh(){
    const models=await listModels(ctx.pid);
    if(!current())return;
    list.replaceChildren();
    node('b',list,t('Opgeslagen versies','Saved versions','Gespeicherte Versionen')+' · '+models.length);
    for(const entry of models){
      const row=node('section',list,null,'fs-version');
      node('b',row,entry.name);
      node('p',row,new Date(entry.createdAt).toLocaleString(ctx.lang)+' · '+((entry.size+entry.csvSize)/1048576).toFixed(2)+' MiB');
      const actions=node('div',row,null,'fs-flow');
      const open=diff=>run(async report=>{
        const {file,csv,settings}=await loadModel(ctx.pid,entry.id,v=>report(v*.65));
        if(!current())return;
        const model=await decode(file,csv,v=>report(.65+.35*v));
        if(!current())return;
        if(!model.objects?.length)throw Error(t('Model is leeg.','Empty model.','Modell ist leer.'));
        d.close();
        const value={...model,...settings,filename:file.name,file,csv,sample:false};
        if(diff)compare(value);else env.openStored(value);
      });
      btn(actions,t('Open','Open','Öffnen'),e=>{
        if(data&&!e.currentTarget.dataset.sure){
          e.currentTarget.dataset.sure='1';e.currentTarget.textContent=t('Huidig beeld vervangen?','Replace current view?','Ansicht ersetzen?');
          notice.textContent=t('Onbewaarde wijzigingen in de geopende versie gaan verloren. De lokaal opgeslagen kopie blijft staan.','Unsaved edits will be lost. The saved local copy stays in place.','Ungespeicherte Änderungen gehen verloren. Die gespeicherte lokale Kopie bleibt erhalten.');
        }else open(false);
      });
      if(data&&compare)btn(actions,t('Vergelijken','Compare','Vergleichen'),()=>open(true));
      if(entry.canDelete)btn(actions,t('Verwijder','Remove','Entfernen'),e=>{
        if(!e.currentTarget.dataset.sure){e.currentTarget.dataset.sure='1';e.currentTarget.textContent=t('Versie definitief wissen?','Permanently remove?','Endgültig löschen?');return;}
        run(async()=>{await deleteModel(ctx.pid,entry.id);await refresh();});
      });
    }
  }
  if(data&&ctx.editable){
    const block=node('details',body);block.open=true;
    node('summary',block,t('Als nieuwe versie opslaan','Save a new version','Neue Version speichern'));
    node('p',block,[data.filename,data.csv?.name].filter(Boolean).join(' · '));
    if(!data.file)node('p',block,t('Open het oorspronkelijke bestand opnieuw om het te kunnen opslaan.','Reopen the original file to save it.','Quelldatei zum Speichern erneut öffnen.'));
    else{
      const share=check(block,t('Model, eventuele CSV, koppelingen, norm en camerastanden delen met bedrijfsleden met volledige Gantt-toegang, ook lezers. PDF’s, eigen controles en lokale fasevoorstellen blijven op dit apparaat.','Share the model, optional CSV, links, rate and cameras with company members with full Gantt access, including readers. PDFs, checks and local phase proposals stay on this device.','Modell, optionale CSV, Zuordnungen, Vorgabe und Kameras mit Firmenmitgliedern mit vollem Gantt-Zugriff einschließlich Lesern teilen. PDFs, eigene Prüfungen und Phasenvorschläge bleiben lokal.'),false,()=>{});
      btn(foot,t('Versie opslaan','Save version','Version speichern'),()=>run(async report=>{
        if(!share.checked)throw Error(t('Bevestig eerst wat je deelt.','Confirm sharing first.','Freigabe zuerst bestätigen.'));
        const bookmarks=data.bookmarks.map(({name,camera})=>({name,camera}));
        await saveModel(ctx.pid,data.file,data.csv,{manual:data.manual,stages:data.stages,rate:data.rate,unit:data.unit,bookmarks},report);
        if(!current())return;
        share.checked=false;notice.textContent=t('Versie opgeslagen.','Version saved.','Version gespeichert.');await refresh();
      }),'fd-primary').id='fs-save';
    }
  }
  run(refresh);
}
