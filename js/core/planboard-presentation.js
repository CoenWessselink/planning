/* Personal zoom and mobile presentation. Booking axes remain owned by the board. */
(() => {
  'use strict';
  const W=window,B=()=>W.CWS_DayPlanningBoard,L=W.CWSLocale||{t:s=>s},t=s=>L.t(s);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const zoom=view=>Math.max(25,Math.min(200,Number(view.contentZoom)||100));
  const button=(label,action,extra='')=>'<button type="button" class="dp-btn" data-action="'+action+'" '+extra+'>'+esc(t(label))+'</button>';
  function controls(view){
    if(view.layout==='monitor')return '';
    const work=['work-stock','work-sequence'].includes(view.layout);
    return '<div class="dp-toolbar dp-presentation-controls" role="toolbar" aria-label="'+esc(t('Planningweergave en zoom'))+'">'+(!work?button(view.mobilePresentation==='planning'?'Lijst tonen':'Planning tonen','mobile-presentation'):'')+'<span class="dp-zoom-controls">'+button('−','content-zoom-out','aria-label="'+esc(t('Uitzoomen'))+'"')+'<output aria-label="'+esc(t('Zoom'))+'">'+zoom(view)+'%</output>'+button('+','content-zoom-in','aria-label="'+esc(t('Inzoomen'))+'"')+button('Normaal','content-normal')+button('Passend','content-fit')+'</span></div>';
  }
  function areas(root){
    const result=[...root.querySelectorAll('[data-dp-scroll]')];
    return result.length?result:[...root.querySelectorAll('.dp-dated,.dp-r02-scroll')];
  }
  function target(area){return area.querySelector(':scope > .dp-timeline,:scope > table,:scope > .pw-sheet')||area.firstElementChild;}
  function apply(root,view){
    const board=root.querySelector('.dp-board');if(!board)return;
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
    if(name==='mobile-presentation'){B().setState({mobilePresentation:view.mobilePresentation==='planning'?'list':'planning'});return true;}
    if(name==='content-zoom-in'||name==='content-zoom-out'){setZoom(zoom(view)+(name==='content-zoom-in'?25:-25));return true;}
    if(name==='content-normal'){setZoom(100);return true;}
    if(name==='content-fit'){
      const root=document.getElementById('cpRoot'),current=zoom(view)/100,fits=areas(root).map(area=>{const content=target(area);return content?100*area.clientWidth/Math.max(1,content.getBoundingClientRect().width/current):null;}).filter(value=>value!==null);
      if(fits.length)setZoom(Math.min(...fits));return true;
    }
    return false;
  }
  W.CWSPlanboardPresentation=Object.freeze({controls,apply,action});
})();
