(() => {
  const config=window.CWS_DEMO_CONFIG||{};
  const L=window.CWSLocale,D=window.CWSDemoLocale;
  const website=new URL(config.websiteUrl||"https://www.cws-planning.com/");
  const requestUrl=new URL("/demo/aanvragen/",website);
  const query=new URLSearchParams(location.search),hints=new URLSearchParams();
  const selected=Array.isArray(config.sectors)&&config.sectors.some(item=>item.id===query.get("sector"))?query.get("sector"):"";
  if(selected){hints.set("sector",selected);requestUrl.searchParams.set("sector",selected);}
  const trialSector=query.get('trialSector');
  if(Array.isArray(config.trialSectors)&&config.trialSectors.includes(trialSector)){
    hints.set('trialSector',trialSector);
    requestUrl.searchParams.set('trialSector',trialSector);
  }
  const suffix=hints.size?"?"+hints.toString():"";
  document.querySelectorAll("[data-demo-website]").forEach(link=>link.href=D.url(website.href));
  document.querySelectorAll("[data-demo-request]").forEach(link=>link.href=D.url(requestUrl.href));
  const status=document.getElementById("demoStartStatus"),retry=document.getElementById("demoRequestAgain");
  const grant=location.hash.slice(1);
  // Retain only validated branch/language hints, never the one-time handoff or a redirect URL.
  history.replaceState(null,"",D.url(location.pathname+suffix));
  (async()=>{
    try {
      const response=await fetch(grant?"/api/demo/exchange":"/api/demo/session",grant?{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({grant})}:{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
      let payload=await response.json(),accepted=response.ok;
      if(!response.ok&&payload.code==="DEMO_GRANT_USED"){
        const resumed=await fetch("/api/demo/session",{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
        const candidate=await resumed.json();if(resumed.ok&&candidate.ok&&candidate.session?.id){payload=candidate;accepted=true;}
      }
      if(!accepted||!payload.ok||!payload.session?.id)throw Object.assign(new Error(payload.error||"Deze demotoegang is verlopen. Vraag hieronder een nieuwe demo aan."),{code:payload.code});
      location.replace(D.url("/keuze/"+suffix));
    } catch(error) {
      D.text(document.querySelector("h1"),"We konden je demo niet openen");
      D.text(status,()=>D.error(error,"Controleer je verbinding en vraag zo nodig een nieuwe demo aan."));
      status.setAttribute("role","alert");retry.hidden=false;
    }
  })();
})();
