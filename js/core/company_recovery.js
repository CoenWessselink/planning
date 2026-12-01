(() => {
  const root=document.getElementById('companyRecoveryRoot');if(!root)return;
  const owner=window.parent!==window?window.parent:window;
  let preview=null,receipt=null,busy=false,generation=0;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const value=x=>x===null?'—':typeof x==='object'?JSON.stringify(x):String(x);
  async function api(path,body){
    const r=await fetch(path,{method:body?'POST':'GET',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const data=await r.json();if(!r.ok||!data.ok){const error=new Error(data.error||'Herstelgegevens konden niet worden geladen.');error.code=data.code;throw error;}return data;
  }
  function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  async function saved(){
    const pending=()=>CWS.hasPendingChanges?.()||CWS.storageStatus?.unsynced||CWS.getState?.()?.meta?.dirty;
    if(pending())await CWS.persistNow?.('before-point-preview');
    if(pending())throw new Error('Sla de openstaande wijzigingen eerst op voordat je een herstelpunt vergelijkt.');
  }
  function message(text,error=false){const output=root.querySelector('[data-recovery-message]');if(output){output.textContent=text;output.style.color=error?'#9c2424':'';}}
  function enabled(){
    root.setAttribute('aria-busy',String(busy));
    root.querySelectorAll('button,input').forEach(node=>{node.disabled=busy;});
    const button=root.querySelector('[data-recovery-restore]');
    if(button)button.disabled=busy||!preview||!receipt||!root.querySelector('[data-recovery-reviewed]')?.checked||!root.querySelector('[data-recovery-downloaded]')?.checked||root.querySelector('[data-recovery-confirm]')?.value!==preview.confirmation;
  }
  const isCurrent=(ticket,chosen)=>ticket===generation&&(!chosen||preview===chosen);
  function cancel(panel){
    if(busy)return;
    generation++;preview=null;receipt=null;panel.hidden=true;message('');enabled();
  }
  async function load(){
    if(busy)return;
    const ticket=++generation;preview=null;receipt=null;
    root.innerHTML='<h3>Herstelpunten bedrijfsplanning</h3><p role="status">Beschikbare herstelpunten laden…</p>';
    if(String(CWS.getCurrentUser?.()?.role||'').toLowerCase()!=='admin'){root.innerHTML='<h3>Herstelpunten bedrijfsplanning</h3><p>Een bedrijfsbeheerder kan de gedeelde planning vergelijken en herstellen.</p>';return;}
    if(CWS.storageStatus?.mode!=='api'){root.innerHTML='<h3>Herstelpunten bedrijfsplanning</h3><p>Gedeelde herstelpunten zijn beschikbaar in de aangemelde bedrijfsomgeving. Lokale herstelkopieën staan hieronder.</p>';return;}
    try{
      const data=await api('/api/recovery');
      if(!isCurrent(ticket))return;
      root.innerHTML=`<h3>Herstelpunten · ${esc(data.companyName)}</h3><p>Automatisch bij iedere opslagactie. De laatste ${data.retainedVersions} versies worden bewaard. Een download blijft afzonderlijk beschikbaar bij jou.</p><div class="io-actions"><button class="btn" data-recovery-refresh>Vernieuwen</button></div><div style="overflow:auto"><table class="io-recovery-table"><thead><tr><th>Moment</th><th>Aanleiding</th><th>Inhoud</th><th>Omvang</th><th>Actie</th></tr></thead><tbody>${data.items.map(item=>`<tr><td>${esc(new Date(String(item.createdAt).replace(' ','T')+(String(item.createdAt).includes('T')?'':'Z')).toLocaleString('nl-NL'))}<br>Versie ${item.version}</td><td>${esc(item.reason)}</td><td>Projecten, taken en instellingen</td><td>${Math.round(item.bytes/1024)} kB</td><td>${item.current?'Actuele versie':`<button class="btn" data-recovery-preview="${item.version}">Voorbeeld bekijken</button>`}</td></tr>`).join('')}</tbody></table></div><p data-recovery-message role="status"></p><section data-recovery-preview-panel hidden></section>`;
      root.querySelector('[data-recovery-refresh]').onclick=load;
      root.querySelectorAll('[data-recovery-preview]').forEach(button=>button.onclick=()=>select(Number(button.dataset.recoveryPreview)));
    }catch(error){if(!isCurrent(ticket))return;root.innerHTML='<h3>Herstelpunten bedrijfsplanning</h3><p role="alert">'+esc(error.message)+'</p><button class="btn" data-recovery-refresh>Opnieuw laden</button>';root.querySelector('button').onclick=load;}
  }
  async function select(version){
    if(busy)return;
    const ticket=++generation;preview=null;receipt=null;
    const panel=root.querySelector('[data-recovery-preview-panel]');if(!panel)return;
    panel.hidden=false;panel.innerHTML='<h3>Herstelpunt vergelijken</h3><p role="status">Actuele wijzigingen opslaan en het verschiloverzicht laden…</p><button class="btn" data-recovery-cancel>Annuleren</button>';
    panel.querySelector('[data-recovery-cancel]').onclick=()=>cancel(panel);
    message('');
    try{
      await saved();if(!isCurrent(ticket))return;
      const chosen=await api('/api/recovery?version='+version);if(!isCurrent(ticket))return;
      preview=chosen;
      const labels={projects:'Projecten',tasks:'Taken',departments:'Afdelingen',plannings:'Bijbehorende planningen',resources:'Resources',assignments:'Planningtoewijzingen'};
      panel.innerHTML=`<hr><h3>Herstel voorbereiden · ${esc(preview.companyName)}</h3><p>Gekozen versie ${preview.chosenVersion}. Wijzigingen na dit moment worden vervangen. Herstel is nog niet uitgevoerd.</p><table class="io-recovery-table"><thead><tr><th>Gegeven</th><th>Nu</th><th>Na herstel</th></tr></thead><tbody>${Object.entries(labels).map(([key,label])=>`<tr><td>${label}</td><td>${preview.current[key]}</td><td>${preview.after[key]}</td></tr>`).join('')}</tbody></table><p>${esc(preview.scope)}</p><details open><summary>${preview.totalChanges} gewijzigde velden${preview.changesTruncated?' (overzicht begrensd)':''}</summary><div style="overflow:auto;max-height:360px"><table class="io-recovery-table"><thead><tr><th>Veld</th><th>Oude waarde</th><th>Nieuwe waarde</th></tr></thead><tbody>${preview.changes.slice(0,40).map(c=>`<tr><td>${esc(c.path)}</td><td>${esc(c.oldMissing?'Niet aanwezig':value(c.oldValue))}</td><td>${esc(c.newMissing?'Verwijderd':value(c.newValue))}</td></tr>`).join('')}</tbody></table></div>${preview.changes.length>40?'<p>Download het verschiloverzicht voor alle beschikbare regels.</p>':''}</details><div class="io-actions"><button class="btn" data-recovery-export>Actuele bedrijfsexport downloaden</button><button class="btn" data-recovery-diff>Verschiloverzicht downloaden</button></div><p data-recovery-export-status role="status">Maak eerst een actuele export voordat je herstelt.</p><p><label><input type="checkbox" data-recovery-downloaded> Ik heb de actuele export gedownload.</label></p><p><label><input type="checkbox" data-recovery-reviewed> Ik heb het verschiloverzicht bekeken.</label></p><p><label>Typ ter bevestiging: <strong>${esc(preview.confirmation)}</strong><input class="input" data-recovery-confirm aria-label="Bevestiging bedrijfsherstel" autocomplete="off" style="display:block;width:min(100%,520px);margin-top:8px"></label></p><div class="io-actions"><button class="btn" data-recovery-cancel>Annuleren</button><button class="btn primary" data-recovery-restore disabled>Herstel uitvoeren</button></div>`;
      panel.querySelector('[data-recovery-diff]').onclick=()=>{if(!busy&&isCurrent(ticket,chosen))download('cws-herstelverschillen-v'+chosen.currentVersion+'-naar-'+chosen.chosenVersion+'.json',chosen);};
      panel.querySelector('[data-recovery-export]').onclick=async()=>{
        if(busy||!isCurrent(ticket,chosen))return;
        busy=true;receipt=null;panel.querySelector('[data-recovery-downloaded]').checked=false;enabled();
        let changed=false;
        try{
          await saved();if(!isCurrent(ticket,chosen))return;
          const data=await api('/api/recovery',{action:'export'});if(!isCurrent(ticket,chosen))return;
          if(data.version!==chosen.currentVersion){changed=true;return;}
          download(data.filename,data.export);receipt=data.exportId;panel.querySelector('[data-recovery-export-status]').textContent='Export van actuele versie '+data.version+' aangeboden als download.';
        }catch(error){if(isCurrent(ticket,chosen))message(error.message,true);}
        finally{
          busy=false;enabled();
          if(changed&&isCurrent(ticket,chosen)){
            const nextTicket=generation+1;await select(chosen.chosenVersion);
            if(isCurrent(nextTicket))message('De planning is gewijzigd. Bekijk het bijgewerkte verschiloverzicht en download opnieuw.',true);
          }
        }
      };
      panel.querySelector('[data-recovery-cancel]').onclick=()=>cancel(panel);
      panel.querySelectorAll('input').forEach(input=>input.addEventListener('input',enabled));
      panel.querySelector('[data-recovery-restore]').onclick=async()=>{
        if(busy||!isCurrent(ticket,chosen)||!receipt||!panel.querySelector('[data-recovery-reviewed]').checked||!panel.querySelector('[data-recovery-downloaded]').checked||panel.querySelector('[data-recovery-confirm]').value!==chosen.confirmation)return;
        const body={action:'restore',version:chosen.chosenVersion,baseVersion:chosen.currentVersion,exportId:receipt,confirm:panel.querySelector('[data-recovery-confirm]').value,reviewed:true};
        busy=true;enabled();
        try{await saved();if(!isCurrent(ticket,chosen))return;const data=await api('/api/recovery',body);if(!isCurrent(ticket,chosen))return;receipt=null;message('Herstel opgeslagen als nieuwe versie '+data.version+'. De planning wordt opnieuw geopend.');owner.location.reload();}
        catch(error){if(isCurrent(ticket,chosen)){receipt=null;message(error.message,true);}busy=false;enabled();}
      };
      enabled();
      panel.scrollIntoView({block:'nearest'});
    }catch(error){if(isCurrent(ticket))message(error.message,true);}
  }
  document.querySelector('[data-io-tab="recovery"]')?.addEventListener('click',load);
  load();
})();
