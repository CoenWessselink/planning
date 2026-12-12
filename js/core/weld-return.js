// The return tab is independent of window.opener. No account data, inspection
// identifiers, approvals or status messages are written to client storage.
const sites = new Map([
  ['https://planning-cop.pages.dev','cop'],
  ['https://r05-staging.planning-cop.pages.dev','stage'],
  ['https://app.cws-planning.nl','nl'],
  ['https://app.cws-planning.com','com']
]);
const copy = {
  nl: ['Terugmelding via WeldInspectPro mogelijk.','Wacht op terugmelding uit WeldInspectPro.','Geen actuele terugmelding. Open de inspectie opnieuw.','Conform','Afwijking','Controle nodig','Gerepareerd, controle nodig','Nog niet beoordeeld','Controleer de bron. Geen automatische vrijgave.','Terugmelding getoond in Planning. Dit venster mag dicht.','Geen bijbehorend scherm geopend in Planning.'],
  en: ['Inspection status can be returned from WeldInspectPro.','Waiting for WeldInspectPro.','No current status. Reopen the inspection.','Conforming','Defect','Review required','Repaired, review required','Not assessed','Check the source. No automatic release.','Status shown in Planning. You can close this tab.','No matching view open in Planning.'],
  de: ['Rückmeldung über WeldInspectPro möglich.','Warten auf WeldInspectPro.','Kein aktueller Status. Prüfung erneut öffnen.','Konform','Abweichung','Prüfung erforderlich','Repariert, Prüfung erforderlich','Noch nicht bewertet','Quelle prüfen. Keine automatische Freigabe.','Status in Planning angezeigt. Sie können das Fenster schließen.','Kein passendes Fenster in Planning geöffnet.']
};
const statuses = new Map([['conform',3],['defect',4],['review',5],['repaired',6],['pending',7]]);
const lifetime = 15 * 60 * 1000;

export function bindInspectionReturn({link, url, lang, identity, signal}) {
  const site = sites.get(location.origin);
  const company = identity();
  if (!site || !company || !window.BroadcastChannel || !crypto.subtle || !crypto.randomUUID || signal.aborted) return;
  const labels = copy[lang] || copy.nl;
  const output = document.createElement('small');
  output.dataset.weldFeedback = '';
  output.setAttribute('role','status');
  output.style.display = 'block';
  output.textContent = labels[0];
  link.after(output);
  let stop = () => {};
  const observer = new MutationObserver(() => {
    if (!link.isConnected) dispose();
  });
  const dispose = () => {
    stop();
    observer.disconnect();
    output.remove();
    link.removeEventListener('click', start);
  };
  observer.observe(link.closest('dialog') || link.parentElement,{childList:true,subtree:true});
  link.closest('dialog')?.addEventListener('close',dispose,{once:true,signal});
  signal.addEventListener('abort',dispose,{once:true});
  function start(event) {
    if (event.defaultPrevented || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey || link.href !== url || company !== identity()) return;
    event.preventDefault();
    stop();
    const ticket = crypto.randomUUID();
    let active = true, channel;
    const end = Date.now()+lifetime;
    const timer = setTimeout(() => { stop(); output.textContent = labels[2]; }, lifetime);
    stop = () => {active = false; clearTimeout(timer); channel?.close();};
    output.textContent = labels[1];
    const parts = new URL(url).pathname.toLowerCase().split('/');
    const key = [ticket,parts[2],parts[4]].join('/');
    crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)).then(digest => {
      if (!active) return;
      const name = [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
      channel = new BroadcastChannel('cws-weld-'+name);
      channel.onmessage = ({data}) => {
        if (!active || !link.isConnected || Date.now() >= end || company !== identity() || link.href !== url || !statuses.has(data)) return;
        channel.postMessage('received');
        stop();
        output.textContent = 'WeldInspectPro · '+labels[statuses.get(data)]+' · '+new Date().toLocaleTimeString(lang)+' · '+labels[8];
      };
    }).catch(() => { if (active) {stop();output.textContent = labels[2];} });
    window.open(url+'#cws-planning='+site+'.'+ticket,'_blank','noopener,noreferrer');
  }
  link.addEventListener('click',start);
}

function deliver() {
  const match = /^#([a-f0-9]{64})\.([a-z]+)$/.exec(location.hash);
  history.replaceState(null,'',location.pathname);
  const labels = copy[navigator.language.slice(0,2)] || copy.nl;
  const result = document.querySelector('[data-weld-result]');
  result.textContent = labels[10];
  if (!match || !statuses.has(match[2]) || !sites.has(location.origin) || !window.BroadcastChannel) return;
  const channel = new BroadcastChannel('cws-weld-'+match[1]);
  const timer = setTimeout(() => channel.close(), 4000);
  channel.onmessage = ({data}) => {
    if (data !== 'received') return;
    clearTimeout(timer);
    result.textContent = labels[9];
    channel.close();
    window.close();
  };
  channel.postMessage(match[2]);
}
if (document.querySelector('[data-weld-result]')) deliver();
