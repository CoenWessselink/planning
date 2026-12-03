/* Loaded only by the separately built demo host. Never a production login bypass. */
(() => {
  const config=window.CWS_DEMO_CONFIG;
  if(config?.build!=="cws-public-demo-v1")return;
  if(window.parent!==window){
    try {const owner=window.parent.CWSDemo;if(owner){window.CWSDemo=owner;owner.guardWindow(window);document.addEventListener("DOMContentLoaded",()=>owner.mountFrame(window));}}
    catch {/* A foreign frame cannot adopt the demo context. */}
    return;
  }
  const nativeFetch=window.fetch.bind(window),fixtureSource=window.CWSDemoFixtures;
  const L=window.CWSLocale,D=window.CWSDemoLocale,_t=(source,values)=>L.t(source,values);
  const website=new URL(config.websiteUrl||"https://www.cws-planning.com/");
  const signup=new URL(config.signupUrl||"/aanmelden/",website);
  const requestUrl=new URL("/demo/aanvragen/",website);
  const allowedApi=new Map([["/api/demo/session","GET"],["/api/demo/sector","POST"]]);
  let session=null,expired=false,expiryTimer=null,mounted=false,tourIndex=-1;
  const sectors=fixtureSource?.sectors||{};
  const query=new URLSearchParams(location.search);
  const requestedSector=Object.hasOwn(sectors,query.get("sector"))?query.get("sector"):null;
  const demoUrl=(pathname,values={})=>{const url=new URL(pathname,location.origin);for(const [key,value] of Object.entries(values))if(value)url.searchParams.set(key,value);return D.url(url.pathname+url.search);};
  if(requestedSector)requestUrl.searchParams.set("sector",requestedSector);
  const sector=()=>session?.selectedSector;
  const prefix=()=>`cws.public-demo.v1:${encodeURIComponent(session?.id||"")}:${sector()||""}:`;
  const active=()=>Boolean(session&&!expired&&Object.hasOwn(sectors,sector())&&Date.parse(session.expiresAt)>Date.now());
  function allowedRequest(target,input,options={}){
    const url=new URL(typeof input==="string"||input instanceof URL?String(input):input.url,target.location.href);
    const method=String(options.method||input?.method||"GET").toUpperCase();
    if(url.origin!==location.origin)return !/^https?:$/.test(url.protocol);
    if(url.pathname.startsWith("/api/"))return !expired&&allowedApi.get(url.pathname)===method;
    return ["GET","HEAD"].includes(method);
  }
  function guardWindow(target){
    if(target.__cwsPublicDemoGuard)return;
    // View preferences contain project/filter selections too. Keep those beside
    // the visitor's sector, including module frames and after a browser reload.
    const storagePrototype=target.Storage?.prototype;
    if(storagePrototype){
      const scopedKey=key=>session?.id&&sector()&&/^cws\.(?:gantt\.|capacity\.|resources\.|globalSearchTarget|projects\.)/.test(String(key))?prefix()+"view:"+key:key;
      for(const method of ["getItem","removeItem","setItem"]){const original=storagePrototype[method];storagePrototype[method]=function(key,...args){return original.call(this,scopedKey(key),...args);};}
    }
    const original=target.fetch.bind(target);
    target.fetch=(input,options={})=>allowedRequest(target,input,options)?original(input,options):Promise.resolve(new target.Response(JSON.stringify({ok:false,code:"DEMO_FEATURE_UNAVAILABLE",error:_t("Dit is een demo met voorbeeldgegevens. Gedeelde bedrijfsgegevens, uitnodigingen, uploads en betalingen zijn hier niet beschikbaar.")}),{status:403,headers:{"Content-Type":"application/json"}}));
    const open=target.XMLHttpRequest?.prototype.open;
    if(open)target.XMLHttpRequest.prototype.open=function(method,url,...rest){if(!allowedRequest(target,String(url),{method}))throw new target.DOMException(_t("Deze verbinding is in de demo uitgeschakeld."),"SecurityError");return open.call(this,method,url,...rest);};
    const beacon=target.navigator.sendBeacon?.bind(target.navigator);
    if(beacon)target.navigator.sendBeacon=(url,data)=>allowedRequest(target,String(url),{method:"POST"})?beacon(url,data):false;
    target.__cwsPublicDemoGuard=true;
    target.document.addEventListener("click",event=>{
      const link=event.target.closest?.("a[href]");if(!link||link.hasAttribute("data-demo-exit"))return;
      const url=new URL(link.href,target.location.href);
      if(url.origin===location.origin&&/^\/(?:beheer|betalen|aanmelden|uitnodiging)(?:\/|$)/.test(url.pathname)){event.preventDefault();event.stopPropagation();unavailable();}
    },true);
  }
  function unavailable(){
    const message=_t("In een eigen bedrijfsomgeving beheer je gebruikers, documenten, abonnementen en facturen. De demo bewaart alleen de voorbeeldplanning in deze browser en verstuurt geen uitnodigingen of betalingen.");
    if(window.UI?.openModal){const body=document.createElement("p");body.textContent=message;window.UI.openModal({title:_t("Bedrijfsbeheer in je eigen omgeving"),contentEl:body,actions:[{label:_t("Verder met de demo"),onClick:({close})=>close()},{label:_t("Eigen bedrijf starten"),onClick:()=>location.assign(D.url(signup.href))}]});}
    else window.alert(message);
  }
  function expire(message="Je demotoegang is verlopen. Vraag een nieuwe demo aan om verder te gaan."){
    if(expired)return;expired=true;
    if(expiryTimer)clearTimeout(expiryTimer);
    const show=()=>{
      const overlay=document.createElement("div");overlay.className="demo-expired";overlay.setAttribute("role","alertdialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby","demoExpiredTitle");
      const panel=document.createElement("section"),title=document.createElement("h1"),text=document.createElement("p"),link=document.createElement("a");title.id="demoExpiredTitle";title.textContent=_t("Demo opnieuw openen");text.textContent=D.error({message},"Je demotoegang is verlopen. Vraag een nieuwe demo aan om verder te gaan.");link.className="demo-primary";link.href=D.url(requestUrl.href);link.textContent=_t("Nieuwe demotoegang aanvragen");link.setAttribute("data-demo-exit","");panel.append(title,text,link);overlay.append(panel);
      for(const child of document.body.children)child.inert=true;document.body.append(overlay);link.focus();
    };
    if(document.body)show();else document.addEventListener("DOMContentLoaded",show,{once:true});
  }
  function acceptSession(payload){
    const candidate=payload?.session;
    if(!payload?.ok||!candidate||typeof candidate.id!=="string"||!candidate.id||!Number.isFinite(Date.parse(candidate.expiresAt))||Date.parse(candidate.expiresAt)<=Date.now())throw new Error(_t("Je demotoegang is verlopen. Vraag een nieuwe demo aan."));
    if(candidate.selectedSector&&!Object.hasOwn(sectors,candidate.selectedSector))throw new Error(_t("De gekozen demo is niet beschikbaar."));
    session=Object.freeze({...candidate});
    if(candidate.selectedSector)requestUrl.searchParams.set("sector",candidate.selectedSector);
    if(expiryTimer)clearTimeout(expiryTimer);
    expiryTimer=setTimeout(()=>expire(),Math.min(2147483647,Math.max(1,Date.parse(session.expiresAt)-Date.now())));
    return session;
  }
  guardWindow(window);
  const ready=nativeFetch("/api/demo/session",{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}}).then(async response=>{
    const payload=await response.json();if(!response.ok)throw Object.assign(new Error(payload.error||"Je demotoegang is verlopen."),{code:payload.code});return acceptSession(payload);
  }).catch(error=>{expire(D.error(error,"Je demotoegang is verlopen. Vraag een nieuwe demo aan om verder te gaan."));return null;});
  async function companyContext(){
    await ready;if(!session||expired)throw new Error(_t("Geen geldige demotoegang."));
    if(!sector()){location.replace(demoUrl("/keuze/",{sector:requestedSector}));throw new Error(_t("Kies eerst een demo."));}
    const choice=sectors[sector()];
    const company={id:`demo-${session.id}-${sector()}`,name:choice.company,status:"active",role:"admin",moduleIds:["projecten","gantt","capaciteit","instellingen"],settings:{displayName:choice.company},demo:true};
    return Object.freeze({companyId:company.id,email:"demo@example.invalid",company,isPlatformAdmin:false,supportSession:null,demoSession:session.id,demoSector:sector()});
  }
  function mountCompany(){
    const label=document.querySelector(".cws-brand-text");if(label)label.textContent=sectors[sector()]?.company||"Demo";
  }
  function refresh(){
    if(!mounted)return;
    const status=window.CWS?.storageStatus,pill=document.getElementById("storagePill"),warning=document.getElementById("storageWarning");
    if(pill){pill.textContent=_t(status?.unsynced?"Demo niet bewaard":"Demo bewaard");pill.dataset.state=status?.unsynced?"attention":"saved";pill.title=_t("Alleen in deze browser, bij dit voorbeeld");}
    if(warning){warning.hidden=!status?.unsynced;warning.textContent=status?.unsynced?_t("Je browser kon deze wijziging niet bewaren. Houd dit venster open en download zo nodig een export."):"";}
  }
  async function choose(){
    if(window.CWS&&!(await window.CWS.persistNow("demo-sector-change"))){window.UI?.toast?.(_t("Bewaren lukte niet. Houd dit venster open."));return;}
    location.assign(demoUrl("/keuze/",{sector:sector()}));
  }
  async function reset(){
    if(!active()||!confirm(_t("Alleen de demo {sector} opnieuw beginnen? Je wijzigingen in dit voorbeeld worden vervangen. De andere demo’s blijven bewaard.",{sector:_t(sectors[sector()].name)})))return;
    window.CWS.resetPublicDemo();closeTour();window.Router?.loadApp?.("gantt");refresh();
  }
  const sectorTour={
    staalbouwer:[
      {app:"gantt",title:"1. Verplaats een taak in productie",text:"Gebruik voorbeeldproject Bedrijfshal Noord, fase Productie. Sleep de taakbalk Staalconstructie produceren één werkdag naar rechts. Daarna volgen de montagetaken.",mobileText:"Gebruik voorbeeldproject Bedrijfshal Noord, fase Productie. Tik op Staalconstructie produceren in de takenlijst om de startdatum en duur te bekijken."},
      {app:"capaciteit",title:"2. Bekijk wat er verandert in de bezetting",text:"Kies Dag bij de tijdschaal. De productie- en montage-uren worden dan per werkdag getoond, naast de beschikbare capaciteit."},
      {app:"resources",title:"3. Bekijk de montagebezetting",text:"Kies Montage bij het afdelingsfilter. Je ziet de fictieve montagemedewerkers en hun werkbare uren per week. Taken toewijzen gebeurt bij Afdelingsplanning."},
      {app:"rapporten",title:"4. Controleer de geplande taakuren",text:"Kies Geplande taakuren (Gantt). Je ziet per staalbouwproject dezelfde taakuren als bij Capaciteit. Het rapport opent voor alle weken; je kunt het bereik daarna aanpassen."}
    ],
    aannemer:[
      {app:"gantt",title:"1. Verplaats een taak in de ruwbouw",text:"Gebruik voorbeeldproject Nieuwbouw 12 woningen, fase Uitvoering. Sleep de taakbalk Ruwbouw uitvoeren één werkdag naar rechts. De volgende fase is Onderaannemers.",mobileText:"Gebruik voorbeeldproject Nieuwbouw 12 woningen, fase Uitvoering. Tik op Ruwbouw uitvoeren in de takenlijst om de startdatum en duur te bekijken."},
      {app:"capaciteit",title:"2. Bekijk wat er verandert in de uitvoering",text:"Kies Maand bij de tijdschaal. Zo zie je de uren van Uitvoering en Onderaannemers verdeeld over de bouwperiode."},
      {app:"resources",title:"3. Bekijk de uitvoeringsploeg",text:"Kies Uitvoering bij het afdelingsfilter. Je ziet de fictieve uitvoeringsploeg en hun werkbare uren per week. Taken toewijzen gebeurt bij Afdelingsplanning."},
      {app:"rapporten",title:"4. Controleer de bouwprojecten",text:"Kies het rapport Projecten per status. Het overzicht groepeert de bouwprojecten naar In te plannen, Ingepland en Gereed."}
    ],
    projectontwikkelaar:[
      {app:"gantt",title:"1. Verplaats een taak in vergunningen",text:"Gebruik voorbeeldproject Woonkwartier Parkzicht, fase Vergunningen. Sleep de taakbalk Vergunningstraject begeleiden één werkdag naar rechts. De planning loopt over meerdere maanden; Overdracht is de eindmijlpaal.",mobileText:"Gebruik voorbeeldproject Woonkwartier Parkzicht, fase Vergunningen. Tik op Vergunningstraject begeleiden voor de startdatum en duur. De planning loopt over meerdere maanden; Overdracht is de eindmijlpaal."},
      {app:"capaciteit",title:"2. Bekijk wat er verandert per maand",text:"Kies Maand bij de tijdschaal. De langere vergunning- en realisatietrajecten zijn zo per maand te vergelijken met de beschikbare capaciteit."},
      {app:"resources",title:"3. Bekijk de realisatiecapaciteit",text:"Kies Realisatie bij het afdelingsfilter. Je ziet de fictieve medewerkers voor realisatie en hun werkbare uren per week. Taken toewijzen gebeurt bij Afdelingsplanning."},
      {app:"rapporten",title:"4. Overzie het hele ontwikkeltraject",text:"Kies Geplande taakuren (Gantt). Het rapport telt het hele traject mee, ook de vergunningen- en realisatie-uren buiten de huidige week. Bij Bereik kun je terug naar één week."}
    ]
  };
  function branchedTour(choice){
    const index=choice.tourFocus??2,department=choice.departments[index];
    // These are authored fixture values, not interface copy. Keep names identical
    // to the sample planning data in every presentation language.
    const values={department,task:choice.tasks[index],project:choice.projects[1],milestone:choice.milestone,sector:L.get()==="de"?_t(choice.name):_t(choice.name).toLocaleLowerCase(L.locale()),projects:choice.projects.join(", ")};
    return [
      {app:"gantt",title:"1. Verplaats een taak: {department}",text:"Begin bij {project}. Sleep de taakbalk {task} één werkdag naar rechts en bekijk de opvolgende taken tot {milestone}.",mobileText:"Begin bij {project}. Tik op {task} in de takenlijst om de startdatum en duur te bekijken. De eindmijlpaal is {milestone}.",values},
      {app:"capaciteit",title:"2. Bekijk de uren voor {department}",text:choice.capacityHint||"Kies Week bij de tijdschaal en {department} bij het afdelingsfilter. Vergelijk de geplande taakuren met de projecturen en de inzet van medewerkers.",values},
      {app:"resources",title:"3. Bekijk de mensen voor {department}",text:"Kies {department} bij het afdelingsfilter. De fictieve medewerkers en hun werkbare uren staan hier bij elkaar. In Afdelingsplanning kun je werk aan hen toewijzen.",values},
      {app:"rapporten",title:"4. Bespreek de planning voor {sector}",text:"Kies Geplande taakuren (Gantt). Vergelijk {projects} in hetzelfde overzicht. Controleer het bereik voordat je het rapport afdrukt of deelt.",values}
    ];
  }
  function closeTour(){document.getElementById("demoTour")?.remove();tourIndex=-1;}
  function showTour(index=0){
    const choice=sectors[sector()];if(!choice)return;
    const tourSteps=sectorTour[sector()]||branchedTour(choice),sectorName=_t(choice.name);
    const step=tourSteps[index];if(!step)return closeTour();tourIndex=index;window.Router?.loadApp?.(step.app);
    document.getElementById("demoTour")?.remove();const card=document.createElement("aside");card.id="demoTour";card.className="demo-tips";card.setAttribute("aria-label",_t("Rondleiding demo {sector}, stap {step} van {total}",{sector:sectorName,step:index+1,total:tourSteps.length}));
    const progress=document.createElement("div"),title=document.createElement("h2"),text=document.createElement("p"),close=document.createElement("button"),actions=document.createElement("div"),back=document.createElement("button"),next=document.createElement("button");
    progress.className="demo-tips-progress";progress.textContent=_t("{sector} · stap {step} van {total}",{sector:sectorName,step:index+1,total:tourSteps.length});title.textContent=_t(step.title,step.values);text.textContent=_t(window.innerWidth<=640&&step.mobileText?step.mobileText:step.text,step.values);
    close.className="demo-tips-close";close.type="button";close.textContent="×";close.setAttribute("aria-label",_t("Rondleiding sluiten"));close.onclick=closeTour;
    actions.className="demo-tips-actions";back.type=next.type="button";back.className="demo-secondary";back.textContent=_t(index?"Vorige":"Vrij verkennen");back.onclick=()=>index?showTour(index-1):closeTour();
    next.className="demo-primary";next.textContent=_t(index===tourSteps.length-1?"Afronden":"Volgende");next.onclick=()=>index===tourSteps.length-1?closeTour():showTour(index+1);
    actions.append(back,next);card.append(close,progress,title,text,actions);document.body.append(card);
  }
  function mount(){
    if(mounted||!active())return;mounted=true;document.body.dataset.cwsPublicDemo="true";
    const bar=document.createElement("aside");bar.className="demo-bar";bar.id="cwsDemoBar";bar.setAttribute("aria-label",_t("Demobediening"));
    const title=document.createElement("div"),strong=document.createElement("strong"),copy=document.createElement("span"),actions=document.createElement("div");
    title.className="demo-bar-title";strong.textContent=`DEMO · ${_t(sectors[sector()].name)}`;copy.className="demo-bar-copy";copy.textContent=_t("Fictieve gegevens · alleen in deze browser");title.append(strong,copy);actions.className="demo-bar-actions";
    for(const [text,fn] of [["Andere demo kiezen",choose],["Opnieuw beginnen",reset],["Rondleiding",()=>showTour()]]){const button=document.createElement("button");button.type="button";button.className="demo-secondary";button.textContent=_t(text);button.onclick=fn;actions.append(button);}
    const start=document.createElement("a");start.className="demo-primary";start.textContent=_t("Eigen bedrijf starten");start.href=D.url(signup.href);start.setAttribute("data-demo-exit","");actions.append(start);bar.append(title,actions);document.body.prepend(bar);
    window.CWS.subscribe(refresh);document.getElementById("appFrame")?.addEventListener("load",refresh);refresh();
    document.addEventListener("visibilitychange",async()=>{
      if(document.hidden||expired)return;
      try{const response=await nativeFetch("/api/demo/session",{credentials:"same-origin",cache:"no-store"});const payload=await response.json();if(!response.ok||payload.session?.id!==session.id)expire("Deze demotoegang is gewijzigd of verlopen. Open een nieuwe demo om verder te gaan.");else if(Date.parse(session.expiresAt)<=Date.now())expire();}catch{/* A temporary offline moment must not erase the local example. */}
    });
  }
  function mountFrame(target){
    guardWindow(target);
    const name=target.document.body?.dataset.cpModule||new URL(target.location.href).pathname;
    if(!/rollenrechten|laag19|laag10_instellingen|laag12_audit|laag13_preflight|laag11_io/.test(name))return;
    const note=target.document.createElement("div");note.className="demo-feature-note";note.textContent=_t("Demogegevens worden alleen in deze browser bewaard. Echt accountbeheer, uitnodigingen, documentopslag en serverherstel zijn beschikbaar in je eigen bedrijfsomgeving.");
    target.document.body.prepend(note);
  }
  async function mountChoices(){
    L.mountSelector(document.getElementById("demoLanguage"),{reload:true});
    document.querySelectorAll("[data-demo-website]").forEach(link=>link.href=D.url(website.href));
    await ready;if(!session||expired)return;
    const host=document.getElementById("demoSectorChoices"),status=document.getElementById("demoChoiceStatus");if(!host)return;
    status.textContent=_t("Je demotoegang is geldig tot {date}.",{date:L.formatDate(session.expiresAt,{day:"numeric",month:"long",year:"numeric"})});
    const groups={bouw:"Bouw & buitenwerk",maak:"Productie & montage",techniek:"Techniek & advies"};
    const hint=document.getElementById("demoChoiceHint"),filters=document.getElementById("demoChoiceFilters"),search=document.getElementById("demoSectorSearch"),results=document.getElementById("demoResultsStatus"),empty=document.getElementById("demoNoResults");
    if(requestedSector&&hint){hint.hidden=false;hint.textContent=_t("Je koos {sector}. Open dit voorbeeld of verken een andere branche.",{sector:_t(sectors[requestedSector].name)});}
    const entries=Object.entries(sectors).sort(([a],[b])=>a===requestedSector?-1:b===requestedSector?1:0);
    const cards=[];let selectedGroup="all",opening=false;
    for(const [id,choice] of entries){
      const card=document.createElement("article"),top=document.createElement("div"),symbol=document.createElement("span"),group=document.createElement("span"),title=document.createElement("h2"),description=document.createElement("p"),workflow=document.createElement("ol"),exampleLabel=document.createElement("p"),list=document.createElement("ul"),button=document.createElement("button");
      card.className="demo-sector-card";card.dataset.demoCard=id;card.dataset.group=choice.group;card.dataset.recommended=String(id===requestedSector);
      top.className="demo-sector-top";symbol.className="demo-sector-symbol";symbol.textContent=choice.prefix;symbol.setAttribute("aria-hidden","true");group.className="demo-sector-group";group.textContent=_t(groups[choice.group]);top.append(symbol,group);
      title.id=`demo-title-${id}`;title.textContent=_t(choice.name);card.setAttribute("aria-labelledby",title.id);description.textContent=_t(choice.intro);
      if(id===requestedSector){const recommendation=document.createElement("span");recommendation.className="demo-sector-recommendation";recommendation.textContent=_t("Jouw gekozen branche");top.append(recommendation);}
      workflow.className="demo-sector-workflow";workflow.setAttribute("aria-label",_t("Voorbeeldvolgorde"));
      for(const name of choice.departments){const item=document.createElement("li");item.textContent=name;workflow.append(item);}
      exampleLabel.className="demo-sector-examples-label";exampleLabel.textContent=_t("Drie fictieve voorbeeldprojecten");
      list.className="demo-sector-projects";
      for(const text of choice.projects){const item=document.createElement("li");item.textContent=text;list.append(item);}
      button.type="button";button.className="demo-primary";button.textContent=_t("Open demo {sector}",{sector:L.get()==="de"?_t(choice.name):_t(choice.name).toLocaleLowerCase(L.locale())});button.dataset.demoSector=id;
      button.onclick=async()=>{
        if(opening)return;opening=true;host.querySelectorAll("button").forEach(b=>b.disabled=true);status.textContent=_t("Je voorbeeldomgeving openen…");
        try{const response=await nativeFetch("/api/demo/sector",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({sector:id})});const payload=await response.json();if(!response.ok)throw Object.assign(new Error(payload.error||"Kiezen is niet gelukt."),{code:payload.code});acceptSession(payload);location.assign(demoUrl("/app/",{app:"gantt",sector:id}));}
        catch(error){opening=false;status.textContent=D.error(error,"Kiezen is niet gelukt. Probeer het opnieuw.");status.setAttribute("role","alert");host.querySelectorAll("button").forEach(b=>b.disabled=false);}
      };
      card.append(top,title,description,workflow,exampleLabel,list,button);host.append(card);
      const searchable=[_t(choice.name),_t(choice.intro),choice.name,choice.intro,choice.keywords,...choice.departments,...choice.tasks,...choice.projects].join(" ").toLocaleLowerCase(L.locale());
      cards.push({card,group:choice.group,searchable});
    }
    function applyFilter(){
      const terms=(search?.value||"").trim().toLocaleLowerCase(L.locale()).split(/\s+/).filter(Boolean);let visible=0;
      for(const entry of cards){entry.card.hidden=(selectedGroup!=="all"&&entry.group!==selectedGroup)||!terms.every(term=>entry.searchable.includes(term));if(!entry.card.hidden)visible++;}
      if(results)results.textContent=_t("{visible} van {total} branches",{visible,total:cards.length});
      if(empty)empty.hidden=visible!==0;
      if(hint)hint.hidden=!requestedSector||!cards.find(entry=>entry.card.dataset.demoCard===requestedSector&&!entry.card.hidden);
    }
    search?.addEventListener("input",applyFilter);
    filters?.querySelectorAll("[data-demo-group]").forEach(button=>button.addEventListener("click",()=>{
      selectedGroup=button.dataset.demoGroup;filters.querySelectorAll("[data-demo-group]").forEach(item=>item.setAttribute("aria-pressed",String(item===button)));applyFilter();
    }));
    if(filters)filters.hidden=false;applyFilter();
  }
  window.CWSDemo=Object.freeze({isActive:active,ready,companyContext,mountCompany,mount,mountFrame,guardWindow,choose,reset,showTour,unavailable,getSession:()=>session,getSector:sector,storagePrefix:prefix,fixture:()=>fixtureSource.create(sector()),signupUrl:D.url(signup.href)});
  if(/^\/keuze\/?$/.test(location.pathname))document.addEventListener("DOMContentLoaded",mountChoices,{once:true});
})();
