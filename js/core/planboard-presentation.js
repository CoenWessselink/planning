/* Personal zoom and mobile presentation. Booking axes remain owned by the board. */
(() => {
  'use strict';
  const W=window,B=()=>W.CWS_DayPlanningBoard,L=W.CWSLocale||{t:s=>s},t=s=>L.t(s);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const zoom=view=>Math.max(25,Math.min(200,Number(view.contentZoom)||100));
  const button=(label,action,extra='')=>'<button type="button" class="dp-btn" data-action="'+action+'" '+extra+'>'+esc(t(label))+'</button>';
  function fullscreenState(){try{return W.parent.document.body.classList.contains('cws-workspace-focused')||document.getElementById('cpRoot')?.classList.contains('dp-workspace-expanded');}catch{return false;}}
  function fullscreenButton(){const label=t(fullscreenState()?'Terug naar normaal':'Volledig scherm');return '<button type="button" class="dp-btn" data-action="view-fullscreen" aria-pressed="'+fullscreenState()+'" aria-label="'+esc(label)+'" title="'+esc(label)+'"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 2H2v4m8-4h4v4M2 10v4h4m4 0h4v-4"/></svg><span>'+esc(label)+'</span></button>';}
  function syncFullscreen(){const label=t(fullscreenState()?'Terug naar normaal':'Volledig scherm');for(const button of document.querySelectorAll('[data-action="view-fullscreen"]')){button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(fullscreenState()));button.title=label;const span=button.querySelector('span');if(span)span.textContent=label;else button.textContent=label;}}
  let fullscreenObserver;
  function controls(view){

    const work=['work-stock','work-sequence'].includes(view.layout);
    const duration=!work&&view.scale==='detail'?'<label class="dp-default-duration">'+esc(t('Standaardduur'))+' <select class="dp-select" data-dp="defaultDuration" aria-label="'+esc(t('Standaardduur in minuten'))+'">'+[15,30,60,90,120,240,480].map(value=>'<option value="'+value+'" '+(value===(Number(view.defaultDuration)||60)?'selected':'')+'>'+value+' '+esc(t('minuten'))+'</option>').join('')+'</select></label>':'';
    const dayWindow=duration?'<button type="button" class="dp-btn dp-day-window" data-action="day-window">'+esc(t('Daggrenzen en tijdstap'))+' · '+view.timeStep+' '+esc(t('minuten'))+'</button>':'';
    return '<div class="dp-toolbar dp-presentation-controls" role="toolbar" aria-label="'+esc(t('Planningweergave en zoom'))+'">'+fullscreenButton()+duration+dayWindow+(!work&&view.layout!=='monitor'?button(view.mobilePresentation==='planning'?'Lijst tonen':'Planning tonen','mobile-presentation'):'')+'<span class="dp-zoom-controls">'+button('−','content-zoom-out','aria-label="'+esc(t('Uitzoomen'))+'"')+'<output aria-label="'+esc(t('Zoom'))+'">'+zoom(view)+'%</output>'+button('+','content-zoom-in','aria-label="'+esc(t('Inzoomen'))+'"')+button('Normaal','content-normal')+button('Passend','content-fit')+'</span></div>';
  }
  function areas(root){
    const result=[...root.querySelectorAll('[data-dp-scroll]')];
    return result.length?result:[...root.querySelectorAll('.dp-dated,.dp-r02-scroll')];
  }
  function target(area){return area.querySelector(':scope > .dp-timeline,:scope > table,:scope > .pw-sheet')||area.firstElementChild;}
  function apply(root,view){
    const board=root.querySelector('.dp-board');if(!board)return;
    if(!fullscreenObserver){fullscreenObserver=new MutationObserver(syncFullscreen);try{fullscreenObserver.observe(W.parent.document.body,{attributes:true,attributeFilter:['class']});}catch{}}
    syncFullscreen();
    board.classList.toggle('dp-pan-labels',zoom(view)>125);
    board.dataset.contentZoom=String(zoom(view));board.classList.toggle('dp-mobile-planning',view.mobilePresentation==='planning');
    for(const area of areas(root)){const content=target(area);if(content){content.dataset.presentationZoom='';content.style.zoom=zoom(view)/100;}}
  }
  function setZoom(value){
    const root=document.getElementById('cpRoot'),view=B().getState(),old=zoom(view)/100,next=Math.round(Math.max(25,Math.min(200,value)));
    const anchors=areas(root).map(area=>({left:(area.scrollLeft+area.clientWidth/2)/old,top:(area.scrollTop+area.clientHeight/2)/old}));
    B().setState({contentZoom:next,mobilePresentation:'planning'});
    requestAnimationFrame(()=>areas(root).forEach((area,index)=>{const anchor=anchors[index];if(anchor){area.scrollLeft=anchor.left*next/100-area.clientWidth/2;area.scrollTop=anchor.top*next/100-area.clientHeight/2;}}));
  }
  function action(name){
    const view=B().getState();
    if(name==='day-window'){W.CWS_DayPlanningDialogs.openDayWindow();return true;}
    if(name==='view-fullscreen'){let workspace;try{workspace=W.parent.document.getElementById('workspaceFullscreen');}catch{}if(workspace)workspace.click();else document.getElementById('cpRoot')?.classList.toggle('dp-workspace-expanded');syncFullscreen();return true;}
    if(name==='mobile-presentation'){B().setState({mobilePresentation:view.mobilePresentation==='planning'?'list':'planning'});return true;}
    if(name==='content-zoom-in'||name==='content-zoom-out'){setZoom(zoom(view)+(name==='content-zoom-in'?25:-25));return true;}
    if(name==='content-normal'){setZoom(100);return true;}
    if(name==='content-fit'){
      const root=document.getElementById('cpRoot'),current=zoom(view)/100,fits=areas(root).map(area=>{const content=target(area);return content?100*area.clientWidth/Math.max(1,content.getBoundingClientRect().width/current):null;}).filter(value=>value!==null);
      if(fits.length)setZoom(Math.min(...fits));return true;
    }
    return false;
  }
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.getElementById('cpRoot')?.classList.contains('dp-workspace-expanded')&&!document.querySelector('dialog[open],.cws-modal')){document.getElementById('cpRoot').classList.remove('dp-workspace-expanded');syncFullscreen();event.preventDefault();}},true);
  W.CWSPlanboardPresentation=Object.freeze({controls,apply,action});
})();
