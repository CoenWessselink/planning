/* One personal desktop preference. Never copy or re-enable a module's commands:
   the module remains responsible for authorization, editing and keyboard shortcuts. */
(() => {
  'use strict';
  const frame = document.getElementById('appFrame');
  if (!frame) return;
  const t = (nl,en,de) => ({en,de})[window.CWSLocale?.get?.()] || nl;
  const endpoint = '/api/preferences?screen=simple-tools';
  let compact = false, version, account, edited = false;
  function identity() {
    const company = window.CWSCompany?.get?.();
    if (!company?.companyId || !company.email || company.demoSession || company.supportSession ||
        window.CWSDemo?.isActive?.() || window.CWSCompany?.planningOnly?.() || window.CWS?.getCurrentUser?.()?.supportReadOnly ||
        window.CWS?.recovery?.isLocalTestMode?.() || document.body.dataset.companyBlocked === 'true') return;
    return JSON.stringify([company.companyId,company.email]);
  }

  function restore(doc) {
    doc.documentElement.removeAttribute('data-simple-tools');
    doc.querySelector('[data-simple-expand]')?.remove();
    doc.getElementById('simpleToolbar')?.removeAttribute('id');
  }
  function mount() {
    const doc = frame.contentDocument;
    if (!doc?.body || !new URL(doc.URL).pathname.startsWith('/layers/')) return;
    const root = doc.documentElement;
    if (!compact) return restore(doc);
    const bar = doc.querySelector('.r02-project-actions, #ganttActions, .cap-tools .cap-toolrow');
    // Planboard re-renders its header on every edit. Reuse its native More button.
    if (!bar && !doc.querySelector('[data-cp-module="afdelingsplanning"]')) return;
    if (!doc.querySelector('link[data-simple-style]')) {
      const css = doc.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/css/simple-tools-r16.css?v=20261221-r16';
      css.dataset.simpleStyle = '';
      css.onerror = ()=>{restore(doc); css.remove();};
      doc.head.append(css);
    }
    if (root.hasAttribute('data-simple-tools')) return;
    root.dataset.simpleTools = 'basic';
    if (!bar) return;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.dataset.simpleExpand = '';
    const toolbar = bar.closest('#ganttToolbar,.cap-tools') || bar;
    if (!toolbar.id) toolbar.id = 'simpleToolbar';
    button.setAttribute('aria-controls',toolbar.id);
    function expand(open) {
      root.dataset.simpleTools = open ? 'all' : 'basic';
      button.setAttribute('aria-expanded',String(open));
      button.textContent = open ? t('Minder acties','Fewer actions','Weniger Aktionen') :
        t('Meer acties','More actions','Weitere Aktionen');
    }
    expand(false);
    button.addEventListener('click',()=>expand(root.dataset.simpleTools !== 'all'));
    bar.append(button);
  }

  function apply(value) {
    compact = value;
    mount();
    window.dispatchEvent(new CustomEvent('cws:simple-tools-change',{detail:{enabled:compact}}));
  }
  async function request(body) {
    if (!account || identity() !== account) throw Error('MISSING_ACCOUNT');
    const res = await window.CWSCompany.fetch(endpoint,{
      method:body?'PUT':'GET',cache:'no-store',credentials:'same-origin',
      ...(body ? {headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify(body)} : {})
    });
    if (!res.ok) throw Object.assign(Error('PREFERENCES_FAILED'),{status:res.status});
    const result = await res.json();
    if (identity() !== account || !Number.isSafeInteger(result.version)) throw Error('INVALID_ACCOUNT');
    version = result.version;
    return result.settings?.boardLayout?.simple === true;
  }
  async function load() {
    account = identity();
    if (!account) return;
    try {
      const value = await request();
      if (!edited) apply(value);
    } catch { /* Leave the standard toolbar intact. Retry reading on an explicit edit. */ }
  }
  const ready = new Promise(resolve => {
    if (document.body.dataset.cwsReady === 'true') return resolve();
    const observer = new MutationObserver(()=>{
      if (document.body.dataset.cwsReady !== 'true') return;
      observer.disconnect();
      resolve();
    });
    observer.observe(document.body,{attributes:true,attributeFilter:['data-cws-ready']});
  }).then(load);
  frame.addEventListener('load',mount);

  // Serialize quick switches so a late response cannot revert the last choice.
  let pending = ready;
  function setEnabled(value) {
    edited = true;
    const next = value === true;
    apply(next);
    pending = pending.then(async()=>{
      if (!account || identity() !== account || compact !== next) return false;
      try {
        if (version === undefined) await request();
        await request({version,settings:{boardLayout:{simple:next}}});
        return true;
      } catch (error) {
        if (error.status === 409) {
          try {
            const saved = await request();
            if (next === saved) return true;
          } catch { /* Keep the local choice until the next successful read. */ }
        }
        if (compact === next && identity() === account) window.UI?.toast?.(t(
          'De werkbalkkeuze geldt nu alleen in dit tabblad. Kies opnieuw om te synchroniseren.',
          'The toolbar choice applies to this tab only. Select again to sync.',
          'Die Werkzeugleiste gilt nur für diesen Tab. Zum Synchronisieren erneut wählen.'));
        return false;
      }
    });
    return pending;
  }
  window.CWSSimpleToolsR16 = Object.freeze({setEnabled,enabled:()=>compact,ready:()=>ready});
})();
