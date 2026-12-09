/* Each instance belongs to one authenticated user, company and mounted screen. */
(() => {
  function connect({request, active, read, apply, conflict, failed}) {
    let version = null, pending = false, writing = false, stopped = false, blocked = false, timer;
    function usable() { return !stopped && active(); }
    let inFlight = null;
    let loading = null;
    function flush() {
      if (!inFlight) inFlight = writePending().finally(() => { inFlight = null; });
      return inFlight;
    }
    async function writePending() {
      if (!usable() || version === null || blocked || writing || !pending) return;
      pending = false;
      writing = true;
      try {
        const result = await request({version, settings: {boardLayout: read()}});
        if (!Number.isSafeInteger(result.version)) throw Error('PREFERENCES_INVALID');
        if (usable()) version = result.version;
      } catch (error) {
        if (usable()) {
          pending = true;
          blocked = true;
          if (error.status === 409 || error.code === 'VERSION_CONFLICT') conflict();
          else failed(error);
        }
      } finally {
        writing = false;
        if (usable() && pending && !blocked) schedule();
      }
    }
    function schedule() {
      if (!usable()) return;
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(flush, 300);
    }
    async function load(explicit = false) {
      if (!usable() || writing) return;
      if (explicit) { clearTimeout(timer); pending = false; }
      try {
        const result = await request();
        if (!usable() || !Number.isSafeInteger(result.version)) return;
        version = result.version;
        blocked = false;
        if (!pending && result.settings?.boardLayout) apply(result.settings.boardLayout);
        if (pending) await flush();
      } catch (error) {
        if (usable() && (explicit || error.status !== 404)) failed(error);
      }
    }
    async function saveNow() {
      schedule();
      if (loading) await loading;
      if (inFlight) await inFlight;
      if (pending && !blocked) await flush();
      return usable() && version !== null && !pending && !blocked;
    }
    return {load(explicit) {
      if (!loading) loading = load(explicit).finally(() => { loading = null; });
      return loading;
    }, schedule, saveNow, close() { stopped = true; clearTimeout(timer); }};
  }
  globalThis.CWSScreenPreferences = {connect};
})();
