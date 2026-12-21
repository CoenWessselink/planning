/* Gantt stores only opaque file IDs. Metadata, previews and downloads always go
   through the authenticated project/file API and never enter a task snapshot. */
(() => {
  'use strict';
  const t = (nl, en, de) => ({en, de}[window.CWSLocale?.get?.()] || nl);
  const el = (host, tag, text, css) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (css) node.className = css;
    host.append(node);
    return node;
  };
  function button(host, title, action) {
    const node = el(host, 'button', title);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  const clean = ids => Array.isArray(ids) ? [...new Set(ids.filter(id =>
    typeof id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id)))] : [];

  function mount(host, {projectId, fileIds, guest, editable = false} = {}) {
    const api = parent.CWSCompany, identity = api?.get?.();
    if (!projectId || !identity?.companyId || !identity.email || guest || api.planningOnly() ||
        identity.supportSession || identity.demoSession || parent.document.body.dataset.companyBlocked === 'true') return;
    const canLink = editable && ['planner', 'admin'].includes(identity.company.role);
    const selected = new Set(clean(fileIds)), library = new Map(), choices = new Set();
    if (!selected.size && !canLink) return;
    const shell = el(host, 'details', '', 'cws-task-files');
    const heading = el(shell, 'summary', t('Tekeningen, foto’s en documenten', 'Drawings, photos and documents', 'Zeichnungen, Fotos und Dokumente'));
    const list = el(shell, 'div', '', 'ctf-linked');
    const notice = el(shell, 'p');
    notice.setAttribute('role','status');
    let draft, browser, candidates, more, upload, picker, wait = false;
    const active = () => shell.isConnected && api.get() === identity && !api.planningOnly() &&
      parent.document.body.dataset.companyBlocked !== 'true' &&
      (!host.closest('dialog') || host.closest('dialog').open) &&
      (!host.closest('#modalBack') || host.closest('#modalBack').classList.contains('show'));
    const failure = () => {
      if (active()) notice.textContent = t('Bestand niet beschikbaar. Controleer je verbinding en toegangsrechten.',
        'File unavailable. Check your connection and permissions.', 'Datei nicht verfügbar. Verbindung und Zugriffsrechte prüfen.');
    };

    async function request(params, options = {}) {
      if (!active()) throw Error('Inactive task');
      const response = await api.fetch('/api/files?' + new URLSearchParams({...params, projectId}), {
        ...options, cache: 'no-store', credentials: 'same-origin', redirect: 'error'
      });
      if (!active() || !response.ok) throw Error('File request rejected');
      return response;
    }

    async function documents(params) {
      const result = await (await request(params)).json();
      if (!active() || result.companyId !== identity.companyId) throw Error('Company changed');
      for (const file of result.files) if (file.projectId === projectId) library.set(file.id, file);
      return result;
    }

    async function open(file, control, preview) {
      control.disabled = true;
      try {
        const response = await request({id: file.id, ...(preview ? {preview:1} : {})});
        if (response.headers.get('X-CWS-Company') !== identity.companyId) throw Error('Company changed');
        const blob = await response.blob();
        if (!active() || !control.isConnected) return;
        if (preview) {
          if (!/^image\/(png|jpeg|webp)$/.test(blob.type)) throw Error('Unsupported preview');
          const picture = el(control.closest('.ctf-item'), 'img');
          picture.alt = file.name;
          const url = URL.createObjectURL(blob);
          picture.onload = picture.onerror = () => URL.revokeObjectURL(url);
          picture.src = url;
          control.remove();
          return;
        }
        // Download from the shell so WebKit keeps the Gantt frame open.
        const link = parent.document.createElement('a');
        const url = parent.URL.createObjectURL(blob);
        link.href = url;
        link.download = file.name;
        link.hidden = true;
        parent.document.body.append(link);
        try { link.click(); }
        finally { link.remove(); parent.setTimeout(() => parent.URL.revokeObjectURL(url), 30000); }
      } catch { failure(); }
      finally { control.disabled = false; }
    }

    function change(file, linked) {
      if (!canLink || !active() || file.projectId !== projectId) return;
      if (linked) selected.add(file.id);
      else selected.delete(file.id);
      draft.value = JSON.stringify([...selected]);
      draft.dispatchEvent(new Event('input',{bubbles:true}));
      notice.textContent = t('Sla de taak op om de koppelingen te bewaren.', 'Save the task to keep your links.', 'Aufgabe speichern, um die Verknüpfungen zu übernehmen.');
      render();
    }

    function item(container, file, linked) {
      const row = el(container, 'div', '', 'ctf-item');
      const info = el(row, 'div', '', 'ctf-info');
      el(info, 'b', file.name);
      el(info, 'small', [file.type.toUpperCase(), file.revision, Math.ceil(file.sizeBytes / 1024) + ' kB'].filter(Boolean).join(' · '));
      const tools = el(row, 'div', '', 'ctf-actions');
      if (linked) {
        if (/^image\/(png|jpeg|webp)$/.test(file.contentType))
          button(tools, t('Bekijken','Preview','Ansehen'), e => open(file, e.currentTarget, true));
        button(tools, t('Downloaden','Download','Herunterladen'), e => open(file, e.currentTarget, false));
      }
      if (canLink) button(tools, linked ? t('Ontkoppelen','Unlink','Verknüpfung lösen') :
        t('Koppelen','Link','Verknüpfen'), () => change(file, !linked));
    }

    function render() {
      list.replaceChildren();
      for (const id of selected) if (library.has(id)) item(list, library.get(id), true);
      if (!canLink) {
        if (!list.childElementCount) shell.remove();
        return;
      }
      candidates.replaceChildren();
      for (const id of choices) if (!selected.has(id)) item(candidates, library.get(id), false);
      if (!candidates.childElementCount) el(candidates, 'p', t('Geen andere bestanden op deze pagina.', 'No other files on this page.', 'Keine weiteren Dateien auf dieser Seite.'));
    }

    async function loadLinks() {
      if (!selected.size) { render(); return; }
      notice.textContent = t('Bestanden ophalen…','Loading files…','Dateien werden geladen…');
      try {
        const ids = [...selected];
        for (let i=0; i<ids.length; i+=100) await documents({linkedIds:ids.slice(i, i+100).join(','),limit:100});
        if (active()) { notice.textContent = ''; render(); }
      } catch { failure(); }
    }

    if (canLink) {
      // The normal form-draft guard can restore IDs after a reload. Binary
      // data and document titles are deliberately excluded from the draft.
      draft = el(shell, 'textarea');
      draft.id = 'mTaskFileIds';
      draft.hidden = true;
      draft.value = JSON.stringify([...selected]);
      draft.addEventListener('input', () => {
        if (draft.value === JSON.stringify([...selected])) return;
        let restored;
        try { restored = clean(JSON.parse(draft.value)); } catch { return; }
        selected.clear();
        restored.forEach(id => selected.add(id));
        shell.open = true;
        void loadLinks();
      });
      browser = el(shell, 'details', '', 'ctf-picker');
      el(browser, 'summary', t('Projectbestand koppelen of uploaden','Link or upload a project file','Projektdatei verknüpfen oder hochladen'));
      const uploadBox = el(browser, 'div', '', 'ctf-upload');
      uploadBox.hidden = true;
      const label = el(uploadBox, 'label', t('Foto of bestand toevoegen','Add photo or file','Foto oder Datei hinzufügen'));
      picker = el(label, 'input');
      picker.type = 'file';
      picker.accept = '.pdf,.png,.jpeg,.jpg,.webp,.csv,.txt,.json,.xls,.xlsx,.doc,.docx,.ifc,.step,.stp,.nc,.nc1,.dxf,.dwg,.zip';
      const note = el(uploadBox, 'small');
      upload = button(uploadBox, t('Uploaden voor het hele bedrijf','Upload for the whole company','Für das ganze Unternehmen hochladen'), async () => {
        const file = picker.files[0];
        if (!file || wait || !active()) return;
        wait = true;
        upload.disabled = picker.disabled = true;
        notice.textContent = t('Uploaden…','Uploading…','Wird hochgeladen…');
        try {
          const response = await request({name:file.name, audience:'company', category:/\.(pdf|dwg|dxf|ifc|step|stp)$/i.test(file.name)?'tekening':'overig'},
            {method:'POST', body:file, headers:{'Content-Type':file.type || 'application/octet-stream'}});
          const {file:created} = await response.json();
          if (!active() || created?.projectId !== projectId) return;
          picker.value = '';
          library.set(created.id, created);
          choices.add(created.id);
          change(created, true);
          browser.open = false;
        } catch {
          if (active()) notice.textContent = t('Upload mislukt. Controleer bestandstype, grootte en beschikbare opslag.',
            'Upload failed. Check file type, size and free space.', 'Upload fehlgeschlagen. Dateityp, Größe und verfügbaren Speicher prüfen.');
        } finally {
          wait = false;
          picker.disabled = false;
          upload.disabled = !picker.files.length;
        }
      });
      upload.disabled = true;
      picker.onchange = () => { upload.disabled = !picker.files.length; };
      candidates = el(browser, 'div', '', 'ctf-candidates');
      let offset = 0;
      async function loadPage() {
        more.disabled = true;
        try {
          const result = await documents({offset,limit:40});
          if (!active()) return;
          for (const file of result.files) if (file.projectId === projectId) choices.add(file.id);
          offset += result.files.length;
          more.hidden = !result.hasMore;
          uploadBox.hidden = !result.canUpload;
          note.textContent = t('Uploads blijven ook bij annuleren in de projectmap.', 'Uploads stay in the project folder even if you cancel.',
            'Uploads bleiben auch nach dem Abbrechen im Projektordner.') + ' ' + (result.maxFileBytes/1048576) + ' MB max.';
          render();
        } catch { failure(); }
        finally { more.disabled = false; }
      }
      more = button(browser, t('Meer bestanden','More files','Weitere Dateien'), loadPage);
      browser.ontoggle = () => { if (browser.open && !offset && !more.disabled) void loadPage(); };
    }
    shell.open = selected.size > 0;
    if (selected.size) void loadLinks();
    return {
      busy() {
        if (wait) heading.scrollIntoView({block:'nearest'});
        return wait;
      },
      commit(row) {
        if (canLink && draft.value !== JSON.stringify(clean(fileIds))) row.taskFileIds = [...selected];
      }
    };
  }
  window.CWSTaskFiles = Object.freeze({mount});
})();
