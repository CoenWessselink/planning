import {csv,days,plus,effort} from './planning.js';
import {profile} from './analysis.js';
export function save(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'-');
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),90000);
}
export function csvParts(objects,data,links){
  return new Blob([csv([['GUID','Merk','Pos','Profiel','Naam','Fase','Stramien','Materiaal','kg','Lengte (m)','Uren','Bron uren','Taak','Start','Einde'],
    ...objects.map(o=>{
      const r=links.get(o.id)?.row,h=effort(o,data.rate,data.unit);
      return [o.id,o.mark,o.position||o.partMark,profile(o),o.name,o.phase,o.grid,o.material,o.kg,o.length,h.hours,h.source,r?.name,r?.start,r?.end];
    })])],{type:'text/csv;charset=utf-8'});
}
export function documentPanel(env,selection,phase){
  const {data,t,modal,node,btn,persist}=env;
  const {body,foot,error}=modal(t('Montagedocumenten','Assembly documents','Montageunterlagen'));
  const label=node('label',body,t('PDF bijvoegen','Attach PDF','PDF hinzufügen'),'fd-file');
  const input=node('input',label);input.type='file';input.accept='application/pdf,.pdf';
  const scope=node('select',body);
  for(const [text,value,enabled] of [[t('Hele model','Whole model','Gesamtes Modell'),'model',true],[t('Selectie','Selection','Auswahl')+' · '+selection.size,'ids',selection.size],[t('Fase','Phase','Phase')+' '+(phase||'—'),'phase',phase]]){
    const option=node('option',scope,text);option.value=value;option.disabled=!enabled;
  }
  if(selection.size)scope.value='ids';
  node('p',body,t('PDF’s blijven lokaal. Bij offline export kies je zelf of je ze insluit.','PDFs stay local. You can include them in offline copies.','PDFs bleiben lokal. Sie können sie in Offline-Kopien einschließen.'));
  const list=node('div',body);
  const draw=()=>{
    list.replaceChildren();
    for(const doc of data.documents){
      const line=node('div',list,null,'fs-row');
      const linked=doc.ids.some(id=>selection.has(id))||(doc.phase&&doc.phase===phase);
      node('span',line,(linked?'✓ ':'')+doc.file.name+' · '+(doc.phase||doc.ids.length||t('Alles','All','Alle')));
      btn(line,t('Open','Open','Öffnen'),()=>{
        const url=URL.createObjectURL(new Blob([doc.file],{type:'application/pdf'}));
        window.open(url,'_blank','noopener,noreferrer');setTimeout(()=>URL.revokeObjectURL(url),120000);
      });
      btn(line,'↓',()=>save(doc.file,doc.file.name));
      btn(line,'×',ev=>{
        if(!ev.currentTarget.dataset.sure){ev.currentTarget.dataset.sure='1';ev.currentTarget.textContent=t('Verwijderen?','Remove?','Entfernen?');return;}
        data.documents.splice(data.documents.indexOf(doc),1);draw();persist();
      });
    }
  };
  draw();
  btn(foot,t('Toevoegen','Add','Hinzufügen'),async()=>{
    error.textContent='';
    const file=input.files[0];
    if(!file||!file.name.toLowerCase().endsWith('.pdf')||data.documents.reduce((n,x)=>n+x.file.size,file.size)>50*1024*1024||!(await file.slice(0,8).text()).startsWith('%PDF-')){
      error.textContent=t('Kies een geldige PDF. Maximaal 50 MB samen.','Choose a PDF. Up to 50 MB total.','Gültige PDF auswählen. Maximal 50 MB insgesamt.');return;
    }
    data.documents.push({file,ids:scope.value==='ids'?[...selection]:[],phase:scope.value==='phase'?phase:''});
    input.value='';draw();persist();
  },'fd-primary');
}
const recordTypes=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4','video/webm'];
export function framePlan(from,to,limit){
  const count=days(from,to);
  if(!Number.isInteger(count)||count<0||count>36500||!Number.isInteger(limit)||limit<2)throw Error('Controleer de periode.');
  const frames=Math.min(count+1,limit);
  return Array.from({length:frames},(_,i)=>plus(from,Math.round(i*count/Math.max(1,frames-1))));
}
function picture(env,frame=document.createElement('canvas')){
  const {canvas,viewer,ctx,t,date,caption,labels}=env;
  const ratio=canvas.clientWidth/Math.max(1,canvas.clientHeight);
  const w=1440,h=880;
  if(frame.width!==w||frame.height!==h){frame.width=w;frame.height=h;}
  const g=frame.getContext('2d',{alpha:false});
  g.fillStyle='#f4f8fc';g.fillRect(0,0,w,h);
  const width=Math.min(w,ratio*748),height=width/ratio,x=(w-width)/2,y=72+(748-height)/2;
  viewer.capture(g,x,y,width,height);
  g.font='600 15px sans-serif';
  for(const label of labels.children){
    const px=x+parseFloat(label.style.left)*width/canvas.clientWidth,py=y+parseFloat(label.style.top)*height/canvas.clientHeight;
    const text=label.textContent,sz=Math.min(270,g.measureText(text).width+14);
    g.fillStyle='#ffffffed';g.fillRect(px-sz/2,py-13,sz,26);
    g.fillStyle='#123968';g.fillText(text,px-sz/2+7,py+5,sz-14);
  }
  g.fillStyle='#1059ba';g.fillRect(0,0,w,64);g.fillStyle='white';g.font='600 24px sans-serif';
  g.fillText('CWS   /   4D Gantt     '+ctx.project,32,41,1080);g.fillText(date,1250,41);
  g.fillStyle='#fff';g.fillRect(0,h-58,w,58);
  g.fillStyle='#14365f';g.font='500 21px sans-serif';
  g.fillText(caption,32,h-22,w-68);
  return frame;
}
export function exportsPanel(env){
  const {modal,btn,node,data,t,check}=env;
  const {d,body,foot,error}=modal(t('Bewaren en delen','Save and share','Speichern und teilen'));
  const stem=data.filename.replace(/\.[^.]+$/,'')+'-4D';
  const row=node('div',body,null,'fs-flow');
  btn(row,'PNG',()=>picture(env).toBlob(b=>{if(b)save(b,stem+'-'+env.date+'.png');}));
  btn(row,t('Onderdelen CSV','Parts CSV','Teile CSV'),()=>save(csvParts(data.objects.filter(o=>env.states.get(o.id)!=='hidden'),data,env.links),stem+'.csv'));
  btn(row,t('Modelcontrole JSON','Model report JSON','Modellbericht JSON'),()=>{
    const report={name:data.filename,objectCount:data.objects.length,meshCount:data.objects.reduce((n,o)=>n+o.meshes.length,0),
      triangles:data.objects.reduce((n,o)=>n+o.meshes.reduce((s,m)=>s+m.indices.length/3,0),0),
      renderer:env.canvas.querySelector('canvas[data-renderer]')?.dataset.renderer,axisCount:data.grids.length,
      unlinked:data.objects.filter(o=>!env.links.get(o.id)?.row).length,
      missingHours:data.objects.filter(o=>o.hours==null).length,missingWeights:data.objects.filter(o=>o.kg==null).length,grids:data.grids,warnings:data.warnings,parts:data.objects.map(o=>({id:o.id,mark:o.mark,profile:profile(o),phase:o.phase,material:o.material,kg:o.kg,hours:o.hours,link:env.links.get(o.id)?.reason}))};
    save(new Blob([JSON.stringify(report)],{type:'application/json'}),stem+'-controle.json');
  });
  if(data.checks.size){
    btn(row,t('Eigen controles CSV','My checks CSV','Eigene Prüfungen CSV'),()=>{
      const rows=[['GUID','Merk','Fase','Lokale controle','Eigen opmerking']];
      for(const o of data.objects){
        const item=data.checks.get(o.id);
        if(item)rows.push([o.id,o.mark,o.phase,({open:'Open',checked:'Gecontroleerd',attention:'Aandacht'})[item.status]||'',item.note]);
      }
      save(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}),stem+'-controles.csv');
    });
  }
  const html=node('details',body);node('summary',html,t('Zelfstandige 3D-viewer','Standalone 3D viewer','Eigenständiger 3D-Viewer'));
  node('p',html,t('Iedereen met de HTML kan alle modelonderdelen bekijken en kopiëren, ook verborgen onderdelen. De kopie verloopt niet.','Anyone with the HTML can view and copy all model parts, including hidden ones. No expiry.','Die HTML enthält auch verborgene Bauteile. Jeder mit der Datei kann sie zeitlich unbegrenzt kopieren.'));
  const docs=data.documents.length&&check(html,t('PDF’s insluiten','Include PDFs','PDFs einschließen')+' ('+data.documents.length+')',false,()=>{});
  const checks=data.checks.size&&check(html,t('Eigen controles en opmerkingen insluiten','Include my checks and notes','Eigene Prüfungen und Notizen einschließen')+' ('+data.checks.size+')',false,()=>{});
  const htmlBtn=btn(html,t('Bewaar HTML','Save HTML','HTML speichern'),async()=>{
    htmlBtn.disabled=true;error.textContent='';
    try{
      const {offline}=await import('./offline.js');
      const file=await offline({objects:data.objects,grids:data.grids,filename:data.filename,documents:docs?.checked?data.documents:[],camera:env.viewer.camera(),states:env.states,snapshot:picture(env).toDataURL(),settings:{...env.settings(),checks:checks?.checked?data.checks:null}});
      if(d.open)save(file,stem+'.html');
    }catch(e){error.textContent=e.message;}finally{htmlBtn.disabled=false;}
  });
  const format=globalThis.MediaRecorder&&recordTypes.find(m=>MediaRecorder.isTypeSupported(m));
  const section=node('details',body);node('summary',section,t('Video van de planning','Schedule video','Video des Zeitplans'));
  if(!format||!HTMLCanvasElement.prototype.captureStream){
    node('p',section,t('Video-opname ontbreekt in deze browser. Probeer Chrome of Edge.','Video capture unavailable. Try Chrome or Edge.','Videoaufnahme nicht verfügbar. Chrome oder Edge verwenden.'));return;
  }
  const fields=node('div',section,null,'fd-fields');
  const input=(title,value,type='date')=>{
    const i=node('input',node('label',fields,title));i.type=type;i.value=value;return i;
  };
  const from=input(t('Van','From','Von'),env.first),to=input(t('Tot en met','Through','Bis'),env.last);
  const duration=input(t('Seconden','Seconds','Sekunden'),12,'number');duration.min=2;duration.max=120;
  node('p',section,t('Stille video met de geplande stand per datum en de huidige filters. Laat dit venster open.','Silent planned sequence with current filters. Keep this window open.','Stummes Video mit aktuellen Filtern. Fenster geöffnet lassen.'));
  const progress=node('progress',section);progress.hidden=true;
  const make=btn(section,t('Video maken','Create video','Video erstellen'),async()=>{
    error.textContent='';
    const seconds=Number(duration.value);
    if(!from.value||!to.value||!duration.checkValidity()||seconds<2){error.textContent=t('Kies de periode en 2–120 seconden.','Select dates and 2–120 seconds.','Zeitraum und 2–120 Sekunden wählen.');return;}
    const snapshot=env.time();
    let stream,recorder;
    const controls=[...body.querySelectorAll('button,input')].filter(el=>!el.disabled);
    try{
      const dates=framePlan(from.value,to.value,seconds*12);
      controls.forEach(el=>el.disabled=true);progress.hidden=false;progress.max=dates.length;progress.value=0;
      const frame=picture(env);
      stream=frame.captureStream(15);
      recorder=new MediaRecorder(stream,{mimeType:format,videoBitsPerSecond:4500000});
      const chunks=[];
      let failed=false;
      const end=new Promise(resolve=>{
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder.onerror=()=>{failed=true;resolve();};
        recorder.onstop=resolve;
      });
      recorder.start();
      for(const date of dates){
        if(!d.open||failed)break;
        env.goto(date);
        picture(env,frame);
        progress.value++;
        const until=Date.now()+seconds*1000/dates.length;
        while(d.open&&Date.now()<until)await new Promise(r=>setTimeout(r,Math.min(140,until-Date.now())));
      }
      if(recorder.state!=='inactive')recorder.stop();
      await end;
      if(failed||!chunks.length)throw Error(t('Opname mislukt.','Recording failed.','Aufnahme fehlgeschlagen.'));
      if(d.open)save(new Blob(chunks,{type:format}),stem+(format.includes('mp4')?'.mp4':'.webm'));
    }catch(e){error.textContent=e.message;}
    finally{
      if(recorder?.state==='recording')recorder.stop();
      stream?.getTracks().forEach(track=>track.stop());
      progress.hidden=true;controls.forEach(el=>el.disabled=false);env.restoreTime(snapshot);
    }
  },'fd-primary');
}
