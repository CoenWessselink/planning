/* Project membership UI. Identity and grants are supplied by the backend. */
(() => {
  'use strict';
  const labels = {
    sender:['Uitgenodigd door','Invited by','Eingeladen von'],
    requestedOn:['Aangevraagd op','Requested on','Angefragt am'],
    linkExpiry:['Link geldig tot','Link valid until','Link gültig bis'],
    not_sent:['Niet verstuurd','Not sent','Nicht gesendet'],
    uncertain:['Verzendstatus niet bevestigd','Sending status unconfirmed','Versandstatus nicht bestätigt'],
    participants:['Deelnemers aan dit project','Project participants','Projektteilnehmer'],
    directory:['Kies wie je wilt uitnodigen. De status hieronder geldt voor dit project.','Choose whom to invite. Each status applies to this project.','Personen einladen. Der Status gilt für dieses Projekt.'],
    noGrant:['Geen toegang tot dit project','No access to this project','Kein Zugriff auf dieses Projekt'],
    companyRole:['Via bedrijfsrol','Company role','Über Unternehmensrolle'],
    allProjects:['Alle projecten','All projects','Alle Projekte'],
    totalCompany:['Hele bedrijf','Whole company','Gesamtes Unternehmen'],
    noProjects:['Geen actieve projectrechten','No active project permissions','Keine aktiven Projektrechte'],
    noAccess:['Geen toegang','No access','Kein Zugriff'],
    accessHeading:['Toegang tot planningen','Planning access','Planungszugriff'],
    noResults:['Geen gebruikers bij deze selectie','No users match these filters','Keine Benutzer für diese Auswahl'],
    assigned:['Toegewezen afdelingen','Assigned departments','Zugewiesene Abteilungen'],
    shared:['Met mij gedeeld','Shared with me','Mit mir geteilt'],
    noShared:['Er zijn geen projecten met je gedeeld.','No projects have been shared with you.','Es wurden keine Projekte mit Ihnen geteilt.'],
    openShared:['Project openen','Open project','Projekt öffnen'],
    sharedExpired:['Dit gedeelde project is niet meer beschikbaar.','This shared project is no longer available.','Dieses geteilte Projekt ist nicht mehr verfügbar.'],
    viewerHint:['Bekijken en afdrukken binnen dit bereik. Geen opmerkingen, wijzigingen of uitnodigingen.','View and print within this scope. No comments, changes or invitations.','Ansehen und Drucken im gewählten Bereich. Keine Kommentare, Änderungen oder Einladungen.'],
    memberHint:['Bekijken en afdrukken. Alleen voor eigen toegewezen taken zijn opmerkingen, status en voortgang te wijzigen.','View and print. Update comments, status and progress only on your own assigned tasks.','Ansehen und Drucken. Kommentare, Status und Fortschritt nur bei eigenen zugewiesenen Aufgaben ändern.'],
    plannerHint:['Planning bewerken binnen het gekozen bereik. Dit geeft geen recht om mensen uit te nodigen.','Edit planning within the selected scope. This does not grant invitation rights.','Planung im gewählten Bereich bearbeiten. Dies erteilt kein Recht, Personen einzuladen.'],
    managerHint:['Het hele project beheren, inclusief mensen uitnodigen en rechten wijzigen. Revisies verspreiden vereist bedrijfsrechten.','Manage the whole project, including invitations and permissions. Distributing revisions requires company permissions.','Gesamtes Projekt einschließlich Einladungen und Rechten verwalten. Die Freigabe von Revisionen erfordert Unternehmensrechte.'],
    filterMembers:['Zoek in leden en uitnodigingen','Search members and invitations','Mitglieder und Einladungen suchen'],
    matches:['Resultaten','Results','Treffer'],
    demoInvite:['In je eigen bedrijfsomgeving nodig je hier mensen uit voor dit project. In deze demo worden geen uitnodigingen of accountrechten aangemaakt.','In your own company workspace, invite people to this project here. This demo does not create invitations or account access.','In Ihrer eigenen Unternehmensumgebung laden Sie hier Personen zu diesem Projekt ein. Diese Demo erstellt keine Einladungen oder Kontoberechtigungen.'], projectGuest:['Projectgast','Project guest','Projektgast'], guestHelp:['Projectrechten beheer je bij Deelnemers & rechten in de betreffende planning.','Manage project permissions in Participants & permissions in that planning.','Projektrechte verwalten Sie unter Teilnehmer & Rechte in der jeweiligen Planung.'], people:['Deelnemers & rechten','Participants & permissions','Teilnehmer & Rechte'], invite:['Uitnodigen','Invite','Einladen'],
    inviteTitle:['Deelnemers uitnodigen','Invite participants','Teilnehmer einladen'],
    group:['Toevoegen vanuit bedrijf of afdeling','Add by company or department','Nach Firma oder Abteilung hinzufügen'],
    who:['Wie wil je uitnodigen?','Who would you like to invite?','Wen möchtest du einladen?'],
    already:['Heeft al toegang','Already has access','Hat bereits Zugriff'],
    invited:['Al uitgenodigd','Already invited','Bereits eingeladen'],
    removePerson:['Verwijderen','Remove','Entfernen'],
    sendOne:['Uitnodiging versturen','Send invitation','Einladung senden'], project:['Project','Project','Projekt'], chooseProject:['Kies een project','Choose a project','Projekt auswählen'], close:['Sluiten','Close','Schließen'], cancel:['Annuleren','Cancel','Abbrechen'], back:['Terug','Back','Zurück'], save:['Opslaan','Save','Speichern'], loading:['Gegevens laden…','Loading…','Daten werden geladen…'], retry:['Opnieuw proberen','Try again','Erneut versuchen'],
    viewer:['Alleen bekijken','View only','Nur ansehen'], member:['Eigen taken bijwerken','Update own tasks','Eigene Aufgaben aktualisieren'], planner:['Planning bewerken','Edit planning','Planung bearbeiten'], manager:['Project beheren','Manage project','Projekt verwalten'], scopeProject:['Hele projectplanning','Entire project planning','Gesamte Projektplanung'], scopeDepartments:['Geselecteerde afdelingen','Selected departments','Ausgewählte Abteilungen'], scopeOwn:['Alleen eigen taken','Own tasks only','Nur eigene Aufgaben'],
    rights:['Rechten','Permissions','Rechte'], scope:['Toegang tot','Access to','Zugriff auf'], department:['Afdeling','Department','Abteilung'], departments:['Afdelingen','Departments','Abteilungen'], company:['Bedrijf','Company','Unternehmen'], allCompanies:['Alle bedrijven','All companies','Alle Unternehmen'], allDepartments:['Alle afdelingen','All departments','Alle Abteilungen'], existing:['Bestaande gebruikers','Existing users','Vorhandene Benutzer'], selectVisible:['Zichtbare personen selecteren','Select visible people','Sichtbare Personen auswählen'], noCandidates:['Geen gebruikers in deze selectie. Voeg hieronder een e-mailadres toe.','No users in this selection. Add an email address below.','Keine Benutzer in dieser Auswahl. Fügen Sie unten eine E-Mail-Adresse hinzu.'], newEmails:['E-mailadressen toevoegen','Add email addresses','E-Mail-Adressen hinzufügen'], emailHint:['Scheid adressen met een komma, puntkomma of nieuwe regel.','Separate addresses with a comma, semicolon or new line.','Adressen durch Komma, Semikolon oder neue Zeile trennen.'], search:['Zoek naam of e-mailadres','Search name or email','Name oder E-Mail suchen'], name:['Naam','Name','Name'], email:['E-mailadres','Email address','E-Mail-Adresse'], companyOptional:['Bedrijf van externe personen (optioneel)','External company (optional)','Externes Unternehmen (optional)'], message:['Persoonlijk bericht','Personal message','Persönliche Nachricht'], more:['Meer instellingen','More settings','Weitere Einstellungen'], expires:['Toegang tot en met','Access through','Zugriff bis einschließlich'], unlimited:['Geen einddatum','No end date','Kein Enddatum'], expiryHint:['De uitnodigingslink is tijdelijk geldig. Deze datum bepaalt wanneer de projecttoegang eindigt.','The invitation link expires separately. This date controls when project access ends.','Der Einladungslink läuft separat ab. Dieses Datum bestimmt das Ende des Projektzugriffs.'], review:['Uitnodigingen controleren','Review invitations','Einladungen prüfen'], send:['Uitnodigingen versturen','Send invitations','Einladungen senden'], selected:['Geselecteerde personen','Selected people','Ausgewählte Personen'], selectPerson:['Selecteer minstens één persoon of vul een e-mailadres in.','Select at least one person or enter an email address.','Wählen Sie mindestens eine Person oder geben Sie eine E-Mail-Adresse ein.'], invalidEmail:['Controleer dit e-mailadres: ','Check this email address: ','Prüfen Sie diese E-Mail-Adresse: '], chooseDepartments:['Kies minstens één bestaande afdeling.','Select at least one existing department.','Wählen Sie mindestens eine vorhandene Abteilung.'], checkDate:['Kies een einddatum in de toekomst.','Choose a future end date.','Wählen Sie ein zukünftiges Enddatum.'], snapshot:['Alleen de hieronder geselecteerde personen worden uitgenodigd. Nieuwe afdelingsleden krijgen niet automatisch toegang.','Only the people selected below are invited. Future department members do not gain access automatically.','Nur die unten ausgewählten Personen werden eingeladen. Neue Abteilungsmitglieder erhalten nicht automatisch Zugriff.'], billing:['Toegang valt onder de bedrijfsomgeving. Eventuele gebruikerslimieten worden vóór aanmaken gecontroleerd. Er wordt niets gekocht.','Access belongs to this company workspace. User limits are checked before creation. No purchase is made.','Der Zugriff gehört zu dieser Unternehmensumgebung. Benutzerlimits werden vor dem Anlegen geprüft. Es erfolgt kein Kauf.'], seats:['Gebruikersplaatsen','User seats','Benutzerplätze'], available:['beschikbaar','available','verfügbar'], reserved:['gereserveerd','reserved','reserviert'],
    members:['Deelnemers','Project members','Projektmitglieder'], invitations:['Uitnodigingen','Invitations','Einladungen'], ownTasks:['Mijn taken bijwerken','Update my tasks','Meine Aufgaben aktualisieren'], noMembers:['Nog geen projectleden toegevoegd.','No project members added yet.','Noch keine Projektmitglieder hinzugefügt.'], noInvites:['Geen uitnodigingen voor dit project.','No invitations for this project.','Keine Einladungen für dieses Projekt.'], noTasks:['Geen eigen toegewezen taken in dit project.','No tasks assigned to you in this project.','Keine Ihnen zugewiesenen Aufgaben in diesem Projekt.'], status:['Toegang','Access','Zugriff'], mail:['Mailstatus','Email status','E-Mail-Status'], active:['Actief','Active','Aktiv'], pending:['In afwachting','Pending','Ausstehend'], accepted:['Geaccepteerd','Accepted','Angenommen'], expired:['Verlopen','Expired','Abgelaufen'], revoked:['Ingetrokken','Revoked','Widerrufen'], sent:['Verstuurd aan maildienst','Sent to email service','An E-Mail-Dienst gesendet'], queued:['In behandeling','Processing','In Bearbeitung'], sending:['Verzendstatus niet bevestigd','Sending status unconfirmed','Versandstatus nicht bestätigt'], failed:['Niet verstuurd','Not sent','Nicht gesendet'], not_configured:['Niet verstuurd · link beschikbaar','Not sent · link available','Nicht gesendet · Link verfügbar'], notSent:['Niet verstuurd','Not sent','Nicht gesendet'], edit:['Rechten wijzigen','Change permissions','Rechte ändern'], revoke:['Toegang intrekken','Revoke access','Zugriff widerrufen'], revokeInvite:['Uitnodiging intrekken','Revoke invitation','Einladung widerrufen'], resend:['Opnieuw uitnodigen','Invite again','Erneut einladen'], confirmRevoke:['Projecttoegang intrekken voor','Revoke project access for','Projektzugriff widerrufen für'], confirmInviteRevoke:['Uitnodiging intrekken voor','Revoke invitation for','Einladung widerrufen für'], companyAccess:['Heeft ook bedrijfsrechten. Deze projectrechten beperken die bestaande toegang niet.','Also has company permissions. Project permissions do not restrict that existing access.','Hat auch Unternehmensrechte. Projektrechte schränken den bestehenden Zugriff nicht ein.'], denied:['Je mag dit project bekijken. Deelnemers en rechten worden beheerd door de projectbeheerder.','You can view this project. Its manager controls people and permissions.','Sie können dieses Projekt ansehen. Der Projektverwalter verwaltet Personen und Rechte.'], delivery:['Resultaat per persoon','Result per person','Ergebnis pro Person'], copy:['Link kopiëren','Copy link','Link kopieren'], copied:['Gekopieerd','Copied','Kopiert'], link:['Persoonlijke uitnodigingslink','Personal invitation link','Persönlicher Einladungslink'], failedRequest:['Niet aangemaakt','Not created','Nicht angelegt'], error:['De handeling is niet gelukt. Probeer opnieuw.','The action failed. Try again.','Die Aktion ist fehlgeschlagen. Versuchen Sie es erneut.'], done:['Gereed','Done','Fertig'], busy:['Bezig…','Working…','Wird bearbeitet…'], progress:['Voortgang (%)','Progress (%)','Fortschritt (%)'], notes:['Opmerking','Comment','Anmerkung'], task:['Taak','Task','Aufgabe'], saved:['Opgeslagen','Saved','Gespeichert'], saveFirst:['Sla de planning eerst op.','Save the planning first.','Speichern Sie zuerst die Planung.'], rightsDescription:['Rechten gelden alleen binnen het gekozen bereik van dit project.','Permissions apply only within the selected scope of this project.','Rechte gelten nur innerhalb des gewählten Bereichs dieses Projekts.'], acceptance:['Na accepteren opent direct deze planning.','Accepting opens this planning directly.','Nach Annahme wird diese Planung direkt geöffnet.'], viewInvite:['Uitnodiging bekijken','View invitation','Einladung ansehen'], ongoing:['Bezig','In progress','In Bearbeitung'], planned:['Gepland','Planned','Geplant'], completed:['Gereed','Completed','Erledigt'], expiryManager:['De toegang eindigt uiterlijk wanneer jouw eigen beheerrecht eindigt.','Access ends no later than your own management permission.','Der Zugriff endet spätestens mit Ihrer eigenen Verwaltungsberechtigung.'],
  };
  const lang = () => ({nl:0,en:1,de:2}[window.CWSLocale?.get?.() || 'nl'] ?? 0);
  const t = key => labels[key]?.[lang()] || key;
  window.CWSProjectText = t;
  if (!document.getElementById('appFrame')) return;
  const C = () => window.CWS;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const user = () => C()?.getCurrentUser?.() || {};
  const st = () => C()?.getState?.() || {};
  const frame = () => document.getElementById('appFrame');
  const frameApp = () => { const fr=frame();return fr?.dataset.loadedApp||new URL(fr?.src||location.href,location.href).searchParams.get('app')||''; };
  const roleNames = ['viewer','member','planner','manager'];
  const grants = () => (user().projectGrants || []).filter(g => g && g.active!==false && g.active!==0 && (!g.expiresAt || Date.parse(g.expiresAt) > Date.now()));
  let selectedProject = '', lastSplitTarget = '', currentDialog = null, frameObserver = null, hookTimer = null;
  const selected = () => {
    try { if (frameApp() === 'gantt') return String(frame().contentWindow.CWS_GanttFrameAPI?.getProjectId?.() || ''); } catch {}
    return selectedProject || String(st().ui?.activeProjectId || st().ui?.lastProjectId || '');
  };
  const grantFor = id => grants().find(g => String(g.projectId) === String(id || selected()));
  const managementExpiry = id => user().accessScope!=='projects'&&['admin','planner'].includes(user().role)?null:grantFor(id)?.expiresAt||null;
  function allowed(permission, context = {}) {
    const scoped=user().accessScope === 'projects';
    if((user().supportReadOnly||window.CWSCompany?.get?.()?.supportSession)&&!['view_projects','view_planning','view_planning_readonly','view_shared_readonly','print_export'].includes(permission))return false;
    const grant = grantFor(context.projectId);
    if(!scoped){
      if(['admin','planner'].includes(user().role))return null;
      if(grant&&['edit_planning','planning_assign','drag_gantt','drag_planbord'].includes(permission)&&['planner','manager'].includes(grant.role))return true;
      if(grant&&['invite_employee','manage_project'].includes(permission)&&grant.role==='manager'&&grant.scopeKind==='project')return true;
      if(grant&&['view_own_work','update_own_task'].includes(permission)&&['member','planner','manager'].includes(grant.role))return true;
      return null;
    }
    if (['view_projects','view_planning','view_planning_readonly','view_shared_readonly','print_export'].includes(permission)) return context.projectId?!!grant:grants().length>0;
    if (['admin_settings','import_data','auto_plan','audit_view','view_resources','view_reports','edit_projects','create_project','edit_project'].includes(permission)) return false;
    if (['edit_planning','planning_assign','drag_gantt'].includes(permission)) return !!grant && ['planner','manager'].includes(grant.role);
    if (['invite_employee','manage_project'].includes(permission)) return !!grant && grant.role === 'manager' && grant.scopeKind === 'project';
    if (['view_own_work','update_own_task'].includes(permission)) return (context.projectId?[grant]:grants()).some(g => ['member','planner','manager'].includes(g?.role));
    return false;
  }
  function canManage(id) {
    if(user().supportReadOnly||window.CWSCompany?.get?.()?.supportSession)return false;
    if (user().accessScope === 'projects') return allowed('manage_project', {projectId:id});
    return ['admin','planner'].includes(user().role)||allowed('manage_project',{projectId:id})===true;
  }
  function invitationTime(value) {
    return value?new Date(value).toLocaleString(window.CWSLocale?.locale?.()||'nl-NL',{dateStyle:'medium',timeStyle:'short'}):'—';
  }
  function invitationSummary(inv,data){
    const stamp=value=>`<time datetime="${esc(value)}">${esc(invitationTime(value))}</time>`;
    return `<p>${esc(data.companyName)} · ${esc(t('project'))} ${esc(data.project?.name||data.projectId)}</p>
      <p>${esc(t('sender'))} ${esc(inv.createdBy||'—')} · ${esc(t('requestedOn'))} ${stamp(inv.createdAt)}</p>
      <p>${esc(t('linkExpiry'))} ${stamp(inv.expiresAt)}${inv.accessExpiresAt?' · '+esc(t('expires'))+' '+stamp(inv.accessExpiresAt):''}</p>`;
  }
  function readableDate(value) { return value ? new Date(value).toLocaleDateString(window.CWSLocale?.locale?.() || 'nl-NL') : t('unlimited'); }
  async function api(path, body) {
    const url=new URL(path,location.href);url.searchParams.set('lang',window.CWSLocale?.get?.()||'nl');
    const response = await fetch(url.pathname+url.search, {credentials:'same-origin', headers:{Accept:'application/json', ...(body ? {'Content-Type':'application/json'} : {})}, ...(body ? {method:'POST',body:JSON.stringify(body)} : {})});
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) throw Object.assign(new Error(result.error || t('error')), {code:result.code});
    return result;
  }
  async function flush() {
    const status = C()?.storageStatus || {};
    if (C()?.hasPendingChanges?.() || status.unsynced || status.remoteSaveInFlight || status.remoteSaveQueued) {
      const result = await C()?.persistNow?.('before-project-members');
      if (result === false || result?.ok === false || C()?.hasPendingChanges?.()) throw new Error(t('saveFirst'));
    }
  }
  function button(key, action, attrs = '') { return `<button type="button" class="pa-button" data-pa-action="${action}" ${attrs}>${esc(t(key))}</button>`; }
  function makeDialog(title, subtitle = '') {
    currentDialog?.close(); currentDialog?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'projectAccessDialog'; dialog.className = 'pa-dialog'; dialog.setAttribute('aria-labelledby','pa-title');
    dialog.innerHTML = `<header class="pa-head"><div><h2 id="pa-title">${esc(title)}</h2><p id="pa-subtitle">${esc(subtitle)}</p></div><button type="button" class="pa-close" data-pa-action="close" aria-label="${esc(t('close'))}">×</button></header><div id="pa-error" class="pa-error" role="alert" hidden></div><div id="pa-body" class="pa-body"></div><footer id="pa-footer" class="pa-footer"></footer>`;
    document.body.append(dialog); currentDialog = dialog;
    dialog.querySelector('[data-pa-action="close"]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {if(currentDialog === dialog) currentDialog = null; dialog.remove();});
    dialog.showModal(); return dialog;
  }
  function errorIn(dialog, message) { const box=dialog.querySelector('#pa-error'); if(box){box.textContent=message;box.hidden=!message;} }
  function bind(dialog, action, fn) { dialog.querySelectorAll(`[data-pa-action="${action}"]`).forEach(node => node.onclick = async () => { node.disabled=true;errorIn(dialog,'');try{await fn(node);}catch(error){errorIn(dialog,error.message||t('error'));}finally{if(node.isConnected)node.disabled=false;} }); }
  const scopeText = row => row.scopeKind === 'departments' ? t('scopeDepartments') : row.scopeKind === 'own' ? t('scopeOwn') : t('scopeProject');
  function memberStatus(row) { return row.active === false || row.active === 0 ? 'revoked' : row.expiresAt && Date.parse(row.expiresAt)<=Date.now() ? 'expired' : 'active'; }
  function statusBadge(key) { return `<span class="pa-badge pa-${esc(key)}">${esc(t(key))}</span>`; }
  async function open(id, initial = 'people') {
    const projectId = String(id || selected()); if(!projectId) return;
    selectedProject = projectId;
    const project = st().projects?.byId?.[projectId] || {};
    const guest = user().accessScope === 'projects';
    if(guest && !grantFor(projectId))return;
    if(guest && !canManage(projectId)) {
      if(initial==='tasks' && ownTaskRows(projectId).length) {
        const tasks=makeDialog(t('ownTasks'),project.name || projectId);
        renderOwnTasks(tasks,{projectId});
        return;
      }
      return sharedProjects(makeDialog(t('shared')),{projectId});
    }
    const dialog = makeDialog(t(initial === 'invite' ? 'invite' : 'people'), project.name || projectId);
    dialog.dataset.projectId=projectId;
    if(window.CWS_DEMO_CONFIG || C()?.recovery?.isLocalTestMode?.()){dialog.querySelector('#pa-body').innerHTML=`<p>${esc(t('demoInvite'))}</p>`;dialog.querySelector('#pa-footer').innerHTML=button('close','close-footer');bind(dialog,'close-footer',()=>dialog.close());return;}
    dialog.querySelector('#pa-body').innerHTML = `<p role="status">${esc(t('loading'))}</p>`;
    try {
      await flush();
      const data = await api('/api/project-members?projectId='+encodeURIComponent(projectId));
      if(!dialog.isConnected) return;
      data.projectId = projectId; data.project ||= {id:projectId,name:project.name || projectId};
      dialog.addEventListener('click',event=>{
        if(event.target.closest('[data-pa-action="shared"]')){errorIn(dialog,'');void sharedProjects(dialog,data);}
      });
      if(initial === 'invite' && data.canManage) renderInvite(dialog, data); else renderOverview(dialog,data);
    } catch(error) {errorIn(dialog,error.message);dialog.querySelector('#pa-body').innerHTML='';dialog.querySelector('#pa-footer').innerHTML=button('retry','retry');bind(dialog,'retry',()=>open(projectId,initial));}
  }
  // A board is a separate, explicit grant. Load its read-only viewer on
  // demand without routing the guest through Projects or Capacity.
  async function sharedBoards(dialog, current) {
    if(user().accessScope!=='projects')return;
    let boards;
    try { boards=(await api('/api/planboards')).boards; }
    catch(error) {
      if(current() && error.code!=='BOARD_ACCESS_REQUIRED')errorIn(dialog,error.message);
      return;
    }
    if(!current() || !boards?.length || !dialog.querySelector('[data-shared-list]'))return;
    const link=document.createElement('button');
    link.type='button';link.className='pa-button';link.dataset.paAction='shared-boards';
    link.textContent=window.CWSLocale?.t('Gedeelde planborden')||'Gedeelde planborden';
    dialog.querySelector('[data-shared-list]').append(link);
    bind(dialog,'shared-boards',async()=>{
      if(!document.getElementById('shared-board-styles')){
        const css=document.createElement('link');
        css.id='shared-board-styles';css.rel='stylesheet';css.href='/css/planboard-grid.css?v=20261214-planbord-r1';
        document.head.append(css);
      }
      await import('./planboard-fields.js?v=20261213-upgrade-r02');
      await Promise.all([import('./free-board-print.js?v=20261214-planbord-r1'),
        import('./planboard-excel.js?v=20261219-addresses-r01'),import('./planboard-grid.js?v=20261215-menu-r1')]);
      if(!current()||!link.isConnected||user().accessScope!=='projects')return;
      dialog.close();
      window.CWSBoardGrid.open();
    });
  }
  async function sharedProjects(dialog,data){
    const body=dialog.querySelector('#pa-body'),footer=dialog.querySelector('#pa-footer');
    const original=window.CWSCompany?.get?.();
    const current=()=>dialog.isConnected&&dialog.open&&window.CWSCompany?.get?.()===original&&!document.body.dataset.companyBlocked;
    if(!original?.email||original.supportSession||!current())return;
    body.innerHTML=`<p role="status">${esc(t('loading'))}</p>`;
    footer.innerHTML=button('close','close-footer');
    bind(dialog,'close-footer',()=>dialog.close());
    const read=async()=> (await api('/api/shared-projects')).projects||[];
    try{
      const projects=await read();
      if(!current())return;
      body.innerHTML=tabBar(data,'shared')+`<div class="pa-member-list" data-shared-list>${projects.map((p,i)=>
        `<article class="pa-person" data-shared-company="${esc(p.companyId)}"><div class="pa-person-title"><strong>${esc(p.companyName)}</strong></div>
          <p>${esc([p.number,p.name].filter(Boolean).join(' · '))}</p>
          <p class="pa-muted">${esc(t(p.role))} · ${esc(scopeText({scopeKind:p.scope}))} · ${esc(readableDate(p.expiresAt))}</p>
          ${button('openShared','shared-open',`data-index="${i}"`)}</article>`
      ).join('')||`<p>${esc(t('noShared'))}</p>`}</div>`;
      bind(dialog,'overview',()=>renderOverview(dialog,data));
      bind(dialog,'own-tasks',()=>renderOwnTasks(dialog,data));
      void sharedBoards(dialog,current);
      let switching=false;
      bind(dialog,'shared-open',async node=>{
        if(switching||!current())return;
        switching=true;
        const selected=projects[Number(node.dataset.index)];
        try{
          await flush();
          const item=(await read()).find(p=>p.companyId===selected.companyId&&p.projectId===selected.projectId);
          if(!current()||!node.isConnected)return;
          if(!item){node.closest('article').remove();throw Error(t('sharedExpired'));}
          if(original.companyId!==item.companyId){
            const result=await api('/api/companies',{action:'select',companyId:item.companyId});
            if(result.selectedCompanyId!==item.companyId)throw Error(t('sharedExpired'));
          }
          const target=new URLSearchParams({app:item.app==='projecten'?'projecten':'gantt',projectId:item.projectId,
            sharedCompany:item.companyId,lang:window.CWSLocale?.get?.()||'nl'});
          location.assign('/index.html?'+target);
        }finally{switching=false;}
      });
    }catch(error){
      if(!current())return;
      body.innerHTML=button('retry','retry');
      errorIn(dialog,error.message||t('error'));
      bind(dialog,'retry',()=>sharedProjects(dialog,data));
    }
  }
  function tabBar(data, tab) {
    if(user().accessScope==='projects' && !canManage(data.projectId))return '';
    const mine=ownTaskRows(data.projectId).length;
    const shared=!user().supportReadOnly&&!window.CWSCompany?.get?.()?.supportSession&&(user().accessScope==='projects'||grants().length);
    if(!mine&&!shared)return '';
    return `<nav class="pa-tabs" aria-label="${esc(t('people'))}"><button type="button" data-pa-action="overview" aria-current="${tab==='people'?'page':'false'}">${esc(t('members'))}</button>${mine?`<button type="button" data-pa-action="own-tasks" aria-current="${tab==='tasks'?'page':'false'}">${esc(t('ownTasks'))}</button>`:''}${shared?`<button type="button" data-pa-action="shared" aria-current="${tab==='shared'?'page':'false'}">${esc(t('shared'))}</button>`:''}</nav>`;
  }
  Object.assign(labels,{
    updates:['Mail bij nieuwe revisies','Email new revisions','E-Mail bei neuen Revisionen'],
    forward:['Revisies doordelen','Forward revisions','Revisionen weitergeben'],
    via:['Doorgedeeld door','Forwarded by','Weitergegeben von'],
    automatic:['Automatisch','Automatic','Automatisch'],
    revisionHelp:['Alleen voor de hele projectplanning. Mail bij een nieuwe volledige Gantt-revisie, behalve eigen revisies en concepten. Doordelen kan één keer per ontvanger, alleen naar bestaande leden met volledige projecttoegang.','Full project access only. Emails cover new full Gantt revisions except drafts and your own revisions. Forward once per recipient to existing full-project members only.','Nur mit vollem Projektzugriff. E-Mails für neue vollständige Gantt-Revisionen außer eigenen Revisionen und Entwürfen. Weitergabe nur einmal je Empfänger mit vollem Projektzugriff.'],

    staff:['Bedrijfsaccount','Company account','Firmenkonto'],last:['Laatst actief','Last active','Zuletzt aktiv'],
    history:['Revisies','Revisions','Revisionen'],ack:['Bevestigd','Acknowledged','Bestätigt'],
    latest:['Laatste 50 gedeelde revisies','Last 50 shared revisions','Letzte 50 geteilte Revisionen'],
    empty:['Geen resultaten','No results','Keine Ergebnisse'],allRoles:['Alle rechten','All permissions','Alle Rechte'],
    allTypes:['Alle accounts','All accounts','Alle Konten'],allStates:['Alle statussen','All statuses','Alle Status'],
    disabled:['Account uitgeschakeld','Account disabled','Konto deaktiviert'],
    batch:['Groepswijziging','Bulk edit','Gruppenänderung'],check:['Wijzigingen controleren','Review changes','Änderungen prüfen'],
    keep:['Alleen de rol wijzigt. Bereik en einddatum blijven per persoon behouden. Openstaande uitnodigingen voor deze personen vervallen bij wijziging.','Only the role changes. Individual scope and expiry stay the same. Pending invitations for changed members will be revoked.','Nur die Rolle ändert sich. Umfang und Ablauf bleiben erhalten. Offene Einladungen der geänderten Mitglieder werden widerrufen.'],
    chooseRole:['Kies nieuwe rechten','Choose new permissions','Neue Rechte wählen'],unchanged:['Ongewijzigd','Unchanged','Unverändert'],
    refresh:['Overzicht vernieuwen','Refresh overview','Übersicht aktualisieren'],done:['Opgeslagen','Saved','Gespeichert'],
    clear:['Selectie wissen','Clear selection','Auswahl löschen'],actions:['Acties','Actions','Aktionen'],
    noMail:['Geen e-mail aangevraagd','No email requested','Keine E-Mail angefordert'],
    sharedOn:['Gedeeld op','Shared on','Geteilt am']
  });
  const accessDate=value=>value?new Date(value).toLocaleDateString(window.CWSLocale?.locale?.()||'nl-NL',{timeZone:'UTC'}):t('unlimited');
  function eligibleForBatch(m,id){
    const limit=managementExpiry(id);
    return accessState(m)==='active'&&m.updatedAt&&(!limit||(m.expiresAt&&Date.parse(m.expiresAt)<=Date.parse(limit)));
  }
  const accessState=m=>m.accountActive===false?'disabled':memberStatus(m);
  function memberScope(data,m){
    return m.scopeKind==='departments'?(m.departmentIds||[]).map(id=>data.departments?.find(d=>d.id===id)?.name||id).join(', ')||scopeText(m):scopeText(m);
  }
  async function showHistory(dialog,data,m){
    const body=dialog.querySelector('#pa-body');
    body.innerHTML=`<h3>${esc(t('history'))} · ${esc(m.displayName||m.email)}</h3><p>${esc(t('latest'))}</p><div role="status">${esc(t('loading'))}</div>`;
    dialog.querySelector('#pa-footer').innerHTML=button('back','overview');
    bind(dialog,'overview',()=>renderOverview(dialog,data));
    const box=body.querySelector('[role=status]');
    try{
      const result=await api('/api/project-members?projectId='+encodeURIComponent(data.projectId)+'&historyFor='+encodeURIComponent(m.email));
      box.innerHTML=result.history.map(r=>`<article class="pa-person"><strong>${esc(r.rev_no||r.revision_id)}</strong> · ${esc(t('sharedOn'))} ${esc(readableDate(r.created_at))} · ${statusBadge(r.mail_status==='not_requested'?'noMail':r.mail_status==='sending'&&r.mail_next_attempt_at?'queued':r.mail_status)} ${r.revoked_at?statusBadge('revoked'):''} ${r.automatic?statusBadge('automatic'):''}${r.forwarded_by?'<div>'+esc(t('via'))+' · '+esc(r.forwarded_by)+'</div>':''}<div>${esc(t('ack'))} · ${r.acknowledged_at?esc(readableDate(r.acknowledged_at)):'—'}</div></article>`).join('')||esc(t('empty'));
    }catch(e){box.textContent=e.message;}
  }
  function changeRoles(dialog,data,people,role=''){
    const body=dialog.querySelector('#pa-body'),footer=dialog.querySelector('#pa-footer');
    const roles=roleNames.filter(r=>r!=='manager'||people.every(m=>m.scopeKind==='project'));
    const changes=people.filter(m=>m.role!==role);
    body.innerHTML=`<h3>${esc(t('batch'))} · ${people.length}</h3><p class="pa-help">${esc(t('keep'))}</p>
      ${role?`<h3>${esc(t(role))} · ${changes.length}</h3>`:`<label>${esc(t('rights'))}<select required id="pa-new-role">${opt('',t('chooseRole'),'')}${roles.map(r=>opt(r,t(r),'')).join('')}</select></label>`}
      <p id="pa-summary">${role?esc(t(role+'Hint')):''}</p>
      ${people.map(m=>`<div class="pa-preview"><strong>${esc(m.email)}</strong><span>${esc(t(m.role))}${role?' → '+esc(t(m.role===role?'unchanged':role)):''}</span><small>${esc(memberScope(data,m))} · ${esc(accessDate(m.expiresAt))}</small>${m.hasCompanyAccess?`<small>${esc(t('companyAccess'))}</small>`:''}</div>`).join('')}`;
    footer.innerHTML=button('back','return')+button(role?'save':'check','apply');
    bind(dialog,'return',()=>role?changeRoles(dialog,data,people):renderOverview(dialog,data));
    const select=body.querySelector('select'),apply=footer.lastElementChild;
    if(select){
      apply.disabled=true;
      select.onchange=()=>{
        apply.disabled=!select.value||people.every(m=>m.role===select.value);
        body.querySelector('#pa-summary').textContent=select.value?t(select.value+'Hint'):'';
      };
      apply.onclick=()=>changeRoles(dialog,data,people,select.value);
      return;
    }
    bind(dialog,'apply',async()=>{
      if(!roles.includes(role)||!changes.length)return;
      const close=dialog.querySelector('.pa-close');
      close.disabled=true;dialog.oncancel=e=>e.preventDefault();
      footer.innerHTML='';body.innerHTML='<p role="status"></p><div class="pa-outcomes"></div>';
      try{
        for(const [index,m] of changes.entries()){
          body.firstChild.textContent=t('save')+' · '+(index+1)+' / '+changes.length;
          const line=document.createElement('p');
          try{
            if(!eligibleForBatch(m,data.projectId))throw new Error(t('refresh'));
            await api('/api/project-members',{action:'update',projectId:data.projectId,email:m.email,expectedUpdatedAt:m.updatedAt,roleOnly:true,role});
            line.textContent=m.email+' · '+t('done');
          }catch(e){line.textContent=m.email+' · '+e.message;line.className='pa-error';}
          body.lastChild.append(line);
        }
      }finally{
        close.disabled=false;dialog.oncancel=null;
        body.firstChild.textContent=t('delivery');
        footer.innerHTML=button('refresh','refresh');bind(dialog,'refresh',()=>open(data.projectId));
      }
    });
  }
  // Only the project grants and existing company-wide access confer access.
  // The invitation picker also contains guests of other projects.
  function renderOverview(dialog,data){
    const members=[...(data.members||[])], invites=data.invitations||[], manage=data.canManage;
    const activeEmails=new Set(members.filter(m=>accessState(m)==='active').map(m=>m.email.toLowerCase()));
    if(manage)for(const c of data.candidates||[]){
      if(!c.hasCompanyAccess||activeEmails.has(c.email.toLowerCase()))continue;
      activeEmails.add(c.email.toLowerCase());
      members.push({email:c.email,displayName:c.displayName,hasCompanyAccess:true,companyOnly:true,role:'companyRole'});
    }
    const type=m=>m.companyAccount||m.hasCompanyAccess?'staff':'projectGuest';
    const picker=(id,title,keys)=>`<select id="pa-${id}" aria-label="${esc(t(title))}">${[title,...keys].map((k,i)=>opt(i?k:'',t(k),'')).join('')}</select>`;
    dialog.querySelector('#pa-title').textContent=t('people');
    const body=dialog.querySelector('#pa-body');
    body.innerHTML=tabBar(data,'people')+(manage?'':`<p class="pa-help">${esc(t('denied'))}</p>`)+`

      <section class="pa-directory">
      <div class="pa-section-heading"><h3>${esc(t('members'))} <span id="pa-count" aria-live="polite"></span></h3>${manage?button('invite','invite'):''}</div>
      <div class="pa-filters"><input type="search" aria-label="${esc(t('filterMembers'))}" placeholder="${esc(t('filterMembers'))}">
      ${picker('types','allTypes',['staff','projectGuest'])}${picker('roles','allRoles',[...roleNames,'companyRole'])}${picker('states','allStates',['active','expired','revoked','disabled'])}</div>
      ${manage?`<div class="pa-selection" hidden><strong aria-live="polite"></strong>${button('clear','clear')}${button('batch','batch')}</div>`:''}
      <table class="pa-directory-table"><thead><tr>
      ${manage?`<th><input type="checkbox" aria-label="${esc(t('selectVisible'))}" id="pa-all"><span class="pa-all-label">${esc(t("selectVisible"))}</span></th>`:''}
      ${['name','rights','status',...(data.showActivity?['last']:[]),...(manage?['actions']:[])].map(k=>`<th>${esc(t(k))}</th>`).join('')}</tr></thead>
      <tbody>${members.map((m,i)=>{
        const attr='data-index="'+i+'"',state=accessState(m);
        return `<tr class="pa-person" data-role="${esc(m.role)}" data-kind="${type(m)}" data-state="${state}">
          ${manage?`<td><input type="checkbox" aria-label="${esc(m.email)}" ${eligibleForBatch(m,data.projectId)?'':'disabled'}></td>`:''}
          <td><strong>${esc(m.displayName||m.email)}</strong>${m.displayName&&m.displayName!==m.email?`<small>${esc(m.email)}</small>`:''}
          <small class="pa-kind">${esc(t(type(m)))}${m.externalCompany?' · '+esc(m.externalCompany):''}</small></td>
          <td><b>${esc(t(m.role))}</b><small>${m.companyOnly?'':esc(memberScope(data,m))}</small>${m.revisionUpdates?statusBadge('updates'):''} ${m.revisionForward?statusBadge('forward'):''}</td>
          <td>${statusBadge(state)}<small>${esc(accessDate(m.expiresAt))}</small></td>
          ${data.showActivity?`<td data-label="${esc(t('last'))}">${m.lastSeenAt?esc(readableDate(m.lastSeenAt)):'—'}</td>`:''}
          ${manage?`<td>${m.companyOnly?'':`<details><summary aria-label="${esc(t('actions')+' '+m.email)}">⋮</summary><div class="pa-row-actions">${m.accountActive===false?'':button('edit','edit-member',attr)}${data.canReadHistory?button('history','history',attr):''}${memberStatus(m)!=='revoked'?button('revoke','revoke-member',attr):''}</div></details>`}</td>`:''}
        </tr>`;
      }).join('')}</tbody></table>
      <p class="pa-empty" hidden>${esc(t(members.length?'empty':'noMembers'))}</p>
      ${members.some(m=>m.hasCompanyAccess)?`<p class="pa-help">${esc(t('staff'))} · ${esc(t('companyAccess'))}</p>`:''}
      </section>
<section class="pa-invite-list"><h3>${esc(t('invitations'))}</h3><div class="pa-member-list">${invites.map((inv,i)=>`<article class="pa-person" data-role="${esc(inv.projectRole||'viewer')}"><div class="pa-person-title"><strong>${esc(inv.displayName||inv.email)}</strong>${statusBadge(inv.status==='pending'&&(inv.expired||Date.parse(inv.expiresAt)<=Date.now())?'expired':inv.status)}</div><p class="pa-muted">${esc(inv.email)} · ${esc(t(inv.projectRole||'viewer'))}</p>${invitationSummary(inv,data)}<p>${esc(scopeText(inv))} · ${esc(t('mail'))} ${statusBadge(inv.deliveryStatus||'notSent')}</p>${manage&&inv.status==='pending'?`<details><summary aria-label="${esc(t('actions')+' '+inv.email)}">⋮</summary><div class="pa-actions">${button('resend','resend',`data-index="${i}"`)}${button('revokeInvite','revoke-invite',`data-index="${i}"`)}</div></details>`:''}</article>`).join('')||`<p class="pa-empty">${esc(t('noInvites'))}</p>`}</div></section>`;
    const rows=[...body.querySelectorAll('.pa-directory-table tbody tr')],all=body.querySelector('#pa-all'),bar=body.querySelector('.pa-selection');
    const checks=rows.map(row=>row.querySelector('input'));
    const selected=()=>members.filter((_,i)=>checks[i]?.checked&&!rows[i].hidden);
    function sync(){
      if(!manage)return;
      const visible=checks.filter((c,i)=>!c.disabled&&!rows[i].hidden),n=selected().length;
      all.disabled=!visible.length;all.checked=n>0&&n===visible.length;all.indeterminate=n>0&&!all.checked;
      bar.hidden=!n;bar.firstChild.textContent=t('selected')+' · '+n;
    }
    const [search,kind,role,state]=body.querySelector('.pa-filters').children;
    function filter(){
      const q=search.value.trim().toLocaleLowerCase();
      let count=0;
      rows.forEach((row,i)=>{
        row.hidden=!!((kind.value&&kind.value!==row.dataset.kind)||(role.value&&role.value!==row.dataset.role)||
          (state.value&&state.value!==row.dataset.state)||!row.textContent.toLocaleLowerCase().includes(q));
        if(row.hidden&&manage)checks[i].checked=false;
        if(!row.hidden)count++;
      });
      body.querySelector('#pa-count').textContent=count===rows.length?count:count+' / '+rows.length;
      body.querySelector('.pa-directory .pa-empty').hidden=!!count;
      const list=body.querySelector('.pa-invite-list');
      list.hidden=!!(state.value||kind.value);
      list.querySelectorAll('article').forEach(row=>row.hidden=!!((role.value&&role.value!==row.dataset.role)||!row.textContent.toLocaleLowerCase().includes(q)));
      sync();
    }
    search.oninput=filter;kind.onchange=role.onchange=state.onchange=filter;
    if(manage){
      checks.forEach(c=>c.onchange=sync);
      all.onchange=()=>{checks.forEach((c,i)=>c.checked=all.checked&&!rows[i].hidden&&!c.disabled);sync();};
      bind(dialog,'clear',()=>{checks.forEach(c=>c.checked=false);sync();});
      bind(dialog,'batch',()=>{if(selected().length)changeRoles(dialog,data,selected());});
      bind(dialog,'history',node=>showHistory(dialog,data,members[Number(node.dataset.index)]));
    }
    filter();
    dialog.querySelector('#pa-footer').innerHTML=button('close','close-footer');
    bind(dialog,'close-footer',()=>dialog.close());bind(dialog,'invite',()=>renderInvite(dialog,data));bind(dialog,'own-tasks',()=>renderOwnTasks(dialog,data));bind(dialog,'overview',()=>renderOverview(dialog,data));
    bind(dialog,'edit-member',node=>renderEdit(dialog,data,members[Number(node.dataset.index)]));
    bind(dialog,'revoke-member',node=>confirmAction(dialog,data,t('confirmRevoke'),members[Number(node.dataset.index)],()=>api('/api/project-members',{action:'revoke',projectId:data.projectId,email:members[Number(node.dataset.index)].email})));
    bind(dialog,'revoke-invite',node=>confirmAction(dialog,data,t('confirmInviteRevoke'),invites[Number(node.dataset.index)],()=>api('/api/invitations',{action:'revoke',projectId:data.projectId,id:invites[Number(node.dataset.index)].id})));
    bind(dialog,'resend',async node=>{const inv=invites[Number(node.dataset.index)],result=await api('/api/invitations',{action:'resend',projectId:data.projectId,id:inv.id});renderResults(dialog,data,[{email:inv.email,...result}]);});
  }
  function confirmAction(dialog,data,title,row,action) {
    dialog.querySelector('#pa-body').innerHTML=`<h3>${esc(title)}</h3><p><strong>${esc(row.displayName||row.email)}</strong><br>${esc(row.email)}</p><p>${esc(data.project.name)}</p>${row.hasCompanyAccess?`<p class="pa-help">${esc(t('companyAccess'))}</p>`:''}`;
    dialog.querySelector('#pa-footer').innerHTML=button('cancel','cancel-action')+button(row.status?'revokeInvite':'revoke','confirm-action');
    bind(dialog,'cancel-action',()=>renderOverview(dialog,data));bind(dialog,'confirm-action',async()=>{await action();await open(data.projectId);});
  }
  const opt = (value,label,selectedValue) => `<option value="${esc(value)}"${String(value)===String(selectedValue)?' selected':''}>${esc(label)}</option>`;
  function rightsFields(data, values={}) {
    const role=values.role||'viewer',scope=values.scopeKind||'project';
    return `<div class="pa-grid"><label>${esc(t('rights'))}<select name="projectRole" id="pa-role">${roleNames.map(r=>opt(r,t(r),role)).join('')}</select></label><label>${esc(t('scope'))}<select name="scopeKind" id="pa-scope">${opt('project',t('scopeProject'),scope)}${opt('departments',t('scopeDepartments'),scope)}${opt('own',t('scopeOwn'),scope)}</select></label><fieldset class="pa-wide pa-departments" id="pa-departments"${scope!=='departments'?' hidden':''}><legend>${esc(t('departments'))}</legend><div class="pa-check-grid">${(data.departments||[]).map(d=>`<label class="pa-check"><input type="checkbox" name="departmentIds" value="${esc(d.id)}"${values.departmentIds?.includes(d.id)?' checked':''}>${esc(d.name)}</label>`).join('')||`<span>${esc(t('chooseDepartments'))}</span>`}</div></fieldset></div><p class="pa-help" id="pa-rights-summary" role="status">${esc(t(role+'Hint'))}</p>${managementExpiry(data.projectId)?`<p class="pa-help">${esc(t('expiryManager'))} ${esc(readableDate(managementExpiry(data.projectId)))}</p>`:''}`;
  }
  function bindScope(dialog) {const scope=dialog.querySelector('#pa-scope'),depts=dialog.querySelector('#pa-departments'),role=dialog.querySelector('#pa-role');scope.onchange=()=>{depts.hidden=scope.value!=='departments';};role.onchange=()=>{dialog.querySelector('#pa-rights-summary').textContent=t(role.value+'Hint');if(role.value==='manager')scope.value='project';scope.disabled=role.value==='manager';scope.onchange();};role.onchange();}
  function readRights(dialog,existing=null) {
    const role=dialog.querySelector('#pa-role')?.value||'viewer',scopeKind=dialog.querySelector('#pa-scope').value;
    const departmentIds=scopeKind==='departments'?[...dialog.querySelectorAll('[name="departmentIds"]:checked')].map(n=>n.value):[];
    if(scopeKind==='departments'&&!departmentIds.length) throw new Error(t('chooseDepartments'));
    const date=dialog.querySelector('[name="accessExpiresAt"]')?.value;
    const maximum=managementExpiry(dialog.dataset.projectId);
    let expiresAt=date?new Date(date+'T23:59:59.999Z').toISOString():maximum;
    if(date&&existing?.expiresAt?.slice(0,10)===date)expiresAt=existing.expiresAt;
    if(maximum&&expiresAt&&Date.parse(expiresAt)>Date.parse(maximum)){
      if(date&&date>maximum.slice(0,10))throw new Error(t('expiryManager'));
      expiresAt=maximum;
    }
    if(expiresAt&&Date.parse(expiresAt)<=Date.now()) throw new Error(t('checkDate'));
    return {role,scopeKind,departmentIds,expiresAt};
  }
  function renderEdit(dialog,data,member) {
    dialog.querySelector('#pa-body').innerHTML=`<h3>${esc(t('edit'))}</h3><p><strong>${esc(member.displayName||member.email)}</strong><br>${esc(member.email)}</p>${rightsFields(data,member)}<label>${esc(t('expires'))}<input type="date" name="accessExpiresAt" value="${esc(member.expiresAt?.slice(0,10)||'')}"></label>${member.hasCompanyAccess?`<p class="pa-help">${esc(t('companyAccess'))}</p>`:''}`;
    dialog.querySelector('#pa-footer').innerHTML=button('cancel','cancel-edit')+button('save','save-edit');bindScope(dialog);
    if(data.canReadHistory){
      const section=document.createElement('fieldset');
      section.className='pa-revision-settings';
      section.innerHTML=`<legend>${esc(t('history'))}</legend>
        <label class="pa-check"><input name="revisionUpdates" type="checkbox">${esc(t('updates'))}</label>
        <label class="pa-check"><input name="revisionForward" type="checkbox">${esc(t('forward'))}</label>
        <small>${esc(t('revisionHelp'))}</small>`;
      dialog.querySelector('#pa-body').append(section);
      const scope=dialog.querySelector('#pa-scope');
      const refresh=()=>{
        section.disabled=scope.value!=='project';
        if(section.disabled)for(const input of section.querySelectorAll('input'))input.checked=false;
      };
      for(const input of section.querySelectorAll('input'))input.checked=accessState(member)==='active'&&!!member[input.name];
      scope.addEventListener('change',refresh);
      dialog.querySelector('#pa-role').addEventListener('change',refresh);
      refresh();
    }
    bind(dialog,'cancel-edit',()=>renderOverview(dialog,data));bind(dialog,'save-edit',async()=>{await api('/api/project-members',{action:'update',projectId:data.projectId,email:member.email,expectedUpdatedAt:member.updatedAt,...readRights(dialog,member),...(data.canReadHistory?{revisionUpdates:dialog.querySelector('[name=revisionUpdates]').checked,revisionForward:dialog.querySelector('[name=revisionForward]').checked}:{})});await open(data.projectId);});
  }
  function renderInvite(dialog,data){
    const $=s=>dialog.querySelector(s), norm=s=>String(s||'').trim().toLowerCase();
    const directory=new Map((data.candidates||[]).map(p=>[norm(p.email),p]));
    const blocked=new Map(), chosen=new Map();
    for(const p of data.invitations||[])if(p.status==='pending'&&!p.expired&&!(Date.parse(p.expiresAt)<=Date.now()))blocked.set(norm(p.email),'invited');
    for(const p of [...directory.values(),...(data.members||[])])if(p.hasCompanyAccess)blocked.set(norm(p.email),'already');
    for(const p of data.members||[])if(accessState(p)==='active')blocked.set(norm(p.email),'already');
    const company=p=>p.externalCompany||p.companyName||'';
    const companies=[...new Set([...directory.values()].map(company).filter(Boolean))];
    $('#pa-title').textContent=t('inviteTitle');
    $('#pa-body').innerHTML=`<div class="pa-compose">
      <label>${esc(t('who'))}<input type="search" autocomplete="off" id="pa-search" placeholder="${esc(t('search'))}"></label>
      <details id="pa-group"><summary>${esc(t('group'))}</summary><div class="pa-grid">
        <label>${esc(t('company'))}<select id="pa-company-filter">${opt('',t('allCompanies'),'')}${companies.map(c=>opt(c,c,'')).join('')}</select></label>
        <label>${esc(t('department'))}<select id="pa-dept-filter">${opt('',t('allDepartments'),'')}${(data.departments||[]).map(d=>opt(d.id,d.name,'')).join('')}</select></label>
      </div></details>
      <div id="pa-matches"></div><div id="pa-picked"></div>
      <details><summary>${esc(t('message'))}</summary><textarea aria-label="${esc(t('message'))}" id="pa-message" maxlength="2000" rows="3"></textarea></details>
      <details id="pa-options"><summary>${esc(t('more'))}</summary>${rightsFields(data)}
      <div class="pa-grid"><label>${esc(t('companyOptional'))}<input id="pa-external-company" maxlength="140"></label>
      <label>${esc(t('expires'))}<input type="date" name="accessExpiresAt"></label></div>
      <p class="pa-help">${esc(t('expiryHint'))}</p>${seatSummary(data)}<small>${esc(t('billing'))}</small></details>
      <small id="pa-range"></small></div>`;
    $('#pa-role').closest('label').remove();
    $('#pa-rights-summary').remove();
    const search=$('#pa-search'),group=$('#pa-group'),matches=$('#pa-matches'),picked=$('#pa-picked');
    const scope=$('#pa-scope');
    scope.onchange=()=>{
      $('#pa-departments').hidden=scope.value!=='departments';
      $('#pa-range').textContent=[scope.selectedOptions[0].textContent,$('[name=accessExpiresAt]').value||managementExpiry(data.projectId)?.slice(0,10)].filter(Boolean).join(' · ');
    };
    $('[name=accessExpiresAt]').onchange=scope.onchange;scope.onchange();
    $('#pa-footer').innerHTML=button('cancel','cancel')+button('send','send-invites');
    const send=$('[data-pa-action="send-invites"]');
    send.classList.add('pa-primary');
    bind(dialog,'cancel',()=>dialog.close());
    const valid=s=>s.length<=254&&!/[<>]/.test(s)&&/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);
    const tokens=()=>[...new Set(norm(search.value).split(/[\s,;]+/).filter(Boolean))];
    function add(emails){
      for(const email of emails)if(!blocked.has(email)&&!chosen.has(email))chosen.set(email,{role:'viewer',person:directory.get(email)||{email}});
      search.value='';errorIn(dialog,'');draw();search.focus();
    }
    function suggest(){
      const q=norm(search.value),co=group.open&&$('#pa-company-filter').value,dep=group.open&&$('#pa-dept-filter').value;
      const emails=tokens(),typed=emails.length&&emails.every(valid);
      const visible=typed?emails:[...directory.keys()].filter(email=>{
        const p=directory.get(email);
        return (q||group.open)&&(!co||co===company(p))&&(!dep||p.departmentIds?.map(String).includes(dep))&&norm([p.displayName,email].join(' ')).includes(q);
      });
      const available=visible.filter(e=>!blocked.has(e)&&!chosen.has(e));
      matches.replaceChildren();
      function option(title,list,reason){
        const b=document.createElement('button');b.type='button';b.disabled=!!reason;
        b.textContent=[title,reason].filter(Boolean).join(' · ');b.onclick=()=>add(list);matches.append(b);
      }
      if(available.length>1&&(typed||group.open))option(`${t('selectVisible')} (${available.length})`,available);
      for(const email of group.open?visible:visible.slice(0,8)){
        const p=directory.get(email);
        option([p?.displayName,email].filter(Boolean).join(' · '),[email],blocked.has(email)?t(blocked.get(email)):chosen.has(email)?'✓':'');
      }
      if(!group.open&&visible.length>8){
        const more=document.createElement('small');more.textContent=`8 / ${visible.length} · ${t('search')}`;matches.append(more);
      }
      if(!visible.length&&(q||group.open))matches.textContent=t('noCandidates');
      const count=chosen.size+(typed?available.length:0);
      send.textContent=count?`${count} ${t(count===1?'sendOne':'send').toLocaleLowerCase()}`:t('send');
      send.disabled=!count||!!(q&&!typed);
    }
    function draw(){
      picked.innerHTML=[...chosen].map(([email,{role,person}])=>`<div class="pa-choice">
        <div><strong>${esc(person.displayName||email)}</strong>${person.displayName?`<small>${esc(email)}</small>`:''}</div>
        <select aria-label="${esc(t('rights')+' '+email)}">${roleNames.map(r=>opt(r,t(r),role)).join('')}</select>
        <button type="button" class="pa-button" aria-label="${esc(t('removePerson')+' '+email)}">×</button>
        ${role==='viewer'?'':`<small>${esc(t(role+'Hint'))}</small>`}</div>`).join('');
      [...chosen].forEach(([email,item],i)=>{
        const row=picked.children[i];
        row.querySelector('button').onclick=()=>{chosen.delete(email);draw();search.focus();};
        row.querySelector('select').onchange=e=>{item.role=e.target.value;draw();picked.children[i].querySelector('select').focus();};
      });
      suggest();
    }
    search.oninput=()=>{errorIn(dialog,'');suggest();};
    search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(norm(search.value)){const options=matches.querySelectorAll('button:enabled');if(options.length===1||tokens().every(valid))options[0]?.click();}}};
    search.onpaste=e=>{
      const list=e.clipboardData.getData('text').trim().split(/[\s,;]+/).filter(Boolean).map(norm);
      if(list.length>1){e.preventDefault();search.value=list.join(', ');suggest();
        if(list.every(valid)&&!list.some(s=>blocked.has(s)))add(list);}
    };
    group.ontoggle=()=>{if(group.isConnected&&search.isConnected&&!dialog.oncancel)suggest()};$('#pa-company-filter').onchange=$('#pa-dept-filter').onchange=suggest;
    draw();dialog.scrollTop=0;search.focus();
    bind(dialog,'send-invites',async node=>{
      const list=tokens();
      if(list.some(e=>!valid(e)))throw new Error(t('invalidEmail')+search.value);
      if(list.length)add(list);
      if(!chosen.size)return;
      let rights;
      try{rights=readRights(dialog);}catch(e){$('#pa-options').open=true;throw e;}
      if(rights.scopeKind!=='project'&&[...chosen.values()].some(p=>p.role==='manager')){
        $('#pa-options').open=true;throw new Error(t('managerHint'));
      }
      const personalMessage=$('#pa-message').value,externalCompany=$('#pa-external-company').value;
      dialog.querySelectorAll('button,input,textarea,select').forEach(n=>n.disabled=true);
      dialog.oncancel=e=>e.preventDefault();node.textContent=t('busy');
      const results=[];
      for(const [email,{role,person}] of chosen){
        try{
          const result=await api('/api/invitations',{action:'create',projectId:data.projectId,email,displayName:person.displayName||email.split('@')[0],projectRole:role,scopeKind:rights.scopeKind,departmentIds:rights.departmentIds,accessExpiresAt:rights.expiresAt,personalMessage,externalCompany:person.externalCompany||externalCompany});
          results.push({email,...result});
        }catch(error){results.push({email,error:error.message});}
      }
      dialog.oncancel=null;renderResults(dialog,data,results);$('[data-pa-action="close"]').disabled=false;
    });
  }
  function seatSummary(data) {const s=data.seats||{},limit=s.limit??data.seatLimit;if(limit==null)return '';return `<p class="pa-seats">${esc(t('seats'))}: ${esc(s.active??data.activeUsers??0)} / ${esc(limit)} · ${esc(s.pending??data.pendingInvites??0)} ${esc(t('reserved'))}${s.available!=null?' · '+esc(s.available)+' '+esc(t('available')):''}</p>`;}
  function renderResults(dialog,data,results) {
    dialog.querySelector('#pa-body').innerHTML=`<h3>${esc(t('delivery'))}</h3><div class="pa-member-list">${results.map((r,i)=>`<article class="pa-person"><strong>${esc(r.email)}</strong><p>${r.error?`${statusBadge('failedRequest')} ${esc(r.error)}`:statusBadge(r.deliveryStatus||'notSent')}</p>${r.inviteUrl?`<label>${esc(t('link'))}<input type="text" readonly value="${esc(r.inviteUrl)}" id="pa-link-${i}"></label>${button('copy','copy-link',`data-index="${i}"`)}`:''}</article>`).join('')}</div>`;
    dialog.querySelector('#pa-footer').innerHTML=button('people','refresh-people')+button('done','done');bind(dialog,'done',()=>dialog.close());bind(dialog,'refresh-people',()=>open(data.projectId));bind(dialog,'copy-link',async node=>{const input=dialog.querySelector('#pa-link-'+node.dataset.index);try{await navigator.clipboard.writeText(input.value);node.textContent=t('copied');}catch{input.focus();input.select();}});
  }
  function ownTaskRows(projectId) {
    const u=user(),state=st();const grant=grantFor(projectId);
    if(u.supportReadOnly||window.CWSCompany?.get?.()?.supportSession||!u.email?.trim())return [];
    if((u.accessScope==='projects'||!['admin','planner'].includes(u.role)) && (!grant||!['member','planner','manager'].includes(grant.role)))return [];
    const resources=[...Object.entries(state.resources?.byId||{}),...(state.settings?.tables?.employees||[]).map(row=>[String(row.id),row])];
    const ids=new Set(resources.filter(([,row])=>String(row.email||'').toLowerCase()===String(u.email||'').toLowerCase()).map(([id])=>String(id)));
    const directlyOwned=row=>[...(row.employeeIds||[]),row.resourceId,row.resource].some(id=>id&&ids.has(String(id)));
    const assigned=new Set((state.planningAssignments||[]).filter(row=>String(row.projectId)===String(projectId)&&row.ganttTaskId&&directlyOwned(row)).map(row=>String(row.ganttTaskId)));
    const companyWriter=u.accessScope!=='projects'&&['admin','planner'].includes(u.role);
    return (state.ganttV2?.byProject?.[projectId]?.rows||[]).filter(row=>{
      if(row.scopeContext||row.type==='summary'||row.type==='milestone'||!directlyOwned(row)&&!assigned.has(String(row.id)))return false;
      if(!companyWriter&&grant?.scopeKind==='departments')return grant.departmentIds?.includes(C()?.departments?.resolve?.(row.departmentId||row.department||row.dept,state)||String(row.departmentId||row.department||row.dept||''));
      return true;
    });
  }
  function renderOwnTasks(dialog,data) {
    const rows=ownTaskRows(data.projectId);
    dialog.querySelector('#pa-body').innerHTML=tabBar(data,'tasks')+`<h3>${esc(t('ownTasks'))}</h3><div class="pa-member-list">${rows.map((row,i)=>`<form class="pa-person pa-task" data-task-id="${esc(row.id)}"><h4>${esc(row.name||row.title||row.id)}</h4><div class="pa-grid"><label>${esc(t('progress'))}<input type="number" name="progress" min="0" max="100" step="1" required value="${esc(Number(row.progress)||0)}"></label><label>${esc(t('status'))}<select name="status">${opt('gepland',t('planned'),String(row.status||'gepland').toLowerCase())}${opt('bezig',t('ongoing'),String(row.status||'').toLowerCase())}${opt('gereed',t('completed'),String(row.status||'').toLowerCase())}</select></label><label class="pa-wide">${esc(t('notes'))}<textarea name="notes" maxlength="10000">${esc(row.notes||'')}</textarea></label></div><div class="pa-actions"><button class="pa-button" type="submit">${esc(t('save'))}</button><span class="pa-task-result" aria-live="polite"></span></div></form>`).join('')||`<p>${esc(t('noTasks'))}</p>`}</div>`;
    dialog.querySelector('#pa-footer').innerHTML=button('close','close-footer');bind(dialog,'close-footer',()=>dialog.close());bind(dialog,'overview',()=>renderOverview(dialog,data));bind(dialog,'own-tasks',()=>renderOwnTasks(dialog,data));
    dialog.querySelectorAll('.pa-task').forEach(form=>form.onsubmit=async event=>{event.preventDefault();const submit=form.querySelector('button');submit.disabled=true;errorIn(dialog,'');try{const values=new FormData(form),progress=Number(values.get('progress'));if(!Number.isFinite(progress)||progress<0||progress>100)throw new Error(t('progress'));const result=C().mutate('project_task_progress',{projectId:data.projectId,taskId:form.dataset.taskId},draft=>{const row=draft.ganttV2?.byProject?.[data.projectId]?.rows?.find(r=>String(r.id)===form.dataset.taskId);if(!row)throw new Error(t('noTasks'));row.progress=progress;row.status=String(values.get('status'));row.notes=String(values.get('notes'));});if(result?.ok===false)throw new Error(result.errors?.[0]||t('error'));const saved=await C().persistNow('project-task-progress');if(saved===false||saved?.ok===false||C().hasPendingChanges?.())throw new Error(saved?.error?.message||C().storageStatus?.lastError||t('error'));form.querySelector('.pa-task-result').textContent=t('saved');}catch(error){errorIn(dialog,error.message);}finally{submit.disabled=false;}});
  }
  function attachFrame() {
    const fr=frame(); let doc;
    try {doc=fr?.contentDocument;}catch{return;}
    if(!doc?.body)return;
    const app=frameApp();
    if(!['projecten','gantt'].includes(app))return;
    const route=new URL(location.href),sharedCompany=route.searchParams.get('sharedCompany');
    if(sharedCompany){
      // A load event may belong to the initial about:blank placeholder.
      // Wait until the authenticated state and its grants have both arrived.
      if(!C()?.isStateReady?.()||!window.CWSCompany?.get?.())return;
      if(sharedCompany!==window.CWSCompany.get().companyId){
        window.CWSCompany?.block?.(t('sharedExpired'));return;
      }
      const requested=route.searchParams.get('projectId');
      if(!requested||!grantFor(requested)||!Object.hasOwn(st().projects?.byId||{},requested)){
        window.CWSCompany?.block?.(t('sharedExpired'));return;
      }
      if(app==='projecten'&&route.searchParams.get('app')==='projecten'){
        selectedProject=requested;
        route.searchParams.delete('sharedCompany');route.searchParams.delete('projectId');history.replaceState(null,'',route);
      }
    }
    if(app==='gantt')applyRequestedProject();
    if(!doc.getElementById('pa-frame-style')){const link=doc.createElement('link');link.id='pa-frame-style';link.rel='stylesheet';link.href='/css/project-access.css?v=20261216-participants';doc.head.append(link);}
    let bar=doc.getElementById('pa-project-toolbar');
    if(!bar){bar=doc.createElement('div');bar.id='pa-project-toolbar';bar.className='pa-toolbar';bar.dataset.noPrint='true';const container=app==='gantt'?doc.querySelector('.gantt-shell'):doc.querySelector('.projects-infinite-panel');if(!container)return;container.prepend(bar);}
    const projects=Object.entries(st().projects?.byId||{}).filter(([,p])=>!p.deletedAt&&!p.deleted);
    // Match the filtered split/undo result once. Later explicit choices must stay selected.
    const target=st().ui?.globalSearchTarget;
    if(app==='projecten'&&!sharedCompany&&target?.module==='projecten'&&target.source==='project-split'&&
        target.openedAt&&target.openedAt!==lastSplitTarget&&Date.parse(target.openedAt)+120000>=Date.now()&&
        projects.some(([id])=>id===target.projectId)&&canManage(target.projectId)){
      selectedProject=target.projectId;
      lastSplitTarget=target.openedAt;
    }
    if(app==='projecten'&&(!selectedProject||!st().projects?.byId?.[selectedProject]))selectedProject=projects[0]?.[0]||'';
    const id=app==='gantt'?String(fr.contentWindow.CWS_GanttFrameAPI?.getProjectId?.()||''):selectedProject;
    const guest=user().accessScope==='projects',manage=canManage(id),tasks=ownTaskRows(id).length;
    const key=[app,id,guest,manage,tasks,projects.map(([id,p])=>id+':'+p.name).join('|'),lang()].join('~');
    if(bar.dataset.key!==key){
      bar.dataset.key=key;
      const picker=app==='projecten'
        ?`<label><span>${esc(t('project'))}</span><select id="pa-project-select" aria-label="${esc(t('chooseProject'))}">${opt('',t('chooseProject'),id)}${projects.map(([pid,p])=>opt(pid,[p.nr,p.name||pid].filter(Boolean).join(' · '),id)).join('')}</select></label>`
        :guest?'':`<span class="pa-toolbar-title">${esc(t('people'))}</span>`;
      const primary=guest&&!manage?'shared':'people';
      bar.innerHTML=picker+`<div class="pa-actions">
        <button class="pa-button" data-pa-open="${primary}"${!id?' disabled':''}>${esc(t(primary))}</button>
        ${manage?`<button class="pa-button pa-primary" data-pa-open="invite"${!id?' disabled':''}>${esc(t('invite'))}</button>`:''}
        ${tasks?`<button class="pa-button" data-pa-open="tasks">${esc(t('ownTasks'))}</button>`:''}
      </div>`;
      bar.querySelector('select')?.addEventListener('change',e=>{selectedProject=e.target.value;attachFrame();});
      bar.querySelectorAll('[data-pa-open]').forEach(btn=>btn.onclick=async()=>{
        await open(app==='gantt'?fr.contentWindow.CWS_GanttFrameAPI?.getProjectId?.():selectedProject,btn.dataset.paOpen);
        if(btn.dataset.paOpen==='tasks'&&currentDialog)currentDialog.querySelector('[data-pa-action="own-tasks"]')?.click();
      });
    }
    if(app==='projecten'){
      doc.querySelectorAll('.mobile-project-card[data-project-id]').forEach(card=>{if(card.querySelector('[data-pa-row]'))return;const btn=doc.createElement('button');btn.type='button';btn.className='pa-row-button';btn.dataset.paRow=card.dataset.projectId;btn.textContent=t('people');btn.onclick=()=>open(btn.dataset.paRow);(card.querySelector('.mobile-card-actions')||card).append(btn);});
    }
    if(user().accessScope==='projects'){
      ['saveRevisionBtn','revisionsBtn','setBaselineBtn','generateBtn','templateSel'].forEach(id=>{const el=doc.getElementById(id);if(el){el.disabled=true;doc.querySelectorAll(`[data-trigger="${id}"]`).forEach(b=>b.disabled=true);}});
    }
  }
  function scheduleHook() {if(hookTimer)return;hookTimer=setTimeout(()=>{hookTimer=null;attachFrame();},50);}
  function applyRequestedProject() {
    const url=new URL(location.href),projectId=url.searchParams.get('projectId');
    if(!projectId||!Object.hasOwn(st().projects?.byId||{},projectId))return;
    const api=frame()?.contentWindow?.CWS_GanttFrameAPI;if(typeof api?.selectProject!=='function')return;
    // An invitation targets the live model even when the previous session had
    // this same project open on a revision or with task filters applied.
    const fromInvitation=url.searchParams.has('sharedCompany');
    if(fromInvitation||String(api.getProjectId?.()||'')!==projectId)api.selectProject(projectId,{fromInvitation});
    if(String(api.getProjectId?.()||'')!==projectId)return;
    selectedProject=projectId;url.searchParams.delete('projectId');url.searchParams.delete('sharedCompany');history.replaceState(null,'',url);
  }
  function frameLoaded() {
    frameObserver?.disconnect();attachFrame();
    try {const doc=frame().contentDocument;frameObserver=new MutationObserver(scheduleHook);frameObserver.observe(doc.body,{childList:true,subtree:true});doc.addEventListener('change',scheduleHook);doc.addEventListener('click',scheduleHook);
      scheduleHook();
    }catch{}
  }
  window.CWS_ProjectAccess={open,allowed,canManage,selectedProject:selected,grantFor,ownTaskRows,refresh:attachFrame};
  frame().addEventListener('load',frameLoaded);document.addEventListener('cws:appchange',scheduleHook);window.addEventListener('cws:gantt-viewchange',scheduleHook);C()?.subscribe?.(scheduleHook);scheduleHook();
})();
