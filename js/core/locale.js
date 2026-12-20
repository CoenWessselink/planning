/* Shared presentation language. Customer values are never scanned or translated. */
(() => {
  "use strict";
  if (window.CWSLocale) return;
  const supported = Object.freeze(["nl", "de", "en"]);
  const names = Object.freeze({nl:"Nederlands", de:"Deutsch", en:"English"});
  const regions = Object.freeze({nl:"nl-NL", de:"de-DE", en:"en-GB"});
  const key = "cws_language", catalog = new Map(), missing = new Set();
  const originals = new WeakMap(), bindings = new Map();
  const normalize = value => {
    const text = String(value || "").trim().toLowerCase();
    const aliases = {nederlands:"nl",dutch:"nl",duits:"de",deutsch:"de",german:"de",engels:"en",english:"en"};
    const code = aliases[text] || text.split(/[-_]/)[0];
    return supported.includes(code) ? code : null;
  };
  const normalizeText = value => String(value).replace(/\s+/g," ").trim();
  function templateKey(value){const slots=[];return {key:normalizeText(value).replace(/\{(\d+)\}/g,(all,index)=>{let position=slots.indexOf(index);if(position<0){position=slots.length;slots.push(index);}return "{"+position+"}";}),slots};}
  const readStored = () => {
    // The domain cookie is shared by website and app; origin storage is a fallback.
    try {const value=normalize(document.cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(key+"="))?.slice(key.length+1));if(value)return value;} catch (_) {}
    try {return normalize(localStorage.getItem(key));} catch (_) {return null;}
  };
  let explicit = null;
  try {explicit=normalize(new URL(location.href).searchParams.get("lang"));} catch (_) {}
  let websiteConfig = {};
  try {websiteConfig=JSON.parse(document.querySelector?.("#cws-public-config")?.textContent || "{}");} catch (_) {}
  const websiteRoutes = new Set((websiteConfig.localizedRoutes || []).filter(route => typeof route === "string" && /^\/(?:[a-z0-9-]+\/)*$/.test(route)));
  const staticLanguage = normalize(websiteConfig.pageLanguage);
  const storedLanguage = readStored();
  // An authored language URL is stable for visitors and crawlers, regardless
  // of a previous preference on another page or in the application.
  let current = explicit || staticLanguage || storedLanguage || "nl";
  // Merely visiting the default Dutch site is not a new explicit preference.
  // Preserve the established query-free Dutch signup and checkout handoff.
  let preferenceChosen = Boolean(explicit || storedLanguage || (staticLanguage && staticLanguage !== "nl"));
  const get = () => current;
  const locale = () => regions[current];
  function remember(language) {
    try {localStorage.setItem(key,language);} catch (_) {}
    try {
      const baseDomain=["cws-planning.com","cws-planning.nl"].find(domain=>location.hostname===domain||location.hostname.endsWith("."+domain));
      const domain=baseDomain?"; Domain="+baseDomain:"";
      document.cookie=key+"="+language+"; Path=/; Max-Age=31536000; SameSite=Lax"+domain+(location.protocol==="https:"?"; Secure":"");
    } catch (_) {}
  }
  function register(entries) {
    for (const [source, translations] of Object.entries(entries || {})) {
      if (!translations || typeof translations!=="object") continue;
      const safe = {},template=templateKey(source);
      for (const language of supported) if (typeof translations[language]==="string") {
        safe[language]=translations[language].replace(/\{(\d+)\}/g,(all,index)=>{
          const position=template.slots.indexOf(index);return position<0?all:"{"+position+"}";
        });
      }
      catalog.set(template.key,{...(catalog.get(template.key)||{}),...safe});
    }
    apply(document);
  }
  function t(source, variables) {
    const original=String(source ?? ""), normalized=normalizeText(original),template=templateKey(original);
    let translated=current==="nl"?original:catalog.get(template.key)?.[current];
    if (translated===undefined) {
      translated=original;
      if (current!=="nl" && /[A-Za-zÀ-ž]/.test(normalized)) missing.add(normalized);
    } else if (current!=="nl") {
      translated=translated.replace(/\{(\d+)\}/g,(all,index)=>template.slots[index]===undefined?all:"{"+template.slots[index]+"}");
      const leading=original.match(/^\s*/)[0],trailing=original.match(/\s*$/)[0];
      translated=leading+translated+trailing;
    }
    if (variables) translated=translated.replace(/\{([\w]+)\}/g,(all,name)=>Object.hasOwn(variables,name)?String(variables[name]??""):all);
    return translated;
  }
  function text(strings,...values) {
    if (typeof strings==="string") return t(strings,values[0]);
    return t(strings.reduce((all,part,index)=>all+(index?"{"+(index-1)+"}":"")+part,""),values);
  }
  function translateMarkup(source) {
    // Only the authored template is passed here. Slots are substituted afterwards.
    return source.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<[^>]+>|[^<]+/gi,part=>{
      if (!part.startsWith("<")) return t(part);
      if (/^<(?:script|style)\b|^<!--/i.test(part)) return part;
      return part.replace(/\b(title|placeholder|aria-label|alt)=("([^"]*)"|'([^']*)')/gi,(all,attribute,quoted,double,single)=>{
        const quote=quoted[0],value=double??single;
        return attribute+"="+quote+t(value).replace(quote==="\""?/"/g:/'/g,quote==="\""?"&quot;":"&#39;")+quote;
      });
    });
  }
  function html(strings,...values) {
    if (typeof strings==="string") return translateMarkup(strings);
    // Braced slots are kept out of the translation input values. Even a customer
    // named "Opslaan" or containing markup remains exactly the supplied value.
    const source=strings.reduce((all,part,index)=>all+(index?"{"+(index-1)+"}":"")+part,"");
    return translateMarkup(source).replace(/\{(\d+)\}/g,(all,index)=>index<values.length?String(values[index]??""):all);
  }
  function url(value, language=current) {
    const lang=normalize(language);if(!lang)return String(value);
    try {
      const input=String(value),target=new URL(input,location.href);
      const own=target.origin===location.origin||["cws-planning.com","cws-planning.nl"].some(domain=>target.hostname===domain||target.hostname.endsWith("."+domain))||/^(?:[a-z0-9-]+\.)?(?:cws-planning|planning-cop|cws-planning-demo)\.pages\.dev$/i.test(target.hostname);
      if (!own || !["http:","https:"].includes(target.protocol)) return input;
      const basePath=target.pathname.replace(/^\/(?:de|en)(?=\/)/,"");
      const publicTarget=target.origin===websiteConfig.publicOrigin||(target.origin===location.origin&&location.origin!==websiteConfig.appOrigin);
      // The combined app build also contains translated public documents.
      // Its same-origin checkout still owns the stable provider return route,
      // including when no separate app origin is configured for local use.
      const appCheckout=target.origin===location.origin&&(!websiteConfig.appOrigin||websiteConfig.appOrigin===location.origin)&&/^\/betalen(?:\/status)?\/$/.test(basePath);
      if(publicTarget&&!appCheckout&&websiteRoutes.has(basePath)){
        target.pathname=lang==="nl"?basePath:"/"+lang+basePath;
        target.searchParams.delete("lang");
      }else{
        if(appCheckout)target.pathname=basePath;
        target.searchParams.set("lang",lang);
      }
      return /^[a-z][a-z0-9+.-]*:|^\/\//i.test(input)?target.href:target.pathname+target.search+target.hash;
    } catch (_) {return String(value);}
  }
  const markerSelector="[data-cws-i18n],[data-cws-i18n-node],[data-cws-i18n-title],[data-cws-i18n-placeholder],[data-cws-i18n-aria-label],[data-cws-i18n-alt]";
  function bindText(node, source, variables) {
    if(!node)return node;
    const binding={source:String(source),variables,last:t(source,typeof variables==="function"?variables():variables)};
    bindings.set(node,binding);node.textContent=binding.last;return node;
  }
  function applyMarkers(root) {
    if (!root?.querySelectorAll) return;
    const nodes=[...(root.matches?.(markerSelector)?[root]:[]),...root.querySelectorAll(markerSelector)];
    for (const node of nodes) {
      let original=originals.get(node);if(!original){original={};originals.set(node,original);}
      if (node.hasAttribute("data-cws-i18n")) {
        original.text??=node.getAttribute("data-cws-i18n")||node.textContent;
        const translated=t(original.text);if(node.textContent!==translated)node.textContent=translated;
      }
      if(node.hasAttribute("data-cws-i18n-node")){
        if(!original.nodes){try{original.nodes=JSON.parse(node.getAttribute("data-cws-i18n-node"));}catch(_){original.nodes={};}original.lastNodes={};}
        for(const [index,source]of Object.entries(original.nodes)){
          const child=node.childNodes[Number(index)];if(!child||child.nodeType!==3||typeof source!=="string")continue;
          if(child.nodeValue!==source&&child.nodeValue!==original.lastNodes[index])continue;
          const translated=t(source);if(child.nodeValue!==translated)child.nodeValue=translated;original.lastNodes[index]=translated;
        }
      }
      for(const attribute of ["title","placeholder","aria-label","alt"]){
        const marker="data-cws-i18n-"+attribute;if(!node.hasAttribute(marker))continue;
        original[attribute]??=node.getAttribute(marker)||node.getAttribute(attribute)||"";
        const translated=t(original[attribute]);if(node.getAttribute(attribute)!==translated)node.setAttribute(attribute,translated);
      }
    }
  }
  function syncLanguageControls(){
    for(const [node,binding]of bindings){
      if(!node.isConnected){bindings.delete(node);continue;}
      if(node.textContent!==binding.last)continue;
      binding.last=t(binding.source,typeof binding.variables==="function"?binding.variables():binding.variables);if(node.textContent!==binding.last)node.textContent=binding.last;
    }
    if(document.documentElement.lang!==current)document.documentElement.lang=current;
    document.querySelectorAll("[data-cws-language]").forEach(select=>{select.value=current;select.setAttribute("aria-label",t("Taal"));});
  }
  function apply(root=document){
    if(!root?.querySelectorAll)return;
    applyMarkers(root);
    syncLanguageControls();
  }
  // Only built app documents install these paths. Source, portal and public
  // pages with complete dictionaries keep their synchronous API.
  let paths=null, latest=0;
  const loaded=new Set(["nl"]), downloads=new Map();
  const available=language=>!paths||loaded.has(language);
  function registerCatalog(language,entries){
    if(!paths||!Object.hasOwn(paths,language)||loaded.has(language))return;
    register(Object.fromEntries(Object.entries(entries).map(([source,value])=>[source,{[language]:value}])));
    loaded.add(language);
  }
  function installCatalogs(urls){
    if(paths||!["en","de"].every(lang=>new RegExp("^/js/core/cws-locale-"+lang+"-[a-f0-9]{20}\\.js$").test(urls[lang])))throw Error("Invalid app language assets");
    paths=Object.freeze({en:urls.en,de:urls.de});
    // Legacy inline constants are translated at evaluation time. Keep that
    // order on initial load. Later requests never write into the document.
    if(!available(current))document.write('<script src="'+paths[current]+'"><\/script>');
  }
  function ready(){
    if(!available(current))throw Error("Language data unavailable. Reload the page.");
    return true;
  }
  function load(language){
    if(available(language))return Promise.resolve();
    if(downloads.has(language))return downloads.get(language);
    const script=document.createElement("script");
    script.src=paths[language];
    const pending=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(false),15000);
      function finish(ok){
        clearTimeout(timer);
        script.onload=script.onerror=null;
        script.remove();
        if(ok&&available(language))resolve();else reject(Error("Language data unavailable"));
      }
      script.onload=()=>finish(true);
      script.onerror=()=>finish(false);
      document.head.append(script);
    }).finally(()=>downloads.delete(language));
    downloads.set(language,pending);
    return pending;
  }
  function set(value, options={}) {
    const language=normalize(value);if(!language||!available(language))return false;
    latest++;
    const previous=current;current=language;preferenceChosen=true;remember(language);
    if(options.updateUrl!==false){try{history.replaceState(history.state,"",url(location.href,language));}catch(_){}}
    apply(document);
    if(previous!==current)window.dispatchEvent(new CustomEvent("cws:languagechange",{detail:{language,previous}}));
    if(options.reload)location.reload();
    return true;
  }
  async function setAsync(value,options={},request=++latest) {
    const language=normalize(value);if(!language)return false;
    const allowed=async()=>!options.beforeChange||await options.beforeChange(language)!==false;
    if(!await allowed()||request!==latest)return false;
    if(!available(language)){
      try{await load(language);}catch(_){return false;}
      // An editor may have opened while the new language was downloading.
      if(request!==latest||!await allowed())return false;
    }
    return request===latest&&set(language,options);
  }
  function usePreference(value) {
    const language=normalize(value);if(preferenceChosen||!language||!available(language))return current;
    latest++;
    current=language;preferenceChosen=true;remember(language);apply(document);return current;
  }
  async function usePreferenceAsync(value){
    const language=normalize(value);if(preferenceChosen||!language)return current;
    const request=++latest;
    try{await load(language);}catch(error){
      if(request===latest)throw error;
      return current;
    }
    return request===latest?usePreference(language):current;
  }
  const changeControllers=new Set();
  let pendingChange=null,changingLanguage=false;
  function requestChange(value,controller) {
    const language=normalize(value);
    if(!language||!controller?.select.isConnected)return Promise.resolve(false);
    const request=++latest;
    if(language===current&&!changingLanguage){controller.select.value=current;return Promise.resolve(true);}
    return new Promise(resolve=>{
      // Serialise saves/guards and coalesce a newer request before applying a
      // locale. Neither a blocked tab nor an old request may partly translate.
      if(pendingChange)pendingChange.resolve(false);
      pendingChange={language,controller,resolve,request};
      void applyRequestedChanges();
    });
  }
  async function applyRequestedChanges() {
    if(changingLanguage)return;
    changingLanguage=true;
    const disabled=new Map();
    try {
      while(pendingChange){
        const request=pendingChange;pendingChange=null;
        if(request.language===current){request.resolve(true);continue;}
        for(const entry of changeControllers){
          if(!entry.select.isConnected){changeControllers.delete(entry);continue;}
          if(!disabled.has(entry.select))disabled.set(entry.select,entry.select.disabled);
          entry.select.disabled=true;
        }
        let accepted=false;
        try {
          const options=request.controller.options;
          accepted=await setAsync(request.language,{
            reload:options.reload===true,
            beforeChange:async language=>request.controller.select.isConnected&&
              (!options.beforeChange||await options.beforeChange(language)!==false)&&request.controller.select.isConnected
          },request.request);
        } catch (_) { /* A failed save/guard keeps the existing UI and input. */ }
        request.resolve(accepted);
      }
    } finally {
      changingLanguage=false;
      for(const [select,wasDisabled]of disabled){select.value=current;select.disabled=wasDisabled;}
    }
  }
  function mountSelector(container, options={}) {
    if(!container)return null;
    const label=document.createElement("label");label.className="cws-language-control";
    const caption=document.createElement("span");caption.setAttribute("data-cws-i18n", "Taal");caption.textContent=t("Taal");
    const select=document.createElement("select");select.setAttribute("data-cws-language","");select.setAttribute("aria-label",t("Taal"));
    supported.forEach(language=>select.add(new Option(names[language],language)));select.value=current;
    const controller={select,options};
    select.addEventListener("change",()=>{void requestChange(select.value,controller);});
    label.append(caption,select);container.append(label);changeControllers.add(controller);return select;
  }
  window.CWSLocale=Object.freeze({get,set,setAsync,ready,installCatalogs,registerCatalog,t,text,html,url,locale,normalize,register,apply,usePreference,usePreferenceAsync,mountSelector,bindText,supported,names,hasPreference:()=>preferenceChosen,
    formatNumber:(value,options)=>new Intl.NumberFormat(locale(),options).format(value),
    formatDate:(value,options)=>new Intl.DateTimeFormat(locale(),options).format(value instanceof Date?value:new Date(value)),
    missing:()=>current==="nl"?[]:Array.from(missing).filter(source=>catalog.get(templateKey(source).key)?.[current]===undefined).sort()});
  register({"Taal":{en:"Language",de:"Sprache"},"Taal wijzigen":{en:"Change language",de:"Sprache ändern"}});
  if(explicit||(staticLanguage&&preferenceChosen))remember(explicit||staticLanguage);
  window.addEventListener("storage",event=>{
    const language=event.key===key&&normalize(event.newValue);
    if(!language||(language===current&&!changingLanguage))return;
    // The top-level app guards open forms and reloads its module as one unit.
    // A module iframe must never translate independently while that is blocked.
    if(window.top&&window.top!==window)return;
    const controller=[...changeControllers].reverse().find(entry=>entry.select.isConnected);
    if(controller)void requestChange(language,controller);
  });
  const observe=()=>{
    apply(document);
    // Observe only explicitly authored markers, never arbitrary rendered text.
    if(typeof MutationObserver!=="undefined")new MutationObserver(records=>{
      // A single Gantt render may insert thousands of rows. Visit nested
      // additions once and update document-wide controls once per delivery.
      const roots=new Set();
      for(const record of records)for(const node of record.addedNodes){
        if(node.nodeType===1&&node.isConnected)roots.add(node);
      }
      if(!roots.size)return;
      for(const node of roots){
        let parent=node.parentElement;
        while(parent&&!roots.has(parent))parent=parent.parentElement;
        if(!parent)applyMarkers(node);
      }
      syncLanguageControls();
    }).observe(document.body,{childList:true,subtree:true});
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",observe,{once:true});else observe();
})();
