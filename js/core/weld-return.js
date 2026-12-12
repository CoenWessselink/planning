// Display-only handoff. No opener, credentials, permanent state or server write.
(() => {
  'use strict';
  const language = navigator.language.split('-')[0];
  const words = {
    nl: ['Open de oorspronkelijke planning om de terugmelding te controleren.', 'Status getoond in Planning. Je kunt dit venster sluiten.'],
    en: ['Open the original schedule to check the status.', 'Status displayed in Planning. You can close this window.'],
    de: ['Öffnen Sie den ursprünglichen Plan, um die Rückmeldung zu prüfen.', 'Status in Planning angezeigt. Sie können dieses Fenster schließen.']
  };
  const labels = words[language] || words.en;
  document.documentElement.lang = words[language] ? language : 'en';
  const result = document.querySelector('[data-weld-result]');
  result.textContent = labels[0];
  const match = /^#([a-f0-9]{64})\.(conform|defect|repaired|review|pending)$/.exec(location.hash);
  history.replaceState(null, '', location.pathname);
  if (!match || !window.BroadcastChannel) return;
  const channel = new BroadcastChannel('cws-weld-' + match[1]);
  const release = () => channel.close();
  channel.onmessage = event => {
    if (event.origin !== location.origin || event.data !== 'displayed') return;
    result.textContent = labels[1];
    release();
  };
  channel.postMessage(match[2]);
  setTimeout(release, 10000);
  addEventListener('pagehide', release, {once:true});
})();
