/* Guided trial is presentation only. Existing authentication and entitlement checks remain authoritative. */
(() => {
  'use strict';
  const W=window;
  const sectors=Object.freeze({"staalbouwer":{"nl":"Staalbouw","de":"Stahlbau","en":"Steel fabrication"},"aannemer":{"nl":"Aannemers en nieuwbouw","de":"Bauunternehmen und Neubau","en":"Contractors and new construction"},"installateur":{"nl":"Installatiebedrijven","de":"Installationsbetriebe","en":"Installation contractors"},"projectontwikkelaar":{"nl":"Projectontwikkeling","de":"Projektentwicklung","en":"Property development"},"machinebouwer":{"nl":"Machinebouw","de":"Maschinenbau","en":"Machine building"},"interieurbouwer":{"nl":"Interieurbouw","de":"Innenausbau","en":"Interior fit-out"},"prefab":{"nl":"Prefab","de":"Vorfertigung","en":"Prefabrication"},"dak-gevel":{"nl":"Dak- en gevelbouw","de":"Dach- und Fassadenbau","en":"Roof and facade construction"},"infra":{"nl":"Infra en GWW","de":"Tiefbau und Infrastruktur","en":"Civil engineering"},"engineering":{"nl":"Engineering","de":"Engineering","en":"Engineering"},"onderhoud":{"nl":"Onderhoud","de":"Instandhaltung","en":"Maintenance"},"productie-montage":{"nl":"Productie en montage","de":"Fertigung und Montage","en":"Production and installation"},"renovatie":{"nl":"Renovatie en verbouw","de":"Sanierung und Umbau","en":"Renovation and remodelling"},"timmer-houtbouw":{"nl":"Timmerwerk en houtbouw","de":"Zimmerei und Holzbau","en":"Carpentry and timber construction"},"betonbouw":{"nl":"Betonbouw","de":"Betonbau","en":"Concrete construction"},"metselwerk":{"nl":"Metselwerk","de":"Mauerwerk","en":"Masonry"},"afbouw":{"nl":"Afbouw, stuc- en tegelwerk","de":"Ausbau, Trockenbau und Fliesen","en":"Fit-out, plastering and tiling"},"schilderwerk":{"nl":"Schilder- en afwerkingswerk","de":"Maler- und Beschichtungsarbeiten","en":"Painting and finishing"},"grondwerk":{"nl":"Grondwerk","de":"Erdarbeiten","en":"Groundworks"},"sloopwerk":{"nl":"Selectieve sloop","de":"Selektiver Rückbau","en":"Selective demolition"},"restauratie":{"nl":"Restauratie","de":"Restaurierung","en":"Restoration"},"isolatie":{"nl":"Isolatie en verduurzaming","de":"Dämmung und energetische Sanierung","en":"Insulation and retrofit"},"kozijnen":{"nl":"Kozijnen en beglazing","de":"Fenster und Verglasung","en":"Windows and glazing"},"bestrating-terrein":{"nl":"Bestrating en terreininrichting","de":"Pflaster- und Außenanlagen","en":"Paving and external works"}});
  const word=(nl,en,de)=>({en,de})[W.CWSLocale?.get?.()]||nl;
  const validSector=value=>typeof value==='string'&&Object.hasOwn(sectors,value)?value:null;
  const sectorLabel=value=>sectors[validSector(value)]?.[W.CWSLocale?.get?.()||'nl']||'';
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function progressMarkup(step=0,sector=null){
    const labels=[word('Account','Account','Konto'),word('Bedrijf instellen','Set up company','Unternehmen einrichten'),word('Eerste planning','First schedule','Erster Plan')];
    const title=word('Je proefstart','Your trial start','Ihr Teststart');
    return '<div class="trial-journey" data-trial-journey="'+step+'"><strong>'+title+'</strong><ol aria-label="'+escape(title)+'">'+labels.map((label,i)=>'<li class="'+(i<step?'complete':i===step?'current':'')+'"'+(i===step?' aria-current="step"':'')+'><span aria-hidden="true">'+(i<step?'✓':i+1)+'</span>'+label+'</li>').join('')+'</ol>'+(sectorLabel(sector)?'<p class="trial-sector">'+word('Branche: ','Industry: ','Branche: ')+escape(sectorLabel(sector))+'</p>':'')+'</div>';
  }
  let hooked=false,frameAction=null;
  const completionKey=context=>'cws.trial-start.complete.v1:'+encodeURIComponent(context.email.toLowerCase())+':'+encodeURIComponent(context.companyId);
  function openProject(){
    const frame=document.getElementById('appFrame');
    if(W.Router?.getActiveApp?.()==='projecten'&&frame?.contentWindow?.CWS_Projecten_OpenNew){frame.contentWindow.CWS_Projecten_OpenNew();return;}
    const companyId=W.CWSCompany?.get?.()?.companyId;
    frameAction=()=>{try{
      const current=W.CWSCompany?.get?.();
      if(!companyId||current?.companyId!==companyId||current.supportSession||current.company?.role!=='admin'||document.body.dataset.companyBlocked==='true'||W.Router?.getActiveApp?.()!=='projecten'){frameAction=null;return;}
      if(frame?.dataset.loadedApp==='projecten'&&frame.contentWindow?.CWS_Projecten_OpenNew){frameAction=null;frame.contentWindow.CWS_Projecten_OpenNew();}
    }catch{frameAction=null;}};
    W.Router?.loadApp?.('projecten');
    if(W.Router?.getActiveApp?.()!=='projecten')frameAction=null;
  }
  function render(){
    const context=W.CWSCompany?.get?.(),company=context?.company;
    let host=document.getElementById('trialStartGuide');
    if(document.body?.dataset.cwsReady!=='true'||!W.CWS?.isStateReady?.()||!company?.trialStart||company.trialStart.version!==1||company?.role!=='admin'||context.supportSession||company.trial?.status!=='active'||company.accessUntil||document.body.dataset.companyBlocked==='true'){host?.remove();return;}
    let complete=false;try{complete=localStorage.getItem(completionKey(context))==='1';}catch{}
    if(complete){host?.remove();return;}
    const state=W.CWS.getState(),own=Object.values(state.projects?.byId||{}).filter(p=>!p.isDemo),sector=validSector(company.trialStart.sector);
    const visibleBuild=!!(W.CWSSmartImport?.open&&company.accessScope!=='projects'&&!company.supportReadOnly&&!state.meta?.fictitious&&
      W.CWS.getCurrentUser?.()?.accessScope!=='projects'&&!W.CWS.getCurrentUser?.()?.supportReadOnly);
    const signature=JSON.stringify([context.companyId,sector,own.length,W.CWSLocale?.get?.(),visibleBuild]);
    if(host?.dataset.signature===signature)return;
    if(!host){host=document.createElement('section');host.id='trialStartGuide';host.className='trial-start-guide';document.querySelector('.r02-modulebar')?.after(host);}
    host.dataset.signature=signature;
    host.innerHTML='<details open><summary>'+word('Volgende stap: je eerste planning','Next step: your first schedule','Nächster Schritt: Ihr erster Plan')+'</summary>'+progressMarkup(2,sector)+'<p>'+(!own.length?word('Open het herkenbare voorbeeld of maak je eerste eigen project. Voeg daarna taken toe in Gantt.','Open the labelled example or create your first project, then add tasks in Gantt.','Öffnen Sie das gekennzeichnete Beispiel oder erstellen Sie Ihr erstes Projekt. Ergänzen Sie danach Vorgänge im Gantt.'):word('Je eigen project staat klaar. Open Gantt om taken, datums en uren te plannen.','Your project is ready. Open Gantt to plan tasks, dates and hours.','Ihr Projekt ist bereit. Öffnen Sie Gantt, um Vorgänge, Termine und Stunden zu planen.'))+'</p><div class="trial-start-actions"><button type="button" class="btn primary" data-trial-first-project>'+word('Eigen project maken','Create a project','Eigenes Projekt erstellen')+'</button><button type="button" class="btn" data-trial-open-gantt>'+word('Open Gantt','Open Gantt','Gantt öffnen')+'</button><button type="button" class="btn" data-trial-finish>'+word('Proefstart afronden','Finish trial setup','Teststart abschließen')+'</button></div></details>';
    host.querySelector('[data-trial-first-project]').onclick=openProject;
    if(visibleBuild){
      const build=document.createElement('button');
      build.type='button';build.className='btn';build.dataset.trialConstruction='';
      build.textContent=word('Kies een bouwtemplate','Choose a construction template','Bauvorlage wählen');
      build.onclick=()=>{
        const active=W.CWSCompany?.get?.();
        if(active?.companyId!==context.companyId||active?.email!==context.email||active?.supportSession||active?.company?.role!=='admin'||
           active?.company?.accessScope==='projects'||active?.company?.supportReadOnly||active?.company?.trial?.status!=='active'||document.body.dataset.companyBlocked==='true')return;
        W.CWSSmartImport?.open?.();
      };
      host.querySelector('[data-trial-first-project]').after(build);
    }
    host.querySelector('[data-trial-open-gantt]').onclick=()=>W.Router?.loadApp?.('gantt');
    host.querySelector('[data-trial-finish]').onclick=()=>{try{localStorage.setItem(completionKey(context),'1');}catch{}host.remove();};
  }
  function check(){
    if(!hooked&&W.CWS?.subscribe&&document.getElementById('appFrame')){
      hooked=true;W.CWS.subscribe(render);document.getElementById('appFrame').addEventListener('load',()=>{requestAnimationFrame(()=>{frameAction?.();render();});});document.addEventListener('cws:appchange',render);
    }
    render();
  }
  W.CWSTrialStart=Object.freeze({sectors,validSector,sectorLabel,progressMarkup,render});
  const observer=new MutationObserver(check);observer.observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['data-cws-ready','data-company-blocked']});
  W.addEventListener('cws:bootphase',check);W.addEventListener('cws:languagechange',render);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',check,{once:true});else check();
})();
