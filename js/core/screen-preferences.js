/* Each instance belongs to one authenticated user, company and mounted screen. */
(() => {
  function connect({request, active, read, apply, conflict, failed, storageKey}) {
    let version = null, pending = false, inFlight = null, loading = null, blocked = false, stopped = false;
    let sending = null, interruptedWrite = null;

    // Unconfirmed edits belong to this browser tab. Keep the CAS version so a
    // reload cannot overwrite a preference that another tab changed in the meantime.
    function remember(value) {
      try {
        if (value) sessionStorage.setItem(storageKey, JSON.stringify({value,version,sending}));
        else sessionStorage.removeItem(storageKey);
      } catch { /* Saving to the server also works when browser storage is disabled. */ }
    }
    function remembered() {
      try { return JSON.parse(sessionStorage.getItem(storageKey)); } catch { return null; }
    }
    const same = (left,right) => JSON.stringify(left) === JSON.stringify(right);
    function usable() { return !stopped && active(); }

    async function writePending() {
      while (usable() && pending && !blocked && version !== null) {
        pending = false;
        sending = read();
        remember(sending);
        try {
          const result = await request({version,settings:{boardLayout:sending}});
          if (!Number.isSafeInteger(result.version)) throw Error('PREFERENCES_INVALID');
          if (!usable()) return;
          version = result.version;
          interruptedWrite = null;
          sending = null;
          remember(pending ? read() : null);
        } catch (error) {
          if (!usable()) return;
          pending = true;
          if (interruptedWrite && error.status === 409) {
            // The previous document's keepalive PUT can finish between our GET and PUT.
            const previous=interruptedWrite;
            interruptedWrite=null;
            let latest;
            try { latest=await request(); } catch { /* Retain the local edit, report the conflict below. */ }
            if (!usable()) return;
            if (latest?.version === previous.version+1 && same(latest.settings?.boardLayout,previous.value)) {
              version=latest.version;
              if (same(latest.settings.boardLayout,read())) { pending=false; sending=null; remember(null); }
              continue;
            }
          }
          blocked = true;
          if (error.status === 409 || error.code === 'VERSION_CONFLICT') conflict();
          else failed(error);
        }
      }
    }
    function flush() {
      if (!inFlight && pending && version !== null && !blocked)
        inFlight = writePending().finally(() => { inFlight = null; });
      return inFlight;
    }
    function schedule() {
      if (!usable()) return;
      pending = true;
      remember(read());
      void flush();
    }
    async function load(explicit) {
      if (!usable() || inFlight) return;
      if (explicit) { pending=false; interruptedWrite=null; remember(null); }
      const saved = explicit ? null : remembered();
      try {
        const result = await request();
        if (!usable() || !Number.isSafeInteger(result.version)) return;
        version=result.version;
        blocked=false;
        const server=result.settings?.boardLayout;
        if (!pending && saved?.value && !same(saved.value,server)) {
          apply(saved.value);
          pending=true;
          if (saved.sending && version === saved.version)
            interruptedWrite={version:saved.version,value:saved.sending};
          if (saved.version !== null && version !== saved.version &&
              !(version === saved.version+1 && same(server,saved.sending))) {
            blocked=true; conflict(); return;
          }
        } else if (!pending) {
          remember(null);
          if (server) apply(server);
        }
        await flush();
      } catch (error) {
        if (usable() && (explicit || error.status !== 404)) failed(error);
      }
    }
    async function saveNow() {
      schedule();
      if (loading) await loading;
      await flush();
      return usable() && version !== null && !pending && !blocked;
    }
    return {load(explicit=false) {
      if (!loading) loading = load(explicit).finally(() => { loading = null; });
      return loading;
    }, schedule, saveNow, close() { stopped=true; }};
  }
  // Persist appearance only. Selection, open documents and editable business data stay in their own tab.
  function layout({screen,read,apply,notify}) {
    const company=window.parent?.CWSCompany, identity=company?.get?.();
    if(!identity?.companyId||!identity.email||identity.supportSession||
       window.CWS?.recovery?.isLocalTestMode?.()||window.CWS?.getState?.()?.meta?.fictitious)return;
    const valid=()=>company.get()?.companyId===identity.companyId&&company.get()?.email===identity.email&&!company.get()?.supportSession;
    let last=JSON.stringify(read()),updating=false;
    const prefs=connect({
      storageKey:'cws.layout.pending.'+JSON.stringify([screen,identity.companyId,identity.email]),
      active:valid,read,
      async request(body){
        const res=await company.fetch('/api/preferences?screen='+encodeURIComponent(screen),{
          method:body?'PUT':'GET',keepalive:!!body,cache:'no-store',credentials:'same-origin',
          headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})
        });
        if(!res.ok)throw Object.assign(new Error(),{status:res.status});
        return res.json();
      },
      apply(value){
        if(!value||typeof value!=='object'||Array.isArray(value)||!valid())return;
        updating=true;
        try{apply(value);last=JSON.stringify(read());}finally{updating=false;}
      },
      failed:()=>notify('De persoonlijke weergave kon niet worden gesynchroniseerd.'),
      conflict:()=>{
        notify('Een ander scherm heeft je weergave gewijzigd.');
        const button=document.createElement('button');
        button.type='button';button.className='btn';
        button.style.cssText='position:fixed;right:14px;bottom:14px;z-index:10001';
        button.textContent=({en:'Load saved layout',de:'Gespeicherte Ansicht laden'})[window.CWSLocale?.get?.()]||'Opgeslagen weergave laden';
        button.onclick=async()=>{if(!valid())return;await prefs.load(true);button.remove();};
        document.body.append(button);
      }
    });
    void prefs.load();
    return {changed(){if(updating||!valid())return;const next=JSON.stringify(read());if(next===last)return;last=next;prefs.schedule();}};
  }
  globalThis.CWSScreenPreferences = {connect,layout};
})();
