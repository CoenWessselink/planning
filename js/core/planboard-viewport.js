/* Window only the rendered timeline rows; canonical records and print data remain complete. */
(function(W){
 'use strict';
 const states=new Map(),bindings=new WeakMap();let printing=false;
 const hash=value=>{let n=2166136261;for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619);return (n>>>0).toString(36);};
 const decode=value=>value.replace(/&(quot|amp|lt|gt|#39);/g,(_,key)=>({quot:'"',amp:'&',lt:'<',gt:'>','#39':"'"}[key]));
 // The timeline supplies cheap row descriptors. Older callers still pass HTML.
 const defer=(info,paint)=>({info,paint});
 const markup=rows=>rows.map(row=>typeof row==='string'?row:row.paint()).join('');
 function rowInfo(html,axis){
  if(typeof html!=='string')return html.info;
  const key=decode(html.match(/data-row-key="([^"]*)"/)?.[1]||''),group=html.includes('class="dp-group-row"');
  const size=axis==='left'?Number(html.match(/--dp-column-width:([\d.]+)px/)?.[1]||220):group?34:Number(html.match(/min-height:([\d.]+)px/)?.[1]||58)+1;
  const records=[];for(const match of html.matchAll(/data-assignment-id="([^"]*)"\s+data-assignment-ids="([^"]*)"/g)){
   let ids;try{ids=JSON.parse(decode(match[2]));}catch{continue;}if(!Array.isArray(ids))continue;
   records.push({dataset:{assignmentId:decode(match[1]),assignmentIds:JSON.stringify(ids.map(String)),rowKey:key}});
  }
  return {key,size,records};
 }
 function bounds(prefix,position,viewport){
  const overscan=Math.max(240,viewport*1.25),low=Math.max(0,position-overscan),high=position+viewport+overscan;
  let start=0,end=prefix.length-1;while(start+1<end&&prefix[start+1]<low)start++;let to=start;while(to<end&&prefix[to]<high)to++;return {start,to,overscan};
 }
 function render(input,{axis='top',scroll,key='',zoom}={}){
  const rows=input.filter(Boolean);if(rows.length<=40||printing||W.matchMedia?.('print')?.matches)return markup(rows);
  const info=rows.map(html=>rowInfo(html,axis)),prefix=[0];for(const row of info)prefix.push(prefix.at(-1)+row.size);
  const id='v'+hash(axis+'|'+key+'|'+info.map(row=>row.key+':'+row.size).join('|'));
  const timeline=scroll?.querySelector('.dp-timeline'),scale=Math.max(.25,Number(zoom)||Number(timeline&&W.getComputedStyle?.(timeline).zoom)||1);
  const previousScale=Number(timeline&&W.getComputedStyle?.(timeline).zoom)||scale;
  const candidate=scroll?.querySelector('.dp-axis-row'),header=candidate?.closest('.dp-timeline')?.dataset.timeAxis===axis?candidate:null,headerSize=header?(axis==='left'?header.getBoundingClientRect().width:header.getBoundingClientRect().height)/previousScale:axis==='left'?144:92;
  const viewport=Math.max(100,((axis==='left'?scroll?.clientWidth:scroll?.clientHeight)|| (axis==='left'?W.innerWidth:W.innerHeight)||700)/scale-headerSize);
  const position=Math.max(0,(axis==='left'?scroll?.scrollLeft:scroll?.scrollTop)||0)/scale,window=bounds(prefix,position,viewport);
  const state={id,axis,prefix,info,viewport,window,scale,headerSize,rows};states.delete(id);states.set(id,state);while(states.size>8)states.delete(states.keys().next().value);
  info.forEach((row,index)=>row.records.forEach(record=>{record.virtualKey=id;record.virtualIndex=index;}));
  const spacer=(size,side)=>`<div class="dp-virtual-spacer" data-virtual-${side}="" aria-hidden="true" style="${axis==='left'?`width:${size}px;flex:0 0 ${size}px`:`height:${size}px`}"></div>`;
  return `<template data-virtual-window="${id}" data-window-start="${window.start}" data-window-to="${window.to}"></template>`+spacer(prefix[window.start],'before')+markup(rows.slice(window.start,window.to))+spacer(prefix.at(-1)-prefix[window.to],'after');
 }
 function bind(root,scheduleRender,{canRender=()=>true}={}){
  for(const marker of root.querySelectorAll('template[data-virtual-window]')){
   const scroller=marker.closest('[data-dp-scroll]'),state=states.get(marker.dataset.virtualWindow);if(!scroller||!state)continue;
   const previous=bindings.get(scroller);if(previous)scroller.removeEventListener('scroll',previous);
   let queued=false;
   const onScroll=()=>{if(queued||!marker.isConnected||!canRender())return;queued=true;W.requestAnimationFrame(()=>{queued=false;if(!marker.isConnected||!canRender())return;
    const scale=Number(W.getComputedStyle?.(marker.parentElement).zoom)||state.scale,position=(state.axis==='left'?scroller.scrollLeft:scroller.scrollTop)/scale,viewport=Math.max(100,(state.axis==='left'?scroller.clientWidth:scroller.clientHeight)/scale-state.headerSize),start=Number(marker.dataset.windowStart),to=Number(marker.dataset.windowTo),margin=Math.max(100,viewport*.35);
    if(start>0&&position<state.prefix[start]+margin||to<state.info.length&&position+viewport>state.prefix[to]-margin)scheduleRender();
   });};
   scroller.addEventListener('scroll',onScroll,{passive:true});bindings.set(scroller,onScroll);
  }
 }
 // During a drag, replacing the whole board would detach the source and
 // cancel a native gesture. Extend only the exposed edge of the current
 // window. The regular render restores bounded windowing after the gesture.
 function extendForDrag(scroller){
  const marker=scroller.querySelector('template[data-virtual-window]'),state=states.get(marker?.dataset.virtualWindow);
  if(!state)return;
  const {prefix,axis,rows,scale}=state,horizontal=axis==='left';
  const position=(horizontal?scroller.scrollLeft:scroller.scrollTop)/scale;
  const viewport=(horizontal?scroller.clientWidth:scroller.clientHeight)/scale;
  const start=Number(marker.dataset.windowStart),to=Number(marker.dataset.windowTo);
  if(position>prefix[start]+viewport*.25 && position+viewport*1.25<prefix[to])return;
  const next=bounds(prefix,position,viewport);
  const size=(spacer,value)=>{
   if(horizontal){spacer.style.width=value+'px';spacer.style.flexBasis=value+'px';}
   else spacer.style.height=value+'px';
  };
  if(next.start<start){
   const before=scroller.querySelector('[data-virtual-before]');
   size(before,prefix[next.start]);
   before.insertAdjacentHTML('afterend',markup(rows.slice(next.start,start)));
   marker.dataset.windowStart=next.start;
  }
  if(next.to>to){
   const after=scroller.querySelector('[data-virtual-after]');
   after.insertAdjacentHTML('beforebegin',markup(rows.slice(to,next.to)));
   size(after,prefix.at(-1)-prefix[next.to]);
   marker.dataset.windowTo=next.to;
  }
 }
 function logicalRows(root){
  const markers=[...root.querySelectorAll('template[data-virtual-window]')];if(!markers.length)return null;
  return [...root.querySelectorAll('.dp-timeline')].flatMap(timeline=>{const marker=timeline.querySelector(':scope > template[data-virtual-window]');return marker?states.get(marker.dataset.virtualWindow)?.info.flatMap(row=>row.records)||[]:[...timeline.querySelectorAll('[data-assignment-ids]')].filter(node=>node.getClientRects().length);});
 }
 function reveal(root,record){
  const state=states.get(record?.virtualKey),marker=root.querySelector('template[data-virtual-window="'+record?.virtualKey+'"]'),scroller=marker?.closest('[data-dp-scroll]');if(!state||!scroller)return false;
  const scale=Number(W.getComputedStyle?.(marker.parentElement).zoom)||state.scale,position=state.prefix[record.virtualIndex]*scale;if(state.axis==='left')scroller.scrollLeft=position;else scroller.scrollTop=position;scroller.dispatchEvent(new Event('scroll'));return true;
 }
 W.addEventListener?.('beforeprint',()=>{printing=true;W.CWS_DayPlanningBoard?.refresh?.();});
 W.addEventListener?.('afterprint',()=>{printing=false;W.CWS_DayPlanningBoard?.refresh?.();});
 W.CWSPlanboardViewport=Object.freeze({defer,render,bind,logicalRows,reveal,extendForDrag});
})(globalThis);
