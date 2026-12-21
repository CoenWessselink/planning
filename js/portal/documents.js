(() => {
  'use strict';
  const L=window.CWSLocale, _t=(source,vars)=>L.t(source,vars);
  const views = new Map();
  const labels = {tekening:_t('Tekeningen'),berekening:_t('Berekeningen'),offerte:_t('Offertes'),opdracht:_t('Opdrachten'),planning:_t('Planning'),montage:_t('Montage'),kwaliteit:_t('Kwaliteit'),overig:_t('Overige documenten')};
  const audiences = {company:_t('Bedrijf'),project:_t('Projectteam'),admins:_t('Beheerders')};
  const size = value => Number(value)<1024*1024 ? L.text`${(Number(value)/1024).toLocaleString(L.locale(),{maximumFractionDigits:0})} kB` : L.text`${(Number(value)/1024/1024).toLocaleString(L.locale(),{maximumFractionDigits:1})} MB`;
  const icon = name => L.html`<svg class="document-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${({file:L.html('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),upload:L.html('<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>'),shield:L.html('<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-5"/>'),search:L.html('<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>')})[name]||''}</svg>`;
  function getState(companyId) {
    if(!views.has(companyId))views.set(companyId,{q:'',projectId:'',type:'',category:'',audience:'',offset:0,limit:50,upload:{projectId:'',revision:'',category:'overig',audience:'company'},focusId:''});
    return views.get(companyId);
  }
  async function view(ctx) {
    const {api,company,session,esc,date,button,field,select,heading,panel,empty,toast,bindAction,render,dialog}=ctx;
    const current=getState(company.id),url=new URL(location.href);
    if(url.searchParams.get('fileId') && current.focusId!==url.searchParams.get('fileId')) {
      current.focusId=url.searchParams.get('fileId');current.q=url.searchParams.get('q')||'';current.offset=0;
    }
    const params=new URLSearchParams(Object.fromEntries(['q','projectId','type','category','audience','offset','limit'].map(key=>[key,String(current[key])])));
    const [result,options]=await Promise.all([api('/api/files?'+params),api('/api/files?action=options')]);
    const files=result.files||[],projects=options.projects||[],members=options.members||[],canUpload=result.canUpload===true;
    const email=session?.user?.email||session?.email||'';
    const categoryOptions=Object.entries(labels);
    const audienceOptions=Object.entries(audiences).filter(([id])=>id!=='admins'||company.role==='admin');
    function metadataForm(prefix,value) {
      const selected=new Set(value.readerEmails?.length?value.readerEmails:[email]);
      const projectOptions=[['',_t('Bedrijfsdocument (geen project)')],...projects.map(p=>[p.id,p.label])];
      if(value.projectId&&!projects.some(p=>p.id===value.projectId))projectOptions.push([value.projectId,value.projectLabel||value.projectId+_t(' (niet meer actief)')]);
      return L.html`<div class="documents-metadata form-grid">
        ${select(prefix+'-projectId',_t('Project'),value.projectId||'',projectOptions)}
        ${field(prefix+'-revision',_t('Revisie'),value.revision||'','text','maxlength="40" placeholder="Bijvoorbeeld R02"')}
        ${select(prefix+'-category',_t('Categorie'),value.category||'overig',categoryOptions)}
        ${select(prefix+'-audience',_t('Toegang'),value.audience||'company',audienceOptions)}
      </div><fieldset class="documents-team" id="${esc(prefix)}-team"${value.audience==='project'?'':' hidden'}><legend>Projectteam: kies wie dit bestand mag openen</legend><p>Alleen de gekozen actieve gebruikers en beheerders hebben toegang.</p><div class="documents-members">${members.map(member=>L.html`<label class="check"><input type="checkbox" name="${esc(prefix)}-reader" value="${esc(member.email)}"${selected.has(member.email)?' checked':''}><span>${esc(member.name)}<small>${esc(member.email)}</small></span></label>`).join('')}</div></fieldset>`;
    }
    function bindAudience(prefix,root=document) {
      const input=root.querySelector('#field-'+prefix+'-audience'),team=root.querySelector('#'+prefix+'-team');
      input?.addEventListener('change',()=>{team.hidden=input.value!=='project';});
    }
    function formValues(prefix,root=document) {
      const value=key=>root.querySelector('#field-'+prefix+'-'+key)?.value||'';
      return {projectId:value('projectId'),revision:value('revision'),category:value('category'),audience:value('audience'),readerEmails:[...root.querySelectorAll('input[name="'+prefix+'-reader"]:checked')].map(node=>node.value)};
    }
    const ratio=result.quotaBytes>0?Math.min(100,result.usedBytes/result.quotaBytes*100):result.usedBytes?100:0;
    const storage=L.html`<div class="documents-storage${ratio>=80?' warning':''}"><span>${icon('shield')} <strong>${esc(company.settings?.displayName||company.name)}</strong></span><span>${size(result.usedBytes)} van ${size(result.quotaBytes)} gebruikt</span><meter min="0" max="100" value="${ratio}" aria-label="Gebruikte bestandsruimte">${Math.round(ratio)}%</meter>${ratio>=80?L.html('<strong>De opslag is voor minstens 80% in gebruik.</strong>'):''}</div>`;
    const upload=canUpload?panel(_t('Document toevoegen'),_t('Kies het project, de revisie en de toegang voordat je bestanden selecteert.'),L.html`<div class="panel-body"><form id="documentUploadMetadata">${metadataForm('upload',current.upload)}</form><button type="button" class="documents-dropzone" id="documentsDropzone" aria-label="Bestanden kiezen of hier neerzetten">${icon('upload')}<span><strong>Sleep bestanden hierheen</strong><small>of klik om bestanden te kiezen · maximaal ${size(result.maxFileBytes)} per bestand</small></span></button><input id="fileInput" type="file" multiple hidden><div id="documentsUploadProgress" class="documents-progress" role="status" aria-live="polite" hidden></div></div>`):'';
    const filters=L.html`<form id="documentsFilters" class="documents-filters"><div class="documents-search field"><label for="documentsQuery">Zoeken in documenten</label><div>${icon('search')}<input id="documentsQuery" name="q" type="search" value="${esc(current.q)}" placeholder="Bestandsnaam, project of revisie"></div></div>${select('filter-projectId',_t('Project'),current.projectId,[['',_t('Alle projecten')],['__none__',_t('Bedrijfsdocumenten')],...projects.map(p=>[p.id,p.label])])}${select('filter-type',_t('Bestandstype'),current.type,[['',_t('Alle typen')],...(options.types||[]).map(type=>[type,type.toUpperCase()])])}${select('filter-category',_t('Categorie'),current.category,[['',_t('Alle categorieën')],...categoryOptions])}${select('filter-audience',_t('Toegang'),current.audience,[['',_t('Alle toegang')],...Object.entries(audiences)])}<div class="documents-filter-actions"><button type="submit" class="button">Zoeken</button>${button(_t('Filters wissen'),'clear-document-filters',true)}</div></form>`;
    const rows=files.length?L.html`<div class="table-wrap documents-table"><table><thead><tr><th>Document</th><th>Project</th><th>Revisie / categorie</th><th>Toegang</th><th>Grootte / toegevoegd</th><th>Acties</th></tr></thead><tbody>${files.map(file=>L.html`<tr data-document-id="${esc(file.id)}"${file.id===current.focusId?' class="document-highlight" tabindex="-1"':''}><td data-label="Document"><div class="document-name">${icon('file')}<span><strong>${esc(file.name)}</strong><small>${esc(file.type?.toUpperCase()||file.contentType)}</small></span></div></td><td data-label="Project">${esc(file.projectLabel||file.projectId||_t('Bedrijfsdocument'))}</td><td data-label="Revisie / categorie"><strong>${esc(file.revision||'—')}</strong><small>${esc(labels[file.category]||file.category)}</small></td><td data-label="Toegang"><span class="documents-audience ${esc(file.audience)}">${esc(audiences[file.audience]||file.audience)}</span></td><td data-label="Grootte / toegevoegd">${size(file.sizeBytes)}<small>${date(file.createdAt)}</small></td><td data-label="Acties"><div class="documents-row-actions"><a class="button secondary small" href="${esc(file.downloadUrl)}">Downloaden</a>${file.canEdit?button(_t('Gegevens'),'edit-document',true,`data-id="${esc(file.id)}"`):''}${file.canDelete?button(_t('Verwijderen'),'delete-file',true,`data-id="${esc(file.id)}"`):''}</div></td></tr>`).join('')}</tbody></table></div>`:empty(current.q||current.projectId||current.type||current.category||current.audience?_t('Geen documenten gevonden'):_t('Je documenten op één plek'),current.q||current.projectId||current.type||current.category||current.audience?_t('Pas je zoekterm of filters aan. Je ziet alleen documenten waarvoor je toegang hebt.'):_t('Voeg projectdocumenten of bedrijfsbestanden toe.'));
    const pagination=L.html`<div class="documents-pagination"><span>${result.total?L.text`${current.offset+1}–${current.offset+files.length} van ${result.total}`:'0'} documenten</span><div class="actions">${button(_t('Vorige'),'documents-prev',true,current.offset===0?'disabled':'')}${button(_t('Volgende'),'documents-next',true,result.hasMore?'':'disabled')}</div></div>`;
    return {html:heading(_t('Bestanden'),_t('Projectdocumenten en bedrijfsbestanden van ')+(company.settings?.displayName||company.name)+'.',canUpload?button(_t('Bestand toevoegen'),'upload-file'):'')+storage+upload+panel(_t('Documenten'),_t('Zoek op naam of revisie en filter op project, bestandstype, categorie of toegang.'),filters+rows+pagination),bind:()=>{
      const filtersForm=document.getElementById('documentsFilters');
      filtersForm.addEventListener('submit',async event=>{event.preventDefault();current.q=document.getElementById('documentsQuery').value.trim();for(const key of ['projectId','type','category','audience'])current[key]=document.getElementById('field-filter-'+key).value;current.offset=0;await render();});
      filtersForm.querySelectorAll('select').forEach(node=>node.addEventListener('change',()=>filtersForm.requestSubmit()));
      bindAction('clear-document-filters',async()=>{Object.assign(current,{q:'',projectId:'',type:'',category:'',audience:'',offset:0,focusId:''});const clean=new URL(location.href);clean.searchParams.delete('fileId');clean.searchParams.delete('q');history.replaceState(null,'',clean);await render();});
      bindAction('documents-prev',async()=>{current.offset=Math.max(0,current.offset-current.limit);await render();});
      bindAction('documents-next',async()=>{current.offset+=current.limit;await render();});
      bindAction('edit-document',(_,node)=>{
        const file=files.find(item=>item.id===node.dataset.id);if(!file)return;
        dialog(_t('Documentgegevens'),L.html`<p class="muted">${esc(file.name)} · het bestand zelf blijft ongewijzigd.</p>${metadataForm('edit',file)}`,async(_,form)=>{const values=formValues('edit',form);await api('/api/files?id='+encodeURIComponent(file.id),{method:'PATCH',body:{...values,baseVersion:file.metadataVersion}});await render();toast(_t('Documentgegevens opgeslagen.'));});
        bindAudience('edit',document.getElementById('dialogBody'));
      });
      bindAction('delete-file',async(_,node)=>{
        const file=files.find(item=>item.id===node.dataset.id);if(!file||!await window.CWSDelete.ask({kind:'file',name:file.name,message:_t('Dit bestand definitief verwijderen?')}))return;
        await api('/api/files?id='+encodeURIComponent(file.id),{method:'DELETE'});if(files.length===1&&current.offset>0)current.offset=Math.max(0,current.offset-current.limit);await render();toast(_t('Bestand verwijderd.'));
      });
      if(current.focusId)document.querySelector('.document-highlight')?.focus({preventScroll:true});
      if(!canUpload)return;
      const input=document.getElementById('fileInput'),dropzone=document.getElementById('documentsDropzone'),progress=document.getElementById('documentsUploadProgress');
      let busy=false;
      const pick=()=>{if(!busy)input.click();};
      bindAction('upload-file',pick);dropzone.addEventListener('click',pick);bindAudience('upload');
      const uploadMany=async list=>{
        if(busy||!list.length)return;
        const values=formValues('upload');current.upload=values;
        if(values.audience==='project'&&(!values.projectId||!values.readerEmails.length)){toast(_t('Kies een project en de gebruikers die bij dit projectteam horen.'));input.value='';return;}
        const tooLarge=list.find(file=>file.size>result.maxFileBytes);if(tooLarge){toast(tooLarge.name+_t(' is groter dan ')+size(result.maxFileBytes)+'.');input.value='';return;}
        if(list.reduce((sum,file)=>sum+file.size,0)+result.usedBytes>result.quotaBytes){toast(_t('Er is onvoldoende bestandsruimte voor deze selectie.'));input.value='';return;}
        busy=true;dropzone.disabled=true;document.getElementById('documentUploadMetadata').querySelectorAll('input,select').forEach(node=>node.disabled=true);progress.hidden=false;
        let completed=0,error=null;
        for(const file of list){
          progress.textContent=L.text`${completed+1} van ${list.length}: ${file.name} opslaan…`;
          try{const query=new URLSearchParams({name:file.name,projectId:values.projectId,revision:values.revision,category:values.category,audience:values.audience,readers:values.readerEmails.join(',')});await api('/api/files?'+query,{method:'POST',body:file,headers:{'Content-Type':file.type||'application/octet-stream'}});completed++;}
          catch(problem){error=problem;break;}
        }
        current.offset=0;Object.assign(current,{q:'',projectId:'',type:'',category:'',audience:''});
        try{await render();toast(error?L.text`${completed} van ${list.length} bestanden opgeslagen. ${error.message}`:completed===1?_t('Bestand opgeslagen.'):L.text`${completed} bestanden opgeslagen.`);}
        finally{busy=false;}
      };
      input.addEventListener('change',()=>uploadMany([...input.files]));
      for(const eventName of ['dragenter','dragover'])dropzone.addEventListener(eventName,event=>{event.preventDefault();if(!busy)dropzone.classList.add('dragging');});
      for(const eventName of ['dragleave','drop'])dropzone.addEventListener(eventName,event=>{event.preventDefault();dropzone.classList.remove('dragging');});
      dropzone.addEventListener('drop',event=>{if(!busy)uploadMany([...event.dataTransfer.files]);});
    }};
  }
  window.CWSDocuments={view};
})();
