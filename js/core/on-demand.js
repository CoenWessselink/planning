/* Each page owns one fixed, inert list of same-origin dependencies and its entry point. */
(() => {
  'use strict';
  const assets = document.getElementById('cws-on-demand');
  const name = assets.dataset.api;
  if (!['CWSBoardGrid', 'CWSSmartImport'].includes(name) || window[name]) return;
  const scripts = [...assets.content.querySelectorAll('script[src]')];
  const entry = scripts.pop();
  // Publication and the editor share these modules. Excel captures the fields
  // object at evaluation time, so don't evaluate it after a failed fields load.
  const publication = scripts.filter(item => item.hasAttribute('data-publication'));
  const remaining = scripts.filter(item => !item.hasAttribute('data-publication'));
  const button = name === 'CWSSmartImport' && document.getElementById('workspaceImport');
  const loaded = new Map();
  const failure = 'Laden mislukt. Probeer het opnieuw.';
  window.CWSLocale?.register({[failure]:{en:'Loading failed. Try again.',de:'Laden fehlgeschlagen. Bitte erneut versuchen.'}});
  function load(item) {
    if (loaded.has(item)) return loaded.get(item);
    const url = new URL(item.getAttribute('src'), document.baseURI);
    if (url.origin !== location.origin) throw new Error('Invalid asset origin');
    const pending = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.async = false; // parallel downloads, execution in template order
      script.src = url.href;
      script.onload = () => resolve();
      script.onerror = () => { script.remove(); loaded.delete(item); reject(new Error('Asset unavailable')); };
      document.head.appendChild(script);
    });
    loaded.set(item,pending);
    return pending;
  }
  async function preparePublication() {
    await Promise.all(publication.map(async item => {
      await load(item);
      if (!window[item.dataset.publication]) {
        loaded.delete(item);
        throw new Error('Missing publication dependency');
      }
    }));
  }
  let pending;
  function launch(method,args) {
    if (pending) return pending;
    const context = window.CWSCompany || window.parent.CWSCompany;
    const company = context?.get?.()?.companyId;
    const frame = window.frameElement;
    pending = (async () => {
      try {
        if (publication.length) await preparePublication();
        await Promise.all(remaining.map(load));
        await load(entry);
        if (window[name] === proxy) { loaded.delete(entry); throw new Error('Missing entry point'); }
        if (button) button.removeEventListener('click',proxy.open);
      } catch {
        window.alert(window.CWSLocale?.t(failure) || failure);
        return;
      }
      if (frame && frame.contentWindow !== window || context?.get?.()?.companyId !== company) return;
      return window[name][method](...args);
    })().finally(() => { pending = null; });
    return pending;
  }
  const proxy = { open: (...args) => launch('open',args) };
  if (publication.length) proxy.preparePublication = async () => {
    try { await preparePublication(); }
    catch { throw new Error(window.CWSLocale?.t(failure) || failure); }
  };
  if (name === 'CWSSmartImport') {
    proxy.undo = (...args) => launch('undo',args);
    // The legacy Excel dialog uses the same deterministic hour parser. Load
    // its model before showing that dialog, without opening the new wizard.
    proxy.prepare = () => Promise.all(scripts.map(load));
  }
  window[name] = proxy;
  if (button) button.addEventListener('click',proxy.open);
})();
