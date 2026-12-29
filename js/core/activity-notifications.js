/* Task-scoped in-app notices. No outbound delivery, grant or account mutation. */
(function(){
 'use strict';const W=window,L=W.CWSLocale||{t:x=>x},t=x=>L.t(x);
 L.register?.({
  'Hier staan maximaal 100 recente taakmeldingen.':{en:'Up to 100 recent task notifications are shown here.',de:'Hier werden bis zu 100 aktuelle Aufgabenmeldungen angezeigt.'},
  'Kies minimaal één deelnemer.':{en:'Select at least one participant.',de:'Wählen Sie mindestens einen Teilnehmer.'},
  'Controleer de gebeurtenis, deelnemers en het kanaal.':{en:'Check the event, participants and channel.',de:'Prüfen Sie Ereignis, Teilnehmer und Kanal.'},
  'Een gekozen deelnemer heeft geen toegang tot dit werkpakket.':{en:'A selected participant has no access to this work package.',de:'Ein ausgewählter Teilnehmer hat keinen Zugriff auf dieses Arbeitspaket.'},
  'Kies maximaal twintig toegestane deelnemers.':{en:'Select at most twenty permitted participants.',de:'Wählen Sie höchstens zwanzig berechtigte Teilnehmer.'},
  'Geen rechten om meldingen in te stellen.':{en:'You do not have permission to configure notifications.',de:'Sie sind nicht berechtigt, Meldungen einzurichten.'},
  'Taakmeldingen zijn alleen beschikbaar in uw eigen gebruikerssessie.':{en:'Task notifications are available only in your own user session.',de:'Aufgabenmeldungen sind nur in Ihrer eigenen Benutzersitzung verfügbar.'},
  'Deze meldingsregel is elders gewijzigd. Open de actuele instellingen opnieuw.':{en:'This notification rule has changed elsewhere. Reopen the current settings.',de:'Diese Meldungsregel wurde an anderer Stelle geändert. Öffnen Sie die aktuellen Einstellungen erneut.'},
  'Deze meldingsregel is elders gewijzigd.':{en:'This notification rule has changed elsewhere.',de:'Diese Meldungsregel wurde an anderer Stelle geändert.'},
  'De meldingsregel bestaat niet meer.':{en:'The notification rule no longer exists.',de:'Die Meldungsregel existiert nicht mehr.'},
  'Een melding is niet meer beschikbaar.':{en:'A notification is no longer available.',de:'Eine Meldung ist nicht mehr verfügbar.'},
  'Taakmeldingen':{en:'Task notifications',de:'Aufgabenmeldungen'},'Je bent genoemd':{en:'You were mentioned',de:'Sie wurden erwähnt'},
  'Gewijzigde kolom':{en:'Changed column',de:'Geänderte Spalte'},'Kanaal: melding in CWS':{en:'Channel: notification in CWS',de:'Kanal: Meldung in CWS'},
  'Geen taakmeldingen.':{en:'No task notifications.',de:'Keine Aufgabenmeldungen.'},'Als gelezen markeren':{en:'Mark as read',de:'Als gelesen markieren'},
  'Gelezen':{en:'Read',de:'Gelesen'},'Taak openen':{en:'Open task',de:'Aufgabe öffnen'},'Meldingen konden niet worden geladen.':{en:'Notifications could not be loaded.',de:'Meldungen konnten nicht geladen werden.'},
  'Deelnemer noemen':{en:'Mention a participant',de:'Teilnehmer erwähnen'},'Gekozen deelnemers krijgen een melding in CWS; dit verleent geen toegang en verstuurt geen e-mail.':{en:'Selected participants receive an in-app notification. This grants no access and sends no email.',de:'Ausgewählte Teilnehmer erhalten eine Meldung in CWS. Dies gewährt keinen Zugriff und sendet keine E-Mail.'},
  'Meldingsregels':{en:'Notification rules',de:'Meldungsregeln'},'Gebeurtenis / kolom':{en:'Event / column',de:'Ereignis / Spalte'},'Status gewijzigd':{en:'Status changed',de:'Status geändert'},
  'Datum gewijzigd':{en:'Date changed',de:'Datum geändert'},'Uren gewijzigd':{en:'Hours changed',de:'Stunden geändert'},'Mensen gewijzigd':{en:'People changed',de:'Personen geändert'},
  'Middelen gewijzigd':{en:'Resources changed',de:'Betriebsmittel geändert'},'Opmerking gewijzigd':{en:'Note changed',de:'Notiz geändert'},'Ontvangers':{en:'Recipients',de:'Empfänger'},
  'Regel opslaan':{en:'Save rule',de:'Regel speichern'},'Uitschakelen':{en:'Disable',de:'Deaktivieren'},'Inschakelen':{en:'Enable',de:'Aktivieren'},
  'Alleen nieuwe relevante wijzigingen leveren één melding per gebeurtenis op.':{en:'Only new relevant changes produce one notification per event.',de:'Nur neue relevante Änderungen erzeugen eine Meldung pro Ereignis.'},
  'Nog geen meldingsregels.':{en:'No notification rules yet.',de:'Noch keine Meldungsregeln.'},'Meldinginstellingen opgeslagen.':{en:'Notification settings saved.',de:'Meldungseinstellungen gespeichert.'}
 });
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;},company=()=>W.CWSCompany||W.parent?.CWSCompany;
 const fields={status:'Status gewijzigd',date:'Datum gewijzigd',hours:'Uren gewijzigd',employeeIds:'Mensen gewijzigd',resourceBookings:'Middelen gewijzigd',notes:'Opmerking gewijzigd'};
 function button(label,run){const b=node('button',t(label));b.type='button';b.className='dp-button btn';b.onclick=run;return b;}
 async function request(url,options){const api=company(),owner=api?.get?.();if(!api?.fetch)throw Error(t('Meldingen konden niet worden geladen.'));const response=await api.fetch(url,{cache:'no-store',...options}),data=await response.json();if(api.get()?.companyId!==owner?.companyId||api.get()?.email!==owner?.email)throw Error(t('Meldingen konden niet worden geladen.'));if(!response.ok)throw Error(t(data.error||'Meldingen konden niet worden geladen.'));return data;}
 function selectParticipants(rows){const select=node('select');select.multiple=true;select.size=Math.min(5,Math.max(2,rows.length));select.setAttribute('aria-label',t('Ontvangers'));for(const row of rows)select.append(new Option(row.name+' · '+row.email,row.email));return select;}
 async function attach({comments,assignmentId,readonly,onMentions}){
  if(readonly)return;
  const box=node('section');box.dataset.activityNotifications='';box.className='dp-activity-notifications';comments.append(box);const message=node('p');box.append(message);
  try{
   const data=await request('/api/planning/activity-notifications?id='+encodeURIComponent(assignmentId));if(!box.isConnected)return;

   const mentionLabel=node('label',t('Deelnemer noemen')),mentions=selectParticipants(data.participants);mentions.dataset.activityMentions='';mentions.setAttribute('aria-label',t('Deelnemer noemen'));mentionLabel.className='dp-field';mentionLabel.append(mentions);box.append(mentionLabel,node('p',t('Gekozen deelnemers krijgen een melding in CWS; dit verleent geen toegang en verstuurt geen e-mail.')));mentions.onchange=()=>onMentions([...mentions.selectedOptions].map(o=>o.value));
   box.append(node('h3',t('Meldingsregels')),node('p',t('Kanaal: melding in CWS')),node('p',t('Alleen nieuwe relevante wijzigingen leveren één melding per gebeurtenis op.')));
   const list=node('div');box.append(list);const render=rules=>{list.replaceChildren();if(!rules.length)list.append(node('p',t('Nog geen meldingsregels.')));for(const rule of rules){const row=node('p',t(fields[rule.field])+' · '+rule.recipients.join(', ')+' · '+t('Kanaal: melding in CWS')+' ');row.append(button(rule.active?'Uitschakelen':'Inschakelen',async()=>{try{await save({...rule,active:!rule.active});}catch(e){message.textContent=e.message;}}));list.append(row);}};render(data.rules);
   const fieldLabel=node('label',t('Gebeurtenis / kolom')),field=node('select');field.setAttribute('aria-label',t('Gebeurtenis / kolom'));for(const[key,label]of Object.entries(fields))field.append(new Option(t(label),key));fieldLabel.className='dp-field';fieldLabel.append(field);
   const recipients=selectParticipants(data.participants),recipientLabel=node('label',t('Ontvangers'));recipientLabel.className='dp-field';recipientLabel.append(recipients);box.append(fieldLabel,recipientLabel);
   let saving=false;async function save(rule){if(saving)return;saving=true;try{await request('/api/planning/activity-notifications',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:rule.id,assignmentId,field:rule.field,recipients:rule.recipients,channel:'in_app',active:rule.active,version:rule.version})});const refreshed=await request('/api/planning/activity-notifications?id='+encodeURIComponent(assignmentId));render(refreshed.rules);message.textContent=t('Meldinginstellingen opgeslagen.');}finally{saving=false;}}
   box.append(button('Regel opslaan',async()=>{try{await save({id:crypto.randomUUID(),field:field.value,recipients:[...recipients.selectedOptions].map(o=>o.value),active:true,version:0});}catch(e){message.textContent=e.message;}}));
  }catch(error){if(box.isConnected)message.textContent=error.message;}
 }
 async function appendInbox(host){
  if(company()?.moduleAllowed&&!company().moduleAllowed('capaciteit-dagplanning'))return;
  const section=node('section');section.dataset.taskNotificationInbox='';section.append(node('h3',t('Taakmeldingen')),node('p',t('Kanaal: melding in CWS')),node('p',t('Hier staan maximaal 100 recente taakmeldingen.')));host.append(section);
  try{const data=await request('/api/planning/activity-notifications');if(!section.isConnected)return;if(!data.messages.length)section.append(node('p',t('Geen taakmeldingen.')));
   for(const item of data.messages){const article=node('article');article.dataset.taskNotification=item.key;article.append(node('strong',item.title),node('p',(item.kind==='mention'?t('Je bent genoemd'):t(fields[item.field]))+' · '+item.actor+' · '+new Date(item.at.includes('T')?item.at:item.at.replace(' ','T')+'Z').toLocaleString(L.locale?.()||'nl-NL')));if(item.text)article.append(node('p',item.text));
    const open=button('Taak openen',async()=>{try{const owner=company()?.get?.();host.closest('.cws-modal')?.querySelector('.cws-modal-hdr>button')?.click();W.Router?.loadApp?.('capaciteit-dagplanning');for(let i=0;i<80;i++){if(company()?.get?.()?.companyId!==owner?.companyId)throw Error(t('Meldingen konden niet worden geladen.'));const frame=W.document.getElementById('appFrame'),board=frame?.contentWindow?.CWS_DayPlanningBoard,dialogs=frame?.contentWindow?.CWS_DayPlanningDialogs;if(frame?.dataset.loadedApp==='capaciteit-dagplanning'&&board&&dialogs){const row=(W.CWS?.getState?.().planningAssignments||[]).find(row=>row.id===item.assignmentId);if(!row)throw Error(t('Meldingen konden niet worden geladen.'));board.setState({date:row.date,scale:'detail',layout:'board',query:'',projectId:'',resourceId:''});dialogs.openAssignment({assignmentId:item.assignmentId});return;}await new Promise(resolve=>setTimeout(resolve,100));}throw Error(t('Meldingen konden niet worden geladen.'));}catch(error){W.UI?.toast?.(error.message);}});article.append(open);
    article.append(item.read?node('span',t('Gelezen')):button('Als gelezen markeren',async e=>{const control=e.currentTarget;try{await request('/api/planning/activity-notifications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({keys:[item.key]})});control.replaceWith(node('span',t('Gelezen')));}catch(error){article.append(node('p',error.message));}}));section.append(article);
   }
  }catch(error){if(section.isConnected)section.append(node('p',error.message));}
 }
 W.CWS_ActivityNotifications={attach,appendInbox};
})();
