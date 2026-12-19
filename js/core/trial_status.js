/* Trial visibility never activates access or changes the existing subscription. */
(() => {
 'use strict';
 const word=(nl,en,de)=>({en,de})[window.CWSLocale?.get?.()]||nl;
 function model(company,now=Date.now()){
  const trial=company?.trial;if(!trial?.enabled||company.accessUntil)return null;
  const end=Date.parse(trial.endsAt),start=Date.parse(trial.startsAt);if(!Number.isFinite(end)||!Number.isFinite(start)||end<=start)return null;
  return {state:now<start?'scheduled':now>=end?'expired':'active',endsAt:trial.endsAt,days:Math.max(0,Math.ceil((end-now)/86400000))};
 }
 function render(){
  const context=window.CWSCompany?.get?.();let bar=document.getElementById('customerTrialStatus');
  const trial=!context?.supportSession?model(context?.company):null;
  if(!trial){bar?.remove();return;}
  if(!bar){bar=document.createElement('section');bar.id='customerTrialStatus';bar.setAttribute('aria-label',word('Proefperiode','Trial period','Testzeitraum'));bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:space-between;padding:6px 16px;flex-shrink:0;background:#eff6ff;color:#102338;border-bottom:1px solid #dce5ec;font-size:12px';document.querySelector('.r02-modulebar')?.after(bar);}
  const signature=JSON.stringify([trial,window.CWSLocale?.get?.()]);if(bar.dataset.signature===signature)return;bar.dataset.signature=signature;bar.dataset.trialState=trial.state;bar.replaceChildren();const info=document.createElement('span'),end=document.createElement('time');end.dateTime=trial.endsAt;end.textContent=new Date(trial.endsAt).toLocaleString(window.CWSLocale?.locale?.()||'nl-NL',{dateStyle:'medium',timeStyle:'short'});
  info.textContent=trial.state==='expired'?word('Proefperiode afgelopen op ','Trial expired on ','Testzeitraum abgelaufen am '):trial.state==='scheduled'?word('Proefperiode gepland · einde ','Trial scheduled · ends ','Testzeitraum geplant · Ende '):word('Gratis proefperiode · nog '+trial.days+' dagen · einde ','Free trial · '+trial.days+' days remaining · ends ','Kostenloser Testzeitraum · noch '+trial.days+' Tage · Ende ');info.append(end);
  const link=document.createElement('a');link.textContent=word('Abonnement afsluiten','Choose subscription','Abonnement wählen');link.href=window.CWSLocale?.url?.('/beheer/?tab=abonnement&expectedCompany='+encodeURIComponent(context.companyId))||'/beheer/?tab=abonnement';link.style.cssText='color:#145ac4;font-weight:600;white-space:nowrap';
  if(context.company.role==='admin')bar.append(info,link);
  else bar.append(info,word('Vraag je bedrijfsbeheerder om verder te gaan.','Contact your company administrator to continue.','Wenden Sie sich an Ihre Unternehmensverwaltung, um fortzufahren.'));
 }
 window.CWSTrialStatus=Object.freeze({model,render});
})();
