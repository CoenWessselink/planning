/* Explicit UI bindings for the public website and company portal. */
(() => {
  "use strict";
  const L = window.CWSLocale;
  if (!L) throw new Error("CWS presentation language must load before the interface.");
  const textBindings = new Map();
  const setText = (node, render) => {
    if (!node) return;
    const binding = {render: typeof render === "function" ? render : () => render, last: ""};
    binding.last = String(binding.render() ?? "");
    node.textContent = binding.last;
    textBindings.set(node, binding);
    return binding.last;
  };
  let config = {};
  try { config = JSON.parse(document.querySelector("#cws-public-config")?.textContent || "{}"); } catch (_) {}
  const origins = new Set([location.origin]);
  for (const value of [config.appOrigin, config.publicOrigin, config.demoOrigin]) {
    try {const u=new URL(value);if(!u.username&&!u.password&&["https:","http:"].includes(u.protocol))origins.add(u.origin);} catch (_) {}
  }
  function url(value) {
    // The protected Pages origin has separate storage. Carry even the default
    // Dutch page language so an old app preference cannot change this handoff.
    let appHandoff=false;
    try {const target=new URL(value,location.href);appHandoff=target.origin===config.appOrigin&&target.origin!==location.origin;} catch (_) {}
    if (!L.hasPreference() && L.get() === "nl" && !appHandoff) return String(value);
    const localized=L.url(value);
    if(localized!==String(value))return localized;
    try {
      const input=String(value),target=new URL(input,location.href);
      if(!origins.has(target.origin)||!['http:','https:'].includes(target.protocol))return input;
      const basePath=target.pathname.replace(/^\/(?:de|en)(?=\/)/,"");
      if((target.origin===config.publicOrigin||(target.origin===location.origin&&location.origin!==config.appOrigin))&&config.localizedRoutes?.includes(basePath))return localized;
      target.searchParams.set("lang",L.get());
      return /^[a-z][a-z0-9+.-]*:|^\/\//i.test(input)?target.href:target.pathname+target.search+target.hash;
    } catch (_) {return String(value);}
  }
  function localizeLink(link) {
    const href=link.getAttribute("href");
    if(!href||href.startsWith("#")||link.hasAttribute("download")||link.hasAttribute("hreflang"))return;
    try {const target=new URL(href,location.href);if(/^\/(?:api|assets|cdn-cgi|js|css)\//.test(target.pathname))return;} catch (_) {return;}
    link.setAttribute("href",url(href));
  }
  function applyLinks(root=document) {
    if(root.matches?.("a[href]"))localizeLink(root);
    root.querySelectorAll?.("a[href]").forEach(localizeLink);
  }
  const customValidation = new WeakMap();
  function validationMessage(control) {
    const v=control.validity;
    if(v.valueMissing)return L.t("Vul dit veld in.");
    if(v.typeMismatch&&control.type==="email")return L.t("Vul een geldig e-mailadres in.");
    if(v.typeMismatch&&control.type==="url")return L.t("Vul een geldig webadres in.");
    if(v.patternMismatch)return L.t("Controleer de indeling van dit veld.");
    if(v.tooShort)return L.t("Vul minimaal {count} tekens in.",{count:control.minLength});
    if(v.tooLong)return L.t("Vul maximaal {count} tekens in.",{count:control.maxLength});
    if(v.rangeUnderflow)return L.t("Vul een waarde van minimaal {value} in.",{value:control.min});
    if(v.rangeOverflow)return L.t("Vul een waarde van maximaal {value} in.",{value:control.max});
    if(v.badInput||v.stepMismatch)return L.t("Vul een geldige waarde in.");
    return "";
  }
  function apply() {
    for(const [node,binding] of textBindings){
      if(!node.isConnected){textBindings.delete(node);continue;}
      // Another feature owns a changed node; never overwrite customer edits.
      if(node.textContent!==binding.last)continue;
      binding.last=String(binding.render()??"");node.textContent=binding.last;
    }
    applyLinks();
    document.querySelectorAll("input,select,textarea").forEach(control=>{
      if(customValidation.has(control)){control.setCustomValidity("");const message=validationMessage(control);control.setCustomValidity(message);customValidation.set(control,message);}
    });
  }
  document.addEventListener("invalid",event=>{
    const control=event.target;if(!control.validity)return;
    if(control.validity.customError&&!customValidation.has(control))return;
    control.setCustomValidity("");const message=validationMessage(control);
    if(message){customValidation.set(control,message);control.setCustomValidity(message);}
  },true);
  document.addEventListener("input",event=>{
    const control=event.target;if(!customValidation.has(control))return;
    control.setCustomValidity("");customValidation.delete(control);
  },true);
  document.addEventListener("click",event=>{const link=event.target.closest?.("a[href]");if(link)localizeLink(link);},true);
  window.addEventListener("cws:languagechange",apply);
  window.CWSUI=Object.freeze({setText,url,applyLinks,apply,error:(error)=>{
    const source=error?.message||"Het verzoek kon niet worden verwerkt. Probeer het nog een keer.";
    const translated=L.t(source);
    if(L.get()==="nl"||translated!==source)return translated;
    return L.t(error?.status===403?"Uw account heeft geen toegang tot deze handeling. Controleer uw bedrijfskeuze en rol.":"Het verzoek kon niet worden verwerkt. Controleer uw invoer en probeer het opnieuw.");
  }});
  const ready=()=>{
    // A legacy explicit ?lang link moves to its equivalent static URL. Never
    // redirect a visitor merely because of their browser language or cookie.
    if(config.pageLanguage&&config.pageLanguage!==L.get()){
      const target=L.url(location.href);
      if(new URL(target,location.href).pathname!==location.pathname){location.replace(target);return;}
    }
    apply();new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.nodeType===1)applyLinks(n);}).observe(document.body,{childList:true,subtree:true});
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",ready,{once:true});else ready();
})();
