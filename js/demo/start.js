(() => {
  const config=window.CWS_DEMO_CONFIG||{};
  const website=new URL(config.websiteUrl||"https://www.cws-planning.nl/");
  const requestUrl=new URL("/demo/aanvragen/",website);
  const query=new URLSearchParams(location.search),hints=new URLSearchParams();
  const selected=Array.isArray(config.sectors)&&config.sectors.some(item=>item.id===query.get("sector"))?query.get("sector"):"";
  if(selected)hints.set("sector",selected);
  if(["nl","en","de"].includes(query.get("lang")))hints.set("lang",query.get("lang"));
  const suffix=hints.size?"?"+hints.toString():"";
  requestUrl.search=hints.toString();
  if(hints.has("lang"))website.searchParams.set("lang",hints.get("lang"));
  document.querySelectorAll("[data-demo-website]").forEach(link=>link.href=website.href);
  document.querySelectorAll("[data-demo-request]").forEach(link=>link.href=requestUrl.href);
  const status=document.getElementById("demoStartStatus"),retry=document.getElementById("demoRequestAgain");
  const grant=location.hash.slice(1);
  // Remove the one-time handoff immediately: it must not stay in history or links.
  history.replaceState(null,"",location.pathname+suffix);
  (async()=>{
    try {
      const response=await fetch(grant?"/api/demo/exchange":"/api/demo/session",grant?{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({grant})}:{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
      let payload=await response.json(),accepted=response.ok;
      if(!response.ok&&payload.code==="DEMO_GRANT_USED"){
        const resumed=await fetch("/api/demo/session",{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
        const candidate=await resumed.json();if(resumed.ok&&candidate.ok&&candidate.session?.id){payload=candidate;accepted=true;}
      }
      if(!accepted||!payload.ok||!payload.session?.id)throw new Error(payload.error||"Deze demotoegang is verlopen. Vraag hieronder een nieuwe demo aan.");
      location.replace("/keuze/"+suffix);
    } catch(error) {
      document.querySelector("h1").textContent="We konden je demo niet openen";
      status.textContent=error.message||"Controleer je verbinding en vraag zo nodig een nieuwe demo aan.";
      status.setAttribute("role","alert");retry.hidden=false;
    }
  })();
})();
