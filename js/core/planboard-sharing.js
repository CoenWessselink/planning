(() => {
  'use strict';
  const labels = {
    'Delen met projectgasten': ['Share with project guests', 'Mit Projektgästen teilen'],
    'Partner uitnodigen': ['Invite partner', 'Partner einladen'],
    'Gekoppeld Gantt-project': ['Linked Gantt project', 'Verknüpftes Gantt-Projekt'],
    'Kies een project': ['Choose a project', 'Projekt auswählen'],
    'Kies in de volgende stap de werkzaamheden en rechten. Deze uitnodiging deelt het planbord niet.': ['Choose tasks and permissions in the next step. This invitation does not share the board.', 'Wählen Sie im nächsten Schritt Aufgaben und Rechte aus. Die Plantafel wird dabei nicht freigegeben.'],
    'Gedeelde planborden': ['Shared boards', 'Freigegebene Plantafeln'],
    'Er zijn geen planborden met je gedeeld.': ['No boards have been shared with you.', 'Es wurden keine Plantafeln für Sie freigegeben.'],
    'Dit planbord is niet meer met je gedeeld.': ['This board is no longer shared with you.', 'Diese Plantafel ist nicht mehr für Sie freigegeben.'],
    'Projectgast': ['Project guest', 'Projektgast'],
    'Alleen-lezen toegang geven': ['Grant read-only access', 'Lesezugriff gewähren'],
    'Projectgasten met leestoegang': ['Project guests with read access', 'Projektgäste mit Lesezugriff'],
    'Geen projectgasten met leestoegang.': ['No project guests have read access.', 'Keine Projektgäste mit Lesezugriff.'],
    'Geen overige projectgasten beschikbaar.': ['No other eligible project guests.', 'Keine weiteren berechtigten Projektgäste.'],
    'De gast kan het volledige huidige bord en toekomstige wijzigingen bekijken.': ['The guest can view the entire current board and future changes.', 'Der Gast kann die gesamte aktuelle Plantafel und künftige Änderungen ansehen.'],
    'Toegang intrekken': ['Revoke access', 'Zugriff entziehen'],
    'Sluiten': ['Close', 'Schließen'],
    'Laden…': ['Loading…', 'Wird geladen…']
  };
  window.CWSLocale?.register(Object.fromEntries(Object.entries(labels).map(([key,[en,de]])=>[key,{en,de}])));
  const t = key => window.CWSLocale?.t(key) || key;

  // Board text is free-form. Resolve projects exclusively through saved
  // row links and current company bookings, never a project name or a cell.
  function projectsFor(board, stillCurrent) {
    const app = window.parent, user = app.CWS?.getCurrentUser?.();
    if (!stillCurrent() || board.archived || user?.role !== 'admin' || user.accessScope === 'projects' ||
        user.supportReadOnly || app.CWSMobileView?.state()?.viewer || app.CWSCompany?.get?.()?.supportSession ||
        !app.CWSCompany?.moduleAllowed?.('gantt') || !app.CWSChain?.supported?.() || !app.CWSChain.open) return [];
    const state = app.CWS.getState(), projects = state?.projects?.byId || {};
    const links = new Set((board.document?.rows || []).filter(r=>!r.hidden && r.assignmentId).map(r=>r.assignmentId));
    const ids = new Set((state?.planningAssignments || []).filter(a=>links.has(a.id) && !a.deleted &&
      !a.deletedAt && a.status !== 'geannuleerd').map(a=>a.projectId));
    return [...ids].flatMap(id=>{
      if (!id || !Object.hasOwn(projects,id) || !app.CWS_ProjectAccess?.canManage?.(id)) return [];
      const project=projects[id], model=state.ganttV2?.byProject?.[id];
      if (!project || project.deleted || project.deletedAt || project.isDeleted || project.status === 'Gereed' ||
          !model || model._previewOnly || !model.rows?.some(row=>{
            const sc=model.sched?.[row.id];
            return !['phase','summary'].includes(row.type) && !row.unscheduled && !row.deleted && !row.deletedAt &&
              !row.isDeleted && sc?.start && sc.end && sc.start<=sc.end;
          })) return [];
      return [{id,name:[project.nr,project.name].filter(Boolean).join(' · ') || id}];
    });
  }

  function open(board, request, stillCurrent = () => false) {
    const dialog = document.createElement('dialog');
    window.CWSBoardPublication?.style?.();
    dialog.className = 'pb-sharing cws-sharing';
    dialog.setAttribute('aria-labelledby', 'pb-sharing-title');
    const element = (tag, text) => {
      const node = document.createElement(tag);
      if (text) node.textContent = text;
      return node;
    };
    const title = element('h2', t('Delen met projectgasten'));
    title.id = 'pb-sharing-title';
    const name = element('strong', board.name);
    const explanation = element('p', t('De gast kan het volledige huidige bord en toekomstige wijzigingen bekijken.'));
    const form = element('form');
    const label = element('label',t('Projectgast'));
    const select = element('select');
    select.id = 'pb-sharing-guest';
    label.htmlFor = select.id;
    const grant = element('button',t('Alleen-lezen toegang geven'));
    const recipient = element('div');
    recipient.append(label, select);
    form.append(recipient, grant);
    const members = element('ul');
    const status = element('p');
    status.setAttribute('role','status');
    const retry = element('button',t('Opnieuw laden'));
    retry.type = 'button';
    retry.hidden = true;
    retry.onclick = () => update();
    const close = element('button',t('Sluiten'));
    close.type = 'button';
    close.onclick = () => dialog.close();
    const header=element('header'), count=element('h3');
    header.append(title,close);explanation.className='share-notice';
    const partner=element('section');
    partner.className='share-history';
    partner.hidden=true;
    function renderInvite() {
      partner.replaceChildren();
      const projects=projectsFor(board,stillCurrent);
      partner.hidden=!projects.length;
      if (!projects.length) return;
      const choices=element('select'), route=element('form'), field=element('div');
      const label=element('label',t('Gekoppeld Gantt-project'));
      label.htmlFor=choices.id='pb-chain-project';
      if (projects.length>1) choices.add(new Option(t('Kies een project'),''));
      for (const project of projects) choices.add(new Option(project.name,project.id));
      const invite=element('button',t('Partner uitnodigen'));
      invite.disabled=!choices.value;
      choices.onchange=()=>{invite.disabled=!choices.value;};
      route.onsubmit=async event=>{
        event.preventDefault();
        if (pending || !choices.value) return;
        if (document.fullscreenElement) await document.exitFullscreen();
        const id=choices.value;
        if (!dialog.open || !projectsFor(board,stillCurrent).some(p=>p.id===id)) return renderInvite();
        dialog.close();
        window.parent.CWSChain.open(id,{view:'invite'});
      };
      field.append(label,choices);
      route.append(field,invite);
      partner.append(element('p',t('Kies in de volgende stap de werkzaamheden en rechten. Deze uitnodiging deelt het planbord niet.')),route);
    }
    dialog.append(header, name, explanation, form, count, members, status, retry, partner);
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
    let pending = false;
    function disabled(working) {
      select.disabled = working || !select.value;
      grant.disabled = select.disabled;
      for (const button of members.querySelectorAll('button')) button.disabled = working;
    }
    async function refresh() {
      const data = await request('?id='+encodeURIComponent(board.boardId)+'&members=1');
      if (!dialog.open) return;
      const active = new Set(data.members.map(member=>member.email));
      const available = data.eligible.filter(person=>!active.has(person.email));
      count.textContent=t('Projectgasten met leestoegang')+' · '+active.size;
      select.replaceChildren(...available.map(person=>new Option(person.email,person.email)));
      if (!available.length) select.add(new Option(t('Geen overige projectgasten beschikbaar.'),''));
      members.replaceChildren();
      for (const email of active) {
        const row = element('li');
        const revoke = element('button',t('Toegang intrekken'));
        revoke.type = 'button';
        revoke.setAttribute('aria-label', t('Toegang intrekken')+' · '+email);
        revoke.onclick = () => update('revoke-view',email);
        row.append(element('span',email),revoke);
        members.append(row);
      }
      if (!active.size) members.append(element('li',t('Geen projectgasten met leestoegang.')));
      status.textContent = '';
      renderInvite();
    }
    async function update(action, email) {
      if (pending) return;
      pending = true;
      partner.hidden=true;
      retry.hidden = true;
      disabled(true);
      status.textContent = t('Laden…');
      try {
        if (action) await request('',{action,boardId:board.boardId,email});
        await refresh();
      } catch (error) {
        // A grant or revocation may already be committed. Only retry reading
        // the list, never the mutation, and do not offer outdated actions.
        members.replaceChildren();
        select.replaceChildren();
        count.textContent = '';
        status.textContent = error.message;
        retry.hidden = false;
      } finally {
        pending = false;
        disabled(false);
      }
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (select.value) void update('grant-view',select.value);
    };
    void update();
  }
  window.CWSBoardSharing = {open};
})();
