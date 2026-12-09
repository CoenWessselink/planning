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
  globalThis.CWSScreenPreferences = {connect};
})();
