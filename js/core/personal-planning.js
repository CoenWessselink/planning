/* Personal view preferences. Only the already authorised rows are considered.
   A visit stores comparison values, never a copy of the schedule or its notes. */
(() => {
  const clean = value => String(value ?? '').trim().toLowerCase();
  const list = value => Array.isArray(value) ? value : [];
  const t = (nl,en,de) => ({en,de})[window.CWSLocale?.get?.()] || nl;
  // A pair of inexpensive checksums for detecting changes in rendered task data.
  function stamp(value) {
    const raw = JSON.stringify(value);
    let a = 2166136261, b = 5381;
    for (let i=0; i<raw.length; i++) {
      const n = raw.charCodeAt(i);
      a = Math.imul(a ^ n,16777619);
      b = Math.imul(b,33) ^ n;
    }
    return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
  }
  function owner() {
    const identity = parent.CWSCompany?.get?.() || {};
    const user = window.CWS?.getCurrentUser?.() || {};
    const email = clean(identity.email || user.email);
    const company = identity.companyId || window.CWS?.storageStatus?.companyId;
    if (!company || !email || identity.supportSession || user.supportReadOnly ||
        (identity.email && user.email && clean(user.email)!==email)) return null;
    return {email,key:'cws.personal.v1.'+stamp([company,email,identity.demoSector || ''])};
  }
  function read(key) {
    try {return JSON.parse(localStorage.getItem(key));} catch {return null;}
  }
  function write(key,value) {
    try {localStorage.setItem(key,JSON.stringify(value)); return true;} catch {return false;}
  }
  const notify = message => (parent.UI || window.UI)?.toast?.(message);
  let pref = {};
  function preferences() {
    const key = owner()?.key;
    if (pref.key!==key) pref = key ? {key,favorites:new Set(list(read(key+'.pins')))} : {};
    return pref;
  }
  window.addEventListener('storage',e=>{
    if (e.key===null || e.key===pref.key+'.pins') pref = {};
  });
  const projectKey = item => stamp(String(item?.id ?? item));
  function sort(items) {
    const pins = preferences().favorites;
    if (!pins?.size) return items;
    // Keep the existing sort order within both groups, including filtered views.
    const first = [], rest = [];
    for (const item of items) (pins.has(projectKey(item)) ? first : rest).push(item);
    return first.concat(rest);
  }
  function action(host,name,label,active,handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.personal = name;
    button.className = 'cws-personal-action';
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',label);
    button.title = label;
    button.onclick = event => {
      event.stopPropagation();
      button.closest('dialog')?.close();
      handler();
    };
    host.append(button);
    return button;
  }
  function pin(host,id,render) {
    const {key,favorites} = preferences();
    if (!key || !host || !id) return;
    const token = projectKey(id), pinned = favorites.has(token);
    const title = pinned ? t('Uit favorieten verwijderen','Remove from favorites','Aus Favoriten entfernen') :
      t('Project bovenaan vastzetten','Pin project to top','Projekt oben anheften');
    const button = action(host,'favorite',title,pinned,()=>{
      if (key!==owner()?.key) return;
      const current = preferences().favorites;
      if (current.has(token)) current.delete(token);
      else current.add(token);
      if (!write(key+'.pins',[...current])) notify(t('Alleen in dit venster bewaard.','Saved in this window only.','Nur in diesem Fenster gespeichert.'));
      render();
    });
    const ns = 'http://www.w3.org/2000/svg', star = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
    star.setAttribute('viewBox','0 0 24 24');
    star.setAttribute('aria-hidden','true');
    path.setAttribute('d','M12 2.6l3 6.2 6.9 1-5 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-5-4.8 6.9-1z');
    star.append(path);
    button.append(star);
  }
  function cards(host,render) {
    for (const card of host.querySelectorAll('.mobile-project-card[data-project-id]')) {
      pin(card.querySelector('.mobile-project-nr'),card.dataset.projectId,render);
    }
  }

  let view, mine = false, changes = false;
  function reset() {mine = changes = false;}
  function empty() {
    reset();
    view = null;
    document.getElementById('ganttPersonalTools')?.replaceChildren();
  }
  function active() {return mine || changes;}
  function matches(row) {
    const id = String(row.id);
    return (!mine || view.own.has(id)) && (!changes || view.changed.has(id));
  }
  // For a task assigned solely by dated bookings, the personal day list
  // follows those dates. The Gantt continues to show the full task span.
  function agendaDays(row) {
    return mine ? view?.bookingDates.get(String(row.id)) : undefined;
  }
  function linkedBookings(st,pid) {
    const bookings = new Map(), prefix = 'T:'+pid+':';
    for (const a of list(st.planningAssignments)) {
      if (String(a.projectId)!==String(pid) || a.deleted || a.deletedAt || a.status==='geannuleerd') continue;
      const id = String(a.workItemId ? (String(a.workItemId).startsWith(prefix) ? a.workItemId.slice(prefix.length) : '') : a.ganttTaskId || a.sourceTaskId || '');
      if (!id) continue;
      if (!bookings.has(id)) bookings.set(id,[]);
      bookings.get(id).push(a);
    }
    return bookings;
  }
  function people(row) {
    return [row.resourceId || row.resource,...list(row.employeeIds),...list(row.resourceBookings).map(b=>b.resourceId),
      ...list(row.resourceIds),...list(row.ownerIds)].filter(Boolean).map(String);
  }
  function taskStamp(row,sc,links,meta) {
    return stamp([row.name,row.type,row.department,row.parentId || row.parent,row.taskStatus,row.status,
      row.progress,row.notes,row.feedback,row.why,row.predecessor,row.milestone,row.hours,row.manualHours,
      list(row.taskFileIds).slice().sort(),row.startTime,row.endTime,sc?.start,sc?.end,sc?.workdays,people(row).sort(),people(meta).sort(),meta.workStatus,
      links.map(a=>[a.date,a.startTime,a.endTime,a.hours,a.status,people(a).sort()]).sort()]);
  }
  // An old revision must never acknowledge changes in the live plan.
  function prepare({st,pid,model,scheduleMap,viewing,render,clear}) {
    const account = owner();
    if (!viewing || !account || !pid) {empty(); return;}
    const live = !model._revision && !model._previewOnly;
    const key = account.key+'.visit.'+projectKey(pid);
    if (view?.key!==key || view.live!==live) {
      reset();
      const last = live && read(key);
      view = {key,live,pid,baseline:last?.rows,render,clear};
    }
    const employees = parent.CWS_DayPlanningModel?.resources?.(st) || list(st.settings?.tables?.employees);
    const ids = new Set(employees.filter(r=>(r.type || 'employee')==='employee' &&
      r.active!==false && clean(r.email)===account.email).map(r=>String(r.id)));
    const bookings = live ? linkedBookings(st,pid) : new Map();
    const metadata = live && st.projects?.byId?.[pid]?.planWork?.byId;
    const snapshot = Object.create(null);
    view.own = new Set();
    view.bookingDates = new Map();
    view.changed = new Set();
    view.linked = ids.size>0;
    for (const row of model.rows) {
      if (row.type==='summary' || row.type==='phase') continue;
      const id = String(row.id), links = bookings.get(id) || [], meta = metadata?.['T:'+pid+':'+id] || {};
      const assigned = item=>people(item).some(value=>ids.has(value));
      const bookingsForUser = links.filter(assigned);
      const fullTask = assigned(row) || assigned(meta);
      if (fullTask || bookingsForUser.length) view.own.add(id);
      if (!fullTask && bookingsForUser.length && bookingsForUser.every(a=>/^\d{4}-\d{2}-\d{2}$/.test(a.date))) {
        view.bookingDates.set(id,[...new Set(bookingsForUser.map(a=>a.date))].sort());
      }
      if (!live) continue;
      const rowKey = stamp(id), value = taskStamp(row,scheduleMap[id],links,meta);
      snapshot[rowKey] = value;
      if (view.baseline && view.baseline[rowKey]!==value) view.changed.add(id);
    }
    if (!view.changed.size) changes = false;
    if (live && !document.hidden) {
      view.baseline ||= snapshot;
      const signature = stamp(snapshot);
      if (signature!==view.saved) {
        if (!view.saved) {
          const index = account.key+'.recent', token = projectKey(pid);
          const recent = [token,...list(read(index)).filter(x=>x!==token)];
          // Bound usage even on a shared device with many accessible projects.
          for (const old of recent.slice(32)) {
            try {localStorage.removeItem(account.key+'.visit.'+old);} catch {}
          }
          write(index,recent.slice(0,32));
        }
        if (write(key,{rows:snapshot})) view.saved = signature;
      }
    }
    const tools = document.getElementById('ganttPersonalTools');
    if (tools) {tools.replaceChildren(); controls(tools);}
  }
  function controls(host) {
    if (!view) return;
    const group = document.createElement('div');
    group.className = 'cws-personal-tools';
    host.append(group);
    pin(group,view.pid,view.render);
    const ownLabel = t('Mijn werk','My work','Meine Arbeit');
    const own = action(group,'mine',ownLabel,mine,()=>{
      if (!view) return;
      if (!mine && !view.linked) {
        notify(t('Koppel je account aan een medewerker via het e-mailadres.','Link your account to an employee using the email address.','Verknüpfe dein Konto über die E-Mail-Adresse mit einem Mitarbeiter.'));
        return;
      }
      mine = !mine;
      if (mine) view.clear();
      view.render();
    });
    own.textContent = ownLabel;
    if (view.changed.size) {
      const label = t('Gewijzigd sinds vorig bezoek','Changed since last visit','Seit letztem Besuch geändert');
      const count = view.changed.size;
      const changed = action(group,'changes',label+' ('+count+')',changes,()=>{
        if (!view) return;
        changes = !changes;
        if (changes) view.clear();
        view.render();
      });
      changed.textContent = t('Gewijzigd','Changed','Geändert')+' · '+count;
    }
  }
  function decorate() {
    if (!view?.changed.size) return;
    const label = t('Gewijzigd sinds vorig bezoek','Changed since last visit','Seit letztem Besuch geändert');
    for (const row of document.querySelectorAll('#tableRows tr[data-id], #lanes .lane[data-id], #mobileAgenda [data-agenda-id]')) {
      if (!view.changed.has(row.dataset.id || row.dataset.agendaId)) continue;
      row.dataset.personalChanged = '';
      row.setAttribute('aria-description',label);
      row.title = label;
    }
  }
  window.CWSPersonalPlanning = Object.freeze({sort,pin,cards,prepare,controls,decorate,matches,active,reset,empty,agendaDays,linkedBookings,people});
})();
