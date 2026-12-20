(()=>{
 'use strict';
 const lang=document.documentElement.lang,i=['nl','de','en'].indexOf(lang),t=s=>s.split('|')[i],prefix=lang==='nl'?'/':'/'+lang+'/';
 const send=(event,values={})=>{
  // Integration hook only: no network request, browser identifier, storage,
  // free text or URL is collected. A separately configured consent-aware
  // analytics adapter may subscribe. Clicks are intentions, not registrations.
  const allowed=['product_view','guide_recommendation','demo_intent','trial_intent','exercise_adjusted','exercise_revision'];
  if(!allowed.includes(event))return;
  const detail={version:1,event,language:lang,source:document.body.hasAttribute('data-home-experience')?'homepage':'landing'};
  const page=document.body.dataset.hxPage;if(['projects','schedule','capacity','board','steel'].includes(page))detail.page=page;
  for(const key of ['view','branch','goal'])if(typeof values[key]==='string'&&/^[a-z0-9-]{1,60}$/.test(values[key]))detail[key]=values[key];
  document.dispatchEvent(new CustomEvent('cws:marketing-event',{detail}));
 };
 const gallery=document.querySelector('[data-hx-gallery]');
 if(gallery){
  const tabs=[...gallery.querySelectorAll('[data-hx-tab]')],panels=[...gallery.querySelectorAll('[data-hx-panel]')];
  function show(index,focus=false,measure=false){
   tabs.forEach((tab,j)=>{tab.setAttribute('aria-selected',String(index===j));tab.tabIndex=index===j?0:-1;});
   panels.forEach((panel,j)=>{panel.hidden=index!==j;if(index===j)panel.querySelectorAll('img').forEach(image=>image.loading='eager');});
   if(focus)tabs[index].focus();if(measure)send('product_view',{view:tabs[index].dataset.hxTab});
  }
  gallery.classList.add('is-enhanced');show(Math.max(0,tabs.findIndex(tab=>tab.getAttribute('aria-selected')==='true')));
  tabs.forEach((tab,j)=>{
   tab.addEventListener('click',()=>show(j,false,true));
   tab.addEventListener('keydown',event=>{
    let index;if(event.key==='ArrowRight')index=(j+1)%tabs.length;else if(event.key==='ArrowLeft')index=(j+tabs.length-1)%tabs.length;else if(event.key==='Home')index=0;else if(event.key==='End')index=tabs.length-1;else return;
    event.preventDefault();show(index,true,true);
   });
  });
 }
 const form=document.querySelector('[data-hx-chooser]'),data=document.querySelector('#hx-choices');
 if(form&&data){
  const choices=JSON.parse(data.textContent),result=document.querySelector('[data-hx-recommendation]');
  const goals={schedule:{path:'functies/projectplanning/',label:t('Begin met projectplanning|Mit Projektplanung beginnen|Start with project scheduling'),copy:t('Zet eerst de taken en hun volgorde op de tijdlijn. Controleer daarna de capaciteit en verdeel de inzet.|Zuerst Vorgänge und Reihenfolge auf der Zeitachse festlegen. Danach Kapazität prüfen und Einsatz verteilen.|First put tasks and their sequence on the timeline. Then check capacity and allocate people.')},capacity:{path:'functies/capaciteitsplanning/',label:t('Begin met capaciteit|Mit Kapazität beginnen|Start with capacity'),copy:t('Vergelijk de benodigde uren met de beschikbare uren. Neem ook ander werk en afwezigheid mee.|Benötigte und verfügbare Stunden vergleichen. Andere Arbeit und Abwesenheiten mit einbeziehen.|Compare required and available hours. Include other work and absences.')},board:{path:'functies/modules/planbord/',label:t('Begin met het planbord|Mit der Plantafel beginnen|Start with the planning board'),copy:t('Bekijk welke taken gereed zijn voor uitvoering en verdeel ze over de beschikbare mensen en middelen.|Ausführbare Vorgänge prüfen und auf verfügbare Menschen und Betriebsmittel verteilen.|Review tasks ready for delivery and allocate them to available people and equipment.')}};
  const publishChoice=()=>{
   const choice=choices.find(c=>c.id===form.elements.branch.value);
   document.dispatchEvent(new CustomEvent('cws:trial-sector',{detail:{sector:choice?.id||null}}));
   return choice;
  };
  form.elements.branch.addEventListener('change',publishChoice);
  let remembered=null;try{const saved=JSON.parse(sessionStorage.getItem('cws.trial-sector.v1')||'null');if(saved?.version===1)remembered=saved.sector;}catch{}
  const initialSector=new URLSearchParams(location.search).get('sector')||remembered;
  if(choices.some(choice=>choice.id===initialSector))form.elements.branch.value=initialSector;
  form.hidden=false;
  form.addEventListener('submit',event=>{
   event.preventDefault();const choice=publishChoice(),goal=goals[form.elements.goal.value]||goals.schedule;
   result.querySelector('h3').textContent=choice?choice.name+' · '+goal.label:goal.label;
   result.querySelector('[data-hx-description]').textContent=(choice?choice.project+'. ':'')+goal.copy;
   const withChoice=href=>{const target=new URL(href,location.href);if(choice)target.searchParams.set('sector',choice.id);return target.pathname+target.search+target.hash;};
   result.querySelector('[data-hx-example]').href=withChoice(choice?.example||prefix+'voor-wie/');
   result.querySelector('[data-hx-demo]').href=withChoice(choice?.demo||prefix+'demo/');
   const feature=result.querySelector('[data-hx-feature]');feature.href=withChoice(prefix+goal.path);feature.textContent=goal.label;
   result.hidden=false;result.querySelector('h3').focus({preventScroll:true});
   result.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
   send('guide_recommendation',{branch:choice?.id||'all',goal:Object.keys(goals).find(k=>goals[k]===goal)});
  });
 }
 const exercise=document.querySelector('#werkweek'),guide=exercise?.querySelector('[data-hx-guide]');
 if(guide){
  const status=exercise.querySelector('output'),receipt=exercise.querySelector('.ww-receipt strong');let saved=false;
  function paint(){
   const fits=!status.classList.contains('is-over'),moved=exercise.querySelector('.ww-day[aria-pressed="true"]')!==exercise.querySelector('.ww-day');
   if(!fits)exercise.querySelector('.ww-save').disabled=true;
   guide.dataset.state=saved?'saved':fits&&moved?'ready':'choose';
   guide.querySelector('strong').textContent=saved?t('3. Bekijk de gedeelde voorbeeldversie|3. Geteilte Beispielversion ansehen|3. Review the shared example version'):fits&&moved?t('2. Controleer de uren en maak een revisie|2. Stunden prüfen und Revision erstellen|2. Check the hours and create a revision'):t('1. Kies een dag waarop de taak past|1. Einen passenden Tag auswählen|1. Choose a day with room for the task');
   guide.querySelector('p').textContent=saved?t('De voorbeeldversie is bijgewerkt. Je kunt nu verder met de volledige projectdemo. Wijzigingen blijven in dit voorbeeld.|Die Beispielversion wurde aktualisiert. Jetzt können Sie die vollständige Projektdemo öffnen. Änderungen bleiben in diesem Beispiel.|The example version is updated. You can now continue to the full project demo. Changes stay within this example.'):fits&&moved?t('Deze dag heeft voldoende uren voor de taak. Klik op Revisie maken en bekijk wat de ploeg ziet.|Dieser Tag hat genügend Stunden für den Vorgang. Auf Revision erstellen klicken und die Teamansicht prüfen.|This day has enough hours for the task. Click Create revision and check what the team sees.'):t('De ploeg heeft 16 uur per dag beschikbaar. Kies een andere dag en vergelijk het dagtotaal met die capaciteit.|Die Kolonne hat 16 Stunden pro Tag verfügbar. Einen anderen Tag wählen und die Tagessumme mit der Kapazität vergleichen.|The team has 16 hours available each day. Choose another day and compare the daily total with capacity.');
  }
  exercise.querySelectorAll('.ww-day').forEach(day=>day.addEventListener('click',()=>{saved=false;paint();send('exercise_adjusted');}));
  exercise.querySelector('.ww-save').addEventListener('click',()=>{saved=!status.classList.contains('is-over');paint();if(saved)send('exercise_revision');});
  exercise.querySelector('.ww-reset').addEventListener('click',()=>{saved=false;paint();});
  exercise.querySelector('select').addEventListener('change',()=>{saved=false;paint();});
  new MutationObserver(paint).observe(receipt,{childList:true,subtree:true,characterData:true});paint();
 }
 document.addEventListener('click',event=>{
  const link=event.target.closest('a[href]');if(!link)return;
  if(link.dataset.hxEvent)send(link.dataset.hxEvent);
  else if(link.hasAttribute('data-trial-link'))send('trial_intent');
  else if(new URL(link.href,location.href).pathname.startsWith(prefix+'demo/'))send('demo_intent');
 });
})();
