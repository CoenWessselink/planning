/* Workspace presentation only: no copy of planning data and no save/mutation. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s};
  L.register?.({'Volledig scherm':{en:'Full screen',de:'Vollbild'},'Terug naar normaal':{en:'Back to normal',de:'Zurück zur normalen Ansicht'},'Venster vergroten':{en:'Expand window',de:'Fenster vergrößern'},'Venster verkleinen':{en:'Restore window',de:'Fenster verkleinern'}});
  const t=s=>L.t(s),frame=document.getElementById('appFrame');
  if(!frame)return;
  let focused=false,observer=null,activeDocument=null;
  const css='/css/workspace-presentation.css?v=20261219-r07-keyboard';
  function stylesheet(doc){if(doc.getElementById('cws-workspace-presentation'))return;const link=doc.createElement('link');link.id='cws-workspace-presentation';link.rel='stylesheet';link.href=css;doc.head.append(link);}
  stylesheet(document);
  const toggle=document.createElement('button');toggle.type='button';toggle.id='workspaceFullscreen';toggle.className='btn cws-workspace-toggle';toggle.textContent=t('Volledig scherm');toggle.setAttribute('aria-pressed','false');
  document.querySelector('.r02-module-actions')?.prepend(toggle);
  function reflect(){
    toggle.textContent=t(focused?'Terug naar normaal':'Volledig scherm');toggle.title=toggle.textContent;toggle.setAttribute('aria-label',toggle.textContent);toggle.setAttribute('aria-pressed',String(focused));
    document.body.classList.toggle('cws-workspace-focused',focused);
    activeDocument?.body?.classList.toggle('cws-workspace-full',focused);
  }
  async function leave(){
    focused=false;reflect();
    if(document.fullscreenElement)try{await document.exitFullscreen();}catch{}
    toggle.focus({preventScroll:true});
  }
  async function enter(){
    // Native fullscreen is optional (not available on every phone/iframe).
    // The same DOM remains mounted in either case, preserving forms and focus.
    focused=true;reflect();
    try{if(frame.requestFullscreen)await frame.requestFullscreen();}catch{/* CSS keeps the expanded workspace usable. */}
  }
  toggle.onclick=()=>focused?leave():enter();
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&focused){focused=false;reflect();}});
  const escape=event=>{
    if(event.key!=='Escape')return;
    const doc=event.target?.ownerDocument,topDialog=[...(doc?.querySelectorAll('dialog[open]')||[])].at(-1);
    const expanded=event.target?.closest?.('.cws-expanded-dialog')||(topDialog?topDialog.classList.contains('cws-expanded-dialog')&&topDialog:doc?.querySelector('.cws-expanded-dialog'));
    if(expanded){event.preventDefault();event.stopImmediatePropagation();expanded.classList.remove('cws-expanded-dialog');const button=expanded.querySelector('[data-cws-dialog-expand]');if(button){button.textContent=t('Venster vergroten');button.setAttribute('aria-pressed','false');button.focus({preventScroll:true});}return;}
    if(focused){event.preventDefault();event.stopImmediatePropagation();void leave();}
  };
  document.addEventListener('keydown',escape,true);
  const dialogHeads='.modal-head,.dp-dialog-head,.dialog-header,dialog>header,.cws-modal-header,.cws-modal-hdr';
  function watchDialogs(doc){
    const observer=new MutationObserver(records=>{
      // A replacement may remove the expand button from an existing head.
      // Text updates elsewhere (e.g. moving task dates) need no global scan.
      for(const {target,addedNodes} of records){
        if(target.matches?.(dialogHeads)) return dialogs(doc);
        for(const node of addedNodes){
          if(node.nodeType===1 && node.isConnected &&
             (node.matches(dialogHeads) || node.querySelector(dialogHeads))) return dialogs(doc);
        }
      }
    });
    observer.observe(doc.body,{childList:true,subtree:true});
    return observer;
  }
  function dialogs(doc){
    for(const head of doc.querySelectorAll(dialogHeads)){
      const container=head.closest('dialog,.modal,.dialog,.cws-modal');if(!container||head.querySelector('[data-cws-dialog-expand]'))continue;
      const button=doc.createElement('button');button.type='button';button.className='cws-dialog-expand';button.dataset.cwsDialogExpand='true';button.textContent=t('Venster vergroten');button.setAttribute('aria-pressed','false');
      button.onclick=event=>{event.preventDefault();event.stopPropagation();const expanded=container.classList.toggle('cws-expanded-dialog');button.textContent=t(expanded?'Venster verkleinen':'Venster vergroten');button.setAttribute('aria-pressed',String(expanded));};
      head.append(button);
    }
  }
  // Only the top window sees a phone keyboard shrinking the visual viewport.
  // Keep the frame mounted while its dialog temporarily uses the visible area.
  const viewport=window.visualViewport;
  let viewportFrame=0,editingSurface=null;
  function fitVisibleDialog(){
    viewportFrame=0;
    const frameActive=document.activeElement===frame;
    const doc=frameActive?activeDocument:document;
    const active=doc?.activeElement;
    const dialog=active?.closest?.('dialog[open],.modal,.cws-modal,.dp-dialog');
    const editable=active?.matches?.('input,textarea,select,[contenteditable=true]');
    const top=Math.max(0,Math.round(viewport?.offsetTop||0));
    const height=Math.floor(viewport?.height||window.innerHeight);
    const clipped=height>0&&window.innerHeight-height>64&&Math.abs((viewport?.scale||1)-1)<.02;
    if(!clipped||!editingSurface?.isConnected||!editingSurface?.getClientRects().length)editingSurface=null;
    if(clipped&&dialog&&editable)editingSurface=dialog;
    for(const surface of [document,activeDocument]){
      const root=surface?.documentElement;
      if(!root)continue;
      if(!editingSurface||surface!==editingSurface.ownerDocument){
        if(root.hasAttribute('data-cws-keyboard')){
          root.removeAttribute('data-cws-keyboard');
          root.style.removeProperty('--cws-visible-top');
          root.style.removeProperty('--cws-visible-height');
        }
        continue;
      }
      root.setAttribute('data-cws-keyboard','');
      root.style.setProperty('--cws-visible-top',(surface===document?top:0)+'px');
      root.style.setProperty('--cws-visible-height',height+'px');
    }
    const inFrame=!!editingSurface&&editingSurface.ownerDocument===activeDocument;
    frame.toggleAttribute('data-cws-keyboard-frame',inFrame);
    if(inFrame){
      frame.style.setProperty('--cws-frame-top',top+'px');
      frame.style.setProperty('--cws-frame-height',height+'px');
    }else{
      frame.style.removeProperty('--cws-frame-top');
      frame.style.removeProperty('--cws-frame-height');
    }
    if(editingSurface&&editable&&dialog===editingSurface){
      const body=active.closest('main,.modal-body,.cws-modal-body,.dp-dialog-body');
      if(!body)return;
      const field=active.getBoundingClientRect(),area=body.getBoundingClientRect();
      if(field.top<area.top||field.bottom>area.bottom){
        body.scrollTop+=field.top-area.top-Math.max(0,(area.height-field.height)/2);
      }
    }
  }
  function queueViewport(){
    if(!viewportFrame)viewportFrame=requestAnimationFrame(fitVisibleDialog);
  }
  function followInput(doc){
    doc.addEventListener('focusin',queueViewport,true);
    doc.addEventListener('focusout',queueViewport,true);
    doc.addEventListener('close',queueViewport,true);
  }
  if(viewport){
    viewport.addEventListener('resize',queueViewport,{passive:true});
    viewport.addEventListener('scroll',queueViewport,{passive:true});
    window.addEventListener('resize',queueViewport,{passive:true});
    followInput(document);
  }
  function attach(){
    let doc;try{doc=frame.contentDocument;if(!doc?.body||!new URL(doc.URL).pathname.startsWith('/layers/'))return;}catch{return;}
    if(activeDocument===doc)return;
    observer?.disconnect();activeDocument=doc;stylesheet(doc);
    if(viewport){editingSurface=null;followInput(doc);queueViewport();}
    doc.addEventListener('keydown',escape,true);
    const strip=doc.createElement('div');strip.className='cws-fullscreen-strip';strip.setAttribute('role','toolbar');strip.setAttribute('aria-label',t('Volledig scherm'));
    const title=doc.createElement('strong');title.textContent=document.getElementById('moduleTitle')?.textContent||'CWS Planning';
    const back=doc.createElement('button');back.type='button';back.className='cws-dialog-expand';back.textContent=t('Terug naar normaal');back.onclick=leave;strip.append(title,back);doc.body.prepend(strip);
    dialogs(doc);observer=watchDialogs(doc);reflect();
  }
  dialogs(document);
  watchDialogs(document);
  frame.addEventListener('load',attach);attach();
})();
