(() => {
 'use strict';
 const demo=document.querySelector('#partner-demo');
 if(!demo)return;
 const lang=document.documentElement.lang.slice(0,2);
 const t=(nl,en,de)=>lang==='en'?en:lang==='de'?de:nl;
 const get=sel=>demo.querySelector(sel);
 const status=get('[data-status]'),dates=status.previousElementSibling,initial=dates.textContent;
 function show(step,title,text){
  get('[data-guest]').hidden=!['guest','draft'].includes(step);
  get('[data-counter]').hidden=step!=='draft';
  get('[data-owner]').hidden=step!=='owner';
  status.textContent=title;
  status.className=step==='agreed'?'cp-ok':'';
  get('output').textContent=text;
  if(step==='owner')get('[data-agree]').focus();
  if(step==='draft')get('[data-offer]').focus();
  if(['agreed','end'].includes(step))get('[data-reset]').focus();
 }
 // Collect no response details. The existing public analytics listener handles consent.
 function start(event){
  if(!event.target.closest('button[data-choice]'))return;
  demo.removeEventListener('click',start);
  document.dispatchEvent(new CustomEvent('cws:marketing-event',{detail:{
   event:'demo_intent',version:1,source:'landing',language:lang,project:'hall',view:'gantt'
  }}));
 }
 demo.addEventListener('click',start);
 const reset=()=>{
  dates.textContent=initial;
  show('guest',t('In afwachting','Pending','Ausstehend'),t('Probeer Wijzigen om de gevolgen te bekijken.','Try Change to see the impact.','Wählen Sie Ändern, um die Folgen zu sehen.'));
 };
 get('[data-reset]').onclick=()=>{reset();get('[data-choice]').focus();};
 get('[data-choice="0"]').onclick=()=>show('agreed',t('Geaccepteerd','Accepted','Angenommen'),t('Sam de Boer heeft de montage bevestigd. De oplevering blijft op 7 oktober.','Sam de Boer confirmed installation. Handover remains 7 October.','Sam de Boer hat die Montage bestätigt. Übergabe bleibt am 7. Oktober.'));
 get('[data-choice="1"]').onclick=()=>show('draft',t('Concept','Draft','Entwurf'),t('De oorspronkelijke data blijven geldig.','The original dates still apply.','Die ursprünglichen Termine gelten weiter.'));
 get('[data-choice="2"]').onclick=()=>show('end',t('Afgewezen','Declined','Abgelehnt'),t('Sam de Boer heeft de montage afgewezen. De levering blijft bevestigd.','Sam de Boer declined the installation dates. Delivery remains confirmed.','Sam de Boer hat die Montage abgelehnt. Die Lieferung bleibt bestätigt.'));
 get('[data-offer]').onclick=()=>show('owner',t('Tegenvoorstel','Proposal','Gegenvorschlag'),t('Bij akkoord verschuift de oplevering twee werkdagen.','Approval moves handover by two working days.','Bei Freigabe verschiebt sich die Übergabe um zwei Arbeitstage.'));
 get('[data-agree]').onclick=()=>{
  dates.textContent=t('13 – 24 sep','13 – 24 Sep','13. – 24. Sep');
  show('agreed',t('Gewijzigd','Changed','Geändert'),t('Noord Bouwgroep is akkoord. De oplevering verschuift naar 11 oktober, twee werkdagen later.','Noord Bouwgroep agreed. Handover moves to 11 October, two working days later.','Noord Bouwgroep stimmt zu. Die Übergabe verschiebt sich um zwei Arbeitstage auf den 11. Oktober.'));
 };
 get('[data-refuse]').onclick=()=>show('end',t('Voorstel afgewezen','Proposal declined','Vorschlag abgelehnt'),t('Noord Bouwgroep wijst het voorstel af. De planning blijft staan. Maak een nieuwe afspraak.','Noord Bouwgroep declined the proposal. Dates are unchanged. Agree a new date together.','Noord Bouwgroep lehnt den Vorschlag ab. Der Plan bleibt unverändert. Stimmen Sie einen neuen Termin ab.'));
 reset();
})();
