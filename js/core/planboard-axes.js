/* Axis changes are personal presentation. The board remains the only owner of
 * booking identities, date arithmetic, validation and commits. */
(() => {
  "use strict";
  const W=window, bound=new WeakSet(), MIME="application/x-cws-time-axis";
  const tr=text=>W.CWSLocale?.t?.(text)||text;
  function vertical(node){return node?.closest?.('[data-time-axis="left"]')!=null;}
  function fraction(box,x,y,left){return Math.max(0,Math.min(.99999,left?(y-box.top)/Math.max(1,box.height):(x-box.left)/Math.max(1,box.width)));}
  function capture(root){return [...root.querySelectorAll('[data-dp-scroll]')].map(scroller=>{
    const timeline=scroller.querySelector('.dp-timeline');
    if(!timeline)return null;
    const left=vertical(timeline), track=timeline.querySelector('.dp-track'), length=left?track?.clientHeight:track?.clientWidth;
    return {left,offset:(left?scroller.scrollTop:scroller.scrollLeft)/Math.max(1,length||1),x:scroller.scrollLeft,y:scroller.scrollTop};
  });}
  function restore(root,snapshots){[...root.querySelectorAll('[data-dp-scroll]')].forEach((scroller,index)=>{
    const before=snapshots[index],timeline=scroller.querySelector('.dp-timeline');if(!before||!timeline)return;
    const left=vertical(timeline),track=timeline.querySelector('.dp-track');
    if(before.left===left){scroller.scrollLeft=before.x;scroller.scrollTop=before.y;return;}
    scroller.scrollLeft=left?0:before.offset*(track?.clientWidth||0);
    scroller.scrollTop=left?before.offset*(track?.clientHeight||0):0;
    const selected=timeline.querySelector('.dp-block.is-selected');
    if(selected){
      const box=selected.getBoundingClientRect(),viewport=scroller.getBoundingClientRect(),header=timeline.querySelector('.dp-row-label');
      const insetX=left?(timeline.querySelector('.dp-axis-row')?.clientWidth||0):(header?.clientWidth||0),insetY=left?(header?.clientHeight||0):64;
      if(box.left<viewport.left+insetX)scroller.scrollLeft-=viewport.left+insetX-box.left;
      else if(box.right>viewport.right)scroller.scrollLeft+=box.right-viewport.right;
      if(box.top<viewport.top+insetY)scroller.scrollTop-=viewport.top+insetY-box.top;
      else if(box.bottom>viewport.bottom)scroller.scrollTop+=box.bottom-viewport.bottom;
    }
  });}
  function bind(root){
    if(bound.has(root))return;bound.add(root);
    let active=false, pointer=null, suppressClick=null;
    const zones=()=>root.querySelector('.dp-axis-dropzones');
    const show=()=>{active=true;zones()?.removeAttribute('hidden');root.classList.add('dp-axis-dragging');};
    const close=()=>{active=false;pointer=null;zones()?.setAttribute('hidden','');root.classList.remove('dp-axis-dragging');};
    const choose=axis=>{close();if(['top','left'].includes(axis))W.CWS_DayPlanningBoard?.setState({timeAxis:axis});};
    root.addEventListener('dragstart',event=>{
      if(!event.target.closest('[data-time-axis-drag]'))return;
      event.stopImmediatePropagation();event.dataTransfer.setData(MIME,'axis');event.dataTransfer.effectAllowed='move';show();
    },true);
    root.addEventListener('dragover',event=>{
      if(!active)return;event.stopImmediatePropagation();event.preventDefault();event.dataTransfer.dropEffect='move';
    },true);
    root.addEventListener('drop',event=>{
      if(!active)return;event.stopImmediatePropagation();event.preventDefault();
      const axis=event.target.closest('[data-time-axis-drop]')?.dataset.timeAxisDrop;close();if(axis)choose(axis);
    },true);
    root.addEventListener('dragend',close,true);
    root.addEventListener('pointerdown',event=>{
      suppressClick=null;
      const handle=event.target.closest('[data-time-axis-handle]');
      if(!handle||event.button!==0||event.pointerType==='mouse')return;
      event.stopImmediatePropagation();event.preventDefault();pointer={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
      handle.setPointerCapture?.(event.pointerId);
    },true);
    root.addEventListener('pointermove',event=>{
      if(!pointer||event.pointerId!==pointer.id)return;
      event.stopImmediatePropagation();event.preventDefault();
      if(Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>12){pointer.moved=true;show();}
    },true);
    root.addEventListener('pointerup',event=>{
      if(!pointer||event.pointerId!==pointer.id)return;
      event.stopImmediatePropagation();event.preventDefault();
      const moved=pointer.moved,axis=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-time-axis-drop]')?.dataset.timeAxisDrop;
      suppressClick={x:event.clientX,y:event.clientY,until:Date.now()+1000};
      if(moved){close();if(axis)choose(axis);}else choose(W.CWS_DayPlanningBoard?.getState().timeAxis==='left'?'top':'left');
    },true);
    root.addEventListener('click',event=>{
      // Touch activation can synthesize a click after a swap has replaced the
      // header. Consume only that click, before it reaches a booking underneath.
      if(suppressClick&&Date.now()<suppressClick.until&&Math.hypot(event.clientX-suppressClick.x,event.clientY-suppressClick.y)<5){
        suppressClick=null;event.preventDefault();event.stopImmediatePropagation();
      }
    },true);
    // Native HTML dragging cancels its initial pointer stream. Only a touch
    // gesture owned by this controller should be cancelled here.
    root.addEventListener('pointercancel',event=>{if(pointer?.id===event.pointerId)close();},true);
    root.addEventListener('keydown',event=>{if(active&&event.key==='Escape'){event.preventDefault();close();}},true);
  }
  function targets(escape){return '<div class="dp-axis-dropzones" hidden aria-label="'+escape(tr('Tijdas plaatsen'))+'">'+
    ['top','left'].map(axis=>'<div class="dp-axis-drop dp-axis-drop-'+axis+'" data-time-axis-drop="'+axis+'"><svg width="54" height="36" viewBox="0 0 54 36" aria-hidden="true"><rect x="1" y="1" width="52" height="34" rx="2" fill="white" stroke="#176be8"/><path d="M1 12H53M1 24H53M18 1V35M36 1V35" stroke="#aac9e6"/><path d="'+(axis==='top'?'M1 6H53':'M9 1V35')+'" stroke="#176be8" stroke-width="9"/></svg><span>'+escape(tr(axis==='top'?'Tijd boven':'Tijd links'))+'</span></div>').join('')+'</div>';}
  function printResourceIds(ids,kind,view,resources,availableIds=null){
    const selected=resources.get(String(view.resourceId||"")),person=resource=>["employee","person","medewerker"].includes(String(resource?.type||"resource"));
    const sameKind=view.resourceId&&(kind==="people"?person(selected):!person(selected));
    return [...new Set(ids.map(String))].filter(id=>{
      const resource=resources.get(id),category=resource?.customType?"custom:"+resource.customType:String(resource?.type||"resource");
      return (!sameKind||id===String(view.resourceId))&&(kind!=="resources"||!view.resourceType||category===view.resourceType)&&(!view.freeOnly||availableIds?.has(id));
    });
  }
  W.CWSPlanboardAxes={vertical,fraction,capture,restore,bind,targets,printResourceIds};
})();
