/* This page never initializes company state or grants membership. The API
   checks the signed-in recipient for every read and confirmation. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s,locale:()=> 'nl-NL',get:()=> 'nl'},t=s=>L.t(s),root=document.getElementById('sharedWork'),language=document.getElementById('shareLanguage');
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>Number(n||0).toLocaleString(L.locale(),{maximumFractionDigits:2});
  const resourceLabel=r=>r.customType||t(({employee:'Medewerker',machine:'Machine',equipment:'Materieel',tool:'Gereedschap',vehicle:'Voertuig',workspace:'Werkplek',space:'Ruimte',room:'Ruimte',material:'Materiaal',consumable:'Verbruiksmiddel',document:'Document',service:'Dienst',external:'Extern',team:'Ploeg',resource:'Middel'})[r.type]||r.type||'Middel');
  const token=new URL(location.href).searchParams.get('token')||'';let current=null;
  language.value=L.get();language.onchange=()=>{const url=new URL(location.href);url.searchParams.set('lang',language.value);location.assign(url);};
  function isoWeek(value){const d=new Date(value+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+3-(d.getUTCDay()+6)%7);const first=new Date(Date.UTC(d.getUTCFullYear(),0,4));return{year:d.getUTCFullYear(),week:1+Math.round(((d-first)/86400000-3+(first.getUTCDay()+6)%7)/7)};}
  function date(value,long=false){const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleDateString(L.locale(),long?{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}:{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}):value;}
  async function api(body){const response=await fetch('/api/planning-share'+(body?'':'?token='+encodeURIComponent(token)),{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{Accept:'application/json'},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json().catch(()=>({}));if(!response.ok){const e=new Error(data.error||t('Het werkpakket kon niet worden geladen.'));e.status=response.status;e.code=data.code;throw e;}return data;}
  function render(data,message=''){
    current=data;const w=data.work,s=data.share,week=isoWeek(w.date),status=s.stale?(s.requireConfirmation?'Opnieuw bevestigen':'Gewijzigd'):({accepted:'Bevestigd',declined:'Afgewezen',pending:'Wacht op reactie',shared:'Gedeeld'})[s.status]||s.status;
    const sectionLinks=[['work-summary','Gedeeld werkpakket'],['work-people','Mensen'],['work-resources','Middelen']];
    if(w.requirements.length)sectionLinks.push(['work-requirements','Benodigdheden en voorwaarden']);
    sectionLinks.push(['work-response',s.requireConfirmation?'Jouw bevestiging':'Gedeeld met jou']);
    const menu=sectionLinks.map(([id,label])=>`<a href="#${id}">${esc(t(label))}</a>`).join('');
    root.innerHTML=`<nav class="dps-section-nav" aria-label="CWS Work">${menu}</nav><section id="work-summary" tabindex="-1" class="dps-card" data-testid="shared-work"><div class="dps-kicker">${esc(data.companyName)} · ${esc([w.project.nr,w.project.name].filter(Boolean).join(' · '))}</div><h1>${esc(w.title)}</h1><div class="dps-date">${esc(date(w.date,true))} · ${esc(w.startTime||'—')}–${esc(w.endTime||'—')}</div><span class="dps-pill">${esc(t('Week'))} ${week.week} / ${week.year}</span><dl class="dps-meta"><div><dt>${esc(t('Afdeling'))}</dt><dd>${esc(w.departmentName||w.departmentId)}</dd></div><div><dt>${esc(t('Locatie'))}</dt><dd>${esc(w.location||'—')}</dd></div><div><dt>${esc(t('Vrijgave'))}</dt><dd>${esc(t(w.releaseStatus==='released'?'Vrijgegeven':'Concept'))}</dd></div><div><dt>${esc(t('Benodigde mensuren'))}</dt><dd>${fmt(w.hours)}</dd></div></dl>${w.notes?`<p class="dps-pre">${esc(w.notes)}</p>`:''}${s.stale?`<div class="dps-banner">${esc(t(s.requireConfirmation?'Het werkpakket is gewijzigd. Bekijk de actuele tijden en inzet hieronder en geef je reactie opnieuw door.':'Het werkpakket is gewijzigd. Hieronder staat de actuele planning.'))}</div>`:''}${message?`<div class="dps-banner success" role="status">${esc(message)}</div>`:''}</section>
      <div class="dps-grid"><section id="work-people" tabindex="-1" class="dps-card"><h2>${esc(t('Mensen'))}</h2><ul class="dps-list">${w.people.map(p=>`<li><strong>${esc(p.name)}</strong></li>`).join('')||`<li>${esc(t('Nog geen medewerkers toegewezen.'))}</li>`}</ul></section><section id="work-resources" tabindex="-1" class="dps-card"><h2>${esc(t('Middelen'))}</h2><ul class="dps-list">${w.resources.map(r=>`<li><span><strong>${esc(r.name)}</strong><small>${esc(resourceLabel(r))}</small></span><span>${fmt(r.quantity)} ${esc(r.unit)}</span></li>`).join('')||`<li>${esc(t('Geen middelen toegewezen.'))}</li>`}</ul></section></div>
      ${w.requirements.length?`<section id="work-requirements" tabindex="-1" class="dps-card dps-requirements"><h2>${esc(t('Benodigdheden en voorwaarden'))}</h2><ul class="dps-list">${w.requirements.map(r=>`<li><span><strong>${esc(r.label)}</strong>${r.quantity?`<small>${fmt(r.quantity)} ${esc(r.unit)}</small>`:''}${r.expectedAt?`<small>${esc(t('Verwacht op'))}: ${esc(date(r.expectedAt))}</small>`:''}</span><span class="dps-pill ${esc(r.status)}">${esc(t(r.status==='ready'?'Gereed / aanwezig':r.status==='blocked'?'Geblokkeerd':'Nog niet bevestigd'))}</span></li>`).join('')}</ul></section>`:''}
      <section id="work-response" tabindex="-1" class="dps-card dps-response"><h2>${esc(t(s.requireConfirmation?'Jouw bevestiging':'Gedeeld met jou'))}</h2><p>${esc(s.displayName||s.email)} · ${esc(s.email)}</p><span class="dps-pill ${s.confirmationValid?'ready':s.responseStatus==='declined'?'blocked':'pending'}" data-testid="share-response-status">${esc(t(status))}</span><p class="dps-note">${esc(t('Geldig tot'))}: ${esc(date(s.expiresAt))}</p>${s.comment?`<p class="dps-pre">${esc(s.comment)}</p>`:''}${s.requireConfirmation?`<form id="shareResponse"><label>${esc(t('Opmerking bij je reactie'))}<textarea name="comment" maxlength="2000" rows="3">${esc(s.comment||'')}</textarea></label><div class="dps-error" role="alert" id="shareError" hidden></div><div class="dps-actions"><button type="submit" class="primary" value="accepted" data-testid="accept-work">${esc(t(s.stale?'Actuele planning bevestigen':'Planning bevestigen'))}</button><button type="submit" value="declined" data-testid="decline-work">${esc(t('Afwijzen'))}</button></div></form>`:`<p>${esc(t('Er wordt geen bevestiging gevraagd.'))}</p>`}</section><div class="dps-actions"><button type="button" id="refreshSharedWork">${esc(t('Vernieuwen'))}</button><button type="button" id="printSharedWork">${esc(t('Afdrukken'))}</button>${data.hasCompanyAccess?`<a class="dps-button" href="${esc(L.url?L.url('/index.html?app=capaciteit-dagplanning'):'/index.html?app=capaciteit-dagplanning')}">${esc(t('Open planning'))}</a>`:''}</div>`;
    document.getElementById('refreshSharedWork').onclick=()=>load();document.getElementById('printSharedWork').onclick=()=>window.print();
    const summary=document.getElementById('work-summary'),response=document.getElementById('work-response');
    const words=({
      en:['Subcontractor work package','Conditions met','Blocked','Open items','Check conditions','Respond to schedule','Your response confirms the schedule. The site team releases the work separately.','Mention any blockers in your response.','Review date, crew and location before responding.'],
      de:['Auftrag für Nachunternehmen','Bedingungen erfüllt','Blockiert','Offene Punkte','Bedingungen prüfen','Auf Termin antworten','Ihre Antwort bestätigt den Termin. Die Bauleitung gibt die Arbeiten gesondert frei.','Geben Sie Hindernisse in Ihrer Antwort an.','Prüfen Sie Datum, Team und Einsatzort vor der Antwort.']
    })[L.get()]||['Werkpakket voor onderaannemers','Voorwaarden gereed','Geblokkeerd','Openstaand','Voorwaarden bekijken','Reageer op planning','Je bevestigt de planning. De uitvoerder geeft het werk apart vrij.','Vermeld eventuele blokkades bij je reactie.','Controleer de datum, ploeg en locatie voordat je reageert.'];
    const bar=document.createElement('div'),text=document.createElement('p'),instructions=document.createElement('p');
    bar.className='dps-actions';bar.dataset.r15Work='';bar.style.flexWrap='wrap';
    function jump(id,title){
      const button=document.createElement('button');button.type='button';button.textContent=title;
      button.onclick=()=>{const area=document.getElementById(id);area.focus({preventScroll:true});area.scrollIntoView({block:'start'});};
      bar.append(button);
    }
    const blocked=w.requirements.filter(r=>r.status==='blocked').length;
    const ready=w.requirements.filter(r=>r.status==='ready').length;
    text.className='dps-note';
    if(w.requirements.length){
      text.textContent=[words[1]+' '+ready+'/'+w.requirements.length,words[2]+' '+blocked,words[3]+' '+(w.requirements.length-ready-blocked)].join(' · ');
      jump('work-requirements',words[4]);
      summary.append(text);
    }
    if(s.requireConfirmation){
      instructions.className=blocked?'dps-banner':'dps-note';
      instructions.textContent=(blocked?words[7]:words[8])+' '+words[6];
      response.querySelector('h2').after(instructions);
      if(!s.confirmationValid&&s.status!=='declined')jump('work-response',words[5]);
    }
    if(bar.childElementCount)summary.append(bar);
    const form=document.getElementById('shareResponse');if(form)form.onsubmit=async e=>{e.preventDefault();const choice=e.submitter?.value;if(!['accepted','declined'].includes(choice))return;const buttons=[...form.querySelectorAll('button')],error=document.getElementById('shareError');buttons.forEach(b=>b.disabled=true);error.hidden=true;try{const result=await api({action:'respond',token,response:choice,comment:form.elements.comment.value.trim(),expectedFingerprint:current.currentFingerprint||current.share.currentFingerprint});render({...current,...result},t(choice==='accepted'?'Je bevestiging is opgeslagen.':'Je afwijzing is opgeslagen.'));}catch(err){if(err.status===409){await load();const box=document.createElement('p');box.className='dps-banner';box.textContent=t('De planning is tijdens je reactie veranderd. Controleer de nieuwe gegevens en reageer opnieuw.');root.prepend(box);}else{error.textContent=err.message;error.hidden=false;buttons.forEach(b=>b.disabled=false);}}};
  }
  async function load(){try{if(!/^[a-f0-9]{64}$/i.test(token))throw new Error(t('Deze persoonlijke link is ongeldig. Vraag de afzender om een nieuwe link.'));render(await api());}catch(e){root.innerHTML=`<section class="dps-card"><h1>${esc(t('Werkpakket niet beschikbaar'))}</h1><p class="dps-error" role="alert">${esc(e.message)}</p>${[401,403].includes(e.status)?`<p>${esc(t('Open deze persoonlijke link met het uitgenodigde e-mailadres.'))}</p>`:''}<div class="dps-actions"><button type="button" id="retrySharedWork">${esc(t('Opnieuw laden'))}</button></div></section>`;document.getElementById('retrySharedWork').onclick=()=>location.reload();}}
  load();
})();
// Field work R15
