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
  window.CWSPersonalWork={
    label:()=>labels()[0],
    async open(assignmentId){
      const t=labels(), lang=window.CWSLocale?.get?.()||'nl', words=captions[lang]||captions.nl, company=parent.CWSCompany.get()?.companyId;
      const dialog=element('dialog'),heading=element('h2',t[0]),close=element('button',t[1]),status=element('p',t[21]),main=element('section');
      dialog.className='personal-work';dialog.setAttribute('aria-label',t[0]);status.setAttribute('role','status');
      close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();const header=element('div');header.className='pw-heading';header.append(heading,close);
      dialog.append(header,status,main);document.body.append(dialog);dialog.showModal();
      const active=()=>dialog.isConnected&&parent.CWSCompany.get()?.companyId===company;
      async function api(url,options){
        if(!active())throw new Error(t[1]);
        const res=await parent.CWSCompany.fetch(url,options),data=await res.json();
        if(!res.ok)throw new Error(data.error||String(res.status));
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
        for(const value of values)ul.append(element('li',value));group.append(values.length?ul:element('p','—'));target.append(group);
      }
      function draw({work,fingerprint,records}){
        if(!active())return;
        main.replaceChildren();heading.textContent=t[0]+' · '+work.title;
        const place=element('div'),summary=element('div');
        place.className='pw-place';summary.className='pw-summary';
        const confirmed=records.some(r=>r.kind==='receipt'&&r.current);
        const changed=!confirmed&&records.some(r=>r.kind==='receipt');
        const total=records.reduce((n,r)=>n+(r.kind==='hours'?Number(r.minutes)||0:0),0);
        const hours=minutes=>Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0');
        const date=Date.parse(work.date+'T00:00:00Z');
        const day=Number.isFinite(date)?new Date(date).toLocaleDateString(lang,{dateStyle:'long',timeZone:'UTC'}):work.date;
        place.append(element('strong',[work.project.nr,work.project.name].filter(Boolean).join(' · ')),
          element('p',[day,[work.startTime,work.endTime].filter(Boolean).join('–'),work.location].filter(Boolean).join(' · ')));
        if(work.departmentName)place.append(element('p',work.departmentName));
        summary.append(element('span',words[confirmed?0:changed?1:2]),element('span',words[3]+' · '+hours(total)));
        main.append(place,summary);
        if(work.notes)main.append(element('p',work.notes));
        lines(main,t[2],work.people.map(r=>r.name));lines(main,t[3],work.resources.map(r=>r.name+' · '+r.quantity+' '+r.unit+' · '+r.id));lines(main,t[4],work.requirements.map(r=>[r.label,r.quantity||'',r.unit,r.status,r.id].filter(Boolean).join(' · ')));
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
        lines(main,t[7],records.map(r=>[new Date(r.recorded_at).toLocaleString(lang),t[8+types.indexOf(r.kind)],r.minutes?r.minutes+' min':'',r.note,r.kind==='receipt'&&!r.current?t[20]:''].filter(Boolean).join(' · ')));
        const form=element('form'),select=element('select'),minutes=element('input'),note=element('textarea'),code=element('input'),photo=element('input'),submit=element('button',t[17]);
        select.setAttribute('aria-label',t[7]);types.forEach((v,i)=>{const opt=element('option',t[8+i]);opt.value=v;if(v==='receipt'&&confirmed)opt.disabled=true;select.append(opt);});
        if(confirmed)select.value='hours';
        minutes.type='number';minutes.min=1;minutes.max=1440;minutes.step=1;note.maxLength=2000;code.maxLength=160;photo.type='file';photo.accept='image/*';photo.setAttribute('capture','environment');
        const field=(title,input)=>{const label=element('label',title);label.append(input);return label;};
        const fields=[field(t[13],minutes),field(t[14],note),field(t[15],code),field(t[16],photo)];
        function update(){const kind=select.value;[kind==='hours',['workorder','issue','hours'].includes(kind),kind==='scan',kind==='scan'].forEach((v,i)=>{fields[i].hidden=!v;fields[i].querySelector('input,textarea').disabled=!v;});minutes.required=kind==='hours';note.required=['workorder','issue'].includes(kind);code.required=kind==='scan';}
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
        form.append(field(words[4],select),...fields,submit);main.append(form);let lastPayload,lastId;
        form.onsubmit=async event=>{
          event.preventDefault();if(submit.disabled)return;const kind=select.value;
          const values={assignmentId,kind,fingerprint,minutes:kind==='hours'?Number(minutes.value):null,note:kind==='scan'?code.value.trim():note.disabled?'':note.value.trim()};
          if(kind==='scan'&&!ids.has(values.note)){feedback.textContent=t[18];code.focus();return;}
          const payload=JSON.stringify(values);if(payload!==lastPayload){lastId=crypto.randomUUID();lastPayload=payload;}submit.disabled=true;
          try{const data=await api('/api/personal-work',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,requestId:lastId})});draw(data);announce(t[19]);}catch(error){showError(error);}finally{submit.disabled=false;}
        };
      }
      try{draw(await api('/api/personal-work?assignmentId='+encodeURIComponent(assignmentId),{cache:'no-store'}));status.textContent='';}catch(error){showError(error);}
    }
  };
})();
