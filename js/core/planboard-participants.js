/* Explicit per-board grants sit below current company rights. */
(() => {
 'use strict';
 const dictionaries={nl:['Borddeelnemers','Sluiten','Laden…','Bestaande bedrijfstoegang blijft gelden en kan hier niet worden ingetrokken. Een bordrol geeft nooit extra bedrijfs- of projectrechten.','Deelnemer uitnodigen','Naam','E-mailadres','Bordrol','Alleen bekijken','Planner','Bordbeheerder','Bordtoegang geldig tot','Persoonlijk bericht','Gedeelde kolommen','Uitnodiging per e-mail versturen','Uitnodiging maken','Bestaande bedrijfstoegang','Expliciete bordtoegang','Uitnodigingen','Toegang intrekken','Rol / einddatum aanpassen','Intrekken','Opnieuw uitnodigen','Deel-link kopiëren','Link gekopieerd','Geen deelnemers of uitnodigingen.','Planner vereist bestaande bedrijfsrechten als planner; bordbeheer vereist bedrijfsbeheerder. Een momentopname is uitsluitend alleen-lezen.','De ontvanger ziet alleen de gekozen zichtbare kolommen van dit bord. Nieuwe kolommen worden niet automatisch gedeeld. Interne opmerkingen, links en verborgen waarden blijven privé.','Aangevraagd','Aangeboden aan maildienst','Verzending mislukt','Verzenduitkomst onzeker','Mailinstelling vereist','Geen e-mail aangevraagd','Geaccepteerd','Ingetrokken','Verlopen','Actief','Niet actief','Dit wijzigt geen planningsgegevens en verstuurt geen bericht.','Opslaan','Bordtoegang aanpassen','De uitnodiging is vastgelegd. De link vervalt na maximaal zeven dagen; geaccepteerde toegang gebruikt de gekozen einddatum.','Een bestaande uitnodiging wordt ingetrokken en vervangen. Versturen is een bewuste keuze.','Verzenden','Zoek bestaande gebruiker op naam of e-mailadres'],en:['Board participants','Close','Loading…','Existing company access remains and cannot be revoked here. A board role never grants additional company or project rights.','Invite participant','Name','Email','Board role','View only','Planner','Board administrator','Board access expires','Personal message','Shared columns','Email the invitation','Create invitation','Inherited company access','Explicit board access','Invitations','Revoke access','Change role / expiry','Revoke','Invite again','Copy personal link','Link copied','No participants or invitations.','Planner requires existing company planner rights; board administration requires a company administrator. A snapshot is always read only.','The recipient sees only the chosen visible columns of this board. New columns are not shared automatically. Internal comments, links and hidden values stay private.','Requested','Submitted to email service','Sending failed','Delivery outcome uncertain','Email setup required','No email requested','Accepted','Revoked','Expired','Active','Inactive','This changes no planning data and sends no message.','Save','Change board access','The invitation is recorded. The link expires within seven days; accepted access uses the chosen expiry date.','The existing invitation will be revoked and replaced. Sending is an explicit choice.','Send','Find an existing user by name or email'],de:['Plantafelteilnehmer','Schließen','Wird geladen…','Bestehender Unternehmenszugriff bleibt bestehen und kann hier nicht entzogen werden. Eine Plantafelrolle gewährt keine zusätzlichen Unternehmens- oder Projektrechte.','Teilnehmer einladen','Name','E-Mail','Plantafelrolle','Nur ansehen','Planer','Plantafeladministrator','Plantafelzugriff gültig bis','Persönliche Nachricht','Geteilte Spalten','Einladung per E-Mail senden','Einladung erstellen','Geerbter Unternehmenszugriff','Expliziter Plantafelzugriff','Einladungen','Zugriff entziehen','Rolle / Enddatum ändern','Widerrufen','Erneut einladen','Persönlichen Link kopieren','Link kopiert','Keine Teilnehmer oder Einladungen.','Planer benötigen bestehende Unternehmensplanerrechte; Plantafeladministration erfordert einen Unternehmensadministrator. Eine Momentaufnahme bleibt schreibgeschützt.','Empfänger sehen nur die gewählten sichtbaren Spalten dieser Plantafel. Neue Spalten werden nicht automatisch geteilt. Interne Kommentare, Links und ausgeblendete Werte bleiben privat.','Angefragt','An den E-Mail-Dienst übermittelt','Versand fehlgeschlagen','Versandausgang ungewiss','E-Mail-Einrichtung erforderlich','Keine E-Mail angefordert','Angenommen','Widerrufen','Abgelaufen','Aktiv','Inaktiv','Dies ändert keine Planungsdaten und sendet keine Nachricht.','Speichern','Plantafelzugriff ändern','Die Einladung ist erfasst. Der Link läuft innerhalb von sieben Tagen ab; angenommener Zugriff verwendet das gewählte Enddatum.','Die bestehende Einladung wird widerrufen und ersetzt. Der Versand ist eine bewusste Entscheidung.','Senden','Bestehenden Benutzer nach Name oder E-Mail suchen']};
 const language=()=>window.CWSLocale?.get?.()||window.parent?.CWSLocale?.get?.()||'nl',w=i=>(dictionaries[language()]||dictionaries.nl)[i];
 const words={
  search:['Zoek in borddeelnemers en uitnodigingen','Search board participants and invitations','Teilnehmer und Einladungen suchen'],
  lookup:['Naam of e-mailadres','Name or email','Name oder E-Mail-Adresse'],
  none:['Geen resultaten','No results','Keine Ergebnisse'],
  sender:['Uitgenodigd door','Invited by','Eingeladen von'],
  requested:['Aangevraagd op','Requested on','Angefragt am'],
  link:['Link geldig tot','Link valid until','Link gültig bis'],
  emailStatus:['Mailstatus','Email status','E-Mail-Status'],
  board:['Planbord','Board','Plantafel'],
  company:['Bedrijf','Company','Unternehmen'],
  companyAdmin:['Bedrijfsbeheerder','Company administrator','Unternehmensadministrator'],
  deptPlanner:['Afdelingsplanner','Department planner','Abteilungsplaner'],
  duplicate:['Deze persoon neemt al deel. Wijzig de bestaande toegang hieronder.','This participant already has access. Edit the existing access below.','Diese Person nimmt bereits teil. Ändern Sie den bestehenden Zugriff unten.'],
  invited:['Er staat al een uitnodiging open voor dit adres.','An invitation for this address is already pending.','Für diese Adresse ist bereits eine Einladung offen.'],
  mismatch:['De opgeslagen bordrol geldt niet meer met de huidige bedrijfsrechten.','The saved board role is no longer available with the current company permissions.','Die gespeicherte Plantafelrolle gilt wegen geänderter Unternehmensrechte nicht mehr.'],
  assign:['Kies een geldige bordrol','Choose an eligible board role','Eine zulässige Plantafelrolle wählen'],
  capped:['Alleen de laatste 200 uitnodigingen worden getoond.','Only the latest 200 invitations are shown.','Nur die letzten 200 Einladungen werden angezeigt.']
 };
 const text=key=>words[key][{nl:0,en:1,de:2}[language()]??0];
 const norm=value=>String(value||'').trim().toLowerCase();
 const roleAllowed=(value,companyRole,frozen)=>value==='viewer'||(!frozen&&(companyRole==='admin'||(companyRole==='planner'&&value==='planner')));
 const companyRoleLabel=value=>value==='admin'?text('companyAdmin'):value==='afdelingsplanner'?text('deptPlanner'):role(value);
 function limitRoles(select,companyRole,frozen){
   for(const option of select.options)option.disabled=!roleAllowed(option.value,companyRole,frozen);
   if(select.selectedOptions[0]?.disabled)select.value='viewer';
 }
 function invitationInfo(row,i,data){
   const info=node('dl');
   info.style.cssText='display:grid;grid-template-columns:fit-content(42%) minmax(0,1fr);gap:4px 12px;margin:6px 0 10px';
   function pair(label,value,timestamp=false){
     if(!value)return;
     const item=node('dd');item.style.margin='0';
     if(timestamp){const time=node('time',date(value));time.dateTime=value;item.append(time);}
     else item.textContent=value;
     info.append(node('dt',label),item);
   }
   pair(text('board'),i.boardName||data.board.name);
   pair(text('company'),data.companyName);
   pair(text('sender'),i.createdBy);
   pair(text('requested'),i.createdAt,true);
   pair(text('link'),i.expiresAt,true);
   pair(w(11),i.accessExpiresAt,true);
   pair(text('emailStatus'),status(i.deliveryStatus));
   row.append(info);
 }
 const node=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
 const role=value=>({viewer:w(8),planner:w(9),admin:w(10)})[value]||value;
 const status=value=>({pending:w(28),sent:w(29),failed:w(30),sending:w(31),uncertain:w(31),not_configured:w(32),not_requested:w(33),accepted:w(34),revoked:w(35),expired:w(36)})[value]||value;
 const date=value=>value?new Date(value).toLocaleString(window.CWSLocale?.locale?.()||window.parent?.CWSLocale?.locale?.()||'nl-NL',{dateStyle:'medium',timeStyle:'short'}):'';
 const localDay=value=>{
   const d=new Date(value);
   return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
 };
 async function open({board}){
  const company=window.parent?.CWSCompany,initial=company?.get?.();if(!initial||initial.supportSession)return;
  const dialog=node('dialog');dialog.className='pb-participants';dialog.dataset.boardParticipants='';dialog.setAttribute('aria-label',w(0)+' · '+board.name);dialog.style.cssText='width:min(920px,94vw);max-height:90vh;overflow-wrap:anywhere;box-sizing:border-box;padding:clamp(10px,3vw,20px);border:1px solid #ccd9e9;border-radius:12px;color:#102338';
  const header=node('div'),title=node('h2',w(0)+' · '+board.name),close=node('button',w(1));close.type='button';close.className='btn';header.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:12px';header.append(title,close);
  const message=node('p',w(2)),content=node('div');message.setAttribute('role','status');dialog.append(header,node('p',w(3)),message,content);document.body.append(dialog);dialog.showModal();close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  let filterValue='';
  const pinned=JSON.stringify([initial.companyId,initial.email]);
  async function api(body,query=''){
   if(JSON.stringify([company.get()?.companyId,company.get()?.email])!==pinned)throw Error('COMPANY_CONTEXT_CHANGED');
   const response=await company.fetch('/api/board-participants'+(body?'':'?boardId='+encodeURIComponent(board.boardId)+query),{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify({...body,boardId:board.boardId})}:{})});const result=await response.json();if(JSON.stringify([company.get()?.companyId,company.get()?.email])!==pinned)throw Error('COMPANY_CONTEXT_CHANGED');if(!response.ok)throw Error(result.error||'BOARD_PARTICIPANT_FAILED');return result;
  }
  const button=(label,action)=>{const b=node('button',label,'btn');b.type='button';b.onclick=async()=>{b.disabled=true;try{message.textContent='';await action();}catch(e){message.textContent=e.message;}finally{b.disabled=false;}};return b;};
  const line=(parent,label,input)=>{const l=node('label',label);l.style.cssText='display:grid;gap:4px';l.append(input);parent.append(l);return input;};
  const input=(name,type='text')=>{const e=node('input');e.name=name;e.type=type;e.className='input';return e;};
  const roles=(value,frozen)=>{const e=node('select');e.name='role';e.className='input';for(const key of frozen?['viewer']:['viewer','planner','admin'])e.add(new Option(role(key),key));e.value=value;return e;};
  async function refresh(){
   const data=await api();if(!dialog.isConnected||data.companyId!==initial.companyId||data.board.boardId!==board.boardId)return;content.replaceChildren();message.textContent='';
   const form=node('form'),grid=node('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px';form.append(node('h3',w(4)),grid,node('p',w(26)),node('p',w(27)));
   const name=line(grid,w(5),input('displayName')),email=line(grid,w(6),input('email','email')),selection=line(grid,w(7),roles('viewer',data.board.frozen)),expires=line(grid,w(11),input('accessExpiresAt','date'));name.maxLength=100;email.required=true;expires.required=true;expires.value=localDay(Date.now()+30*86400000);
   const candidates=node('datalist');candidates.id='board-participant-candidates-'+crypto.randomUUID();email.setAttribute('list',candidates.id);email.placeholder=w(45);form.append(candidates);
   function fillCandidates(members){candidates.replaceChildren(...members.map(member=>{const option=node('option');option.value=member.email;option.label=member.displayName+' · '+companyRoleLabel(member.role);return option;}));}
   const known=new Map(data.inherited.map(m=>[norm(m.email),m.role]));
   const duplicate=node('p');duplicate.setAttribute('role','status');form.append(duplicate);
   function checkRecipient(){
     const address=norm(email.value);
     limitRoles(selection,known.get(address),data.board.frozen);
     const existing=data.participants.some(p=>p.active&&norm(p.email)===address);
     const invited=data.invitations.some(i=>i.status==='pending'&&norm(i.email)===address);
     duplicate.textContent=existing?text('duplicate'):invited?text('invited'):'';
     duplicate.hidden=!duplicate.textContent;
     submit.disabled=!duplicate.hidden||form.ariaBusy==='true';
   }
   fillCandidates(data.inherited);let searchTimer;
   email.oninput=()=>{
     checkRecipient();
     clearTimeout(searchTimer);
     const needle=email.value;
     searchTimer=setTimeout(async()=>{
       if(!form.isConnected)return;
       try{
         const result=await api(null,'&q='+encodeURIComponent(needle));
         if(form.isConnected&&needle===email.value&&result.companyId===initial.companyId){
           for(const m of result.inherited)known.set(norm(m.email),m.role);
           fillCandidates(result.inherited);
           checkRecipient();
         }
       }catch(e){if(form.isConnected)message.textContent=e.message;}
     },220);
   };
   const personal=line(form,w(12),node('textarea'));personal.name='personalMessage';personal.maxLength=2000;personal.rows=2;
   const columns=node('fieldset');columns.append(node('legend',w(13)));for(const column of data.board.columns){const box=input('columns','checkbox');box.value=column.id;box.checked=true;const label=node('label');label.style.marginRight='12px';label.append(box,document.createTextNode(' '+column.name));columns.append(label);}form.append(columns);
   const send=input('sendEmail','checkbox'),sendLabel=node('label');sendLabel.append(send,document.createTextNode(' '+w(14)));form.append(sendLabel);
   const submit=node('button',w(15),'btn');submit.type='submit';submit.style.display='block';form.append(submit);content.append(form);checkRecipient();
   form.onsubmit=async event=>{event.preventDefault();if(!form.reportValidity()||submit.disabled||form.ariaBusy==='true')return;submit.disabled=true;form.ariaBusy='true';try{const result=await api({action:'invite',requestId:crypto.randomUUID(),email:email.value,displayName:name.value,role:selection.value,columns:[...columns.querySelectorAll('input:checked')].map(e=>e.value),accessExpiresAt:new Date(expires.value+'T23:59:59').toISOString(),personalMessage:personal.value,language:language(),sendEmail:send.checked});await refresh();message.textContent=w(42)+' '+status(result.invitation.deliveryStatus);if(result.inviteUrl)content.prepend(linkOutput(result.inviteUrl));}catch(e){message.textContent=e.message;}finally{form.ariaBusy='false';checkRecipient();}};
   const inherited=node('details');inherited.append(node('summary',w(16)));for(const member of data.inherited)inherited.append(node('p',member.displayName+' · '+member.email+' · '+companyRoleLabel(member.role)));content.append(inherited);
   const active=node('section'),invitations=node('section');
   active.append(node('h3',w(17)));
   const search=line(active,text('search'),input('participantSearch','search'));
   search.placeholder=text('lookup');search.value=filterValue;
   const roster=[];
   const rowFor=(parent,person)=>{
     const row=node('article');
     row.style.cssText='padding:10px 0;border-bottom:1px solid #dde5ef';
     const name=person.displayName||person.email;
     row.append(node('strong',norm(name)===norm(person.email)?person.email:name+' · '+person.email));
     roster.push({row,needle:norm(name+' '+person.email)});
     parent.append(row);return row;
   };
   for(const p of data.participants){
     const row=rowFor(active,p);
     const valid=!p.accountBlocked&&!p.grantorInactive&&roleAllowed(p.role,p.companyRole,data.board.frozen);
     row.append(node('p',role(p.role)+' · '+(p.active&&valid?w(37):w(38))+' · '+w(11)+' '+date(p.expiresAt)));
     if(p.companyRole)row.append(node('p',w(16)+' · '+companyRoleLabel(p.companyRole)));
     if(p.active&&!valid)row.append(node('p',text('mismatch')));
     if(!p.active)continue;
     row.append(button(w(19),async()=>{await api({action:'remove',email:p.email});await refresh();}));
     if(!p.accountBlocked)row.append(button(w(20),async()=>{
       if(row.querySelector('[data-edit-role]'))return;
       const editor=node('div'),r=line(editor,w(7),roles(p.role,data.board.frozen)),end=line(editor,w(11),input('expiry','date'));
       editor.dataset.editRole='';
       limitRoles(r,p.companyRole,data.board.frozen);
       end.value=localDay(p.expiresAt);end.required=true;
       const save=button(w(40),async()=>{
         if(!end.reportValidity()||!r.reportValidity())return;
         await api({action:'set',email:p.email,role:r.value,accessExpiresAt:new Date(end.value+'T23:59:59').toISOString()});
         await refresh();
       });
       if(!valid){
         r.add(new Option(text('assign'),''),0);r.value='';r.required=true;
         save.disabled=true;r.onchange=()=>{save.disabled=!r.value;};
       }
       editor.append(node('p',w(39)),save,button(w(1),async()=>editor.remove()));row.append(editor);
     }));
   }
   content.append(active);
   invitations.append(node('h3',w(18)));
   if(data.invitations.length===200)invitations.append(node('small',text('capped')));
   for(const i of data.invitations){
     const row=rowFor(invitations,i);
     row.append(node('p',role(i.role)+' · '+status(i.status)));
     invitationInfo(row,i,data);
     if(['pending','expired'].includes(i.status)){if(i.status==='pending')row.append(button(w(21),async()=>{await api({action:'revoke',id:i.id});await refresh();}));row.append(button(w(22),async()=>{
      const editor=node('div'),end=line(editor,w(11),input('renewalExpiry','date'));end.value=Date.parse(i.accessExpiresAt)>Date.now()?localDay(i.accessExpiresAt):localDay(Date.now()+30*86400000);editor.append(node('p',w(43)));const notify=input('renewalEmail','checkbox'),label=node('label');label.append(notify,document.createTextNode(' '+w(14)));editor.append(label,button(w(22),async()=>{const result=await api({action:'resend',id:i.id,requestId:crypto.randomUUID(),accessExpiresAt:new Date(end.value+'T23:59:59').toISOString(),sendEmail:notify.checked});await refresh();if(result.inviteUrl)content.prepend(linkOutput(result.inviteUrl));message.textContent=status(result.invitation.deliveryStatus);}));row.append(editor);
    }));}
   }
   content.append(invitations);
   const empty=node('p');empty.setAttribute('role','status');active.append(empty);
   search.oninput=()=>{
     filterValue=search.value;const term=norm(filterValue);
     for(const {row,needle} of roster)row.hidden=!needle.includes(term);
     empty.textContent=term?text('none'):w(25);
     empty.hidden=Boolean(active.querySelector('article:not([hidden])'));
     invitations.hidden=!invitations.querySelector('article:not([hidden])');
   };
   search.oninput();
  }
  function linkOutput(url){const box=node('div'),link=input('inviteUrl');link.value=url;link.readOnly=true;link.setAttribute('aria-label',w(23));box.append(link,button(w(23),async()=>{try{await navigator.clipboard.writeText(url);message.textContent=w(24);}catch{link.select();}}));return box;}
  try{await refresh();}catch(e){message.textContent=e.message;}
 }
 window.CWSBoardParticipants=Object.freeze({open});
})();
