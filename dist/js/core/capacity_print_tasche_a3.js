/* CWS Planning - Capacity print route V162: preserve V161 renderer, restore dedicated print view. */
(function(){
  "use strict";

  const WRAPPER_MARKER = "CWS_CAPACITY_PRINT_ROUTE_V162";
  const CORE_URL = "/js/core/capacity_print_tasche_a3_v161_core.js?v=20261203-language-complete2";
  const MODEL_URL = "/js/core/capacity-r02-model.js?v=20261203-language-complete2";
  const VIEW_URL = "/layers/capacity_print_view.html";
  const PRINT_WINDOW_NAME = "cws_capacity_overview_print";

  if(window.__CWS_CAPACITY_PRINT_ROUTE__ === WRAPPER_MARKER) return;
  window.__CWS_CAPACITY_PRINT_ROUTE__ = WRAPPER_MARKER;

  function loadCoreSyncWhenParsing(){
    if(window.CWS_CapacityPrintTascheA3?.printCurrentDocument) return true;
    if(document.readyState === "loading"){
      if(!window.CWS_CapacityModel) document.write(`<script src="${MODEL_URL}"><\/script>`);
      document.write(`<script src="${CORE_URL}"><\/script>`);
      return Boolean(window.CWS_CapacityPrintTascheA3?.printCurrentDocument);
    }
    return false;
  }

  function loadCoreAsync(){
    if(!window.CWS_CapacityModel){
      return new Promise(resolve=>{ const script=document.createElement("script");script.src=MODEL_URL;script.onload=()=>resolve(true);script.onerror=()=>resolve(false);document.head.appendChild(script); }).then(ok=>ok?loadCoreAsync():false);
    }
    if(window.CWS_CapacityPrintTascheA3?.printCurrentDocument) return Promise.resolve(true);
    return new Promise(resolve=>{
      const existing=document.querySelector(`script[data-cws-capacity-core="v161"]`);
      if(existing){
        existing.addEventListener("load",()=>resolve(true),{once:true});
        setTimeout(()=>resolve(Boolean(window.CWS_CapacityPrintTascheA3?.printCurrentDocument)),1500);
        return;
      }
      const script=document.createElement("script");
      script.src=CORE_URL;
      script.dataset.cwsCapacityCore="v161";
      script.onload=()=>resolve(true);
      script.onerror=()=>resolve(false);
      document.head.appendChild(script);
    });
  }

  function safeRemoveStorage(key){
    try{ localStorage.removeItem(key); }catch(_){ }
  }

  function openPrintView(html){
    const key=`cws-capacity-print-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try{
      localStorage.setItem(key,html);
    }catch(error){
      console.warn("Capaciteit printview opslag niet beschikbaar; fallback wordt gebruikt.",error);
      return false;
    }
    const url=new URL(VIEW_URL,window.location.origin);
    url.searchParams.set("key",key);
    const printWindow=window.open(url.href,PRINT_WINDOW_NAME);
    if(!printWindow){
      safeRemoveStorage(key);
      return false;
    }
    try{ printWindow.focus(); }catch(_){ }
    setTimeout(()=>safeRemoveStorage(key),30000);
    return true;
  }

  function installBridge(){
    const api=window.CWS_CapacityPrintTascheA3;
    if(!api?.printCurrentDocument) return false;
    if(api.__routeBridgeMarker===WRAPPER_MARKER) return true;

    const originalPrintCurrent=api.printCurrentDocument.bind(api);
    const originalPrint=(api.print||api.printCurrentDocument).bind(api);

    function printCurrentDocument(options={}){
      if(options?.returnHtml||options?.returnModel) return originalPrintCurrent(options);
      const html=originalPrintCurrent({...options,returnHtml:true});
      if(typeof html==="string"&&html.includes("CAPACITEITSOVERZICHT")&&openPrintView(html)){
        window.__CWS_CAPACITY_PRINT_LAST_HTML__=html;
        return api.buildPrintModel?.(options)||true;
      }
      return originalPrintCurrent(options);
    }

    function print(options={}){
      if(options?.returnHtml||options?.returnModel) return originalPrint(options);
      return printCurrentDocument(options);
    }

    api.printCurrentDocument=printCurrentDocument;
    api.print=print;
    api.printTransport="dedicated-print-view-with-hidden-iframe-fallback";
    api.printViewUrl=VIEW_URL;
    api.__routeBridgeMarker=WRAPPER_MARKER;

    window.CWS=window.CWS||{};
    window.CWS.capacityPrint=window.CWS.capacityPrint||{};
    window.CWS.capacityPrint.printTascheA3=print;
    window.CWS.capacityPrint.printTascheA3CurrentDocument=printCurrentDocument;
    return true;
  }

  if(!loadCoreSyncWhenParsing()){
    loadCoreAsync().then(()=>installBridge());
  }else{
    installBridge();
  }
})();
