/* One modal for destructive actions, including requests from the workspace frame.
   All user-provided names and descriptions are rendered as text. */
(() => {
  'use strict';
  const word = (nl,en,de) => ({nl,en,de})[window.CWSLocale?.get()] || nl;
  const titles = {
    project: ['Project verwijderen?', 'Delete project?', 'Projekt löschen?'],
    projects: ['Projecten verwijderen?', 'Delete projects?', 'Projekte löschen?'],
    task: ['Taak verwijderen?', 'Delete task?', 'Aufgabe löschen?'],
    phase: ['Fase verwijderen?', 'Delete phase?', 'Phase löschen?'],
    selection: ['Selectie verwijderen?', 'Delete selection?', 'Auswahl löschen?'],
    department: ['Afdeling verwijderen?', 'Remove department?', 'Abteilung entfernen?'],
    employee: ['Medewerker verwijderen?', 'Remove employee?', 'Mitarbeiter entfernen?'],
    machine: ['Machine verwijderen?', 'Remove machine?', 'Maschine entfernen?'],
    resource: ['Middel verwijderen?', 'Remove resource?', 'Ressource entfernen?'],
    row: ['Rij verwijderen?', 'Delete row?', 'Zeile löschen?'],
    column: ['Kolom verwijderen?', 'Delete column?', 'Spalte löschen?'],
    template: ['Template verwijderen?', 'Delete template?', 'Vorlage löschen?'],
    role: ['Rol verwijderen?', 'Delete role?', 'Rolle löschen?'],
    file: ['Bestand verwijderen?', 'Delete file?', 'Datei löschen?'],
    logo: ['Logo verwijderen?', 'Delete logo?', 'Logo löschen?'],
    trip: ['Rit verwijderen?', 'Delete trip?', 'Fahrt löschen?'],
    item: ['Verwijderen?', 'Delete?', 'Löschen?']
  };
  let active, clearNotice;
  function ask({kind, title, name, message, confirmLabel, owner = window} = {}) {
    if (active) return Promise.resolve(false);
    const dialog = document.createElement('dialog');
    active = dialog;
    const origin = owner.document;
    const version = window.CWS?.getState?.()?.meta;
    const company = window.CWSCompany?.get?.()?.companyId;
    dialog.className = 'cws-delete-dialog';
    dialog.setAttribute('role','alertdialog');
    dialog.setAttribute('aria-labelledby','cws-delete-title');
    dialog.setAttribute('aria-describedby','cws-delete-name cws-delete-detail');
    dialog.innerHTML = `
      <div class="cws-delete-body">
        <div class="cws-delete-heading">
          <span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" width="23" height="23"><path d="M3 6h18M9 6V3h6v3m4 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6m5 4v7m4-7v7"/></svg></span>
          <h2 id="cws-delete-title"></h2>
        </div>
        <div id="cws-delete-name" dir="auto"></div>
        <p id="cws-delete-detail"></p>
      </div>
      <div class="cws-delete-actions">
        <button type="button" data-delete-cancel autofocus></button>
        <button type="button" data-delete-confirm></button>
      </div>`;
    dialog.querySelector('h2').textContent = title || word(...(titles[kind] || titles.item));
    dialog.querySelector('#cws-delete-name').textContent = name || '';
    dialog.querySelector('p').textContent = message || '';
    const cancel = dialog.querySelector('[data-delete-cancel]');
    const confirm = dialog.querySelector('[data-delete-confirm]');
    cancel.textContent = word('Annuleren','Cancel','Abbrechen');
    confirm.textContent = confirmLabel || word('Verwijderen','Delete','Löschen');
    return new Promise(resolve => {
      const finish = approved => {
        if (active !== dialog) return;
        active = null;
        dialog.close();
        dialog.remove();
        owner.removeEventListener('pagehide', dismiss);
        if (approved && (owner.closed || origin !== owner.document ||
            version !== window.CWS?.getState?.()?.meta ||
            company !== window.CWSCompany?.get?.()?.companyId)) {
          window.UI?.toast(word('De gegevens zijn gewijzigd. Controleer je selectie.','Data changed. Check your selection.','Die Daten haben sich geändert. Auswahl prüfen.'));
          return resolve(false);
        }
        resolve(approved);
      };
      const dismiss = () => finish(false);
      owner.addEventListener('pagehide', dismiss, {once:true});
      dialog.oncancel = event => {event.preventDefault(); dismiss();};
      dialog.onclose = dismiss;
      dialog.onkeydown = event => event.stopPropagation();
      cancel.onclick = dismiss;
      confirm.onclick = () => finish(true);
      document.body.append(dialog);
      dialog.showModal();
      cancel.focus({preventScroll:true});
    });
  }

  // Never apply a later history entry through a stale undo button.
  function undo(message, restore, owner = window) {
    clearNotice?.();
    const version = window.CWS?.getState?.()?.meta;
    const origin = owner.document;
    const card = document.createElement('div');
    card.className = 'cws-delete-notice';
    card.setAttribute('role','status');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = word('Ongedaan maken','Undo','Rückgängig');
    button.onclick = () => {
      close();
      if (owner.closed || origin !== owner.document || version !== window.CWS?.getState?.()?.meta) return;
      restore();
    };
    card.append(message, button);
    document.body.append(card);
    const unsub = window.CWS?.subscribe?.(() => {
      if (version !== window.CWS.getState()?.meta) close();
    });
    function close() {
      if(clearNotice===close) clearNotice=null;
      card.remove(); unsub?.(); clearTimeout(timer);
      owner.removeEventListener('pagehide',close);
    }
    clearNotice=close;
    owner.addEventListener('pagehide',close,{once:true});
    const timer=setTimeout(close,7500);
  }
  window.CWSDelete = {ask, undo};
})();
