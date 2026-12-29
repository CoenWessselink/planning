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
  const C = () => window.CWS;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const opt = (value,label,selectedValue) => `<option value="${esc(value)}"${String(value)===String(selectedValue)?' selected':''}>${esc(label)}</option>`;
  const user = () => C()?.getCurrentUser?.() || {};
  const st = () => C()?.getState?.() || {};
  const frame = () => document.getElementById('appFrame');
  const frameApp = () => { const fr=frame();return fr?.dataset.loadedApp||new URL(fr?.src||location.href,location.href).searchParams.get('app')||''; };
  const roleNames = ['viewer','member','planner','manager'];
  const grants = () => (user().projectGrants || []).filter(g => g && g.active!==false && g.active!==0 && (!g.expiresAt || Date.parse(g.expiresAt) > Date.now()));
  let selectedProject = '', lastSplitTarget = '', frameObserver = null, hookTimer = null;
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
  let dialogs = null, dialogsPending = null;
  const dialogOwner=()=>JSON.stringify([window.CWSCompany?.get?.()?.companyId,
    window.CWSCompany?.get?.()?.email,window.CWSCompany?.get?.()?.supportSession?.id,
    user().email,user().role,user().accessScope,user().projectGrants,user().supportReadOnly]);
  function loadDialogs(){
    if(dialogs)return Promise.resolve(dialogs);
    if(dialogsPending)return dialogsPending;
    dialogsPending=(async()=>{
      if(!window.CWSProjectDialogs)await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='/js/core/project-access-dialogs.js?v=20261229-21';
        script.onload=resolve;
        script.onerror=()=>{script.remove();reject(new Error(t('error')));};
        document.head.append(script);
      });
      if(typeof window.CWSProjectDialogs!=='function')throw new Error(t('error'));
      dialogs=window.CWSProjectDialogs({C,t,esc,user,st,selected,grants,grantFor,managementExpiry,
        canManage,ownTaskRows,roleNames,setSelected:id=>{selectedProject=id;}});
      return dialogs;
    })().finally(()=>{dialogsPending=null;});
    return dialogsPending;
  }
  async function open(id, initial = 'people'){
    const projectId=String(id||selected());if(!projectId)return;
    const owner=dialogOwner();
    try{
      const ui=await loadDialogs();
      // A late download never opens a dialog for a different account,
      // company, support session or set of project permissions.
      if(owner!==dialogOwner())return;
      return await ui.open(projectId,initial);
    }catch(error){window.UI?.toast?.(error.message||t('error'),'warn');}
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
  function attachFrame() {
    const fr=frame(); let doc;
    try {doc=fr?.contentDocument;}catch{return;}
    if(!doc?.body)return;
    const app=frameApp();
    if(!['projecten','gantt'].includes(app))return;
    const route=new URL(location.href),sharedCompany=route.searchParams.get('sharedCompany');
    if(route.searchParams.has('qrCompany')){
      if(!C()?.isStateReady?.()||!window.CWSCompany?.get?.())return;
      // Scanning a QR does not grant access. Check the authenticated projection
      // before selecting a project, including when its ID matches another tenant.
      if(!window.CWSProjectQR?.accepts?.(route)){
        window.CWSCompany?.block?.(t('sharedExpired'));return;
      }
      if(app!=='gantt')return;
    }
    if(sharedCompany){
      // A load event may belong to the initial about:blank placeholder.
      // Wait until the authenticated state and its grants have both arrived.
      if(!C()?.isStateReady?.()||!window.CWSCompany?.get?.())return;
      if(sharedCompany!==window.CWSCompany.get().companyId){
        window.CWSCompany?.block?.(t('sharedExpired'));return;
      }
      const requested=route.searchParams.get('projectId');
      const managerLink=app==='gantt'&&route.searchParams.has('chain')&&canManage(requested);
      if(!requested||(!managerLink&&!grantFor(requested))||!Object.hasOwn(st().projects?.byId||{},requested)){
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
    const qr=app==='gantt' && window.CWSProjectQR?.canShow?.(id);
    const key=[app,id,guest,manage,qr,tasks,projects.map(([id,p])=>id+':'+p.name).join('|'),lang()].join('~');
    if(bar.dataset.key!==key){
      bar.dataset.key=key;
      const picker=app==='projecten'
        ?`<label><span>${esc(t('project'))}</span><select id="pa-project-select" aria-label="${esc(t('chooseProject'))}">${opt('',t('chooseProject'),id)}${projects.map(([pid,p])=>opt(pid,[p.nr,p.name||pid].filter(Boolean).join(' · '),id)).join('')}</select></label>`
        :guest?'':`<span class="pa-toolbar-title">${esc(t('people'))}</span>`;
      const primary=guest&&!manage?'shared':'people';
      bar.innerHTML=picker+`<div class="pa-actions">
        <button class="pa-button" data-pa-open="${primary}"${!id?' disabled':''}>${esc(t(primary))}</button>
        ${manage?`<button class="pa-button pa-primary" data-pa-open="invite"${!id?' disabled':''}>${esc(t('invite'))}</button>`:''}
        ${qr?`<button class="pa-button" type="button" data-project-qr>${esc(window.CWSProjectQR.label())}</button>`:''}
        ${tasks?`<button class="pa-button" data-pa-open="tasks">${esc(t('ownTasks'))}</button>`:''}
      </div>`;
      bar.querySelector('select')?.addEventListener('change',e=>{selectedProject=e.target.value;attachFrame();});
      bar.querySelector('[data-project-qr]')?.addEventListener('click',()=>window.CWSProjectQR.open());
      bar.querySelectorAll('[data-pa-open]').forEach(btn=>btn.onclick=async()=>{
        await open(app==='gantt'?fr.contentWindow.CWS_GanttFrameAPI?.getProjectId?.():selectedProject,btn.dataset.paOpen);
        if(btn.dataset.paOpen==='tasks')dialogs?.currentDialog()?.querySelector('[data-pa-action="own-tasks"]')?.click();
      });
    }
    window.CWSChain?.attach?.({doc,app,bar,id,manage});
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
    const fromInvitation=url.searchParams.has('sharedCompany')||url.searchParams.has('qrCompany');
    if(fromInvitation||String(api.getProjectId?.()||'')!==projectId)api.selectProject(projectId,{fromInvitation});
    if(String(api.getProjectId?.()||'')!==projectId)return;
    selectedProject=projectId;url.searchParams.delete('projectId');url.searchParams.delete('sharedCompany');url.searchParams.delete('qrCompany');history.replaceState(null,'',url);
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
