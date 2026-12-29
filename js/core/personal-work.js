(() => {
  const texts = {
    nl:['Werkbon','Sluiten','Ploeg','Materieel en gereedschap','Benodigdheden','Projectdocumenten','Geen documenten','Registraties','Ontvangst bevestigen','Uren registreren','Werk uitvoeren','Storing melden','Label scannen','Minuten','Omschrijving','Asset- of materiaalcode','Foto van QR-label','Opslaan','Geen passend label gevonden.','Opgeslagen','Bevestiging vervallen','Laden…','Meer documenten','Geen registraties'],
    en:['Work order','Close','Crew','Equipment and tools','Requirements','Project documents','No documents','Work log','Confirm receipt','Record time','Record work','Report a fault','Scan label','Minutes','Description','Asset or material code','QR label photo','Save','No matching label found.','Saved','Receipt out of date','Loading…','More documents','No entries'],
    de:['Arbeitsauftrag','Schließen','Team','Geräte und Werkzeuge','Bedarf','Projektdokumente','Keine Dokumente','Arbeitsnachweise','Empfang bestätigen','Arbeitszeit erfassen','Arbeit erfassen','Störung melden','Etikett scannen','Minuten','Beschreibung','Geräte- oder Materialcode','Foto des QR-Etiketts','Speichern','Kein passendes Etikett gefunden.','Gespeichert','Bestätigung veraltet','Wird geladen…','Weitere Dokumente','Keine Einträge']
  };
  const labels=()=>texts[window.CWSLocale?.get?.()]||texts.nl;
  const element=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;};
  const captions={
    nl:['Ontvangst bevestigd','Planning gewijzigd. Controleer de werkbon opnieuw.','Nog niet bevestigd','Geregistreerd','Activiteit'],
    en:['Receipt acknowledged','Schedule changed. Review the work order again.','Not yet acknowledged','Recorded','Action'],
    de:['Empfang bestätigt','Plan geändert. Arbeitsauftrag erneut prüfen.','Noch nicht bestätigt','Erfasst','Aktion']
  };
  // Reuse the translated headings for mobile cards, also after changing schedules.
  const root=document.getElementById('cpRoot');
  function labelAssignments(){
    for(const table of root.querySelectorAll('.cp-table')){
      const headers=Array.from(table.querySelectorAll('thead th'),th=>th.textContent);
      for(const row of table.querySelectorAll('tr[data-assignment-id]')){
        Array.from(row.cells).forEach((cell,i)=>{cell.dataset.workField=headers[i]||'';});
      }
    }
  }
  if(root){
    labelAssignments();
    new MutationObserver(labelAssignments).observe(root,{childList:true});
  }
  const types=['receipt','hours','workorder','issue','scan'];
  const extra={
    nl:{timer:'Tijdklok',start:'Start',pause:'Pauze',resume:'Hervatten',stop:'Stop en registreer',reset:'Timer wissen',resetConfirm:'Alleen de nog niet geregistreerde timerduur wissen?',running:'Timer loopt',paused:'Gepauzeerd',idle:'Nog niet gestart',retained:'De timer blijft bewaard als je de werkbon sluit.',changed:'Deze timer hoort bij een eerdere versie van de werkbon. Stop en controleer de registratie.',other:'Er loopt een timer voor',openOther:'Andere werkbon openen',photo:'Storingsfoto (optioneel)',photoHint:'JPEG, PNG of WebP. De originele foto wordt bij de storing opgeslagen.',photoView:'Foto bekijken',photoDownload:'Origineel downloaden',photoTooLarge:'Kies een JPEG-, PNG- of WebP-foto van maximaal 5 MB.',recorded:'Geregistreerde timerduur',zero:'Timer gestopt zonder geregistreerde tijd.',material:'Uitgifte en retour',issue:'Uitgifte in Materiaal',return:'Retour in Materiaal',materialHint:'Open de bestaande reservering in Materiaal om uitgifte of retour vast te leggen.',materialUnavailable:'Materiaal is tijdelijk niet bereikbaar. Probeer de werkbon later opnieuw.'},
    en:{timer:'Time clock',start:'Start',pause:'Pause',resume:'Resume',stop:'Stop and record',reset:'Clear timer',resetConfirm:'Clear only the timer duration that has not been recorded?',running:'Timer running',paused:'Paused',idle:'Not started',retained:'The timer is retained when you close the work order.',changed:'This timer belongs to an earlier work order version. Stop it and review the record.',other:'A timer is running for',openOther:'Open other work order',photo:'Fault photo (optional)',photoHint:'JPEG, PNG or WebP. The original photo is saved with the fault.',photoView:'View photo',photoDownload:'Download original',photoTooLarge:'Choose a JPEG, PNG or WebP photo up to 5 MB.',recorded:'Recorded timer duration',zero:'Timer stopped without recorded time.',material:'Issue and return',issue:'Issue in Material',return:'Return in Material',materialHint:'Open the existing reservation in Material to record an issue or return.',materialUnavailable:'Material is temporarily unavailable. Open the work order again later.'},
    de:{timer:'Zeituhr',start:'Start',pause:'Pause',resume:'Fortsetzen',stop:'Stoppen und erfassen',reset:'Timer löschen',resetConfirm:'Nur die noch nicht erfasste Timerdauer löschen?',running:'Timer läuft',paused:'Pausiert',idle:'Noch nicht gestartet',retained:'Der Timer bleibt beim Schließen des Arbeitsauftrags gespeichert.',changed:'Dieser Timer gehört zu einer früheren Auftragsversion. Stoppen und die Erfassung prüfen.',other:'Ein Timer läuft für',openOther:'Anderen Arbeitsauftrag öffnen',photo:'Störungsfoto (optional)',photoHint:'JPEG, PNG oder WebP. Das Originalfoto wird mit der Störung gespeichert.',photoView:'Foto anzeigen',photoDownload:'Original herunterladen',photoTooLarge:'Ein JPEG-, PNG- oder WebP-Foto mit maximal 5 MB wählen.',recorded:'Erfasste Timerdauer',zero:'Timer ohne erfasste Zeit gestoppt.',material:'Ausgabe und Rückgabe',issue:'Ausgabe in Material',return:'Rückgabe in Material',materialHint:'Die bestehende Reservierung in Material öffnen, um Ausgabe oder Rückgabe zu erfassen.',materialUnavailable:'Material ist vorübergehend nicht erreichbar. Den Arbeitsauftrag später erneut öffnen.'}
  };
  window.CWSPersonalWork={
    label:()=>labels()[0],
    async open(assignmentId){
      const t=labels(), lang=window.CWSLocale?.get?.()||'nl', words=captions[lang]||captions.nl, moreWords=extra[lang]||extra.nl, identity=parent.CWSCompany.get(), company=identity?.companyId;
      let timerTick=null;const objectUrls=new Set();
      const duration=seconds=>{const n=Math.max(0,Math.floor(seconds||0)),base=Math.floor(n/3600)+':'+String(Math.floor(n/60)%60).padStart(2,'0');return n%60?base+':'+String(n%60).padStart(2,'0'):base;};
      const pendingKey='cws.work.intent:'+JSON.stringify([company,identity?.email,assignmentId]);
      async function intent(payload){
        const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload)),signature=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
        let prior;try{prior=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
        if(prior?.signature===signature&&typeof prior.requestId==='string')return prior.requestId;
        const requestId=crypto.randomUUID();try{sessionStorage.setItem(pendingKey,JSON.stringify({signature,requestId}));}catch{}return requestId;
      }
      function settled(requestId){try{if(JSON.parse(sessionStorage.getItem(pendingKey)||'null')?.requestId===requestId)sessionStorage.removeItem(pendingKey);}catch{}}
      function cleanup(){if(timerTick)clearInterval(timerTick);timerTick=null;for(const url of objectUrls)URL.revokeObjectURL(url);objectUrls.clear();}
      const dialog=element('dialog'),heading=element('h2',t[0]),close=element('button',t[1]),status=element('p',t[21]),main=element('section');
      dialog.className='personal-work';dialog.setAttribute('aria-label',t[0]);status.setAttribute('role','status');
      close.onclick=()=>dialog.close();dialog.onclose=()=>{cleanup();dialog.remove();};const header=element('div');header.className='pw-heading';header.append(heading,close);
      dialog.append(header,status,main);document.body.append(dialog);dialog.showModal();
      const active=()=>dialog.isConnected&&parent.CWSCompany.get()?.companyId===company&&parent.CWSCompany.get()?.email===identity?.email;
      async function api(url,options){
        if(!active())throw new Error(t[1]);
        const res=await parent.CWSCompany.fetch(url,options),data=await res.json();
        if(!res.ok)throw Object.assign(new Error(data.error||String(res.status)),{code:data.code,status:res.status});
        if(!active())throw new Error(t[1]);
        return data;
      }
      function announce(message){
        if(!active())return;
        status.textContent=message;
        dialog.scrollTop=0;
      }
      const showError=error=>announce(error.message);
      function lines(target,title,values){
        const group=element('details'),ul=element('ul');
        group.append(element('summary',title+' · '+values.length));
        for(const value of values)ul.append(element('li',value));group.append(values.length?ul:element('p','—'));target.append(group);return group;
      }
      function draw({work,fingerprint,records,timer}){
        if(!active())return;
        cleanup();
        main.replaceChildren();heading.textContent=t[0]+' · '+work.title;
        const place=element('div'),summary=element('div');
        place.className='pw-place';summary.className='pw-summary';
        const confirmed=records.some(r=>r.kind==='receipt'&&r.current);
        const changed=!confirmed&&records.some(r=>r.kind==='receipt');
        const total=records.reduce((n,r)=>n+(r.kind==='hours'?(r.seconds??Number(r.minutes)*60)||0:0),0);
        const hours=minutes=>Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0');
        const date=Date.parse(work.date+'T00:00:00Z');
        const day=Number.isFinite(date)?new Date(date).toLocaleDateString(lang,{dateStyle:'long',timeZone:'UTC'}):work.date;
        place.append(element('strong',[work.project.nr,work.project.name].filter(Boolean).join(' · ')),
          element('p',[day,[work.startTime,work.endTime].filter(Boolean).join('–'),work.location].filter(Boolean).join(' · ')));
        if(work.departmentName)place.append(element('p',work.departmentName));
        summary.append(element('span',words[confirmed?0:changed?1:2]),element('span',words[3]+' · '+duration(total)));
        main.append(place,summary);
        if(timer){
          const box=element('section'),clock=element('output'),controls=element('div');box.className='pw-timer';controls.className='pw-timer-actions';clock.dataset.pwTimerTime='';clock.setAttribute('aria-label',moreWords.timer);
          const baseline=performance.now(),tick=()=>{if(!active()||!box.isConnected){if(timerTick)clearInterval(timerTick);timerTick=null;return;}clock.textContent=duration(timer.elapsedSeconds+(timer.status==='running'?Math.floor((performance.now()-baseline)/1000):0));};
          box.append(element('h3',moreWords.timer),clock,element('p',moreWords[timer.status]||moreWords.idle),element('small',timer.current===false?moreWords.changed:moreWords.retained),controls);main.append(box);tick();if(timer.status==='running')timerTick=setInterval(tick,1000);
          const actions=timer.status==='running'?['pause','stop']:timer.status==='paused'?['resume','stop','reset']:['start'];
          for(const action of actions){
            const button=element('button',moreWords[action]);button.type='button';button.dataset.pwTimer=action;button.disabled=['start','resume'].includes(action)&&(timer.canStart===false||timer.current===false&&action==='resume');
            button.onclick=async()=>{
              if(button.disabled||!active())return;if(action==='reset'&&!window.confirm(moreWords.resetConfirm))return;
              const prior=[...controls.querySelectorAll('button')].map(node=>[node,node.disabled]);for(const [node] of prior)node.disabled=true;
              const payload={assignmentId,kind:'timer',action,fingerprint,baseVersion:timer.version};
              try{
                const requestId=await intent(JSON.stringify(payload)),data=await api('/api/personal-work',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,requestId})});settled(requestId);draw(data);
                announce(action==='stop'?(data.timerReceipt?.seconds?moreWords.recorded+' · '+duration(data.timerReceipt.seconds):moreWords.zero):t[19]);
              }catch(error){
                if(['PERSONAL_WORK_TIMER_CHANGED','PERSONAL_WORK_TIMER_BUSY','PERSONAL_WORK_CHANGED'].includes(error.code))try{draw(await api('/api/personal-work?assignmentId='+encodeURIComponent(assignmentId),{cache:'no-store'}));}catch{}
                showError(error);
              }finally{for(const [node,disabled] of prior)node.disabled=disabled;}
            };controls.append(button);
          }
          if(timer.other){const other=element('p',moreWords.other+' '+timer.other.title+' '),open=element('button',moreWords.openOther);open.type='button';open.onclick=()=>{dialog.close();void window.CWSPersonalWork.open(timer.other.assignmentId);};other.append(open);box.append(other);}
        }
        if(work.notes)main.append(element('p',work.notes));
        lines(main,t[2],work.people.map(r=>r.name));lines(main,t[3],work.resources.map(r=>r.name+' · '+r.quantity+' '+r.unit+' · '+r.id));lines(main,t[4],work.requirements.map(r=>[r.label,r.quantity||'',r.unit,r.status,r.id].filter(Boolean).join(' · ')));
        if(work.materialActions?.length||work.materialStatus==='unavailable'){
          const material=element('section');material.className='pw-material';material.append(element('h3',moreWords.material),element('p',work.materialStatus==='unavailable'?moreWords.materialUnavailable:moreWords.materialHint));
          for(const action of work.materialActions||[]){
            let url;try{url=new URL(action.href);}catch{continue;}if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)))continue;
            if(!['issue','return'].includes(action.action))continue;
            const link=element('a',moreWords[action.action]+' · '+action.label);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.dataset.pwMaterial=action.action;material.append(link);
          }main.append(material);
        }
        const docs=element('details'),list=element('ul'),more=element('button',t[22]);let offset=0;
        docs.append(element('summary',t[5]),list,more);main.append(docs);more.hidden=true;
        async function files(){
          more.disabled=true;
          try{
            const data=await api('/api/files?'+new URLSearchParams({projectId:work.projectId,limit:50,offset}));
            if(!docs.isConnected)return;
            for(const file of data.files){const li=element('li'),button=element('button',file.name);
              button.onclick=async()=>{
                if(!active()||button.disabled)return;
                button.disabled=true;
                try{
                  const res=await parent.CWSCompany.fetch('/api/files?id='+encodeURIComponent(file.id));
                  if(!res.ok)throw Error(String(res.status));
                  const blob=await res.blob();
                  if(!active()||!docs.isConnected)return;
                  // A blob download from inside the module iframe is treated as
                  // a frame load by WebKit. Save from the same-origin app shell.
                  const url=parent.URL.createObjectURL(blob);
                  const link=parent.document.createElement('a');
                  link.href=url;link.download=file.name;link.hidden=true;
                  parent.document.body.append(link);
                  try{link.click();}finally{
                    link.remove();parent.setTimeout(()=>parent.URL.revokeObjectURL(url),30000);
                  }
                }catch(error){showError(error);}
                finally{button.disabled=false;}
              };
              li.append(button);list.append(li);}
            offset+=data.files.length;more.hidden=!data.hasMore;if(!offset)list.append(element('li',t[6]));
          }catch(error){showError(error);more.hidden=false;}finally{more.disabled=false;}
        }
        docs.ontoggle=()=>{if(docs.open&&!list.children.length&&!more.disabled)void files();};more.onclick=files;
        const log=lines(main,t[7],records.map(r=>[new Date(r.recorded_at).toLocaleString(lang),t[8+types.indexOf(r.kind)],r.seconds!=null?duration(r.seconds):r.minutes?r.minutes+' min':'',r.note,r.kind==='receipt'&&!r.current?t[20]:''].filter(Boolean).join(' · ')));
        records.forEach((record,index)=>{
          if(!record.photo)return;
          const row=log.querySelectorAll('li')[index],button=element('button',moreWords.photoView+' · '+record.photo.name);button.type='button';button.dataset.pwPhoto=record.photo.id;row.append(button);
          button.onclick=async()=>{
            if(button.disabled||!active())return;button.disabled=true;
            try{
              const response=await parent.CWSCompany.fetch(record.photo.downloadUrl+'&preview=1',{cache:'no-store'});if(!response.ok)throw Error(String(response.status));
              const blob=await response.blob();if(!active()||!row.isConnected)return;
              const url=URL.createObjectURL(blob);objectUrls.add(url);const image=element('img');image.className='pw-fault-photo';image.alt=record.note;image.src=url;const download=element('button',moreWords.photoDownload);download.type='button';
              download.onclick=()=>{const link=parent.document.createElement('a'),address=parent.URL.createObjectURL(blob);link.href=address;link.download=record.photo.name;link.click();parent.setTimeout(()=>parent.URL.revokeObjectURL(address),30000);};row.append(image,download);button.remove();
            }catch(error){showError(error);button.disabled=false;}
          };
        });
        const fieldCopy={
          nl:['Voortgang vastleggen','Gereed in procenten (optioneel)','Voortgangsfoto (optioneel)','Het origineel wordt samen met je opmerking op deze werkbon opgeslagen.','Beschrijf wat is uitgevoerd en wat nog openstaat. De planner bepaalt de vrijgave.'],
          en:['Record progress','Percent complete (optional)','Progress photo (optional)','The original photo will be stored with your comment on this work order.','Describe completed and outstanding work. The planner controls release.'],
          de:['Fortschritt erfassen','Erledigt in Prozent (optional)','Fortschrittsfoto (optional)','Das Originalfoto wird zusammen mit Ihrer Notiz im Arbeitsauftrag gespeichert.','Beschreiben Sie erledigte und offene Arbeiten. Die Freigabe erfolgt durch die Planung.']
        }[lang]||[];
        const completion=element('input');
        completion.type='number';completion.min='0';completion.max='100';completion.step='1';
        completion.inputMode='numeric';completion.dataset.workProgress='';
        const form=element('form'),select=element('select'),minutes=element('input'),note=element('textarea'),code=element('input'),photo=element('input'),submit=element('button',t[17]);
        select.setAttribute('aria-label',t[7]);types.forEach((v,i)=>{const opt=element('option',v==='workorder'?fieldCopy[0]:t[8+i]);opt.value=v;if(v==='receipt'&&confirmed)opt.disabled=true;select.append(opt);});
        if(confirmed)select.value='hours';
        minutes.type='number';minutes.min=1;minutes.max=1440;minutes.step=1;note.maxLength=2000;code.maxLength=160;photo.type='file';photo.accept='image/*';photo.setAttribute('capture','environment');
        const field=(title,input)=>{const label=element('label',title);label.append(input);return label;};
        const progressField=field(fieldCopy[1],completion),progressHint=element('small',fieldCopy[4]);
        progressField.append(progressHint);
        const fields=[field(t[13],minutes),field(t[14],note),field(t[15],code),field(t[16],photo)];
        function update(){const kind=select.value;[kind==='hours',['workorder','issue','hours'].includes(kind),kind==='scan',['scan','issue','workorder'].includes(kind)].forEach((v,i)=>{fields[i].hidden=!v;fields[i].querySelector('input,textarea').disabled=!v;});minutes.required=kind==='hours';note.required=['workorder','issue'].includes(kind);code.required=kind==='scan';
          const progress=kind==='workorder';
          progressField.hidden=completion.disabled=!progress;
          note.maxLength=progress?1992:2000;
          fields[3].firstChild.nodeValue=progress?fieldCopy[2]:kind==='issue'?moreWords.photo:t[16];
          photo.accept=progress||kind==='issue'?'image/jpeg,image/png,image/webp':'image/*';
        }
        const elapsed=element('span');
        function showHours(){elapsed.textContent=minutes.validity.valid&&minutes.value?hours(Number(minutes.value)):'';}
        minutes.oninput=showHours;fields[0].append(elapsed);select.onchange=update;update();
        const ids=new Set([...work.resources,...work.requirements].map(r=>r.id));
        const feedback=element('span');
        feedback.setAttribute('role','status');
        fields[3].className='pw-capture';
        fields[3].append(feedback);
        let scanNumber=0;
        function stopScan(){
          scanNumber++;feedback.textContent='';photo.value='';
        }
        code.oninput=stopScan;
        select.onchange=()=>{stopScan();update();};
        photo.onchange=async()=>{
          const sequence=++scanNumber;
          const current=()=>sequence===scanNumber&&active()&&form.isConnected;
          const file=photo.files[0];
          if(!file)return;
          if(select.value==='issue'||select.value==='workorder'){
            if(file.size>5*1024*1024||!/[.](jpe?g|png|webp)$/i.test(file.name)){photo.value='';feedback.textContent=moreWords.photoTooLarge;return;}
            feedback.textContent=file.name+' · '+(select.value==='workorder'?fieldCopy[3]:moreWords.photoHint);return;
          }
          code.value='';feedback.textContent=t[21];
          try{
            if(file.size>20e6)throw Error(t[18]);
            const bitmap=await createImageBitmap(file);
            let value;
            try{
              const {createQrDecoder}=await import('/assets/work-scan/qr-scanner.js');
              value=await (await createQrDecoder())(bitmap);
            }finally{bitmap.close();}
            if(!current())return;
            let id=value;
            if(value&&!ids.has(value)){
              const url=new URL(value);
              if(url.protocol==='https:'&&['cws-material.nl','www.cws-material.nl'].includes(url.hostname)){
                id=url.searchParams.get('asset')||url.searchParams.get('id');
              }
            }
            if(!ids.has(id))throw Error(t[18]);
            code.value=id;feedback.textContent='✓ '+id;status.textContent='';
            submit.scrollIntoView({block:'nearest'});
          }catch{
            if(current())feedback.textContent=t[18];
          }finally{
            // A second photo may have the same file name as the first.
            if(current())photo.value='';
          }
        };
        form.append(field(words[4],select),progressField,...fields,submit);main.append(form);
        form.onsubmit=async event=>{
          event.preventDefault();if(submit.disabled)return;const kind=select.value;
          const values={assignmentId,kind,fingerprint,minutes:kind==='hours'?Number(minutes.value):null,note:kind==='scan'?code.value.trim():note.disabled?'':note.value.trim()};
          if(kind==='workorder'){
            if(!values.note||values.note.length>1992){note.focus();return;}
            if(completion.value!=='')values.note='['+Number(completion.value)+'%] '+values.note;
          }
          if(kind==='scan'&&!ids.has(values.note)){feedback.textContent=t[18];code.focus();return;}
          submit.disabled=true;
          try{
            const file=(kind==='issue'||kind==='workorder')?photo.files[0]:null;let fileHash='';
            if(file)fileHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
            const requestId=await intent(JSON.stringify(values)+(file?'|'+file.name+'|'+fileHash:''));let data;
            if(file){const body=new FormData();body.append('data',JSON.stringify({assignmentId,kind,fingerprint,requestId,note:values.note}));body.append('photo',file,file.name);data=await api('/api/personal-work-photo',{method:'POST',body});}
            else data=await api('/api/personal-work',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,requestId})});
            settled(requestId);draw(data);announce(t[19]);
          }catch(error){showError(error);}finally{submit.disabled=false;}
        };
      }
      try{draw(await api('/api/personal-work?assignmentId='+encodeURIComponent(assignmentId),{cache:'no-store'}));status.textContent='';}catch(error){showError(error);}
    }
  };
})();
// Field work R15
