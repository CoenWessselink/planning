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
        user.active===false || user.active===0 || window.CWS?.storageStatus?.accessMissing ||
        window.CWS?.storageStatus?.projectAccessChanged || parent.document?.body?.dataset.companyBlocked==='true' ||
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
  // Preferences contain opaque R15 comparison tokens only. Company.fetch supplies
  // the current tenant/identity headers; never fall back to an unscoped request.
  const valid = value => typeof value==='string' && /^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(value);
  const tokens = value => list(value).filter(valid);
  function online(key) {
    const identity = parent.CWSCompany?.get?.(), user = window.CWS?.getCurrentUser?.();
    const status = window.CWS?.storageStatus;
    return key && key===owner()?.key && identity?.companyId && identity.email &&
      user?.email && user.active!==false && !user.supportSessionId &&
      !identity.demoSector && !identity.demoSession && !parent.CWSDemo &&
      !window.CWS?.recovery?.isLocalTestMode?.() && !window.CWS?.getState?.()?.meta?.fictitious &&
      !status?.projectAccessChanged && (!status?.companyId || status.companyId===identity.companyId) &&
      parent.document?.body?.dataset.companyBlocked!=='true' && typeof parent.CWSCompany.fetch==='function';
  }
  async function request(key,screen,body) {
    if (!online(key)) throw Error('Inactive account');
    const data = body && JSON.stringify(body);
    // All values are checked ASCII tokens. Bound writes below the API and keepalive limits.
    if (data && data.length>64000) throw Error('Preference too large');
    const response = await parent.CWSCompany.fetch('/api/preferences?screen='+screen,{
      method:data?'PUT':'GET',credentials:'same-origin',cache:'no-store',
      ...(data?{headers:{'Content-Type':'application/json'},body:data,keepalive:true}:{})
    });
    const result = await response.json();
    if (!online(key) || !response.ok || !Number.isSafeInteger(result.version) || result.version<0)
      throw Object.assign(Error('Preference unavailable'),{conflict:response.status===409 && result.code==='VERSION_CONFLICT'});
    return result;
  }

  let pref = {};
  const equal = (a,b) => a.size===b.size && [...a].every(token=>b.has(token));
  function refreshPins(p) {
    if (p!==pref || p.key!==owner()?.key) return;
    if (p.host?.isConnected!==false) p.render?.();
    if (typeof window.dispatchEvent==='function') window.dispatchEvent(new Event('cws:favorites-changed'));
  }
  // Diff against the last confirmed state. The first run imports existing R15
  // pins; later an unpin on a different device cannot be undone by stale storage.
  async function syncPins(p) {
    const key=p.key;
    for (let attempt=0;attempt<4 && p===pref && online(key);attempt++) {
      const current=await request(key,'personal-favorites');
      if (p!==pref || !online(key)) return;
      const remote=new Set(tokens(current.settings?.favorites));
      const desired=new Set(remote);
      for (const token of p.base) if (!p.favorites.has(token)) desired.delete(token);
      for (const token of p.favorites) if (!p.base.has(token)) desired.add(token);
      const changed=!equal(desired,p.favorites);
      p.favorites=desired;
      p.base=remote;
      write(key+'.pins.base',[...remote]);
      write(key+'.pins',[...desired]);
      if (changed) refreshPins(p);
      if (equal(remote,p.favorites)) return;
      const sent=new Set(p.favorites);
      try {
        await request(key,'personal-favorites',{version:current.version,settings:{favorites:[...sent]}});
      } catch (error) {
        if (error.conflict) continue;
        throw error;
      }
      if (p!==pref || !online(key)) return;
      p.base=sent;
      write(key+'.pins.base',[...sent]);
      if (equal(sent,p.favorites)) return;
    }
    if (p===pref && !equal(p.base,p.favorites)) throw Error('Concurrent preference updates');
  }
  function refresh() {
    const p=pref;
    if (!online(p.key)) return;
    if (!p.busy) p.busy=syncPins(p).catch(()=>{
      if (p===pref && online(p.key) && !equal(p.base,p.favorites)) notify(t(
        'Favorieten worden later opnieuw gesynchroniseerd.','Favorites will sync again later.','Favoriten werden später erneut synchronisiert.'));
    }).finally(()=>{p.busy=null;});
    return p.busy;
  }
  function preferences() {
    const key = owner()?.key;
    if (pref.key!==key) {
      pref = key ? {key,favorites:new Set(tokens(read(key+'.pins'))),base:new Set(tokens(read(key+'.pins.base')))} : {};
      if (key) void refresh();
    }
    return pref;
  }
  window.addEventListener('storage',e=>{
    if (!pref.key || pref.key!==owner()?.key) return;
    if (e.key===null) {pref={}; return;}
    if (e.key===pref.key+'.pins.base') pref.base=new Set(tokens(read(e.key)));
    if (e.key===pref.key+'.pins') {
      const pins=new Set(tokens(read(e.key)));
      if (!equal(pins,pref.favorites)) {
        pref.favorites=pins;
        refreshPins(pref);
      }
    }
  });
  function resume() {
    if (document.hidden) return;
    void refresh();
    if (view?.live && view.pending) syncVisit(view);
  }
  window.addEventListener('online',resume);
  document.addEventListener?.('visibilitychange',resume);
  const projectKey = item => stamp(String(item?.id ?? item));
  const isFavorite = item => !!preferences().favorites?.has(projectKey(item));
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
      button.closest('dialog#ganttViewSheet')?.close();
      handler();
    };
    host.append(button);
    return button;
  }
  function pin(host,id,render) {
    const {key,favorites} = preferences();
    if (!key || !host || !id) return;
    // The parent dashboard listens for updates. Its click callback also moves
    // focus, which should never happen during a background synchronization.
    if (window!==parent) {pref.host=host; pref.render=render;}
    const token = projectKey(id), pinned = favorites.has(token);
    const title = pinned ? t('Uit favorieten verwijderen','Remove from favorites','Aus Favoriten entfernen') :
      t('Project bovenaan vastzetten','Pin project to top','Projekt oben anheften');
    const button = action(host,'favorite',title,pinned,()=>{
      if (key!==owner()?.key) return;
      const current = preferences().favorites;
      if (current.has(token)) current.delete(token);
      else current.add(token);
      if (!write(key+'.pins',[...current])) notify(t('Alleen in dit venster bewaard.','Saved in this window only.','Nur in diesem Fenster gespeichert.'));
      void refresh();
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
  // Each pair of checksums is at most 36 JSON bytes. For large plans put
  // overflow pages in an alternating slot and publish the version list last.
  // Never compare a partial snapshot after an interrupted or competing save.
  const pageSize=1600, maxPages=64;
  const visitPage=(screen,slot,index)=>screen+'-'+slot+'-'+index;
  function validRows(rows) {
    return rows && typeof rows==='object' && !Array.isArray(rows) &&
      Object.entries(rows).every(([key,value])=>valid(key) && valid(value));
  }
  async function readVisit(account,screen,layout,active) {
    if (!validRows(layout?.rows)) return null;
    const rows=Object.assign(Object.create(null),layout.rows);
    if (!layout.pages) return rows;
    if (![1,2].includes(layout.slot) || !Array.isArray(layout.pages) || layout.pages.length>=maxPages) return null;
    for (const [index,version] of layout.pages.entries()) {
      if (!active()) return null;
      const part=await request(account,visitPage(screen,layout.slot,index));
      const extra=part.settings?.boardLayout?.rows;
      if (part.version!==version || !validRows(extra)) return null;
      Object.assign(rows,extra);
    }
    return rows;
  }
  async function writeVisit(account,screen,remote,rows,active) {
    const entries=Object.entries(rows), version=remote.version;
    if (entries.length>pageSize*maxPages) throw Error('Visit too large');
    const boardLayout={rows:entries.length<=pageSize ? rows : Object.fromEntries(entries.slice(0,pageSize))};
    if (entries.length>pageSize) {
      boardLayout.pages=[];
      boardLayout.slot=remote.settings?.boardLayout?.slot===1?2:1;
      for (let offset=pageSize;offset<entries.length;offset+=pageSize) {
        if (!active()) return;
        const id=visitPage(screen,boardLayout.slot,boardLayout.pages.length);
        const part=await request(account,id);
        if (!active()) return;
        const page=Object.fromEntries(entries.slice(offset,offset+pageSize));
        const result=await request(account,id,{version:part.version,settings:{boardLayout:{rows:page}}});
        boardLayout.pages.push(result.version);
      }
    }
    if (active()) await request(account,screen,{version,settings:{boardLayout}});
  }
  // A separate versioned record per project avoids sending all previous visits.
  // Never replay an older visit over another device's concurrent acknowledgement.
  function syncVisit(v) {
    if (v.busy || !online(v.account) || document.hidden) return;
    const active=()=>view===v && online(v.account) && !document.hidden;
    v.busy=(async()=>{
      while (active() && v.pending) {
        const screen='personal-visit-'+projectKey(v.pid);
        const remote=await request(v.account,screen);
        if (!active()) return;
        const prior=await readVisit(v.account,screen,remote.settings?.boardLayout,active);
        if (!active()) return;
        if (!v.loaded) {
          v.loaded=true;
          if (prior && stamp(v.baseline)!==stamp(prior)) {
            v.baseline=prior;
            v.render();
          }
        }
        if (!active()) return;
        const rows=v.pending;
        v.pending=null;
        if (prior && stamp(prior)===stamp(rows)) continue;
        try {
          await writeVisit(v.account,screen,remote,rows,active);
        } catch (error) {
          // A competing write wins. A future visit will read its newer baseline.
          if (!error.conflict) throw error;
        }
      }
    })().catch(()=>{
      if (active()) notify(t('Bezoek alleen lokaal bewaard.','Visit saved on this device only.','Besuch nur lokal gespeichert.'));
    }).finally(()=>{v.busy=null;});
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
      view = {key,account:account.key,live,pid,baseline:last?.rows,render,clear};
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
        write(key,{rows:snapshot});
        view.saved=signature;
        view.pending=snapshot;
        syncVisit(view);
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
    if (mine && view.live && parent.CWSWorkspaceR16?.available()) {
      const title = t('Alle projecten','All projects','Alle Projekte');
      const all = action(group,'all-projects',title,false,()=>parent.CWSWorkspaceR16.open('work'));
      all.removeAttribute('aria-pressed');
      all.setAttribute('aria-haspopup','dialog');
      all.textContent = title;
    }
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
  window.CWSPersonalPlanning = Object.freeze({sort,isFavorite,refresh:()=>preferences().busy || refresh(),pin,cards,prepare,controls,decorate,matches,active,reset,empty,agendaDays,linkedBookings,people});
})();
