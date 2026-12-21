/* Review an explicit project split, then let the server commit it atomically. */
(() => {
  'use strict';
  const M=window.CWSProjectSplitModel,L=window.CWSLocale||{t:s=>s,locale:()=> 'nl-NL'},t=s=>L.t(s),C=()=>window.CWS;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone=v=>JSON.parse(JSON.stringify(v)),number=v=>Number(v).toLocaleString(L.locale(),{maximumFractionDigits:6});
  const canSplit=()=>{const user=C()?.getCurrentUser?.()||{},owner=window.CWSCompany?.get?.();return !!(C()?.hasPermission?.('edit_projects')&&C()?.hasPermission?.('edit_planning')&&['admin','planner'].includes(user.role)&&user.accessScope!=='projects'&&!owner?.supportSession&&window.CWSCompany?.moduleAllowed?.('projecten')!==false&&window.CWSCompany?.moduleAllowed?.('gantt')!==false);};
  function refresh(projectId){const url=new URL(location.href);url.searchParams.set('app','projecten');url.searchParams.set('splitResult',projectId);try{sessionStorage.setItem('cws.load-server-once.r02','1');}catch{}location.assign(url.href);}
  async function open(projectId){
    if(!canSplit())return;
    if(C().hasPendingChanges?.()&&(!await C().persistNow('before-project-split')||C().hasPendingChanges?.())){window.UI?.toast?.(t('Sla de bestaande wijzigingen eerst centraal op.'));return;}
    let source=clone(C().getState()),baseVersion=C().getRemoteVersion(),info;
    try{info=M.describe(source,projectId);}catch(error){window.UI?.toast?.(t(error.message));return;}
    const identity={companyId:window.CWSCompany.get().companyId,email:window.CWSCompany.get().email},operationId=crypto.randomUUID(),origin=source.projects.byId[projectId];
    let suffix=2,newNumber;do{newNumber=(origin.nr||origin.number||origin.code||'Project')+'-'+suffix++;}while(Object.values(source.projects.byId).some(p=>String(p.nr).toLowerCase()===newNumber.toLowerCase()));
    const d=document.createElement('dialog');d.className='cws-project-split';d.setAttribute('aria-label',t('Project splitsen'));
    d.innerHTML='<header class="dialog-header"><h2>'+esc(t('Project splitsen'))+'</h2><button type="button" data-close aria-label="'+esc(t('Sluiten'))+'">×</button></header><form><p><strong>'+esc([origin.nr,origin.name].filter(Boolean).join(' · '))+'</strong></p><div class="ps-grid"><label>'+esc(t('Nieuwe projectnaam'))+'<input name="newName" required maxlength="240" value="'+esc((origin.name||origin.nr)+' · '+t('nieuw deel'))+'"></label><label>'+esc(t('Nieuw projectnummer'))+'<input name="newNumber" required maxlength="80" value="'+esc(newNumber)+'"></label><label class="ps-wide">'+esc(t('Deelomschrijving, optioneel'))+'<textarea name="description" maxlength="10000"></textarea></label></div><p>'+esc(t('Het nieuwe deel krijgt status In te plannen. Bestaande datumboekingen en historie blijven bij het bronproject. Nieuwe taken starten zonder datum, inzet of oude afhankelijkheden.'))+'</p><p>'+esc(t('Opdrachtgever en locatie worden overgenomen voor zover aanwezig.'))+' '+esc([origin.client||origin.customer||origin.opdrachtgever,origin.location||origin.site||origin.plaats].filter(Boolean).join(' · '))+'</p><div data-sources></div><div class="ps-percentage"><label>'+esc(t('Percentage van open werk'))+'<input name="percentage" type="number" min="0" max="100" step="0.01" value="40"></label><button type="button" data-percentage>'+esc(t('Toepassen'))+'</button></div><output data-summary aria-live="polite"></output><p data-error role="alert"></p><p data-status role="status"></p></form><footer><button type="button" data-close>'+esc(t('Annuleren'))+'</button><button type="button" data-recompare hidden>'+esc(t('Opnieuw vergelijken'))+'</button><button type="button" data-save class="primary">'+esc(t('Splitsen en opslaan'))+'</button></footer>';
    if(!document.querySelector('[data-project-split-style]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/css/project-split.css?v=20261217-split-r01';link.dataset.projectSplitStyle='';document.head.append(link);}
    document.body.append(d);d.showModal();const form=d.querySelector('form'),error=d.querySelector('[data-error]'),status=d.querySelector('[data-status]'),save=d.querySelector('[data-save]');let busy=false;
    const close=()=>{if(busy)return;d.close();d.remove();};d.querySelectorAll('[data-close]').forEach(button=>button.onclick=close);d.addEventListener('cancel',e=>{e.preventDefault();close();});form.onsubmit=e=>e.preventDefault();
    const inputs=()=>[...form.querySelectorAll('[data-transfer]')];
    function update(){const total=inputs().reduce((n,input)=>n+Math.round((Number(input.value)||0)*1e6),0)/1e6,remaining=Math.round((info.totalHours-total)*1e6)/1e6;d.querySelector('[data-summary]').textContent=number(info.totalHours)+' '+t('uur')+' = '+number(remaining)+' '+t('origineel')+' + '+number(total)+' '+t('nieuw deel');save.disabled=busy||!total||remaining<0||inputs().some(input=>!input.checkValidity());}
    function sources(previous={}){
      d.querySelector('[data-sources]').innerHTML='<p>'+info.bookings+' '+esc(t('bestaande boekingen'))+' · '+info.revisions+' '+esc(t('revisies blijven behouden'))+'</p><div class="ps-scroll"><table><thead><tr>'+['Werk / urenbron','Afdeling','Bronuren','Beschikbaar','Nieuw deel'].map(label=>'<th>'+esc(t(label))+'</th>').join('')+'</tr></thead><tbody>'+info.sources.map(item=>'<tr><td>'+esc(item.title)+'<small>'+esc(t(item.reason))+'</small></td><td>'+esc(C().departments?.label?.(item.departmentId,source)||t('Zonder afdeling'))+'</td><td>'+esc(item.hours===null?t('Onbekend'):number(item.hours))+'</td><td>'+esc(item.protected||item.hours===null?'0':number(item.hours))+'</td><td><input type="number" min="0" step="0.000001" max="'+(item.protected?0:item.hours||0)+'" value="'+esc(previous[item.key]||'')+'" '+(item.protected||item.hours===null?'disabled':'')+' data-transfer="'+esc(item.key)+'" aria-label="'+esc(t('Uren naar nieuw deel')+' · '+item.title)+'"></td></tr>').join('')+'</tbody></table></div>';
      inputs().forEach(input=>input.oninput=update);update();
    }
    d.querySelector('[data-percentage]').onclick=()=>{if(!form.elements.percentage.checkValidity())return;const percentage=Number(form.elements.percentage.value)/100;for(const input of inputs())if(!input.disabled){const item=info.sources.find(s=>s.key===input.dataset.transfer);input.value=Math.round(item.hours*percentage*1e6)/1e6;}update();};
    d.querySelector('[data-recompare]').onclick=async()=>{if(busy)return;busy=true;save.disabled=true;error.textContent='';try{const response=await window.CWSCompany.fetch('/api/state?payload=raw-state',{cache:'no-store'});if(!response.ok)throw Error(t('De bron kon niet worden vernieuwd.'));const previous=Object.fromEntries(inputs().map(input=>[input.dataset.transfer,input.value]));source=await response.json();baseVersion=Number(response.headers.get('X-CWS-Version'));info=M.describe(source,projectId);sources(previous);status.textContent=t('Bron vernieuwd. Je invoer is behouden. Controleer de nieuwe verdeling voordat je opslaat.');d.querySelector('[data-recompare]').hidden=true;}catch(cause){error.textContent=t(cause.message);}finally{busy=false;update();}};
    save.onclick=async()=>{
      if(busy||!form.reportValidity()||!canSplit())return;
      const current=window.CWSCompany.get();if(current.companyId!==identity.companyId||current.email!==identity.email){error.textContent=t('De bedrijfskeuze is gewijzigd. Open het project opnieuw.');return;}
      const body={action:'split',baseVersion,operationId,sourceProjectId:projectId,newName:form.elements.newName.value,newNumber:form.elements.newNumber.value,description:form.elements.description.value,transfers:inputs().filter(input=>!input.disabled&&Number(input.value)>0).map(input=>({key:input.dataset.transfer,hours:Number(input.value)}))};
      try{M.split(source,body);}catch(cause){error.textContent=t(cause.message);return;}
      busy=true;form.inert=true;save.disabled=true;error.textContent='';status.textContent=t('Project wordt gesplitst…');
      try{const response=await window.CWSCompany.fetch('/api/project-split',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),result=await response.json();if(!response.ok){if(result.code==='STATE_VERSION_CONFLICT')d.querySelector('[data-recompare]').hidden=false;throw Error(result.error||t('Splitsen is niet gelukt.'));}status.textContent=t('Gesplitst en centraal opgeslagen.');refresh(result.projectId);}
      catch(cause){error.textContent=t(cause.message);status.textContent='';}finally{busy=false;form.inert=false;update();}
    };
    sources();
  }
  async function undo(projectId){if(!canSplit())return false;const child=C().getState().projects?.byId?.[projectId];if(!child?.splitReceipt||!await window.CWSDelete.ask({kind:'project',name:child.name,message:t('De oorspronkelijke urenverdeling herstellen en dit ongewijzigde projectdeel verwijderen?')}))return false;if(C().hasPendingChanges?.()&&(!await C().persistNow('before-split-undo')||C().hasPendingChanges?.()))throw Error(t('Sla de bestaande wijzigingen eerst centraal op.'));const response=await window.CWSCompany.fetch('/api/project-split',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'undo',projectId,baseVersion:C().getRemoteVersion()})}),result=await response.json();if(!response.ok)throw Error(result.error);const source=C().getState().projects.byId[projectId]?.splitOrigin?.sourceProjectId;refresh(source||'');return true;}
  window.CWSProjectSplit=Object.freeze({open,undo,canSplit});
  const result=new URL(location.href).searchParams.get('splitResult');
  if(result){
    const showResult=()=>{
      const url=new URL(location.href),projects=C().getState().projects?.byId||{};
      const project=Object.hasOwn(projects,result)?projects[result]:null;
      if(url.searchParams.get('app')==='projecten'&&!url.searchParams.has('sharedCompany')&&
          project&&!project.deleted&&!project.deletedAt&&canSplit()){
        C().setUi(ui=>{
          ui.activeProjectId=ui.lastProjectId=ui.selectedProjectId=result;
          ui.globalSearchTarget={module:'projecten',projectId:result,source:'project-split',openedAt:new Date().toISOString()};
        });
        window.CWS_ProjectAccess?.refresh?.();
        window.UI?.toast?.(t('Projectgegevens centraal opgeslagen.'));
      }
      url.searchParams.delete('splitResult');
      history.replaceState(null,'',url.href);
    };
    if(C()?.isStateReady?.())showResult();
    else{
      const ready=event=>{if(event.detail?.phase==='app-ready'){window.removeEventListener('cws:bootphase',ready);showResult();}};
      window.addEventListener('cws:bootphase',ready);
    }
  }
})();
