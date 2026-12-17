/* Personal axes and zoom operate on the existing booking elements and IDs. */
(() => {
  'use strict';
  const W=window,B=()=>W.CWS_DayPlanningBoard,L=W.CWSLocale||{t:s=>s},t=s=>L.t(s);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key=view=>view.lens+':'+view.layout;
  const orientation=view=>view.axisByPresentation?.[key(view)]==='left'?'left':'top';
  const zoom=view=>Math.max(25,Math.min(200,Number(view.contentZoom)||100));
  const button=(label,action,extra='')=>'<button type="button" class="dp-btn" data-action="'+action+'" '+extra+'>'+esc(t(label))+'</button>';
  function controls(view){
    if(view.layout==='monitor')return '';
    const dated=view.layout==='board',work=['work-stock','work-sequence'].includes(view.layout);
    return '<div class="dp-toolbar dp-presentation-controls" role="toolbar" aria-label="'+esc(t('Planningweergave en zoom'))+'">'+(dated?button('Assen wisselen','axis-swap','aria-pressed="'+(orientation(view)==='left')+'"')+'<span data-axis-status>'+esc(t(orientation(view)==='left'?'Tijd links':'Tijd boven'))+'</span>':'')+(!work?button(view.mobilePresentation==='planning'?'Lijst tonen':'Planning tonen','mobile-presentation'):'')+'<span class="dp-zoom-controls">'+button('−','content-zoom-out','aria-label="'+esc(t('Uitzoomen'))+'"')+'<output aria-label="'+esc(t('Zoom'))+'">'+zoom(view)+'%</output>'+button('+','content-zoom-in','aria-label="'+esc(t('Inzoomen'))+'"')+button('Normaal','content-normal')+button('Passend','content-fit')+'</span></div>';
  }
  function scrollElement(root){return root.querySelector('[data-dp-scroll]')||root.querySelector('.dp-dated,.dp-r02-scroll');}
  function zoomElement(root){const scroll=scrollElement(root);return scroll?.querySelector(':scope > .dp-timeline,:scope > table,:scope > .pw-sheet')||scroll?.firstElementChild||root.querySelector('.dp-dated-content>*,.dp-r02-content>*');}
  function axisGrip(){const node=document.createElement('button');node.type='button';node.className='dp-axis-grip';node.draggable=true;node.dataset.axisGrip='';node.dataset.action='axis-swap';node.setAttribute('aria-label',t('Tijdas slepen of assen wisselen'));node.textContent='⇄ '+t('Tijdas');return node;}
  function transpose(timeline,view,range){
    const axis=timeline.querySelector('.dp-axis-row'),ticks=[...(axis?.querySelectorAll('.dp-axis-lower>.dp-axis-cell')||[])],rows=[...timeline.querySelectorAll(':scope > .dp-timeline-row')],groups=[...timeline.querySelectorAll(':scope > .dp-group-row')];
    const groupLabels=new Map(groups.map(node=>[node.dataset.rowKey,node.textContent.replace(/^[▸▾]/,'').trim()]));
    const hours=range.endMinute-range.startMinute,timeHeight=view.scale==='detail'?Math.max(720,hours/60*70):Math.max(720,range.count*64);
    const canvas=document.createElement('div');canvas.className='dp-axis-canvas';canvas.style.setProperty('--dp-axis-height',timeHeight+'px');
    const rail=document.createElement('section');rail.className='dp-vertical-axis';
    const heading=document.createElement('div');heading.className='dp-vertical-axis-heading';heading.append(axisGrip());const period=document.createElement('small');period.textContent=view.scale==='detail'?view.date:range.start+' – '+range.end;heading.append(period);rail.append(heading);
    const tickArea=document.createElement('div');tickArea.className='dp-vertical-ticks';
    for(const tick of ticks){
      tick.style.top=tick.style.left;tick.style.height=tick.style.width;tick.style.left='0';tick.style.width='100%';
      const date=tick.dataset.date||tick.dataset.slotDate;
      if(date&&view.scale!=='detail'){
        const parsed=new Date(date+'T00:00:00Z'),meta=W.CWS_DayPlanningModel.isoWeekMeta(date),day=document.createElement('strong'),week=document.createElement('small');
        day.textContent=parsed.toLocaleDateString(L.locale?.()||'nl-NL',{timeZone:'UTC',weekday:view.scale==='day'?'short':undefined,day:'numeric',month:'short'});week.textContent=meta.year+' · W'+meta.week;tick.replaceChildren(day,week);
      }
      tickArea.append(tick);
    }
    rail.append(tickArea);canvas.append(rail);
    const laneHeight=view.cardSize==='small'?36:view.cardSize==='large'?68:49;
    for(const row of rows){
      const track=row.querySelector('.dp-track'),label=row.querySelector('.dp-row-label');if(!track||!label)continue;
      let laneCount=1;
      for(const bar of track.querySelectorAll('.dp-block')){
        const start=bar.style.left,length=bar.style.width,lane=Math.max(0,Math.round((parseFloat(bar.style.top)-8)/laneHeight));laneCount=Math.max(laneCount,lane+1);
        Object.assign(bar.style,{top:start,height:length,left:(8+lane*210)+'px',width:'196px'});
      }
      for(const backdrop of track.querySelectorAll('.dp-nonworking,.dp-blocked-time')){backdrop.style.top=backdrop.style.left;backdrop.style.height=backdrop.style.width;backdrop.style.left='0';backdrop.style.width='100%';}
      row.classList.add('dp-vertical-column');row.style.minHeight='0';row.style.width=Math.max(220,laneCount*210+12)+'px';
      track.dataset.timeAxis='vertical';track.style.height=timeHeight+'px';track.classList.add('dp-vertical-track');
      const parents=[...groupLabels].filter(([prefix])=>row.dataset.rowKey.startsWith(prefix+'/')).map(([,name])=>name);
      if(parents.length){const context=document.createElement('small');context.className='dp-axis-breadcrumb';context.textContent=parents.join(' · ');label.append(context);}
      canvas.append(row);
    }
    const grouping=document.createElement('div');grouping.className='dp-axis-group-controls';for(const group of groups)grouping.append(group);
    timeline.replaceChildren(grouping,canvas);timeline.classList.add('dp-time-left');
    if(!rows.length){const empty=document.createElement('p');empty.className='dp-axis-empty';empty.textContent=t('Open een groep of kies een resource om hier te plannen.');canvas.append(empty);}
  }
  function apply(root,view,range){
    const board=root.querySelector('.dp-board');if(!board)return;
    board.dataset.timeAxis=orientation(view);board.dataset.contentZoom=String(zoom(view));board.classList.toggle('dp-mobile-planning',view.mobilePresentation==='planning');
    const timeline=view.layout==='board'?root.querySelector('.dp-timeline'):null;
    if(timeline){if(orientation(view)==='left')transpose(timeline,view,range);else timeline.querySelector('.dp-axis-title')?.prepend(axisGrip());}
    const target=zoomElement(root);if(target){target.dataset.presentationZoom='';target.style.zoom=zoom(view)/100;}
  }
  function setOrientation(position){
    const root=document.getElementById('cpRoot'),view=B().getState(),scroll=scrollElement(root),oldLeft=scroll?.scrollLeft||0,oldTop=scroll?.scrollTop||0;
    B().setState({axisByPresentation:{...view.axisByPresentation,[key(view)]:position},mobilePresentation:'planning'});
    requestAnimationFrame(()=>{
      const next=scrollElement(root);if(next){next.scrollLeft=oldTop;next.scrollTop=oldLeft;}
      const selected=root.querySelector('.dp-block.is-selected');selected?.scrollIntoView({block:'nearest',inline:'nearest'});
      root.querySelector('[data-action=axis-swap]')?.focus({preventScroll:true});
    });
  }
  function setZoom(value){
    const root=document.getElementById('cpRoot'),view=B().getState(),scroll=scrollElement(root),old=zoom(view)/100,left=(scroll?.scrollLeft||0)+(scroll?.clientWidth||0)/2,top=(scroll?.scrollTop||0)+(scroll?.clientHeight||0)/2,next=Math.round(Math.max(25,Math.min(200,value)));
    B().setState({contentZoom:next,mobilePresentation:'planning'});
    requestAnimationFrame(()=>{const target=scrollElement(root);if(target){target.scrollLeft=left/old*next/100-target.clientWidth/2;target.scrollTop=top/old*next/100-target.clientHeight/2;}});
  }
  function action(name){
    const view=B().getState();
    if(name==='axis-swap'){setOrientation(orientation(view)==='top'?'left':'top');return true;}
    if(name==='mobile-presentation'){B().setState({mobilePresentation:view.mobilePresentation==='planning'?'list':'planning'});return true;}
    if(name==='content-zoom-in'||name==='content-zoom-out'){setZoom(zoom(view)+(name==='content-zoom-in'?25:-25));return true;}
    if(name==='content-normal'){setZoom(100);return true;}
    if(name==='content-fit'){const root=document.getElementById('cpRoot'),scroll=scrollElement(root),target=zoomElement(root);if(scroll&&target){const natural=target.getBoundingClientRect().width/(zoom(view)/100);setZoom(100*scroll.clientWidth/Math.max(1,natural));}return true;}
    return false;
  }
  let axisDrag=null;
  function endDrag(){axisDrag?.zones.forEach(zone=>zone.remove());axisDrag=null;}
  function dragStart(event,root){
    if(!event.target.closest('[data-axis-grip]'))return false;
    const rect=(scrollElement(root)||root).getBoundingClientRect(),zones=[];endDrag();
    for(const position of ['top','left']){const zone=document.createElement('div');zone.className='dp-axis-dropzone';zone.dataset.axisDrop=position;zone.textContent=t(position==='top'?'Tijd boven':'Tijd links');Object.assign(zone.style,{left:(rect.left+4)+'px',top:(rect.top+(position==='left'?54:4))+'px',width:(position==='top'?Math.max(160,rect.width-8):120)+'px',height:(position==='top'?44:Math.max(80,Math.min(220,rect.height-60)))+'px'});root.append(zone);zones.push(zone);}
    axisDrag={zones};event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-cws-plan-axis','time');return true;
  }
  function dragOver(event){if(!axisDrag)return false;const zone=event.target.closest('[data-axis-drop]');axisDrag.zones.forEach(node=>node.classList.toggle('is-target',node===zone));if(zone){event.preventDefault();event.dataTransfer.dropEffect='move';}return true;}
  function drop(event){if(!axisDrag)return false;const position=event.target.closest('[data-axis-drop]')?.dataset.axisDrop;event.preventDefault();endDrag();if(position)setOrientation(position);return true;}
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&axisDrag){event.preventDefault();endDrag();}},true);
  W.CWSPlanboardPresentation=Object.freeze({controls,apply,action,orientation,dragStart,dragOver,drop,endDrag});
})();
