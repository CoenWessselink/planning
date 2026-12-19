/* Only explicitly registered planning editors. A draft belongs to this tab, never
   to the shared state, save queue, undo history, personal layout or a revision. */
(() => {
  "use strict";
  const forms = new Map();
  const locale = window.CWSLocale;
  const text = (nl,en,de) => ({en,de}[locale?.get?.()] || nl);
  const title = () => text("Nog niet opgeslagen","Not saved yet","Noch nicht gespeichert");
  const help = () => text(
    "Sla het openstaande formulier op of annuleer de invoer voordat je verdergaat.",
    "Save or cancel the open form before continuing.",
    "Speichere oder verwirf die Eingabe im offenen Formular, bevor du fortfährst."
  );
  const recovered = () => text(
    "Concept hersteld in dit tabblad. Controleer je invoer en kies Opslaan.",
    "Draft restored in this tab. Review your input and select Save.",
    "Entwurf in diesem Tab wiederhergestellt. Prüfe deine Eingaben und wähle Speichern."
  );
  const pending = () => [...forms.values()].some(entry => entry.draft);
  const notify = () => document.dispatchEvent(new Event("cws:form-draft"));
  function canLeave() {
    if (!pending()) return true;
    window.UI?.toast?.(help());
    return false;
  }
  // The key includes both an authenticated owner and the exact edited record.
  // Never reuse a test, support, guest or expired draft in a company session.
  function storagePrefix() {
    const owner=window.CWSCompany?.get?.();
    if (!owner?.companyId || !owner.email || owner.demoSession || owner.supportSession ||
        window.CWSCompany?.planningOnly?.() || window.CWS?.storageStatus?.localTestMode) return "";
    return "cws.form-draft.v1:"+JSON.stringify([owner.companyId,owner.email.toLowerCase(),owner.company?.role])+":";
  }
  const recoveredKeys = new Set();
  let checkedPrefix;
  function available(){
    const prefix=storagePrefix();
    if(!prefix)return false;
    if(checkedPrefix!==prefix){
      checkedPrefix=prefix;
      recoveredKeys.clear();
      try{
        for(const key of Object.keys(sessionStorage)){
          if(!key.startsWith(prefix))continue;
          try{
            const row=JSON.parse(sessionStorage.getItem(key));
            if(row?.changes?.length && Date.now()-row.updatedAt<86400000)recoveredKeys.add(key);
            else sessionStorage.removeItem(key);
          }catch{sessionStorage.removeItem(key);}
        }
      }catch{ /* Navigation guard remains active without browser storage. */ }
    }
    return recoveredKeys.size>0;
  }
  const waitingTitle = () => text("Concept beschikbaar","Draft available","Entwurf verfügbar");
  const waitingHelp = () => text(
    "Open in dit tabblad hetzelfde project-, taak- of vrije-regelformulier om je concept te bekijken.",
    "Reopen the same project, task or personal row form in this tab to review your draft.",
    "Öffne in diesem Tab erneut dasselbe Projekt-, Aufgaben- oder Freizeilenformular, um den Entwurf zu prüfen."
  );
  function restoreHint(){
    if(available())window.UI?.toast?.(waitingHelp());
  }
  let exportAllowed=true;
  const onBlocked=sameUserSwitch=>{exportAllowed=sameUserSwitch;};
  const exportDrafts = () => !exportAllowed ? [] : [...forms.values()].filter(entry=>entry.draft).map(entry=>entry.draft);
  function watch(root,record) {
    forms.get(root)?.stop();
    const prefix=storagePrefix();
    const key=prefix && prefix+JSON.stringify(record);
    const fields = new Map();
    for (const el of root.querySelectorAll('input:not([type=hidden],[type=file],[type=password]),select,textarea')) {
      const field=el.dataset.deptId ? "dept:"+el.dataset.deptId : el.dataset.lineColumn || el.id || el.dataset.k;
      if(field)fields.set(field,el);
    }
    const value = el => el.multiple ? [...el.selectedOptions].map(o=>o.value) : el.value;
    const initial = new Map([...fields].map(([name,el])=>[name,value(el)]));
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    let warning;
    const entry={draft:null,stop};
    forms.set(root,entry);
    const doc = root.ownerDocument;
    const heading = root.querySelector("#modalTitle,#npHeading") || root.closest('[role="dialog"]')?.querySelector(".cws-modal-title");
    const mark = doc.createElement("small");
    mark.textContent = text(" · Concept"," · Draft"," · Entwurf");
    mark.title = title();
    mark.style.cssText = "font-weight:normal;font-size:11px;white-space:nowrap";
    mark.setAttribute("aria-hidden","true");
    function discard() {
      recoveredKeys.delete(key);
      if(key)try {sessionStorage.removeItem(key);} catch { /* Storage is optional. */ }
    }
    function update() {
      const changes=[];
      for (const [field,el] of fields) {
        const before=initial.get(field), after=value(el);
        if (!same(before,after))changes.push({field,before,after});
      }
      const wasDirty=!!entry.draft;
      entry.draft=changes.length ? {record,changes,updatedAt:Date.now()} : null;
      if (key && entry.draft) {
        try { sessionStorage.setItem(key,JSON.stringify(entry.draft)); }
        catch { discard(); } // The navigation guard and local download still work.
      } else if (wasDirty) discard();
      if (wasDirty!==!!entry.draft) {
        if(entry.draft)heading?.insertBefore(mark,heading.querySelector("#npClose"));else mark.remove();
        notify();
      }
    }
    function stop(){
      observer.disconnect();
      warning?.remove();
      root.removeEventListener("input",update);
      root.removeEventListener("change",update);
      forms.delete(root);
      mark.remove();
      if(entry.draft){discard();notify();}
    }
    // Project and Gantt editors reuse their backdrop. Free rows close via onClose.
    const observer=new MutationObserver(()=>{if(!root.classList.contains("show"))stop();});
    if(root.classList.contains("show"))observer.observe(root,{attributes:true,attributeFilter:["class"]});
    let prior;
    if(key)try {prior=JSON.parse(sessionStorage.getItem(key));}catch{discard();}
    if(prior) {
      // Only replay changed fields when the source values still match. No restore
      // callback writes to the store. A changed record requires manual comparison.
      const valid=Array.isArray(prior.changes) && prior.changes.length &&
        same(prior.record,record) && Date.now()-prior.updatedAt < 86400000;
      if(!valid)discard();
      else if(prior.changes.every(change=>{
        if(!change)return false;
        const {field,before,after}=change;
        const el=fields.get(field);
        return el && !el.readOnly && same(initial.get(field),before) &&
          (el.multiple ? Array.isArray(after) && after.every(v=>typeof v==="string") : typeof after==="string") &&
          (!el.options || (el.multiple?after:[after]).every(v=>[...el.options].some(o=>o.value===v&&!o.disabled)));
      })){
        for(const {field,after} of prior.changes){
          const el=fields.get(field);
          if(el.multiple){for(const option of el.options)option.selected=after.includes(option.value);}
          else el.value=after;
          el.dispatchEvent(new doc.defaultView.Event("input",{bubbles:true}));
        }
        update();
        window.UI?.toast?.(recovered());
      }else{
        warning=doc.createElement("button");
        warning.type="button";warning.className="btn";
        warning.textContent=text("Gegevens gewijzigd. Vorig concept downloaden","Record changed. Download previous draft","Daten geändert. Vorherigen Entwurf herunterladen");
        warning.onclick=()=>window.UI?.downloadText?.("CWS-concept.json",JSON.stringify(prior,null,2),"application/json");
        (root.querySelector(".modal-body")||root).prepend(warning);
      }
    }
    root.addEventListener("input",update);
    root.addEventListener("change",update);
    return stop;
  }
  window.CWSFormDrafts=Object.freeze({watch,pending,canLeave,exportDrafts,title,help,onBlocked,available,waitingTitle,waitingHelp,restoreHint});
})();
