/* Presentation only: shared readers never write board or planning data. */
(() => {
 'use strict';
 function mount(host,table,lang='nl'){
  const labels={nl:['Planningweergave en zoom','Uitzoomen','Inzoomen','Normaal','Passend','Volledig scherm','Terug naar normaal'],en:['Planning view and zoom','Zoom out','Zoom in','Normal','Fit','Fullscreen','Return to normal'],de:['Planungsansicht und Zoom','Verkleinern','Vergrößern','Normal','Einpassen','Vollbild','Zur normalen Ansicht']}[lang]||[];
  const controls=document.createElement('div');controls.className='dps-actions';controls.setAttribute('role','toolbar');controls.setAttribute('aria-label',labels[0]);controls.dataset.boardReaderControls='';const output=document.createElement('span');output.dataset.boardZoomValue='';output.setAttribute('aria-live','polite');
  let zoom=100,fallback=false,originalStyle=null;
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='dps-button';b.textContent=label;b.setAttribute('aria-label',label);b.onclick=fn;controls.append(b);return b;};
  const set=value=>{zoom=Math.max(25,Math.min(200,Math.round(value)));table.style.zoom=zoom/100;output.textContent=zoom+'%';};
  button('−',()=>set(zoom-25)).setAttribute('aria-label',labels[1]);controls.append(output);button('+',()=>set(zoom+25)).setAttribute('aria-label',labels[2]);button(labels[3],()=>set(100));button(labels[4],()=>{
    const style=getComputedStyle(host);
    const available=host.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    // Rounding up a fractional percentage leaves the last column offscreen.
    set(Math.floor(100*available/Math.max(1,table.getBoundingClientRect().width/(zoom/100))));
  });
  const fullscreen=button(labels[5],async()=>{if(fallback||document.fullscreenElement===host){await exit();return;}try{if(typeof host.requestFullscreen!=='function')throw Error();await host.requestFullscreen();}catch{originalStyle=host.getAttribute('style');host.style.cssText+=';position:fixed;inset:8px;z-index:99999;background:#fff;padding:12px;overflow:auto;max-height:calc(100vh - 16px)';fallback=true;}sync();});
  function sync(){const expanded=fallback||document.fullscreenElement===host;fullscreen.textContent=expanded?labels[6]:labels[5];fullscreen.setAttribute('aria-label',fullscreen.textContent);fullscreen.setAttribute('aria-pressed',String(expanded));}
  async function exit(){if(document.fullscreenElement===host)await document.exitFullscreen().catch(()=>{});if(fallback){if(originalStyle===null)host.removeAttribute('style');else host.setAttribute('style',originalStyle);fallback=false;}sync();}
  const key=event=>{if(event.key==='Escape'&&(fallback||document.fullscreenElement===host)){event.preventDefault();void exit();}};document.addEventListener('keydown',key);document.addEventListener('fullscreenchange',sync);host.prepend(controls);set(100);
  host._cwsReaderCleanup=()=>{document.removeEventListener('keydown',key);document.removeEventListener('fullscreenchange',sync);void exit();};return host._cwsReaderCleanup;
 }
 window.CWSBoardReaderControls=Object.freeze({mount});
})();
